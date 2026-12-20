# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: God Mode sign-in with the Space methods
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.
"""God Mode signs in with a passkey, an authenticator or recovery code, the emailed code,
or the Space session already open in the browser, and only an instance admin ever gets
the admin cookie (paradise/MASUK.md, "God Mode sign-in")."""

import json

import pyotp
import pytest
from django.conf import settings
from django.test import Client

from plane.authentication.masuk import autentikator, pihak
from plane.db.models import LoginActivity, Profile, User
from plane.license.models import InstanceAdmin
from plane.tests.contract.app.test_masuk_tanpa_sandi import (  # noqa: F401  (space: autouse fixture)
    SANDI,
    UA_KOMPUTER,
    _daftar_passkey,
    _json,
    _masuk_terverifikasi,
    _saklar,
    _user,
    budi,
    instance,
    space,
)

ADMIN_COOKIE = settings.ADMIN_SESSION_COOKIE_NAME
OPSI = "/api/instances/admins/sign-in/options/"
SESI_SPACE = "/api/instances/admins/sign-in/space-session/"
PASSKEY_MULAI = "/api/instances/admins/sign-in/passkey/begin/"
PASSKEY_SELESAI = "/api/instances/admins/sign-in/passkey/finish/"
KODE = "/api/instances/admins/sign-in/code/"
ME = "/api/instances/admins/me/"
PREFERENSI = "/api/instances/admins/me/preferences/"


@pytest.fixture
def admin(instance):
    u = _user("admin@paradise.test", first_name="Admin")
    InstanceAdmin.objects.create(instance=instance, user=u, role=20)
    return u


def _punya_sesi_admin(c: Client) -> bool:
    return bool(c.cookies.get(ADMIN_COOKIE) and c.cookies[ADMIN_COOKIE].value) and c.get(ME).status_code == 200


def _passkey_god_mode(perangkat, client=None, origin=None):
    c = client or Client(HTTP_USER_AGENT=UA_KOMPUTER)
    opsi = _json(c, PASSKEY_MULAI).json()["options"]
    return c, _json(c, PASSKEY_SELESAI, {"credential": perangkat.masuk(opsi, origin=origin)})


@pytest.mark.contract
class TestPasskeyGodMode:
    def test_admin_masuk_dengan_passkey(self, admin):
        perangkat, _ = _daftar_passkey(_masuk_terverifikasi(admin))
        c, r = _passkey_god_mode(perangkat)
        assert r.status_code == 200, r.content
        # Same target as the password form: the God Mode base (request origin, else ADMIN_BASE_URL).
        assert r.json()["redirect"].endswith("/god-mode/general/")
        assert _punya_sesi_admin(c)
        # The admin cookie only: the Space session is not created by a God Mode sign-in.
        assert c.get("/api/users/me/").status_code in (401, 403)
        assert LoginActivity.objects.filter(user=admin, medium="passkey", permukaan="admin").exists()

    def test_bukan_admin_ditolak_tanpa_sesi(self, budi, instance):
        perangkat, _ = _daftar_passkey(_masuk_terverifikasi(budi))
        c, r = _passkey_god_mode(perangkat)
        assert r.status_code == 403
        assert r.json() == {"error_code": 5195, "error_message": "ADMIN_NOT_INSTANCE_ADMIN"}
        assert not _punya_sesi_admin(c)

    def test_admin_peran_rendah_ditolak(self, budi, instance):
        InstanceAdmin.objects.create(instance=instance, user=budi, role=10)
        perangkat, _ = _daftar_passkey(_masuk_terverifikasi(budi))
        _, r = _passkey_god_mode(perangkat)
        assert r.json()["error_message"] == "ADMIN_NOT_INSTANCE_ADMIN"

    def test_admin_nonaktif_ditolak(self, admin):
        perangkat, _ = _daftar_passkey(_masuk_terverifikasi(admin))
        User.objects.filter(pk=admin.pk).update(is_active=False)
        c, r = _passkey_god_mode(perangkat)
        assert r.json()["error_message"] == "ADMIN_USER_DEACTIVATED" and not _punya_sesi_admin(c)

    def test_tantangan_space_tidak_membuka_god_mode(self, admin):
        """A challenge from the Space sign-in is refused at the God Mode finish, and back."""
        perangkat, _ = _daftar_passkey(_masuk_terverifikasi(admin))
        c = Client()
        opsi_space = _json(c, "/auth/passkey/begin/").json()["options"]
        r = _json(c, PASSKEY_SELESAI, {"credential": perangkat.masuk(opsi_space)})
        assert r.json()["error_message"] == "PASSKEY_FAILED" and not _punya_sesi_admin(c)
        opsi_admin = _json(c, PASSKEY_MULAI).json()["options"]
        r = _json(c, "/auth/passkey/finish/", {"credential": perangkat.masuk(opsi_admin)})
        assert r.json()["error_message"] == "PASSKEY_FAILED"

    def test_origin_lain_ditolak_kecuali_admin_base_url(self, admin, space):
        perangkat, _ = _daftar_passkey(_masuk_terverifikasi(admin))
        _, r = _passkey_god_mode(perangkat, origin="https://admin.space.test")
        assert r.json()["error_message"] == "PASSKEY_FAILED"
        space.ADMIN_BASE_URL = "https://admin.space.test"
        c, r = _passkey_god_mode(perangkat, origin="https://admin.space.test")
        assert r.status_code == 200, r.content
        assert _punya_sesi_admin(c)

    def test_passkey_dimatikan(self, admin):
        _saklar("ENABLE_PASSKEY_LOGIN", "0")
        assert _json(Client(), PASSKEY_MULAI).json()["error_message"] == "PASSKEY_LOGIN_DISABLED"


