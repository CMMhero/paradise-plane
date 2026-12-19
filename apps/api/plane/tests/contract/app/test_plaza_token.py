# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: token masuk Plaza dari sesi Space
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Contract 4 (paradise/PLAZA.md): GET /api/plaza/token/.

Token diverifikasi seperti Plaza memverifikasinya: lewat JWKS yang terbit di
/auth/oidc/.well-known/jwks.json, bukan lewat kunci privat yang dipegang tes.
"""

import json
import time
from datetime import datetime
from uuid import uuid4

import pytest
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from django.test import Client
from jwcrypto import jwk, jws, jwt

from plane.authentication.oidc.registri import DataAplikasi, daftarkan
from plane.db.models import AksesAplikasi, AplikasiInternal, User, Workspace, WorkspaceMember
from plane.license.models import InstanceConfiguration
from plane.license.utils.encryption import encrypt_data

URL = "/api/plaza/token/"
ISSUER = "https://space.test/auth/oidc"


def _pem() -> str:
    kunci = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    return kunci.private_bytes(
        serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption()
    ).decode()


PEM = _pem()


def _setel(**nilai):
    for kunci, isi in nilai.items():
        rahasia = kunci == "PLAZA_SECRET"
        InstanceConfiguration.objects.update_or_create(
            key=kunci,
            defaults={"value": encrypt_data(isi) if rahasia else isi, "category": "PLAZA", "is_encrypted": rahasia},
        )


@pytest.fixture(autouse=True)
def plaza(db, settings):
    settings.OAUTH2_PROVIDER = {**settings.OAUTH2_PROVIDER, "OIDC_RSA_PRIVATE_KEY": PEM, "OIDC_ISS_ENDPOINT": ISSUER}
    settings.CACHES = {"default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache", "LOCATION": uuid4().hex}}
    settings.WEB_URL = "https://space.test"
    settings.APP_BASE_URL = None
    _setel(PLAZA_ENABLED="1", PLAZA_KEY_ID="plaza", PLAZA_SECRET="rahasia-uji", PLAZA_BASE_URL="")


def _user(email, **kw):
    return User.objects.create(email=email, username=email.split("@")[0], display_name=email.split("@")[0], **kw)


@pytest.fixture
def anggota(db):
    u = _user("dewi@paradise.test")
    ws = Workspace.objects.create(name="Paradise", slug="paradise", owner=u)
    WorkspaceMember.objects.create(workspace=ws, member=u, role=15)
    return u


def _masuk(user, **sesi) -> Client:
    client = Client()
    client.force_login(user)
    if sesi:
        s = client.session
        s.update(sesi)
        s.save()
    return client


def _plaza_app(peran_bawaan="member", aktif=False, peran=(("admin", "Admin"), ("member", "Member"))):
    app, _ = daftarkan(
        DataAplikasi(
            slug="plaza",
            nama="Paradise Plaza",
            base_url="https://space.test/plaza",
            redirect_uris=("https://space.test/plaza/api/auth/callback",),
            aktif=aktif,
            peran_bawaan=peran_bawaan,
            daftar_peran=peran,
        )
    )
    return app


def _verifikasi(token: str) -> dict:
    """Verifikasi seperti Plaza: ambil JWKS publik, cocokkan `kid`, periksa tanda tangan."""
    keyset = jwk.JWKSet.from_json(Client().get("/auth/oidc/.well-known/jwks.json").content)
    kid = jws.JWS.from_jose_token(token).jose_header["kid"]
    kunci = keyset.get_key(kid)
    assert kunci is not None, "kid is published in the JWKS"
    terverifikasi = jwt.JWT(jwt=token, key=kunci, algs=["RS256"], expected_type="JWS")
    return json.loads(terverifikasi.claims)


def _token(client) -> dict:
    res = client.get(URL)
    assert res.status_code == 200, res.content
    assert res["Cache-Control"] == "no-store"
    return res.json()


class TestToken:
    def test_klaim_dan_tanda_tangan_lewat_jwks(self, anggota):
        sebelum = int(time.time())
        isi = _token(_masuk(anggota))
        klaim = _verifikasi(isi["token"])

        assert set(klaim) == {"iss", "aud", "sub", "role", "features", "iat", "exp", "jti"}
        assert klaim["iss"] == ISSUER
        assert klaim["aud"] == "plaza"
        assert klaim["sub"] == str(anggota.id)
        assert klaim["role"] == "member"
        assert sebelum <= klaim["iat"] <= int(time.time())
        assert klaim["exp"] - klaim["iat"] == 600
        assert len(klaim["jti"]) == 32
        assert int(datetime.fromisoformat(isi["expires_at"]).timestamp()) == klaim["exp"]

    def test_header_sama_dengan_id_token(self, anggota):
        header = jws.JWS.from_jose_token(_token(_masuk(anggota))["token"]).jose_header
        assert header == {"typ": "JWT", "alg": "RS256", "kid": jwk.JWK.from_pem(PEM.encode()).thumbprint()}

    def test_jti_unik_per_token(self, anggota):
        client = _masuk(anggota)
        a, b = (_verifikasi(_token(client)["token"])["jti"] for _ in range(2))
        assert a != b

    def test_tanda_tangan_kunci_lain_ditolak(self, anggota):
        token = _token(_masuk(anggota))["token"]
        kunci_lain = jwk.JWK.generate(kty="RSA", size=2048)
        with pytest.raises(Exception):
            jwt.JWT(jwt=token, key=kunci_lain, algs=["RS256"])


SEMUA_FITUR = ["arena", "games", "sap-lab", "focus", "lobby", "radio", "display", "profiles"]


class TestFitur:
    def _fitur(self, user) -> list[str]:
        isi = _token(_masuk(user))
        klaim = _verifikasi(isi["token"])
        assert isi["features"] == klaim["features"]
        return klaim["features"]

    def test_bawaan_semua_nyala(self, anggota):
        assert self._fitur(anggota) == SEMUA_FITUR

    def test_baris_kosong_tetap_nyala(self, anggota):
        _setel(PLAZA_FEATURE_RADIO="", PLAZA_FEATURE_LOBBY="off")
        assert self._fitur(anggota) == SEMUA_FITUR

    def test_satu_mati(self, anggota):
        _setel(PLAZA_FEATURE_SAP_LAB="0")
        assert self._fitur(anggota) == [f for f in SEMUA_FITUR if f != "sap-lab"]

    def test_semua_mati_larik_kosong(self, anggota):
        _setel(**{f"PLAZA_FEATURE_{f.upper().replace('-', '_')}": "0" for f in SEMUA_FITUR})
        assert self._fitur(anggota) == []

    def test_notes_tersimpan_diabaikan(self, anggota):
        # Plaza sudah menghapus fitur Notes; nilai lama di God Mode tidak boleh masuk klaim.
        _setel(PLAZA_FEATURE_NOTES="0")
        assert self._fitur(anggota) == SEMUA_FITUR
        _setel(PLAZA_FEATURE_NOTES="1")
        assert "notes" not in self._fitur(anggota)

    def test_kunci_asing_diabaikan(self, anggota):
        _setel(PLAZA_FEATURE_BOGUS="0", PLAZA_FEATURE_HOME="0", PLAZA_FEATURE_EVENTS="0", PLAZA_FEATURE_XP="0")
        assert self._fitur(anggota) == SEMUA_FITUR


class TestPenolakan:
    def test_integrasi_mati_404(self, anggota):
        _setel(PLAZA_ENABLED="0")
        res = _masuk(anggota).get(URL)
        assert res.status_code == 404
        assert res["Cache-Control"] == "no-store"
        assert "token" not in res.json()

    def test_rahasia_kosong_dianggap_mati(self, anggota):
        _setel(PLAZA_SECRET="")
        assert _masuk(anggota).get(URL).status_code == 404

    def test_tanpa_sesi_ditolak(self, db):
        assert Client().get(URL).status_code in (401, 403)

    def test_akun_nonaktif_ditolak(self, anggota):
        client = _masuk(anggota)
        User.objects.filter(pk=anggota.pk).update(is_active=False)
        res = client.get(URL)
        assert res.status_code in (401, 403)
        assert "token" not in res.json()

    def test_keanggotaan_nonaktif_ditolak(self, anggota):
        WorkspaceMember.objects.filter(member=anggota).update(is_active=False)
        res = _masuk(anggota).get(URL)
        assert res.status_code == 403
        assert res.json()["error"] == "inactive_member"

    def test_tanpa_workspace_ditolak(self, db):
        res = _masuk(_user("tamu@paradise.test")).get(URL)
        assert res.status_code == 403

    def test_kunci_oidc_kosong_503(self, anggota, settings):
        settings.OAUTH2_PROVIDER = {**settings.OAUTH2_PROVIDER, "OIDC_RSA_PRIVATE_KEY": ""}
        res = _masuk(anggota).get(URL)
        assert res.status_code == 503
        assert "token" not in res.json()

    def test_dibatasi_per_menit(self, anggota):
        client = _masuk(anggota)
        kode = [client.get(URL).status_code for _ in range(31)]
        assert kode[:30] == [200] * 30
        assert kode[30] == 429


class TestAsal:
    @pytest.mark.parametrize(
        "header",
        [
            {"HTTP_ORIGIN": "https://space.test"},
            {"HTTP_ORIGIN": "https://SPACE.test", "HTTP_SEC_FETCH_SITE": "same-origin"},
            {"HTTP_SEC_FETCH_SITE": "same-origin"},
            {"HTTP_SEC_FETCH_SITE": "none"},
            {},
        ],
    )
    def test_dari_space_diterima(self, anggota, header):
        assert _masuk(anggota).get(URL, **header).status_code == 200

    @pytest.mark.parametrize(
        "header",
        [
            {"HTTP_ORIGIN": "https://evil.test", "HTTP_SEC_FETCH_SITE": "cross-site"},
            {"HTTP_ORIGIN": "https://space.test.evil.test"},
            {"HTTP_ORIGIN": "null"},
            {"HTTP_SEC_FETCH_SITE": "cross-site"},
            {"HTTP_SEC_FETCH_SITE": "same-site"},
        ],
    )
    def test_lintas_asal_ditolak(self, anggota, header):
        res = _masuk(anggota).get(URL, **header)
        assert res.status_code == 403
        assert res.json()["error"] == "cross_origin"
        assert res["Cache-Control"] == "no-store"


class TestLihatSebagai:
    def test_token_milik_yang_dilihat_dan_ditandai(self, anggota):
        admin = _user("admin@paradise.test")
        klaim = _verifikasi(_token(_masuk(anggota, impersonated_by=str(admin.id)))["token"])
        assert klaim["sub"] == str(anggota.id)
        assert klaim["view_as"] is True

    def test_sesi_biasa_tanpa_view_as(self, anggota):
        assert "view_as" not in _verifikasi(_token(_masuk(anggota))["token"])


class TestPeran:
    def test_belum_terdaftar_member(self, anggota):
        assert not AplikasiInternal.objects.filter(slug="plaza").exists()
        assert _verifikasi(_token(_masuk(anggota))["token"])["role"] == "member"

    def test_pengecualian_admin_walau_klien_oidc_mati(self, anggota):
        app = _plaza_app(aktif=False)
        AksesAplikasi.objects.create(user=anggota, aplikasi=app, peran="admin")
        assert _verifikasi(_token(_masuk(anggota))["token"])["role"] == "admin"

    def test_peran_bawaan_admin(self, anggota):
        _plaza_app(peran_bawaan="admin")
        assert _verifikasi(_token(_masuk(anggota))["token"])["role"] == "admin"

    def test_peran_tak_dikenal_jadi_member(self, anggota):
        app = _plaza_app(peran=(("admin", "Admin"), ("member", "Member"), ("kurator", "Kurator")))
        AksesAplikasi.objects.create(user=anggota, aplikasi=app, peran="kurator")
        assert _verifikasi(_token(_masuk(anggota))["token"])["role"] == "member"

    def test_kunci_di_luar_katalog_jadi_member(self, anggota):
        app = _plaza_app()
        AksesAplikasi.objects.create(user=anggota, aplikasi=app, peran="admin")
        app.daftar_peran = [{"key": "member", "label": "Member"}]
        app.save(update_fields=["daftar_peran"])
        assert _verifikasi(_token(_masuk(anggota))["token"])["role"] == "member"

    def test_pengecualian_none_ditolak(self, anggota):
        app = _plaza_app()
        AksesAplikasi.objects.create(user=anggota, aplikasi=app, peran="none")
        res = _masuk(anggota).get(URL)
        assert res.status_code == 403
        assert res.json()["error"] == "no_access"
