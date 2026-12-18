# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: masuk tanpa kata sandi
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.
"""Kontrak passkey, aplikasi autentikator, kode pemulihan, masuk lewat QR, dan God Mode.

Passkey diuji dengan authenticator perangkat lunak (P-256, attestation "none")
yang membangun attestationObject dan assertion persis seperti peramban, lalu
diverifikasi pustaka `webauthn` yang sama dengan produksi. Alur OIDC dijalankan
dari authorize tanpa sesi sampai kode untuk aplikasi.
"""

import base64
import hashlib
import json
import os
import time
from datetime import timedelta
from urllib.parse import parse_qs, urlparse

import cbor2
import pyotp
import pytest
from auditlog.models import LogEntry
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric import ec
from django.core import mail
from django.test import Client
from django.utils import timezone
from rest_framework.test import APIClient

from plane.authentication.masuk import autentikator, pihak
from plane.db.models import (
    Autentikator,
    KodePemulihan,
    KunciSandi,
    LoginActivity,
    PermintaanMasukQr,
    Profile,
    Session,
    User,
)
from plane.license.models import Instance, InstanceAdmin, InstanceConfiguration
from plane.license.utils.encryption import decrypt_data

ORIGIN = "https://space.test"
RP_ID = "space.test"
SANDI = "Kata-Sandi-Panjang-123!"
UA_KOMPUTER = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36"
)


def b64u(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


class AuthenticatorUji:
    """Passkey perangkat lunak: kunci P-256, bisa ditemukan, verifikasi pengguna menyala."""

    def __init__(self, rp_id=RP_ID, origin=ORIGIN):
        self.kunci = ec.generate_private_key(ec.SECP256R1())
        self.credential_id = os.urandom(32)
        self.rp_id, self.origin = rp_id, origin
        self.hitungan = 0
        self.user_handle = None

    @property
    def id(self) -> str:
        return b64u(self.credential_id)

    def _cose(self) -> bytes:
        angka = self.kunci.public_key().public_numbers()
        return cbor2.dumps({1: 2, 3: -7, -1: 1, -2: angka.x.to_bytes(32, "big"), -3: angka.y.to_bytes(32, "big")})

    def _client_data(self, jenis: str, options: dict, origin: str | None) -> bytes:
        return json.dumps(
            {"type": jenis, "challenge": options["challenge"], "origin": origin or self.origin, "crossOrigin": False}
        ).encode()

    def buat(self, options: dict, origin=None, uv=True) -> dict:
        self.user_handle = options["user"]["id"]
        client_data = self._client_data("webauthn.create", options, origin)
        flags = 0x01 | (0x04 if uv else 0) | 0x40
        auth_data = (
            hashlib.sha256(self.rp_id.encode()).digest()
            + bytes([flags])
            + self.hitungan.to_bytes(4, "big")
            + bytes(16)
            + len(self.credential_id).to_bytes(2, "big")
            + self.credential_id
            + self._cose()
        )
        attestation = cbor2.dumps({"fmt": "none", "attStmt": {}, "authData": auth_data})
        return {
            "id": self.id,
            "rawId": self.id,
            "type": "public-key",
            "response": {
                "clientDataJSON": b64u(client_data),
                "attestationObject": b64u(attestation),
                "transports": ["internal", "hybrid"],
            },
            "clientExtensionResults": {},
            "authenticatorAttachment": "platform",
        }

    def masuk(self, options: dict, origin=None, uv=True) -> dict:
        client_data = self._client_data("webauthn.get", options, origin)
        self.hitungan += 1
        auth_data = (
            hashlib.sha256(self.rp_id.encode()).digest()
            + bytes([0x01 | (0x04 if uv else 0)])
            + self.hitungan.to_bytes(4, "big")
        )
        tanda = self.kunci.sign(auth_data + hashlib.sha256(client_data).digest(), ec.ECDSA(hashes.SHA256()))
        return {
            "id": self.id,
            "rawId": self.id,
            "type": "public-key",
            "response": {
                "clientDataJSON": b64u(client_data),
                "authenticatorData": b64u(auth_data),
                "signature": b64u(tanda),
                "userHandle": self.user_handle,
            },
            "clientExtensionResults": {},
            "authenticatorAttachment": "platform",
        }


@pytest.fixture(autouse=True)
def space(settings, monkeypatch):
    settings.CACHES = {"default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache"}}
    settings.WEB_URL = ORIGIN
    settings.APP_BASE_URL = ORIGIN
    from django.core.cache import cache

    cache.clear()
    # Email pemberitahuan dikirim langsung, bukan lewat antrean Celery, supaya isinya bisa dibaca.
    from plane.bgtasks import metode_masuk_email

    monkeypatch.setattr(
        metode_masuk_email.kirim_pemberitahuan_metode,
        "delay",
        lambda *a, **k: metode_masuk_email.kirim_pemberitahuan_metode(*a, **k),
    )
    return settings


