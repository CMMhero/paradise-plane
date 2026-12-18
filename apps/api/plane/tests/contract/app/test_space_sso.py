# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: SSO Space untuk aplikasi internal
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.
"""Kontrak OIDC /auth/oidc/ dan God Mode /api/instances/apps/.

Yang dijaga: discovery, alur kode + PKCE sampai /userinfo membawa peran,
peran bawaan aplikasi untuk akun tanpa pengecualian, pengecualian admin/none,
penolakan di setiap titik (authorize, tukar kode, refresh, userinfo),
aplikasi mati ditolak, kunci kosong gagal tertutup, dan God Mode hanya untuk
instance admin, rahasia tampil sekali, setiap ubahan diaudit.
"""

import base64
import hashlib
import json
import secrets
from urllib.parse import parse_qs, urlparse

import pytest
from auditlog.models import LogEntry
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from django.core.cache import cache
from django.core.management import call_command
from django.test import Client
from django.utils import timezone
from jwcrypto import jwk, jwt
from oauth2_provider.models import AccessToken
from rest_framework.test import APIClient

from plane.authentication.oidc.registri import DataAplikasi, daftarkan
from plane.db.models import AksesAplikasi, AplikasiInternal, User
from plane.license.models import Instance, InstanceAdmin

ISSUER = "https://space.test/auth/oidc"
REDIRECT = "https://app.test/callback"
KEMBALI = "https://app.test/signed-out"


def _pem() -> str:
    kunci = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    return kunci.private_bytes(
        serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption()
    ).decode()


PEM = _pem()


@pytest.fixture(autouse=True)
def oidc_hidup(settings):
    settings.OAUTH2_PROVIDER = {**settings.OAUTH2_PROVIDER, "OIDC_RSA_PRIVATE_KEY": PEM, "OIDC_ISS_ENDPOINT": ISSUER}
    settings.CACHES = {"default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache"}}
    settings.APP_BASE_URL = "https://space.test"
    settings.WEB_URL = "https://space.test"
    return settings


def _user(email, first="", last="", **kw):
    return User.objects.create(
        email=email,
        username=email.replace("@", "_").replace(".", "_"),
        display_name=email.split("@")[0],
        first_name=first,
        last_name=last,
        **kw,
    )


@pytest.fixture
def admin(db):
    instance = Instance.objects.create(
        instance_name="uji", instance_id="uji-sso", current_version="uji", last_checked_at=timezone.now()
    )
    u = _user("admin@paradise.test", "Ad", "Min")
    InstanceAdmin.objects.create(instance=instance, user=u, role=20)
    return u


@pytest.fixture
def budi(db):
    return _user("budi@paradise.test", "Budi", "Santoso", is_email_verified=True)


@pytest.fixture
def aplikasi(db):
    a, rahasia = daftarkan(
        DataAplikasi(
            slug="inquiry",
            nama="Inquiry",
            base_url="https://app.test",
            redirect_uris=(REDIRECT,),
            post_logout_redirect_uris=(KEMBALI,),
            aktif=True,
        )
    )
    a.rahasia = rahasia
    return a


def _pkce():
    verifier = secrets.token_urlsafe(48)
    challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).rstrip(b"=").decode()
    return verifier, challenge


def _authorize(client, a, challenge, **extra):
    params = {
        "response_type": "code",
        "client_id": a.application.client_id,
        "redirect_uri": REDIRECT,
        "scope": "openid profile email",
        "state": "s-123",
        "nonce": "n-456",
        "code_challenge": challenge,
        "code_challenge_method": "S256",
        **extra,
    }
    return client.get("/auth/oidc/authorize/", params)


def _basic(a, rahasia):
    raw = f"{a.application.client_id}:{rahasia}".encode()
    return {"HTTP_AUTHORIZATION": "Basic " + base64.b64encode(raw).decode()}