@pytest.mark.contract
class TestKodeGodMode:
    def _autentikator(self, user, monkeypatch, t0=1_800_000_000):
        c = _masuk_terverifikasi(user)
        monkeypatch.setattr(autentikator, "_sekarang", lambda: t0)
        siap = _json(c, "/api/users/me/sign-in-methods/authenticator/setup/").json()
        totp = pyotp.TOTP(siap["secret"])
        r = _json(c, "/api/users/me/sign-in-methods/authenticator/", {"code": totp.at(t0)})
        assert r.status_code == 201, r.content
        monkeypatch.setattr(autentikator, "_sekarang", lambda: t0 + 31)
        return totp.at(t0 + 30), r.json()["new_recovery_codes"]

    def test_admin_masuk_dengan_autentikator(self, admin, monkeypatch):
        kode, _ = self._autentikator(admin, monkeypatch)
        c = Client()
        r = _json(c, KODE, {"method": "totp", "email": admin.email, "code": kode})
        assert r.status_code == 200, r.content
        assert _punya_sesi_admin(c)
        # Used once, here as in Space.
        assert _json(Client(), KODE, {"method": "totp", "email": admin.email, "code": kode}).status_code == 400

    def test_bukan_admin_kode_benar_tetap_ditolak(self, budi, instance, monkeypatch):
        kode, _ = self._autentikator(budi, monkeypatch)
        c = Client()
        r = _json(c, KODE, {"method": "totp", "email": budi.email, "code": kode})
        assert r.status_code == 403 and r.json()["error_message"] == "ADMIN_NOT_INSTANCE_ADMIN"
        assert not _punya_sesi_admin(c)

    def test_kode_salah_sama_dengan_email_asing(self, admin, monkeypatch):
        self._autentikator(admin, monkeypatch)
        asli = _json(Client(), KODE, {"method": "totp", "email": admin.email, "code": "000000"})
        asing = _json(Client(), KODE, {"method": "totp", "email": "x@paradise.test", "code": "000000"})
        assert asli.status_code == asing.status_code == 400 and asli.json() == asing.json()

    def test_kode_pemulihan_admin(self, admin, monkeypatch):
        _, pemulihan = self._autentikator(admin, monkeypatch)
        c = Client()
        r = _json(c, KODE, {"method": "recovery", "email": admin.email, "code": pemulihan[0]})
        assert r.status_code == 200, r.content
        assert _punya_sesi_admin(c)

    def test_kode_email(self, admin, monkeypatch):
        from plane.authentication.provider.credentials import magic_code
        from plane.license.api.views import masuk_admin

        monkeypatch.setattr(magic_code, "email_aktif", lambda *a, **k: True)
        monkeypatch.setattr(masuk_admin, "email_aktif", lambda *a, **k: True)
        _saklar("ENABLE_MAGIC_LINK_LOGIN", "1")
        assert Client().get(OPSI).json()["email_code"] is True

        def kirim(email):
            penyedia = magic_code.MagicCodeProvider.__new__(magic_code.MagicCodeProvider)
            penyedia.key = email
            return penyedia.initiate()[1]

        kode = kirim(admin.email)
        c = Client()
        assert _json(c, KODE, {"method": "email", "email": admin.email, "code": "000000"}).status_code == 400
        r = _json(c, KODE, {"method": "email", "email": admin.email, "code": kode})
        assert r.status_code == 200, r.content
        assert _punya_sesi_admin(c)

        # A valid code for an email with no account never creates one.
        kode = kirim("baru@paradise.test")
        r = _json(Client(), KODE, {"method": "email", "email": "baru@paradise.test", "code": kode})
        assert r.status_code == 400 and not User.objects.filter(email="baru@paradise.test").exists()