def _user(email, **kw):
    u = User.objects.create(
        email=email, username=email.replace("@", "_").replace(".", "_"), display_name=email.split("@")[0], **kw
    )
    u.set_password(SANDI)
    u.is_password_autoset = False
    u.save()
    Profile.objects.create(user=u, language="en")
    return u


@pytest.fixture
def instance(db):
    return Instance.objects.create(
        instance_name="uji",
        instance_id="uji-masuk",
        current_version="uji",
        last_checked_at=timezone.now(),
        is_setup_done=True,
    )


def _god_mode(instance) -> APIClient:
    admin = _user("admin@paradise.test")
    InstanceAdmin.objects.create(instance=instance, user=admin, role=20)
    c = APIClient()
    c.force_authenticate(user=admin)
    c.admin = admin
    return c


@pytest.fixture
def budi(db):
    return _user("budi@paradise.test", first_name="Budi")


@pytest.fixture
def sari(db):
    return _user("sari@paradise.test", first_name="Sari")


def _json(client, url, data=None, **extra):
    return client.post(url, data=json.dumps(data or {}), content_type="application/json", **extra)


def _masuk_terverifikasi(user) -> Client:
    """Sesi Space biasa yang baru saja membuktikan kata sandinya."""
    c = Client(HTTP_USER_AGENT=UA_KOMPUTER)
    c.force_login(user)
    r = _json(c, "/api/users/me/sign-in-methods/verify/", {"method": "password", "password": SANDI})
    assert r.status_code == 200, r.content
    return c


def _daftar_passkey(client) -> tuple[AuthenticatorUji, dict]:
    perangkat = AuthenticatorUji()
    opsi = _json(client, "/api/users/me/sign-in-methods/passkeys/options/")
    assert opsi.status_code == 200, opsi.content
    r = _json(client, "/api/users/me/sign-in-methods/passkeys/", {"credential": perangkat.buat(opsi.json()["options"])})
    assert r.status_code == 201, r.content
    return perangkat, r.json()


def _masuk_passkey(perangkat, next_path=None, client=None, **opsi_buat):
    c = client or Client(HTTP_USER_AGENT=UA_KOMPUTER)
    opsi = _json(c, "/auth/passkey/begin/").json()["options"]
    return c, _json(
        c, "/auth/passkey/finish/", {"credential": perangkat.masuk(opsi, **opsi_buat), "next_path": next_path}
    )


def _saklar(kunci, nilai):
    InstanceConfiguration.objects.update_or_create(key=kunci, defaults={"value": nilai, "category": "AUTHENTICATION"})


def _subjek():
    return [m.subject for m in mail.outbox]