def _masuk_dan_tukar(a, user):
    """Login Space, authorize, tukar kode. Balikkan isi respons token."""
    c = Client()
    c.force_login(user)
    verifier, challenge = _pkce()
    r = _authorize(c, a, challenge)
    assert r.status_code == 302, r.content
    q = parse_qs(urlparse(r["Location"]).query)
    assert r["Location"].startswith(REDIRECT)
    assert q["state"] == ["s-123"] and q["iss"] == [ISSUER]
    t = Client().post(
        "/auth/oidc/token/",
        {"grant_type": "authorization_code", "code": q["code"][0], "redirect_uri": REDIRECT, "code_verifier": verifier},
        **_basic(a, a.rahasia),
    )
    assert t.status_code == 200, t.content
    return t.json()


def _klaim_id_token(id_token):
    kunci = jwk.JWK.from_pem(PEM.encode())
    return json.loads(jwt.JWT(key=kunci, jwt=id_token).claims)


@pytest.mark.django_db
class TestOIDC:
    def test_discovery(self):
        r = Client().get("/auth/oidc/.well-known/openid-configuration")
        assert r.status_code == 200
        d = r.json()
        assert d["issuer"] == ISSUER
        assert d["authorization_endpoint"] == "https://space.test/auth/oidc/authorize/"
        assert d["token_endpoint"] == "https://space.test/auth/oidc/token/"
        assert d["userinfo_endpoint"] == "https://space.test/auth/oidc/userinfo/"
        assert d["jwks_uri"] == "https://space.test/auth/oidc/.well-known/jwks.json"
        assert d["end_session_endpoint"] == "https://space.test/auth/oidc/logout/"
        assert d["code_challenge_methods_supported"] == ["S256"]
        assert d["response_types_supported"] == ["code"]
        assert {"sub", "email", "name", "preferred_username", "role"} <= set(d["claims_supported"])
        assert Client().get("/auth/oidc/.well-known/jwks.json").json()["keys"][0]["alg"] == "RS256"

    def test_tanpa_kunci_gagal_tertutup(self, settings):
        settings.OAUTH2_PROVIDER = {**settings.OAUTH2_PROVIDER, "OIDC_RSA_PRIVATE_KEY": ""}
        for url in ("/auth/oidc/.well-known/openid-configuration", "/auth/oidc/authorize/"):
            r = Client().get(url)
            assert r.status_code == 503
            assert r.json()["error"] == "oidc_not_configured"
        assert Client().post("/auth/oidc/token/", {}).status_code == 503

    def test_belum_masuk_dikirim_ke_layar_masuk_lalu_kembali(self, aplikasi, budi):
        c = Client()
        _, challenge = _pkce()
        r = _authorize(c, aplikasi, challenge)
        assert r.status_code == 302
        tujuan = urlparse(r["Location"])
        assert f"{tujuan.scheme}://{tujuan.netloc}" == "https://space.test"
        next_path = parse_qs(tujuan.query)["next_path"][0]
        assert next_path.startswith("/auth/oidc/lanjut/") and len(next_path) < 100

        c.force_login(budi)
        balik = c.get(next_path)
        assert balik.status_code == 302
        q = parse_qs(urlparse(balik["Location"]).query)
        assert q["client_id"] == [aplikasi.application.client_id]
        assert q["code_challenge"] == [challenge]
        assert q["redirect_uri"] == [REDIRECT]
        # Sekali pakai.
        assert c.get(next_path).status_code == 400

    def test_layar_masuk_membaca_aplikasi_tanpa_memakai_token(self, aplikasi, budi):
        aplikasi.deskripsi = "Match inquiries against stock."
        aplikasi.save()
        c = Client()
        _, challenge = _pkce()
        next_path = parse_qs(urlparse(_authorize(c, aplikasi, challenge)["Location"]).query)["next_path"][0]

        info = c.get(f"{next_path}app/")
        assert info.status_code == 200
        assert info.json() == {
            "slug": "inquiry",
            "name": "Inquiry",
            "description": "Match inquiries against stock.",
            "logo_url": "/auth/oidc/apps/inquiry/logo.svg",
            "base_url": "https://app.test",
        }
        # Membaca info tidak menghabiskan token: masuk lalu lanjut tetap jalan.
        c.force_login(budi)
        assert c.get(next_path).status_code == 302

    def test_logo_diambil_space_dan_disajikan_terkurung(self, aplikasi, monkeypatch):
        cache.clear()
        dipanggil = []

        class Jawab:
            status_code = 200
            content = b'<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'

        def palsu(url, **kw):
            dipanggil.append(url)
            return Jawab()

        monkeypatch.setattr("plane.authentication.oidc.views.requests.get", palsu)
        c = Client()
        r = c.get("/auth/oidc/apps/inquiry/logo.svg")
        assert r.status_code == 200 and r["Content-Type"] == "image/svg+xml"
        assert "sandbox" in r["Content-Security-Policy"]
        c.get("/auth/oidc/apps/inquiry/logo.svg")
        assert dipanggil == ["https://app.test/favicon.svg"]
        assert c.get("/auth/oidc/apps/tidak-ada/logo.svg").status_code == 404

    def test_logo_bukan_svg_jadi_404(self, aplikasi, monkeypatch):
        cache.clear()
        class Jawab:
            status_code = 200
            content = b"<html>login</html>"

        monkeypatch.setattr("plane.authentication.oidc.views.requests.get", lambda url, **kw: Jawab())
        assert Client().get("/auth/oidc/apps/inquiry/logo.svg").status_code == 404

    def test_info_aplikasi_token_asing_atau_aplikasi_mati(self, aplikasi):
        c = Client()
        assert c.get("/auth/oidc/lanjut/tidak-ada/app/").status_code == 404
        _, challenge = _pkce()
        next_path = parse_qs(urlparse(_authorize(c, aplikasi, challenge)["Location"]).query)["next_path"][0]
        aplikasi.aktif = False
        aplikasi.save()
        assert c.get(f"{next_path}app/").status_code == 404

    def test_masuk_dengan_password_kembali_ke_authorize(self, aplikasi, budi):
        """Jalur nyata: authorize -> layar masuk -> POST /auth/sign-in/ -> lanjut -> kode."""
        Instance.objects.create(
            instance_name="uji",
            instance_id="uji-sso-masuk",
            current_version="uji",
            last_checked_at=timezone.now(),
            is_setup_done=True,
        )
        budi.set_password("Kata-Sandi-Panjang-123!")
        budi.save()
        AksesAplikasi.objects.create(user=budi, aplikasi=aplikasi, peran="member")
        c = Client()
        _, challenge = _pkce()
        next_path = parse_qs(urlparse(_authorize(c, aplikasi, challenge)["Location"]).query)["next_path"][0]
        r = c.post(
            "/auth/sign-in/",
            {"email": budi.email, "password": "Kata-Sandi-Panjang-123!", "next_path": next_path},
            HTTP_USER_AGENT="pytest",
        )
        assert r.status_code == 302
        # Web membaca next_path ini lalu memuat /auth/... sebagai halaman penuh
        # (apps/web/core/lib/wrappers/authentication-wrapper.tsx).
        assert r["Location"] == f"https://space.test/?next_path={next_path}"
        kode = c.get(c.get(next_path)["Location"])
        assert kode.status_code == 302 and kode["Location"].startswith(f"{REDIRECT}?code=")

    def test_prompt_none_tamu_kembali_dengan_login_required(self, aplikasi):
        r = _authorize(Client(), aplikasi, _pkce()[1], prompt="none")
        assert r.status_code == 302
        loc = urlparse(r["Location"])
        assert f"{loc.scheme}://{loc.netloc}{loc.path}" == REDIRECT
        assert parse_qs(loc.query) == {"error": ["login_required"], "state": ["s-123"]}

    def test_prompt_none_redirect_asing_tidak_dialihkan(self, aplikasi):
        r = _authorize(Client(), aplikasi, _pkce()[1], prompt="none", redirect_uri="https://jahat.test/cb")
        assert r.status_code == 400
        assert "jahat.test" not in r.get("Location", "")
        asing = {"client_id": "tidak-ada", "redirect_uri": REDIRECT, "prompt": "none"}
        r = Client().get("/auth/oidc/authorize/", asing)
        assert r.status_code == 400

    def test_prompt_none_sudah_masuk_mendapat_kode(self, aplikasi, budi):
        c = Client()
        c.force_login(budi)
        r = _authorize(c, aplikasi, _pkce()[1], prompt="none")
        assert r.status_code == 302
        assert "prompt" not in r["Location"]
        r = c.get(r["Location"])
        assert r.status_code == 302
        q = parse_qs(urlparse(r["Location"]).query)
        assert r["Location"].startswith(REDIRECT) and "code" in q and q["state"] == ["s-123"]

    def test_prompt_none_tanpa_akses_kembali_dengan_access_denied(self, aplikasi, budi):
        AplikasiInternal.objects.filter(pk=aplikasi.pk).update(aktif=False)
        c = Client()
        c.force_login(budi)
        r = _authorize(c, aplikasi, _pkce()[1], prompt="none")
        assert r.status_code == 302
        assert parse_qs(urlparse(r["Location"]).query) == {"error": ["access_denied"], "state": ["s-123"]}

    def test_pengecualian_none_ditolak_di_authorize(self, aplikasi, budi):
        AksesAplikasi.objects.create(user=budi, aplikasi=aplikasi, peran="none")
        c = Client()
        c.force_login(budi)
        r = _authorize(c, aplikasi, _pkce()[1])
        assert r.status_code == 403
        assert b"You don&#x27;t have access to Inquiry" in r.content
        assert "code=" not in r.get("Location", "")

    def test_bawaan_none_tanpa_baris_ditolak(self, aplikasi, budi):
        AplikasiInternal.objects.filter(pk=aplikasi.pk).update(peran_bawaan="none")
        c = Client()
        c.force_login(budi)
        assert _authorize(c, aplikasi, _pkce()[1]).status_code == 403

    def test_bawaan_none_tapi_admin_tetap_masuk(self, aplikasi, budi):
        AplikasiInternal.objects.filter(pk=aplikasi.pk).update(peran_bawaan="none")
        AksesAplikasi.objects.create(user=budi, aplikasi=aplikasi, peran="admin")
        assert _klaim_id_token(_masuk_dan_tukar(aplikasi, budi)["id_token"])["role"] == "admin"

    def test_akun_baru_tanpa_baris_jadi_member(self, aplikasi):
        """Orang yang bergabung belakangan masuk sebagai member tanpa ada yang menulis apa pun."""
        baru = _user("baru@paradise.test", "Orang", "Baru")
        token = _masuk_dan_tukar(aplikasi, baru)
        assert _klaim_id_token(token["id_token"])["role"] == "member"
        info = Client().get("/auth/oidc/userinfo/", HTTP_AUTHORIZATION=f"Bearer {token['access_token']}")
        assert info.json()["role"] == "member"
        assert not AksesAplikasi.objects.exists()

    def test_aplikasi_mati_ditolak(self, aplikasi, budi):
        AksesAplikasi.objects.create(user=budi, aplikasi=aplikasi, peran="member")
        AplikasiInternal.objects.filter(pk=aplikasi.pk).update(aktif=False)
        c = Client()
        c.force_login(budi)
        assert _authorize(c, aplikasi, _pkce()[1]).status_code == 403

    def test_akun_nonaktif_ditolak_walau_admin(self, aplikasi, budi):
        AksesAplikasi.objects.create(user=budi, aplikasi=aplikasi, peran="admin")
        token = _masuk_dan_tukar(aplikasi, budi)
        User.objects.filter(pk=budi.pk).update(is_active=False)
        r = Client().post(
            "/auth/oidc/token/",
            {"grant_type": "refresh_token", "refresh_token": token["refresh_token"]},
            **_basic(aplikasi, aplikasi.rahasia),
        )
        assert r.status_code == 400
        info = Client().get("/auth/oidc/userinfo/", HTTP_AUTHORIZATION=f"Bearer {token['access_token']}")
        assert info.status_code == 401

    def test_alur_lengkap_membawa_klaim_dan_peran(self, aplikasi, budi):
        AksesAplikasi.objects.create(user=budi, aplikasi=aplikasi, peran="admin")
        token = _masuk_dan_tukar(aplikasi, budi)
        assert token["expires_in"] == 3600
        klaim = _klaim_id_token(token["id_token"])
        assert klaim["sub"] == str(budi.id)
        assert klaim["email"] == "budi@paradise.test"
        assert klaim["name"] == "Budi Santoso"
        assert klaim["preferred_username"] == "budi"
        assert klaim["role"] == "admin"
        assert klaim["nonce"] == "n-456"
        assert klaim["iss"] == ISSUER and klaim["aud"] == aplikasi.application.client_id

        info = Client().get("/auth/oidc/userinfo/", HTTP_AUTHORIZATION=f"Bearer {token['access_token']}")
        assert info.status_code == 200, info.content
        assert info.json() == {
            "sub": str(budi.id),
            "email": "budi@paradise.test",
            "email_verified": True,
            "name": "Budi Santoso",
            "preferred_username": "budi",
            "role": "admin",
        }

    def test_peran_baru_terbaca_saat_refresh(self, aplikasi, budi):
        akses = AksesAplikasi.objects.create(user=budi, aplikasi=aplikasi, peran="admin")
        token = _masuk_dan_tukar(aplikasi, budi)
        AksesAplikasi.objects.filter(pk=akses.pk).update(peran="member")
        r = Client().post(
            "/auth/oidc/token/",
            {"grant_type": "refresh_token", "refresh_token": token["refresh_token"]},
            **_basic(aplikasi, aplikasi.rahasia),
        )
        assert r.status_code == 200, r.content
        assert _klaim_id_token(r.json()["id_token"])["role"] == "member"

    def test_akses_dicabut_refresh_dan_userinfo_ditolak(self, aplikasi, budi):
        token = _masuk_dan_tukar(aplikasi, budi)
        # Diubah langsung (bukan lewat God Mode) supaya yang diuji aturannya,
        # bukan pembersihan token di endpoint God Mode.
        AksesAplikasi.objects.create(user=budi, aplikasi=aplikasi, peran="none")
        r = Client().post(
            "/auth/oidc/token/",
            {"grant_type": "refresh_token", "refresh_token": token["refresh_token"]},
            **_basic(aplikasi, aplikasi.rahasia),
        )
        assert r.status_code == 400 and r.json()["error"] == "invalid_grant"
        info = Client().get("/auth/oidc/userinfo/", HTTP_AUTHORIZATION=f"Bearer {token['access_token']}")
        assert info.status_code == 401

    def test_kode_tidak_bisa_ditukar_sesudah_dicabut(self, aplikasi, budi):
        akses = AksesAplikasi.objects.create(user=budi, aplikasi=aplikasi, peran="member")
        c = Client()
        c.force_login(budi)
        verifier, challenge = _pkce()
        code = parse_qs(urlparse(_authorize(c, aplikasi, challenge)["Location"]).query)["code"][0]
        AksesAplikasi.objects.filter(pk=akses.pk).update(peran="none")
        r = Client().post(
            "/auth/oidc/token/",
            {"grant_type": "authorization_code", "code": code, "redirect_uri": REDIRECT, "code_verifier": verifier},
            **_basic(aplikasi, aplikasi.rahasia),
        )
        assert r.status_code == 400

    def test_tanpa_pkce_ditolak(self, aplikasi, budi):
        AksesAplikasi.objects.create(user=budi, aplikasi=aplikasi, peran="member")
        c = Client()
        c.force_login(budi)
        r = c.get(
            "/auth/oidc/authorize/",
            {
                "response_type": "code",
                "client_id": aplikasi.application.client_id,
                "redirect_uri": REDIRECT,
                "scope": "openid",
                "state": "x",
            },
        )
        assert "code=" not in r.get("Location", "")

    def test_logout_mengakhiri_sesi_space(self, aplikasi, budi):
        AksesAplikasi.objects.create(user=budi, aplikasi=aplikasi, peran="member")
        c = Client()
        c.force_login(budi)
        verifier, challenge = _pkce()
        code = parse_qs(urlparse(_authorize(c, aplikasi, challenge)["Location"]).query)["code"][0]
        token = (
            Client()
            .post(
                "/auth/oidc/token/",
                {"grant_type": "authorization_code", "code": code, "redirect_uri": REDIRECT, "code_verifier": verifier},
                **_basic(aplikasi, aplikasi.rahasia),
            )
            .json()
        )
        r = c.get(
            "/auth/oidc/logout/",
            {"id_token_hint": token["id_token"], "post_logout_redirect_uri": KEMBALI, "state": "bye"},
        )
        assert r.status_code == 302 and r["Location"] == f"{KEMBALI}?state=bye"
        # Sesi Space sudah habis: authorize berikutnya kembali ke layar masuk.
        lagi = _authorize(c, aplikasi, _pkce()[1])
        assert lagi.status_code == 302 and "next_path=" in lagi["Location"]
        assert not AccessToken.objects.filter(user=budi).exists()