@pytest.mark.contract
class TestSesiSpace:
    def test_admin_lanjut_dari_sesi_space(self, admin):
        c = _masuk_terverifikasi(admin)
        assert c.get(OPSI).json()["space_session"] == {"email": admin.email, "display_name": "admin"}
        r = _json(c, SESI_SPACE)
        assert r.status_code == 200, r.content
        assert _punya_sesi_admin(c)
        # The Space session is still there and still its own cookie.
        assert c.get("/api/users/me/").status_code == 200
        assert c.cookies[ADMIN_COOKIE].value != c.cookies[settings.SESSION_COOKIE_NAME].value

    def test_bukan_admin_tidak_ditawari_dan_ditolak(self, budi, instance):
        c = _masuk_terverifikasi(budi)
        assert c.get(OPSI).json()["space_session"] is None
        r = _json(c, SESI_SPACE)
        assert r.status_code == 403 and r.json()["error_message"] == "ADMIN_NOT_INSTANCE_ADMIN"
        assert not _punya_sesi_admin(c)

    def test_tanpa_sesi_space(self, instance):
        r = _json(Client(), SESI_SPACE)
        assert r.status_code == 401 and r.json()["error_message"] == "ADMIN_AUTHENTICATION_FAILED"

    def test_sesi_lihat_sebagai_member_ditolak(self, admin):
        c = _masuk_terverifikasi(admin)
        sesi = c.session
        sesi["impersonated_by"] = "someone"
        sesi.save()
        assert c.get(OPSI).json()["space_session"] is None
        assert _json(c, SESI_SPACE).json()["error_message"] == "VERIFICATION_REQUIRED"
        assert not _punya_sesi_admin(c)

    def test_sesi_qr_belum_konfirmasi_ditolak(self, admin):
        c = Client()
        c.force_login(admin)
        sesi = c.session
        sesi["masuk_tanpa_bukti"] = True
        sesi.pop("masuk_terverifikasi_pada", None)
        sesi.save()
        assert _json(c, SESI_SPACE).json()["error_message"] == "VERIFICATION_REQUIRED"
        # After "Confirm it's you" in Space, the same session may continue.
        r = _json(c, "/api/users/me/sign-in-methods/verify/", {"method": "password", "password": SANDI})
        assert r.status_code == 200, r.content
        assert _json(c, SESI_SPACE).status_code == 200

    def test_admin_dicabut_sesi_space_tidak_lagi_cukup(self, admin, instance):
        c = _masuk_terverifikasi(admin)
        InstanceAdmin.objects.filter(user=admin).delete()
        assert _json(c, SESI_SPACE).json()["error_message"] == "ADMIN_NOT_INSTANCE_ADMIN"