@pytest.mark.contract
class TestPasskey:
    def test_daftar_lalu_masuk_tanpa_email(self, budi):
        c = _masuk_terverifikasi(budi)
        perangkat, hasil = _daftar_passkey(c)
        assert len(hasil["new_recovery_codes"]) == 10
        assert hasil["passkeys"][0]["name"] == "Chrome on Windows"
        assert _subjek() == ["New sign-in method on your Space Paradise Perkasa account"]
        assert mail.outbox[0].to == [budi.email]

        tamu, r = _masuk_passkey(perangkat)
        assert r.status_code == 200, r.content
        # Belum onboarding dan tanpa next_path: ke akar Space, web yang mengarahkan lanjut.
        assert r.json()["redirect"] == ORIGIN
        assert tamu.get("/api/users/me/").json()["email"] == budi.email
        jejak = LoginActivity.objects.filter(user=budi, jenis=LoginActivity.Jenis.LOGIN).first()
        assert jejak.medium == "passkey"
        kunci = KunciSandi.objects.get(user=budi)
        assert kunci.sign_count == 1 and kunci.terakhir_dipakai is not None

    def test_assertion_tidak_bisa_diputar_ulang(self, budi):
        perangkat, _ = _daftar_passkey(_masuk_terverifikasi(budi))
        c = Client()
        opsi = _json(c, "/auth/passkey/begin/").json()["options"]
        assertion = perangkat.masuk(opsi)
        assert _json(c, "/auth/passkey/finish/", {"credential": assertion}).status_code == 200
        lain = Client()
        ulang = _json(lain, "/auth/passkey/finish/", {"credential": assertion})
        assert ulang.status_code == 400 and ulang.json()["error_message"] == "PASSKEY_FAILED"
        assert lain.get("/api/users/me/").status_code in (401, 403)

    def test_origin_ip_dan_tanpa_verifikasi_pengguna_ditolak(self, budi):
        perangkat, _ = _daftar_passkey(_masuk_terverifikasi(budi))
        _, r = _masuk_passkey(perangkat, origin="http://128.159.110.5")
        assert r.json()["error_message"] == "PASSKEY_FAILED"
        _, r = _masuk_passkey(perangkat, uv=False)
        assert r.json()["error_message"] == "PASSKEY_FAILED"

    def test_daftar_tanpa_verifikasi_pengguna_ditolak(self, budi):
        c = _masuk_terverifikasi(budi)
        opsi = _json(c, "/api/users/me/sign-in-methods/passkeys/options/").json()["options"]
        assert opsi["authenticatorSelection"]["residentKey"] == "required"
        assert opsi["authenticatorSelection"]["userVerification"] == "required"
        assert opsi["rp"]["id"] == RP_ID
        r = _json(c, "/api/users/me/sign-in-methods/passkeys/", {"credential": AuthenticatorUji().buat(opsi, uv=False)})
        assert r.status_code == 400 and not KunciSandi.objects.exists()

    def test_pengaturan_butuh_masuk_baru(self, budi):
        c = Client()
        c.force_login(budi)
        r = _json(c, "/api/users/me/sign-in-methods/passkeys/options/")
        assert r.status_code == 403 and r.json()["error_message"] == "VERIFICATION_REQUIRED"
        salah = _json(c, "/api/users/me/sign-in-methods/verify/", {"method": "password", "password": "salah"})
        assert salah.status_code == 400
        c = _masuk_terverifikasi(budi)
        sesi = c.session
        sesi["masuk_terverifikasi_pada"] = int(time.time()) - 11 * 60
        sesi.save()
        assert _json(c, "/api/users/me/sign-in-methods/passkeys/options/").status_code == 403

    def test_masuk_biasa_juga_menghitung_sebagai_baru_masuk(self, budi, instance):
        c = Client(HTTP_USER_AGENT=UA_KOMPUTER)
        r = c.post("/auth/sign-in/", {"email": budi.email, "password": SANDI})
        assert r.status_code == 302
        assert _json(c, "/api/users/me/sign-in-methods/passkeys/options/").status_code == 200

    def test_ganti_nama_hapus_dan_passkey_tak_dikenal(self, budi):
        c = _masuk_terverifikasi(budi)
        perangkat, hasil = _daftar_passkey(c)
        pk = hasil["passkeys"][0]["id"]
        r = c.patch(f"/api/users/me/sign-in-methods/passkeys/{pk}/", {"name": "  Laptop   kantor "}, "application/json")
        assert r.json()["passkeys"][0]["name"] == "Laptop kantor"
        r = c.delete(f"/api/users/me/sign-in-methods/passkeys/{pk}/")
        assert r.status_code == 200 and r.json()["removed_credential_id"] == perangkat.id
        # Kode pemulihan pergi bersama cara masuk kuat terakhir.
        assert r.json()["recovery_codes_removed"] is True and not KodePemulihan.objects.exists()
        assert c.delete(f"/api/users/me/sign-in-methods/passkeys/{pk}/").status_code == 200
        _, r = _masuk_passkey(perangkat)
        assert r.json()["error_message"] == "PASSKEY_NOT_RECOGNIZED"
        assert r.json()["credential_id"] == perangkat.id
        assert _subjek()[-1] == "A sign-in method was removed from your Space Paradise Perkasa account"
        assert '"Chrome on Windows"' not in mail.outbox[-1].body and '"Laptop kantor"' in mail.outbox[-1].body

    def test_passkey_dimatikan_god_mode(self, budi, instance):
        perangkat, _ = _daftar_passkey(_masuk_terverifikasi(budi))
        _saklar("ENABLE_PASSKEY_LOGIN", "0")
        r = _json(Client(), "/auth/passkey/begin/")
        assert r.json()["error_message"] == "PASSKEY_LOGIN_DISABLED"
        konfig = Client().get("/api/instances/").json()["config"]["paradise_sign_in"]
        assert konfig["passkey_enabled"] is False and konfig["totp_enabled"] is True

    def test_konfigurasi_instance_memberi_origin_passkey(self, instance):
        konfig = Client().get("/api/instances/").json()["config"]["paradise_sign_in"]
        assert konfig == {
            "passkey_enabled": True,
            "totp_enabled": True,
            "recovery_enabled": True,
            "qr_enabled": True,
            "passkey_rp_id": RP_ID,
            "passkey_origin": ORIGIN,
            "passkey_problem": "",
        }