def _api(user):
    c = APIClient()
    c.force_authenticate(user=user)
    return c


@pytest.mark.django_db
class TestGodModeApps:
    BODY = {
        "slug": "tera",
        "name": "Tera",
        "base_url": "https://tera.test",
        "redirect_uris": [REDIRECT],
        "post_logout_redirect_uris": [KEMBALI],
        "is_active": True,
    }

    def test_hanya_instance_admin(self, admin, budi, aplikasi):
        c = _api(budi)
        assert c.get("/api/instances/apps/").status_code == 403
        assert c.post("/api/instances/apps/", self.BODY, format="json").status_code == 403
        assert c.post(f"/api/instances/apps/{aplikasi.id}/secret/").status_code == 403
        assert c.get(f"/api/instances/apps/{aplikasi.id}/access/").status_code == 403
        assert APIClient().get("/api/instances/apps/").status_code in (401, 403)

    def test_rahasia_tampil_sekali_dan_bisa_dipakai(self, admin, budi):
        c = _api(admin)
        r = c.post("/api/instances/apps/", self.BODY, format="json")
        assert r.status_code == 201, r.content
        rahasia = r.json()["client_secret"]
        assert len(rahasia) >= 40
        app_id = r.json()["id"]
        assert all("client_secret" not in a for a in c.get("/api/instances/apps/").json())
        assert "client_secret" not in c.get(f"/api/instances/apps/{app_id}/").json()
        a = AplikasiInternal.objects.get(pk=app_id)
        assert a.application.client_secret != rahasia  # tersimpan ter-hash

        baru = c.post(f"/api/instances/apps/{app_id}/secret/").json()["client_secret"]
        assert baru != rahasia
        AksesAplikasi.objects.create(user=budi, aplikasi=a, peran="member")
        a.rahasia = rahasia
        with pytest.raises(AssertionError):
            _masuk_dan_tukar(a, budi)
        a.rahasia = baru
        assert "access_token" in _masuk_dan_tukar(a, budi)
        jejak = json.dumps([[e.changes, e.changes_text] for e in LogEntry.objects.all()])
        assert rahasia not in jejak and baru not in jejak

    def test_validasi(self, admin):
        c = _api(admin)
        assert c.post("/api/instances/apps/", {**self.BODY, "slug": "Bad Slug"}, format="json").status_code == 400
        assert c.post("/api/instances/apps/", {**self.BODY, "redirect_uris": []}, format="json").status_code == 400
        assert c.post("/api/instances/apps/", {**self.BODY, "description": "x" * 201}, format="json").status_code == 400
        dibuat = c.post("/api/instances/apps/", {**self.BODY, "description": "Plans the yard."}, format="json")
        assert dibuat.status_code == 201
        assert c.post("/api/instances/apps/", self.BODY, format="json").status_code == 400
        assert [a["description"] for a in c.get("/api/instances/apps/").json()] == ["Plans the yard."]

    def test_pengecualian_dan_audit(self, admin, budi, aplikasi):
        c = _api(admin)
        sari = _user("sari@paradise.test", "Sari", "Dewi")
        awal = LogEntry.objects.count()
        url = f"/api/instances/apps/{aplikasi.id}/access/"
        r = c.post(url, {"user_id": str(budi.id), "role": "admin"}, format="json")
        assert r.status_code == 201, r.content
        akses_id = r.json()["id"]
        assert r.json()["user"]["email"] == "budi@paradise.test"
        # POST lagi = ubah, bukan baris kedua.
        r = c.post(url, {"user_id": str(budi.id), "role": "member"}, format="json")
        assert r.status_code == 200 and r.json()["id"] == akses_id and r.json()["role"] == "member"
        r = c.patch(f"{url}{akses_id}/", {"role": "admin"}, format="json")
        assert r.status_code == 200 and r.json()["role"] == "admin"
        c.post(url, {"user_id": str(sari.id), "role": "none"}, format="json")
        assert [d["role"] for d in c.get(url).json()] == ["admin", "none"]
        app = c.get(f"/api/instances/apps/{aplikasi.id}/").json()
        assert (app["default_role"], app["role_counts"], app["override_count"]) == (
            "member",
            {"admin": 1, "none": 1},
            2,
        )

        # Cabut lewat God Mode (none) juga mematikan token yang sudah beredar.
        token = _masuk_dan_tukar(aplikasi, budi)
        assert c.post(url, {"user_id": str(budi.id), "role": "none"}, format="json").status_code == 200
        info = Client().get("/auth/oidc/userinfo/", HTTP_AUTHORIZATION=f"Bearer {token['access_token']}")
        assert info.status_code == 401
        assert not AccessToken.objects.filter(user=budi).exists()
        # Reset ke bawaan: kembali member.
        assert c.delete(f"{url}{akses_id}/").status_code == 204
        assert not AksesAplikasi.objects.filter(pk=akses_id).exists()
        assert _klaim_id_token(_masuk_dan_tukar(aplikasi, budi)["id_token"])["role"] == "member"

        # Bawaan jadi none: token orang tanpa pengecualian ikut dicabut.
        r = c.patch(f"/api/instances/apps/{aplikasi.id}/", {"default_role": "none"}, format="json")
        assert r.status_code == 200 and r.json()["default_role"] == "none"
        assert not AccessToken.objects.filter(user=budi).exists()
        r = c.patch(f"/api/instances/apps/{aplikasi.id}/", {"is_active": False, "name": "Inquiry 2"}, format="json")
        assert r.status_code == 200 and r.json()["is_active"] is False
        c.post(f"/api/instances/apps/{aplikasi.id}/secret/")

        entri = list(LogEntry.objects.filter(additional_data__has_key="kind").order_by("timestamp")[awal:])
        assert [(e.additional_data["kind"], e.action, e.changes) for e in entri] == [
            ("app_access", LogEntry.Action.CREATE, {"role": [None, "admin"]}),
            ("app_access", LogEntry.Action.UPDATE, {"role": ["admin", "member"]}),
            ("app_access", LogEntry.Action.UPDATE, {"role": ["member", "admin"]}),
            ("app_access", LogEntry.Action.CREATE, {"role": [None, "none"]}),
            ("app_access", LogEntry.Action.UPDATE, {"role": ["admin", "none"]}),
            ("app_access", LogEntry.Action.DELETE, {"role": ["none", None]}),
            ("internal_app", LogEntry.Action.UPDATE, {"default_role": ["member", "none"]}),
            ("internal_app", LogEntry.Action.UPDATE, {"name": ["Inquiry", "Inquiry 2"], "is_active": [True, False]}),
            ("internal_app", LogEntry.Action.UPDATE, {"client_secret": ["(old)", "(regenerated)"]}),
        ]
        assert all(e.actor_id == admin.id for e in entri)

    def test_buat_tercatat(self, admin):
        _api(admin).post("/api/instances/apps/", self.BODY, format="json")
        e = LogEntry.objects.filter(additional_data__kind="internal_app").get()
        assert e.action == LogEntry.Action.CREATE and e.object_repr == "App: Tera"

    def test_akun_nonaktif_tidak_bisa_diberi_akses(self, admin, aplikasi):
        mati = _user("mati@paradise.test", is_active=False)
        r = _api(admin).post(
            f"/api/instances/apps/{aplikasi.id}/access/", {"user_id": str(mati.id), "role": "member"}, format="json"
        )
        assert r.status_code == 400