@pytest.mark.contract
class TestKeamananGodMode:
    def test_csrf_diperiksa(self, admin):
        c = Client(enforce_csrf_checks=True)
        c.force_login(admin)
        for url in (SESI_SPACE, PASSKEY_MULAI, PASSKEY_SELESAI, KODE):
            r = _json(c, url, {"method": "totp"})
            assert r.status_code == 403, url
        assert not c.cookies.get(ADMIN_COOKIE)
        token = c.get("/auth/get-csrf-token/").json()["csrf_token"]
        assert _json(c, SESI_SPACE, HTTP_X_CSRFTOKEN=token).status_code == 200

    def test_opsi_tanpa_rahasia(self, admin):
        isi = Client().get(OPSI).json()
        assert set(isi) == {
            "passkey",
            "passkey_rp_id",
            "passkey_origins",
            "totp",
            "recovery",
            "email_code",
            "space_session",
        }
        assert isi["passkey_origins"] == ["https://space.test"] and isi["space_session"] is None


@pytest.mark.contract
class TestPreferensiGodMode:
    def _admin_client(self, admin) -> Client:
        # The password form saves the User-Agent into a NOT NULL column (upstream), so send one.
        c = Client(HTTP_USER_AGENT=UA_KOMPUTER)
        r = c.post("/api/instances/admins/sign-in/", {"email": admin.email, "password": SANDI})
        assert r.status_code == 302 and _punya_sesi_admin(c), r
        return c

    def test_baca_dan_ubah_tema_yang_sama_dengan_space(self, admin):
        Profile.objects.filter(user=admin).update(theme={"theme": "dark", "font": "inter"})
        c = self._admin_client(admin)
        assert c.get(PREFERENSI).json() == {"theme": {"theme": "dark", "font": "inter"}}
        r = c.patch(PREFERENSI, data=json.dumps({"theme": {"theme": "light"}}), content_type="application/json")
        assert r.status_code == 200, r.content
        # Merged: the font set in Space stays.
        assert Profile.objects.get(user=admin).theme == {"theme": "light", "font": "inter"}

    def test_nilai_tak_sah(self, admin):
        c = self._admin_client(admin)
        bad = c.patch(PREFERENSI, data=json.dumps({"theme": {"theme": "neon"}}), content_type="application/json")
        assert bad.status_code == 400
        c.patch(PREFERENSI, data=json.dumps({"theme": {"font": "comic-sans"}}), content_type="application/json")
        assert "font" not in Profile.objects.get(user=admin).theme

    def test_bukan_admin(self, budi, instance):
        c = Client()
        c.force_login(budi)
        assert c.get(PREFERENSI).status_code in (401, 403)


@pytest.mark.unit
class TestAsalGodMode:
    def test_admin_base_url_hanya_kalau_di_dalam_rp_id(self, settings):
        p = pihak.periksa("space.test", "https://space.test")
        settings.ADMIN_BASE_URL = None
        assert pihak.asal_god_mode(p) == ["https://space.test"]
        settings.ADMIN_BASE_URL = "https://admin.space.test/god-mode"
        assert pihak.asal_god_mode(p) == ["https://space.test", "https://admin.space.test"]
        for luar in ("https://evil.test", "http://admin.space.test", "http://128.159.110.5"):
            settings.ADMIN_BASE_URL = luar
            assert pihak.asal_god_mode(p) == ["https://space.test"], luar

    def test_localhost_beda_port(self, settings):
        p = pihak.periksa("localhost", "http://localhost:3000")
        settings.ADMIN_BASE_URL = "http://localhost:3001"
        assert pihak.asal_god_mode(p) == ["http://localhost:3000", "http://localhost:3001"]