@pytest.mark.unit
class TestPihak:
    def test_ip_dan_http_tidak_pernah_sah(self):
        for rp_id, origin in (
            ("128.159.110.5", "http://128.159.110.5"),
            ("128.159.110.5", "https://128.159.110.5"),
            ("space.paradiseperkasa.com", "http://space.paradiseperkasa.com"),
            ("paradiseperkasa.com", "https://evil.test"),
            ("com", "https://com"),
        ):
            with pytest.raises(pihak.PihakTidakSah):
                pihak.periksa(rp_id, origin)

    def test_domain_https_dan_localhost_sah(self):
        assert pihak.lengkapi("space.paradiseperkasa.com", "") == pihak.Pihak(
            "space.paradiseperkasa.com", "https://space.paradiseperkasa.com"
        )
        assert pihak.periksa("paradiseperkasa.com", "https://space.paradiseperkasa.com:443/").origin == (
            "https://space.paradiseperkasa.com"
        )
        assert pihak.periksa("localhost", "http://localhost:4000").origin == "http://localhost:4000"

    def test_web_url_ip_tidak_menyalakan_passkey(self, settings, instance):
        settings.WEB_URL = "http://128.159.110.5"
        settings.APP_BASE_URL = "http://128.159.110.5"
        p, alasan = pihak.baca()
        assert p is None and "https" in alasan
        konfig = Client().get("/api/instances/").json()["config"]["paradise_sign_in"]
        assert konfig["passkey_enabled"] is False and konfig["passkey_problem"]

    def test_god_mode_menolak_rp_id_ip(self, instance):
        god = _god_mode(instance)
        r = god.patch("/api/instances/configurations/", {"PASSKEY_RP_ID": "128.159.110.5"}, format="json")
        assert r.status_code == 400 and "IP address" in r.json()["error"]
        r = god.patch("/api/instances/configurations/", {"PASSKEY_ORIGIN": "http://space.test"}, format="json")
        assert r.status_code == 400 and "https" in r.json()["error"]
        r = god.patch("/api/instances/configurations/", {"PASSKEY_RP_ID": "space.test"}, format="json")
        assert r.status_code == 200
        assert pihak.pihak() == pihak.Pihak(RP_ID, ORIGIN)


@pytest.mark.contract
class TestAutentikator:
    def _daftar(self, c, monkeypatch, sekarang):
        monkeypatch.setattr(autentikator, "_sekarang", lambda: sekarang)
        siap = _json(c, "/api/users/me/sign-in-methods/authenticator/setup/").json()
        assert siap["uri"].startswith("otpauth://totp/Paradise%20Space:") and "issuer=Paradise%20Space" in siap["uri"]
        totp = pyotp.TOTP(siap["secret"])
        r = _json(c, "/api/users/me/sign-in-methods/authenticator/", {"code": totp.at(sekarang)})
        assert r.status_code == 201, r.content
        return totp, r.json()

    def test_daftar_masuk_dan_kode_sama_ditolak(self, budi, monkeypatch):
        t0 = 1_800_000_000
        totp, hasil = self._daftar(_masuk_terverifikasi(budi), monkeypatch, t0)
        assert len(hasil["new_recovery_codes"]) == 10 and hasil["authenticator"]["created_at"]
        baris = Autentikator.objects.get(user=budi)
        assert totp.secret not in baris.rahasia and decrypt_data(baris.rahasia) == totp.secret

        def coba(kode, detik, **extra):
            monkeypatch.setattr(autentikator, "_sekarang", lambda: detik)
            return _json(
                Client(), "/auth/code-sign-in/", {"method": "totp", "email": budi.email, "code": kode}, **extra
            )

        assert coba(totp.at(t0), t0).json()["error_message"] == "INVALID_SIGN_IN_CODE"
        assert coba(totp.at(t0 + 30), t0 + 31).status_code == 200
        assert coba(totp.at(t0 + 30), t0 + 32).json()["error_message"] == "INVALID_SIGN_IN_CODE"
        # Kode yang baru saja berganti masih diterima sekali.
        assert coba(totp.at(t0 + 60), t0 + 91).status_code == 200
        assert LoginActivity.objects.filter(user=budi, medium="totp").count() == 2

    def test_kode_salah_dikunci_dan_email_asing_sama(self, budi, monkeypatch):
        totp, _ = self._daftar(_masuk_terverifikasi(budi), monkeypatch, 1_800_000_000)

        def coba(email, kode, ip="198.51.100.7"):
            return _json(
                Client(), "/auth/code-sign-in/", {"method": "totp", "email": email, "code": kode}, REMOTE_ADDR=ip
            )

        for _ in range(5):
            asli = coba(budi.email, "000000")
            asing = coba("tidak-ada@paradise.test", "000000", "198.51.100.8")
            assert asli.status_code == asing.status_code == 400
            assert asli.json() == asing.json() == {"error_code": 5206, "error_message": "INVALID_SIGN_IN_CODE"}
        # Alamat yang sama: kode yang benar pun ditolak. Email asing dikunci persis sama.
        terkunci = coba(budi.email, totp.at(1_800_000_000 + 30))
        assert terkunci.status_code == 429 and terkunci.json()["error_message"] == "SIGN_IN_CODE_LOCKED"
        assert coba("tidak-ada@paradise.test", "000000", "198.51.100.8").status_code == 429

    def test_tidak_bisa_daftar_ulang_tanpa_menghapus(self, budi, monkeypatch):
        c = _masuk_terverifikasi(budi)
        self._daftar(c, monkeypatch, 1_800_000_000)
        r = _json(c, "/api/users/me/sign-in-methods/authenticator/setup/")
        assert r.status_code == 409
        assert c.delete("/api/users/me/sign-in-methods/authenticator/").status_code == 200
        assert not Autentikator.objects.exists() and not KodePemulihan.objects.exists()