@pytest.mark.django_db
def test_benih_memindahkan_uri_plaza_lama():
    lama = "https://plaza.paradiseperkasa.com"
    baru = "https://space.paradiseperkasa.com/plaza"
    plaza, _ = daftarkan(
        DataAplikasi(
            slug="plaza",
            nama="Paradise Plaza",
            base_url=lama,
            redirect_uris=(f"{lama}/api/auth/callback", "https://dev.test/plaza/callback"),
            post_logout_redirect_uris=(f"{lama}/",),
        )
    )

    call_command("daftarkan_aplikasi_internal", "--dry-run")
    plaza.refresh_from_db()
    plaza.application.refresh_from_db()
    assert plaza.base_url == lama
    assert plaza.application.redirect_uris.split()[0] == f"{lama}/api/auth/callback"

    call_command("daftarkan_aplikasi_internal")
    plaza.refresh_from_db()
    plaza.application.refresh_from_db()
    assert plaza.base_url == baru
    assert plaza.application.redirect_uris == f"{baru}/api/auth/callback https://dev.test/plaza/callback"
    assert plaza.application.post_logout_redirect_uris == f"{baru}/"

    call_command("daftarkan_aplikasi_internal")
    plaza.application.refresh_from_db()
    assert plaza.application.redirect_uris == f"{baru}/api/auth/callback https://dev.test/plaza/callback"