@pytest.mark.contract
class TestKodePemulihan:
    def test_sekali_pakai_dan_tersimpan_sebagai_hash(self, budi):
        _, hasil = _daftar_passkey(_masuk_terverifikasi(budi))
        kode = hasil["new_recovery_codes"]
        assert len(set(kode)) == 10 and hasil["recovery_codes"]["remaining"] == 10
        assert not KodePemulihan.objects.filter(sandi__in=kode).exists()

        def coba(teks):
            return _json(Client(), "/auth/code-sign-in/", {"method": "recovery", "email": budi.email, "code": teks})

        mail.outbox.clear()
        assert coba(kode[0].upper().replace("-", " ")).status_code == 200
        assert _subjek() == ["A recovery code was used to sign in to Space Paradise Perkasa"]
        assert "Codes left: 9" in mail.outbox[0].body
        assert coba(kode[0]).json()["error_message"] == "INVALID_SIGN_IN_CODE"
        assert coba(kode[1]).status_code == 200
        assert KodePemulihan.objects.filter(user=budi, dipakai_pada__isnull=True).count() == 8

    def test_buat_ulang_mematikan_kode_lama(self, budi):
        c = _masuk_terverifikasi(budi)
        _, hasil = _daftar_passkey(c)
        baru = _json(c, "/api/users/me/sign-in-methods/recovery-codes/").json()["new_recovery_codes"]
        lama = hasil["new_recovery_codes"][0]
        r = _json(Client(), "/auth/code-sign-in/", {"method": "recovery", "email": budi.email, "code": lama})
        assert r.json()["error_message"] == "INVALID_SIGN_IN_CODE"
        r = _json(Client(), "/auth/code-sign-in/", {"method": "recovery", "email": budi.email, "code": baru[0]})
        assert r.status_code == 200


def _qr(desktop):
    r = _json(desktop, "/auth/qr/")
    assert r.status_code == 201, r.content
    data = r.json()
    assert data["url"] == f"{ORIGIN}/qr/{data['token']}" and len(data["token"]) >= 43
    assert desktop.cookies["masuk-qr"]["path"] == f"/auth/qr/{data['token']}/"
    assert desktop.cookies["masuk-qr"]["httponly"] and desktop.cookies["masuk-qr"]["samesite"] == "Strict"
    return data


def _ponsel(user) -> Client:
    """Ponsel yang sudah masuk dan baru saja membuktikan kata sandinya: syarat menyetujui QR."""
    c = Client(HTTP_USER_AGENT="Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/140.0 Mobile Safari/537.36")
    c.force_login(user)
    r = _json(c, "/api/users/me/sign-in-methods/verify/", {"method": "password", "password": SANDI})
    assert r.status_code == 200, r.content
    return c


@pytest.mark.contract
class TestQr:
    def test_ponsel_menyetujui_komputer_masuk(self, budi):
        desktop = Client(HTTP_USER_AGENT=UA_KOMPUTER, REMOTE_ADDR="10.1.2.3")
        qr = _qr(desktop)
        token = qr["token"]
        assert desktop.get(f"/auth/qr/{token}/status/").json() == {"status": "pending"}

        ponsel = _ponsel(budi)
        rincian = ponsel.get(f"/auth/qr/{token}/").json()
        assert rincian["browser"] == "Chrome" and rincian["os"] == "Windows" and rincian["ip"] == "10.1.2.3"
        assert qr["number"] in rincian["choices"] and len(set(rincian["choices"])) == 3
        assert rincian["passkey_available"] is False and rincian["needs_verification"] is False

        r = _json(ponsel, f"/auth/qr/{token}/approve/", {"number": qr["number"]})
        assert r.json() == {"status": "approved"}
        # Mengulang persetujuan yang sama tidak mengubah apa pun.
        assert _json(ponsel, f"/auth/qr/{token}/approve/", {"number": qr["number"]}).json() == {"status": "approved"}
        assert desktop.get(f"/auth/qr/{token}/status/").json() == {"status": "approved"}

        r = _json(desktop, f"/auth/qr/{token}/redeem/", {"next_path": "/paradise/"})
        assert r.status_code == 200, r.content
        assert r.json()["redirect"] == f"{ORIGIN}/?next_path=/paradise/"
        assert desktop.get("/api/users/me/").json()["email"] == budi.email
        assert LoginActivity.objects.filter(user=budi, medium="qr").count() == 1
        audit = LogEntry.objects.filter(additional_data__kind="sign_in_approval")
        assert audit.count() == 1 and "Chrome on Windows from 10.1.2.3" in audit.first().changes_text

        # Mengulang dari komputer yang sudah masuk: jawaban yang sama, bukan galat.
        assert _json(desktop, f"/auth/qr/{token}/redeem/", {"next_path": "/paradise/"}).json() == r.json()
        komputer_lain = Client()
        komputer_lain.cookies["masuk-qr"] = "tebakan"
        assert _json(komputer_lain, f"/auth/qr/{token}/redeem/").status_code == 403

    def test_angka_salah_mematikan_permintaan(self, budi):
        desktop = Client()
        qr = _qr(desktop)
        salah = next(n for n in range(10, 100) if n != qr["number"])
        ponsel = _ponsel(budi)
        r = _json(ponsel, f"/auth/qr/{qr['token']}/approve/", {"number": salah})
        assert r.json()["error_message"] == "QR_WRONG_NUMBER"
        r = _json(ponsel, f"/auth/qr/{qr['token']}/approve/", {"number": qr["number"]})
        assert r.json()["error_message"] == "QR_WRONG_NUMBER"
        assert desktop.get(f"/auth/qr/{qr['token']}/status/").json() == {"status": "denied"}
        assert _json(desktop, f"/auth/qr/{qr['token']}/redeem/").json()["error_message"] == "QR_EXPIRED"

    def test_hanya_cookie_komputer_peminta_yang_bisa_menukar(self, budi, sari):
        desktop = Client()
        qr = _qr(desktop)
        _json(_ponsel(budi), f"/auth/qr/{qr['token']}/approve/", {"number": qr["number"]})
        pencuri = Client()
        assert pencuri.get(f"/auth/qr/{qr['token']}/status/").status_code == 403
        pencuri.cookies["masuk-qr"] = "tebakan"
        r = _json(pencuri, f"/auth/qr/{qr['token']}/redeem/")
        assert r.status_code == 403 and r.json()["error_message"] == "QR_NOT_YOURS"
        # Orang lain tidak bisa mengubah keputusan yang sudah ada.
        r = _json(_ponsel(sari), f"/auth/qr/{qr['token']}/deny/")
        assert r.json()["error_message"] == "QR_ALREADY_DECIDED"
        assert _json(desktop, f"/auth/qr/{qr['token']}/redeem/").status_code == 200

    def test_kedaluwarsa(self, budi):
        desktop = Client()
        qr = _qr(desktop)
        PermintaanMasukQr.objects.filter(token=qr["token"]).update(
            kedaluwarsa_pada=timezone.now() - timedelta(seconds=1)
        )
        assert desktop.get(f"/auth/qr/{qr['token']}/status/").json() == {"status": "expired"}
        r = _json(_ponsel(budi), f"/auth/qr/{qr['token']}/approve/", {"number": qr["number"]})
        assert r.json()["error_message"] == "QR_EXPIRED"

    def test_disetujui_tapi_tidak_ditukar_dalam_60_detik(self, budi):
        desktop = Client()
        qr = _qr(desktop)
        _json(_ponsel(budi), f"/auth/qr/{qr['token']}/approve/", {"number": qr["number"]})
        PermintaanMasukQr.objects.filter(token=qr["token"]).update(
            diputuskan_pada=timezone.now() - timedelta(seconds=61)
        )
        assert _json(desktop, f"/auth/qr/{qr['token']}/redeem/").json()["error_message"] == "QR_EXPIRED"

    def test_pemilik_passkey_mengonfirmasi_dengan_passkey(self, budi):
        perangkat, _ = _daftar_passkey(_masuk_terverifikasi(budi))
        desktop = Client()
        qr = _qr(desktop)
        ponsel = Client()
        ponsel.force_login(budi)
        assert ponsel.get(f"/auth/qr/{qr['token']}/").json()["passkey_available"] is True
        r = _json(ponsel, f"/auth/qr/{qr['token']}/approve/", {"number": qr["number"]})
        assert r.status_code == 403 and r.json()["error_message"] == "VERIFICATION_REQUIRED"
        opsi = _json(ponsel, f"/auth/qr/{qr['token']}/passkey/").json()["options"]
        assert [c["id"] for c in opsi["allowCredentials"]] == [perangkat.id]
        r = _json(
            ponsel, f"/auth/qr/{qr['token']}/approve/", {"number": qr["number"], "credential": perangkat.masuk(opsi)}
        )
        assert r.json() == {"status": "approved"}

    def test_sesi_lihat_sebagai_member_tidak_bisa_menyetujui(self, budi):
        desktop = Client()
        qr = _qr(desktop)
        ponsel = _ponsel(budi)
        sesi = ponsel.session
        sesi["impersonated_by"] = "admin"
        sesi.save()
        assert _json(ponsel, f"/auth/qr/{qr['token']}/approve/", {"number": qr["number"]}).status_code == 403
        assert desktop.get(f"/auth/qr/{qr['token']}/status/").json() == {"status": "pending"}

    def test_qr_dimatikan_god_mode(self, db):
        _saklar("ENABLE_QR_LOGIN", "0")
        assert _json(Client(), "/auth/qr/").json()["error_message"] == "QR_LOGIN_DISABLED"