@pytest.mark.django_db
def test_benih_tidak_menggandakan_uri_plaza():
    lama = "https://plaza.paradiseperkasa.com"
    baru = "https://space.paradiseperkasa.com/plaza"
    plaza, _ = daftarkan(
        DataAplikasi(
            slug="plaza",
            nama="Paradise Plaza",
            base_url=lama,
            redirect_uris=(f"{lama}/api/auth/callback", f"{baru}/api/auth/callback"),
            post_logout_redirect_uris=(f"{lama}/",),
        )
    )
    call_command("daftarkan_aplikasi_internal")
    plaza.application.refresh_from_db()
    assert plaza.application.redirect_uris == f"{baru}/api/auth/callback"

@pytest.mark.django_db
def test_benih_aplikasi_mati_dan_idempoten():
    call_command("daftarkan_aplikasi_internal")
    call_command("daftarkan_aplikasi_internal")
    apps = AplikasiInternal.objects.all()
    assert sorted(a.slug for a in apps) == sorted(
        ["yard-visualizer", "sap-material", "tera", "cipl-saipem", "sap-export", "inquiry", "pm-asset", "plaza"]
    )
    assert not any(a.aktif for a in apps)
    lama = [a for a in apps if a.slug != "pm-asset"]
    assert {a.peran_bawaan for a in lama} == {"member"}
    assert all(a.kunci_peran == ["admin", "member"] for a in lama)
    assert not AksesAplikasi.objects.exists()
    assert AplikasiInternal.objects.get(slug="yard-visualizer").base_url == "https://yard-planner.paradiseperkasa.com"
    pm = AplikasiInternal.objects.get(slug="pm-asset")
    assert (pm.kunci_peran, pm.peran_bawaan) == (["superadmin", "admin", "pic", "user"], "user")
    assert pm.application.redirect_uris == "https://pm.paradiseperkasa.com/api/auth/callback"
    plaza = AplikasiInternal.objects.get(slug="plaza")
    assert (plaza.kunci_peran, plaza.peran_bawaan) == (["admin", "member"], "member")
    assert plaza.application.redirect_uris == "https://space.paradiseperkasa.com/plaza/api/auth/callback"