@pytest.mark.contract
class TestGodMode:
    def test_lihat_dan_atur_ulang_cara_masuk_member(self, budi, instance, monkeypatch):
        c = _masuk_terverifikasi(budi)
        _daftar_passkey(c)
        TestAutentikator()._daftar(c, monkeypatch, 1_800_000_000)
        god = _god_mode(instance)
        url = f"/api/instances/members/{budi.id}/sign-in-methods/"

        lihat = god.get(url).json()
        assert len(lihat["passkeys"]) == 1 and lihat["authenticator"] and lihat["recovery_codes"]["remaining"] == 10
        assert "secret" not in json.dumps(lihat) and "rahasia" not in json.dumps(lihat)

        bukan_admin = APIClient()
        bukan_admin.force_authenticate(user=budi)
        assert bukan_admin.get(url).status_code == 403

        mail.outbox.clear()
        r = god.post(url, {"methods": ["all"]}, format="json")
        assert r.status_code == 200, r.content
        assert r.json()["passkeys"] == [] and r.json()["authenticator"] is None and r.json()["recovery_codes"] is None
        assert r.json()["sessions_ended"] >= 1 and not Session.objects.filter(user_id=str(budi.id)).exists()
        assert c.get("/api/users/me/").status_code in (401, 403)
        audit = LogEntry.objects.filter(additional_data__kind="sign_in_method").first()
        assert audit.actor == god.admin and audit.object_pk == str(budi.id)
        assert _subjek() == ["An admin reset your Space Paradise Perkasa sign-in methods"]
        assert "all passkeys and the authenticator app" in mail.outbox[0].body

        assert god.post(url, {"methods": ["sandi"]}, format="json").status_code == 400


@pytest.mark.contract
class TestKeamanan:
    def test_csrf_diperiksa(self, budi):
        c = Client(enforce_csrf_checks=True)
        for url in ("/auth/passkey/begin/", "/auth/passkey/finish/", "/auth/code-sign-in/", "/auth/qr/"):
            r = _json(c, url, {"method": "totp"})
            assert r.status_code == 403 and "CSRF" in r.json()["error"], url
        assert not PermintaanMasukQr.objects.exists()
        c.force_login(budi)
        assert (
            _json(c, "/api/users/me/sign-in-methods/verify/", {"method": "password", "password": SANDI}).status_code
            == 403
        )
        token = c.get("/auth/get-csrf-token/").json()["csrf_token"]
        r = _json(
            c,
            "/api/users/me/sign-in-methods/verify/",
            {"method": "password", "password": SANDI},
            HTTP_X_CSRFTOKEN=token,
        )
        assert r.status_code == 200

    def test_next_path_asing_tetap_di_space(self, budi):
        perangkat, _ = _daftar_passkey(_masuk_terverifikasi(budi))
        for asing in ("https://evil.test/curi", "//evil.test", "/\\evil.test", "javascript:alert(1)"):
            _, r = _masuk_passkey(perangkat, next_path=asing)
            assert urlparse(r.json()["redirect"]).netloc == "space.test", asing


@pytest.mark.contract
class TestOidc:
    """Aplikasi SSO: authorize tanpa sesi -> layar masuk -> cara baru -> kembali -> kode."""

    @pytest.fixture
    def aplikasi(self, settings, db):
        from plane.tests.contract.app.test_space_sso import ISSUER, PEM, REDIRECT
        from plane.authentication.oidc.registri import DataAplikasi, daftarkan

        settings.OAUTH2_PROVIDER = {
            **settings.OAUTH2_PROVIDER,
            "OIDC_RSA_PRIVATE_KEY": PEM,
            "OIDC_ISS_ENDPOINT": ISSUER,
        }
        a, _ = daftarkan(
            DataAplikasi(
                slug="inquiry", nama="Inquiry", base_url="https://app.test", redirect_uris=(REDIRECT,), aktif=True
            )
        )
        return a

    def _mulai(self, client, aplikasi):
        from plane.tests.contract.app.test_space_sso import _authorize, _pkce

        r = _authorize(client, aplikasi, _pkce()[1])
        assert r.status_code == 302
        next_path = parse_qs(urlparse(r["Location"]).query)["next_path"][0]
        assert next_path.startswith("/auth/oidc/lanjut/")
        return next_path

    def _selesai(self, client, redirect, next_path):
        from plane.tests.contract.app.test_space_sso import REDIRECT

        # Persis jalur kata sandi: web memuat /?next_path=... lalu membuka /auth/... sebagai halaman penuh.
        assert redirect == f"{ORIGIN}/?next_path={next_path}"
        authorize = client.get(next_path)
        assert authorize.status_code == 302
        kode = client.get(authorize["Location"])
        assert kode.status_code == 302 and kode["Location"].startswith(f"{REDIRECT}?code=")

    def test_passkey(self, aplikasi, budi):
        perangkat, _ = _daftar_passkey(_masuk_terverifikasi(budi))
        c = Client()
        next_path = self._mulai(c, aplikasi)
        _, r = _masuk_passkey(perangkat, next_path=next_path, client=c)
        self._selesai(c, r.json()["redirect"], next_path)

    def test_kode_autentikator(self, aplikasi, budi, monkeypatch):
        totp, _ = TestAutentikator()._daftar(_masuk_terverifikasi(budi), monkeypatch, 1_800_000_000)
        monkeypatch.setattr(autentikator, "_sekarang", lambda: 1_800_000_031)
        c = Client()
        next_path = self._mulai(c, aplikasi)
        r = _json(
            c,
            "/auth/code-sign-in/",
            {"method": "totp", "email": budi.email, "code": totp.at(1_800_000_031), "next_path": next_path},
        )
        self._selesai(c, r.json()["redirect"], next_path)

    def test_qr(self, aplikasi, budi):
        desktop = Client()
        next_path = self._mulai(desktop, aplikasi)
        qr = _qr(desktop)
        _json(_ponsel(budi), f"/auth/qr/{qr['token']}/approve/", {"number": qr["number"]})
        r = _json(desktop, f"/auth/qr/{qr['token']}/redeem/", {"next_path": next_path})
        self._selesai(desktop, r.json()["redirect"], next_path)


@pytest.mark.unit
class TestEmailPemberitahuan:
    def test_bahasa_indonesia(self, budi):
        from plane.bgtasks.metode_masuk_email import susun

        Profile.objects.filter(user=budi).update(language="id")
        budi.refresh_from_db()
        subjek, _, polos = susun(budi, "direset", ["passkey", "totp"])
        assert subjek == "Admin mengatur ulang cara masuk Space Paradise Perkasa Anda"
        assert "semua passkey dan aplikasi autentikator" in polos
        subjek, _, polos = susun(budi, "ditambah", ["passkey"], nama="Windows Hello")
        assert subjek == "Cara masuk baru di akun Space Paradise Perkasa Anda"
        assert 'Passkey "Windows Hello" ditambahkan ke akun Anda' in polos
