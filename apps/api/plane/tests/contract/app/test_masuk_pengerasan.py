# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: pengerasan masuk tanpa kata sandi
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.
"""Temuan tinjauan keamanan masuk tanpa kata sandi, masing-masing dengan buktinya.

Akun nonaktif atau terhapus tidak pernah masuk lagi, persetujuan QR butuh
pembuktian baru dari setiap penyetuju, alamat klien tidak bisa dipalsukan lewat
header, kunci kode salah per (email, alamat), kode pemulihan, next_path, dan
cookie QR.
"""

import json
import threading
from urllib.parse import urlparse

import pytest
from auditlog.models import LogEntry
from django.test import Client, RequestFactory

from plane.authentication.masuk import autentikator, batas, pemulihan
from plane.db.models import Autentikator, KodePemulihan, KunciSandi, PermintaanMasukQr, Profile, Session, User
from plane.settings.redis import redis_instance
from plane.tests.contract.app.test_masuk_tanpa_sandi import (  # noqa: F401  (fixture)
    ORIGIN,
    SANDI,
    TestAutentikator,
    _daftar_passkey,
    _god_mode,
    _json,
    _masuk_passkey,
    _masuk_terverifikasi,
    _ponsel,
    _qr,
    _saklar,
    budi,
    instance,
    sari,
    space,
)
from plane.utils.ip_address import get_client_ip
from plane.utils.path_validator import validate_next_path

T0 = 1_800_000_000


def _anonim(**extra) -> Client:
    return Client(**extra)


def _belum_masuk(client) -> bool:
    return client.get("/api/users/me/").status_code in (401, 403)


def _semua_cara(user, monkeypatch):
    """Passkey, autentikator, dan kode pemulihan, didaftarkan selagi akun aktif."""
    c = _masuk_terverifikasi(user)
    perangkat, hasil = _daftar_passkey(c)
    totp, _ = TestAutentikator()._daftar(c, monkeypatch, T0)
    return perangkat, totp, hasil["new_recovery_codes"]


def _nonaktifkan(keadaan, user, instance):
    if keadaan == "god_mode_nonaktif":
        r = _god_mode(instance).patch(f"/api/instances/members/{user.id}/", {"is_active": False}, format="json")
        assert r.status_code == 200, r.content
    elif keadaan == "god_mode_hapus":
        r = _god_mode(instance).delete(
            f"/api/instances/members/{user.id}/", {"konfirmasi": user.display_name}, format="json"
        )
        assert r.status_code == 200, r.content
    else:
        # Jalur lain yang mematikan akun tanpa mencabut cara masuknya (mis. menonaktifkan diri sendiri).
        User.objects.filter(pk=user.pk).update(is_active=False)


KEADAAN = ["god_mode_nonaktif", "god_mode_hapus", "langsung_nonaktif"]


@pytest.mark.contract
class TestAkunNonaktifTidakMasuk:
    @pytest.mark.parametrize("keadaan", KEADAAN)
    @pytest.mark.parametrize("cara", ["password", "email_code", "passkey", "totp", "recovery", "qr"])
    def test_tidak_masuk_dan_tidak_aktif_lagi(self, cara, keadaan, budi, instance, monkeypatch):
        email_asli = budi.email
        perangkat, totp, kode_pemulihan = _semua_cara(budi, monkeypatch)
        desktop = _anonim()
        qr = None
        if cara == "qr":
            qr = _qr(desktop)
            r = _json(_ponsel(budi), f"/auth/qr/{qr['token']}/approve/", {"number": qr["number"]})
            assert r.json() == {"status": "approved"}

        _nonaktifkan(keadaan, budi, instance)

        if cara == "password":
            r = desktop.post("/auth/sign-in/", {"email": email_asli, "password": SANDI})
            assert r.status_code == 302 and "error_code" in r["Location"]
        elif cara == "email_code":
            _saklar("ENABLE_MAGIC_LINK_LOGIN", "1")
            ri = redis_instance()
            ri.set(
                f"magic_{email_asli}",
                json.dumps({"current_attempt": 0, "email": email_asli, "token": "abcd-efgh-ijkl"}),
            )
            r = desktop.post("/auth/magic-sign-in/", {"email": email_asli, "code": "abcd-efgh-ijkl"})
            assert r.status_code == 302 and "error_code" in r["Location"]
        elif cara == "passkey":
            _, r = _masuk_passkey(perangkat, client=desktop)
            assert r.status_code == 400
        elif cara == "totp":
            monkeypatch.setattr(autentikator, "_sekarang", lambda: T0 + 31)
            r = _json(desktop, "/auth/code-sign-in/", {"method": "totp", "email": email_asli, "code": totp.at(T0 + 31)})
            assert r.status_code == 400
        elif cara == "recovery":
            r = _json(
                desktop, "/auth/code-sign-in/", {"method": "recovery", "email": email_asli, "code": kode_pemulihan[0]}
            )
            assert r.status_code == 400
        else:
            r = _json(desktop, f"/auth/qr/{qr['token']}/redeem/")
            assert r.status_code in (400, 403)

        assert _belum_masuk(desktop)
        assert "_auth_user_id" not in desktop.session
        assert User.objects.get(pk=budi.pk).is_active is False

    @pytest.mark.parametrize("keadaan", ["god_mode_nonaktif", "god_mode_hapus"])
    def test_god_mode_mencabut_semua_cara_masuk(self, keadaan, budi, instance, monkeypatch):
        _semua_cara(budi, monkeypatch)
        assert KunciSandi.objects.filter(user=budi).exists()
        _nonaktifkan(keadaan, budi, instance)
        assert not KunciSandi.objects.filter(user=budi).exists()
        assert not Autentikator.objects.filter(user=budi).exists()
        assert not KodePemulihan.objects.filter(user=budi).exists()

    def test_tendang_dan_nonaktifkan_juga_mencabut(self, budi, instance, monkeypatch):
        _semua_cara(budi, monkeypatch)
        r = _god_mode(instance).delete(f"/api/instances/members/{budi.id}/sessions/?nonaktifkan=1")
        assert r.status_code == 200, r.content
        assert not KunciSandi.objects.filter(user=budi).exists()

    def test_akun_aktif_tetap_bisa_masuk_dengan_kata_sandi(self, budi, instance):
        c = _anonim(HTTP_USER_AGENT="pytest")
        r = c.post("/auth/sign-in/", {"email": budi.email, "password": SANDI})
        assert r.status_code == 302 and "error_code" not in r["Location"]
        assert c.get("/api/users/me/").json()["email"] == budi.email


@pytest.mark.contract
class TestPersetujuanQrButuhPembuktian:
    def test_ponsel_tanpa_passkey_harus_konfirmasi_dulu(self, budi):
        desktop = _anonim()
        qr = _qr(desktop)
        ponsel = Client()
        ponsel.force_login(budi)
        rincian = ponsel.get(f"/auth/qr/{qr['token']}/").json()
        assert rincian["needs_verification"] is True and rincian["passkey_available"] is False
        r = _json(ponsel, f"/auth/qr/{qr['token']}/approve/", {"number": qr["number"]})
        assert r.status_code == 403 and r.json()["error_message"] == "VERIFICATION_REQUIRED"
        assert desktop.get(f"/auth/qr/{qr['token']}/status/").json() == {"status": "pending"}
        assert (
            _json(
                ponsel, "/api/users/me/sign-in-methods/verify/", {"method": "password", "password": SANDI}
            ).status_code
            == 200
        )
        assert ponsel.get(f"/auth/qr/{qr['token']}/").json()["needs_verification"] is False
        r = _json(ponsel, f"/auth/qr/{qr['token']}/approve/", {"number": qr["number"]})
        assert r.json() == {"status": "approved"}

    def test_passkey_dimatikan_tetap_butuh_konfirmasi(self, budi, instance):
        perangkat, _ = _daftar_passkey(_masuk_terverifikasi(budi))
        desktop = _anonim()
        qr = _qr(desktop)
        ponsel = Client()
        ponsel.force_login(budi)
        opsi = _json(ponsel, f"/auth/qr/{qr['token']}/passkey/").json()["options"]
        _saklar("ENABLE_PASSKEY_LOGIN", "0")
        r = _json(ponsel, f"/auth/qr/{qr['token']}/approve/", {"number": qr["number"]})
        assert r.status_code == 403 and r.json()["error_message"] == "VERIFICATION_REQUIRED"
        r = _json(
            ponsel, f"/auth/qr/{qr['token']}/approve/", {"number": qr["number"], "credential": perangkat.masuk(opsi)}
        )
        assert r.status_code == 400 and r.json()["error_message"] == "PASSKEY_LOGIN_DISABLED"
        assert desktop.get(f"/auth/qr/{qr['token']}/status/").json() == {"status": "pending"}

    def test_sesi_hasil_qr_belum_terverifikasi(self, budi, sari):
        desktop = _anonim()
        qr = _qr(desktop)
        _json(_ponsel(budi), f"/auth/qr/{qr['token']}/approve/", {"number": qr["number"]})
        assert _json(desktop, f"/auth/qr/{qr['token']}/redeem/").status_code == 200
        # Komputer hasil QR tidak bisa menambah passkey tanpa konfirmasi ulang...
        r = _json(desktop, "/api/users/me/sign-in-methods/passkeys/options/")
        assert r.status_code == 403 and r.json()["error_message"] == "VERIFICATION_REQUIRED"
        assert desktop.get("/api/users/me/sign-in-methods/").json()["verified_until"] == 0
        # ...dan tidak bisa menyetujui komputer berikutnya (rantai QR putus).
        lain = _anonim()
        qr2 = _qr(lain)
        r = _json(desktop, f"/auth/qr/{qr2['token']}/approve/", {"number": qr2["number"]})
        assert r.status_code == 403 and r.json()["error_message"] == "VERIFICATION_REQUIRED"


@pytest.mark.contract
class TestPersetujuanQrDibatalkan:
    def _disetujui(self, budi):
        desktop = _anonim()
        qr = _qr(desktop)
        assert _json(_ponsel(budi), f"/auth/qr/{qr['token']}/approve/", {"number": qr["number"]}).status_code == 200
        return desktop, qr

    def test_reset_god_mode_membatalkan_persetujuan(self, budi, instance):
        desktop, qr = self._disetujui(budi)
        r = _god_mode(instance).post(
            f"/api/instances/members/{budi.id}/sign-in-methods/", {"methods": ["all"]}, format="json"
        )
        assert r.status_code == 200
        r = _json(desktop, f"/auth/qr/{qr['token']}/redeem/")
        assert r.status_code == 400 and r.json()["error_message"] == "QR_EXPIRED"
        assert _belum_masuk(desktop)

    def test_qr_dimatikan_sesudah_disetujui(self, budi):
        desktop, qr = self._disetujui(budi)
        _saklar("ENABLE_QR_LOGIN", "0")
        r = _json(desktop, f"/auth/qr/{qr['token']}/redeem/")
        assert r.json()["error_message"] == "QR_LOGIN_DISABLED" and _belum_masuk(desktop)
        assert PermintaanMasukQr.objects.get(token=qr["token"]).status == PermintaanMasukQr.Status.DISETUJUI

    def test_qr_dimatikan_menolak_persetujuan(self, budi):
        desktop = _anonim()
        qr = _qr(desktop)
        _saklar("ENABLE_QR_LOGIN", "0")
        r = _json(_ponsel(budi), f"/auth/qr/{qr['token']}/approve/", {"number": qr["number"]})
        assert r.json()["error_message"] == "QR_LOGIN_DISABLED"


@pytest.mark.unit
class TestAlamatKlienUnit:
    def _ip(self, remote, **headers):
        return get_client_ip(RequestFactory().get("/", REMOTE_ADDR=remote, **headers))

    def test_peer_publik_mengabaikan_header(self):
        assert self._ip("93.184.216.34", HTTP_X_FORWARDED_FOR="6.6.6.6", HTTP_X_REAL_IP="7.7.7.7") == "93.184.216.34"

    def test_dari_caddy_memakai_x_real_ip(self):
        assert (
            self._ip("172.18.0.5", HTTP_X_FORWARDED_FOR="6.6.6.6, 203.0.113.9", HTTP_X_REAL_IP="203.0.113.9")
            == "203.0.113.9"
        )

    def test_dari_caddy_tanpa_x_real_ip_memakai_hop_paling_kanan(self):
        assert self._ip("172.18.0.5", HTTP_X_FORWARDED_FOR="6.6.6.6, 203.0.113.9") == "203.0.113.9"

    def test_header_rusak_jatuh_ke_peer(self):
        assert self._ip("172.18.0.5", HTTP_X_FORWARDED_FOR="bukan-ip", HTTP_X_REAL_IP="<script>") == "172.18.0.5"


@pytest.mark.contract
class TestAlamatKlien:
    def test_ponsel_melihat_alamat_dari_caddy(self, budi):
        desktop = Client(
            REMOTE_ADDR="172.18.0.5", HTTP_X_FORWARDED_FOR="6.6.6.6, 203.0.113.9", HTTP_X_REAL_IP="203.0.113.9"
        )
        qr = _qr(desktop)
        assert _ponsel(budi).get(f"/auth/qr/{qr['token']}/").json()["ip"] == "203.0.113.9"
        palsu = Client(REMOTE_ADDR="93.184.216.34", HTTP_X_FORWARDED_FOR="6.6.6.6", HTTP_X_REAL_IP="7.7.7.7")
        qr = _qr(palsu)
        assert _ponsel(budi).get(f"/auth/qr/{qr['token']}/").json()["ip"] == "93.184.216.34"

    @pytest.mark.parametrize("remote", ["93.184.216.34", "172.18.0.5"])
    def test_header_karangan_tidak_melewati_batas_laju(self, remote, db):
        from plane.utils import aturan
        from plane.utils.aturan.area_keamanan import LOGIN_ATTEMPTS_PER_MINUTE

        laju = aturan.get_int(LOGIN_ATTEMPTS_PER_MINUTE)
        jawaban = []
        for i in range(laju + 1):
            c = Client(REMOTE_ADDR=remote, HTTP_X_FORWARDED_FOR=f"10.9.{i}.1", HTTP_X_REAL_IP="203.0.113.9")
            jawaban.append(
                _json(c, "/auth/code-sign-in/", {"method": "totp", "email": f"u{i}@paradise.test", "code": "000000"})
            )
        assert all(r.status_code == 400 for r in jawaban[:laju])
        assert jawaban[-1].status_code == 429


@pytest.mark.unit
class TestBatasAtomik:
    def test_percobaan_serentak_tidak_melewati_batas(self, space):
        hasil = []
        mulai = threading.Barrier(20)

        def coba():
            mulai.wait()
            hasil.append(batas.ambil_giliran("totp", "budi@paradise.test", "203.0.113.9"))

        utas = [threading.Thread(target=coba) for _ in range(20)]
        for u in utas:
            u.start()
        for u in utas:
            u.join()
        assert sum(hasil) == batas.PER_ALAMAT[0][1] == 5

    def test_alamat_terkunci_tidak_mengisi_plafon_email(self, space):
        for _ in range(200):
            batas.ambil_giliran("totp", "budi@paradise.test", "203.0.113.9")
        assert batas.ambil_giliran("totp", "budi@paradise.test", "93.184.216.34") is True


@pytest.mark.contract
class TestKunciKodeSalah:
    def _coba(self, email, kode, ip):
        return _json(Client(REMOTE_ADDR=ip), "/auth/code-sign-in/", {"method": "totp", "email": email, "code": kode})

    def test_kunci_per_alamat_tidak_mengunci_pemilik(self, budi, monkeypatch):
        totp, _ = TestAutentikator()._daftar(_masuk_terverifikasi(budi), monkeypatch, T0)
        for _ in range(5):
            assert self._coba(budi.email, "000000", "93.184.216.34").status_code == 400
        assert self._coba(budi.email, "000000", "93.184.216.34").status_code == 429
        monkeypatch.setattr(autentikator, "_sekarang", lambda: T0 + 31)
        assert self._coba(budi.email, totp.at(T0 + 31), "203.0.113.9").status_code == 200

    def test_plafon_email_untuk_penyerang_berganti_alamat(self, budi):
        plafon = batas.PER_EMAIL[0][1]
        for i in range(plafon):
            assert self._coba(budi.email, "000000", f"198.51.{i // 4}.{i % 4 + 1}").status_code == 400
        assert self._coba(budi.email, "000000", "203.0.113.200").status_code == 429

    def test_reset_god_mode_membuka_kunci(self, budi, instance):
        for _ in range(5):
            self._coba(budi.email, "000000", "93.184.216.34")
        assert self._coba(budi.email, "000000", "93.184.216.34").status_code == 429
        god = _god_mode(instance)
        assert (
            god.post(
                f"/api/instances/members/{budi.id}/sign-in-methods/", {"methods": ["totp"]}, format="json"
            ).status_code
            == 200
        )
        assert self._coba(budi.email, "000000", "93.184.216.34").status_code == 400


@pytest.mark.contract
class TestKodePemulihanKeras:
    def test_kerja_sama_ada_atau_tidak_akunnya(self, budi, monkeypatch):
        _, hasil = _daftar_passkey(_masuk_terverifikasi(budi))
        kode = hasil["new_recovery_codes"]
        asli = pemulihan._HASHER.verify
        hitungan = []

        def hitung(*a, **k):
            hitungan.append(1)
            return asli(*a, **k)

        monkeypatch.setattr(pemulihan._HASHER, "verify", hitung)
        for email, teks in (
            ("tidak-ada@paradise.test", "aaaaa-bbbbb"),
            (budi.email, "aaaaa-bbbbb"),
            (budi.email, kode[0]),
        ):
            hitungan.clear()
            _json(Client(), "/auth/code-sign-in/", {"method": "recovery", "email": email, "code": teks})
            assert len(hitungan) == pemulihan.JUMLAH, email

    def test_tidak_berlaku_kalau_cara_kuatnya_dimatikan(self, budi, instance):
        _, hasil = _daftar_passkey(_masuk_terverifikasi(budi))
        kode = hasil["new_recovery_codes"][0]
        _saklar("ENABLE_PASSKEY_LOGIN", "0")
        r = _json(Client(), "/auth/code-sign-in/", {"method": "recovery", "email": budi.email, "code": kode})
        assert r.json()["error_message"] == "INVALID_SIGN_IN_CODE"
        assert KodePemulihan.objects.filter(user=budi, dipakai_pada__isnull=True).count() == 10
        _saklar("ENABLE_PASSKEY_LOGIN", "1")
        r = _json(Client(), "/auth/code-sign-in/", {"method": "recovery", "email": budi.email, "code": kode})
        assert r.status_code == 200


@pytest.mark.unit
class TestNextPathTersandi:
    @pytest.mark.parametrize(
        "jalur", ["/%2fevil.test", "/%2Fevil.test", "/%252fevil.test", "/%5cevil.test", "/%5Cevil.test", "///evil.test"]
    )
    def test_garis_miring_tersandi_ditolak(self, jalur):
        assert validate_next_path(jalur) == ""

    def test_jalur_biasa_tetap(self):
        assert validate_next_path("/auth/oidc/lanjut/abc_DEF-123/") == "/auth/oidc/lanjut/abc_DEF-123/"
        assert validate_next_path("/paradise/projects/?x=1") == "/paradise/projects/?x=1"


@pytest.mark.contract
class TestNextPathMasuk:
    def test_passkey_dengan_next_path_tersandi(self, budi):
        perangkat, _ = _daftar_passkey(_masuk_terverifikasi(budi))
        _, r = _masuk_passkey(perangkat, next_path="/%2fevil.test")
        assert r.json()["redirect"] == ORIGIN
        assert urlparse(r.json()["redirect"]).netloc == "space.test"

    def test_kode_email_pengguna_tanpa_sandi_kembali_ke_aplikasi(self, db, instance):
        _saklar("ENABLE_MAGIC_LINK_LOGIN", "1")
        u = User.objects.create(email="nina@paradise.test", username="nina", is_password_autoset=True)
        Profile.objects.create(user=u, is_onboarded=True)
        ri = redis_instance()
        ri.set(f"magic_{u.email}", json.dumps({"current_attempt": 0, "email": u.email, "token": "abcd-efgh-ijkl"}))
        jalur = "/auth/oidc/lanjut/abc_DEF-123/"
        isian = {"email": u.email, "code": "abcd-efgh-ijkl", "next_path": jalur}
        r = Client(HTTP_USER_AGENT="pytest").post("/auth/magic-sign-in/", isian)
        assert r.status_code == 302 and r["Location"] == f"{ORIGIN}/?next_path={jalur}"


@pytest.mark.contract
class TestCookieQr:
    def test_selalu_secure_di_produksi(self, settings, db):
        settings.DEBUG = False
        settings.SESSION_COOKIE_SECURE = False
        c = Client()
        r = _json(c, "/auth/qr/")
        assert r.status_code == 201 and c.cookies["masuk-qr"]["secure"]

    def test_tidak_secure_hanya_saat_pengembangan_lokal(self, settings, db):
        settings.DEBUG = True
        c = Client()
        _json(c, "/auth/qr/")
        assert not c.cookies["masuk-qr"]["secure"]


@pytest.mark.contract
class TestSesiTidakTersisa:
    def test_nonaktif_god_mode_mengakhiri_sesi(self, budi, instance):
        c = _masuk_terverifikasi(budi)
        _nonaktifkan("god_mode_nonaktif", budi, instance)
        assert not Session.objects.filter(user_id=str(budi.id)).exists() and _belum_masuk(c)


# ---------------------------------------------------------------- tinjauan ulang (802eeed405)


def _tanpa_sandi(email="nina@paradise.test") -> User:
    """Akun kode email atau OAuth: belum pernah memasang kata sandi."""
    u = User.objects.create(email=email, username=email.split("@")[0], is_password_autoset=True)
    u.set_password("acak-tidak-dikenal-0123456789")
    u.save()
    Profile.objects.create(user=u, is_onboarded=True, language="en")
    return u


def _ponsel_tanpa_sandi(user) -> Client:
    """Ponsel yang baru membuktikan diri dengan kode email (orangnya tidak punya kata sandi)."""
    c = Client(HTTP_USER_AGENT="Mozilla/5.0 (Linux; Android 14) Mobile")
    c.force_login(user)
    _kode_email(user)
    r = _json(c, "/api/users/me/sign-in-methods/verify/", {"method": "email_code", "code": "abcd-efgh-ijkl"})
    assert r.status_code == 200, r.content
    return c


def _kode_email(user):
    _saklar("ENABLE_MAGIC_LINK_LOGIN", "1")
    redis_instance().set(
        f"magic_{user.email}", json.dumps({"current_attempt": 0, "email": user.email, "token": "abcd-efgh-ijkl"})
    )


def _komputer_qr(user) -> Client:
    desktop = _anonim(HTTP_USER_AGENT="pytest")
    qr = _qr(desktop)
    r = _json(_ponsel_tanpa_sandi(user), f"/auth/qr/{qr['token']}/approve/", {"number": qr["number"]})
    assert r.json() == {"status": "approved"}
    assert _json(desktop, f"/auth/qr/{qr['token']}/redeem/").status_code == 200
    return desktop


def _berlaku_sampai(client) -> int:
    return client.get("/api/users/me/sign-in-methods/").json()["verified_until"]


SANDI_BARU = "Sandi-Baru-Yang-Panjang-456!"


@pytest.mark.contract
class TestSandiPertamaTidakMerantaiQr:
    """Sesi hasil QR tidak bisa memasang kata sandi pertama lalu menjadi "baru terverifikasi"."""

    @pytest.mark.parametrize(
        "jalur,isian",
        [("/auth/set-password/", {"password": SANDI_BARU}), ("/auth/change-password/", {"new_password": SANDI_BARU})],
    )
    def test_sesi_qr_ditolak_memasang_sandi_pertama(self, jalur, isian, db, instance):
        nina = _tanpa_sandi()
        desktop = _komputer_qr(nina)
        r = desktop.post(jalur, isian)
        assert r.status_code == 403 and r.json()["error_message"] == "VERIFICATION_REQUIRED"
        nina.refresh_from_db()
        assert nina.is_password_autoset and not nina.check_password(SANDI_BARU)
        # Rantainya putus: tetap tidak bisa menambah passkey atau menyetujui QR lain.
        assert _berlaku_sampai(desktop) == 0
        assert _json(desktop, "/api/users/me/sign-in-methods/passkeys/options/").status_code == 403
        lain = _anonim()
        qr2 = _qr(lain)
        r = _json(desktop, f"/auth/qr/{qr2['token']}/approve/", {"number": qr2["number"]})
        assert r.status_code == 403 and r.json()["error_message"] == "VERIFICATION_REQUIRED"

    def test_sesi_qr_sesudah_konfirmasi_boleh_tanpa_memperpanjang(self, db, instance):
        nina = _tanpa_sandi()
        desktop = _komputer_qr(nina)
        _kode_email(nina)
        r = _json(desktop, "/api/users/me/sign-in-methods/verify/", {"method": "email_code", "code": "abcd-efgh-ijkl"})
        assert r.status_code == 200
        sampai = r.json()["verified_until"]
        r = desktop.post("/auth/set-password/", {"password": SANDI_BARU})
        assert r.status_code == 200, r.content
        # Masih masuk, dan cap verifikasinya cap lama (memasang sandi bukan bukti).
        assert desktop.get("/api/users/me/").status_code == 200
        assert _berlaku_sampai(desktop) == sampai

    def test_pengguna_kode_email_tetap_bisa_memasang_sandi(self, db, instance):
        """Orang baru (masuk dengan kode email) memasang sandi pertama kapan pun, tanpa konfirmasi ulang."""
        nina = _tanpa_sandi()
        _kode_email(nina)
        c = _anonim(HTTP_USER_AGENT="pytest")
        r = c.post("/auth/magic-sign-in/", {"email": nina.email, "code": "abcd-efgh-ijkl"})
        assert r.status_code == 302 and "error_code" not in r["Location"]
        sampai = _berlaku_sampai(c)
        assert sampai > 0
        r = c.post("/auth/set-password/", {"password": SANDI_BARU})
        assert r.status_code == 200, r.content
        nina.refresh_from_db()
        assert not nina.is_password_autoset and nina.check_password(SANDI_BARU)
        assert _berlaku_sampai(c) == sampai

    def test_sesi_lama_tanpa_cap_tidak_menjadi_segar(self, db, instance):
        nina = _tanpa_sandi()
        c = Client(HTTP_USER_AGENT="pytest")
        c.force_login(nina)
        assert c.post("/auth/set-password/", {"password": SANDI_BARU}).status_code == 200
        assert _berlaku_sampai(c) == 0
        assert _json(c, "/api/users/me/sign-in-methods/passkeys/options/").status_code == 403

    def test_ganti_sandi_dengan_sandi_lama_tetap_membuktikan(self, budi):
        c = Client(HTTP_USER_AGENT="pytest")
        c.force_login(budi)
        assert _berlaku_sampai(c) == 0
        r = c.post("/auth/change-password/", {"old_password": SANDI, "new_password": SANDI_BARU})
        assert r.status_code == 200, r.content
        assert _berlaku_sampai(c) > 0


@pytest.mark.unit
class TestJaringanBatas:
    def test_ipv6_per_64_ipv4_per_alamat(self):
        assert batas.jaringan("2a00:1450:4001:81a::1") == batas.jaringan("2a00:1450:4001:81a:ffff::9")
        assert batas.jaringan("2a00:1450:4001:81a::1") != batas.jaringan("2a00:1450:4001:81b::1")
        assert batas.jaringan("203.0.113.9") == "203.0.113.9"
        assert batas.jaringan("203.0.113.9") != batas.jaringan("203.0.113.10")
        assert batas.jaringan("::ffff:203.0.113.9") == "203.0.113.9"
        assert batas.jaringan("") == ""


@pytest.mark.contract
class TestKunciIpv6DanBukaKunci:
    def _coba(self, email, kode, ip):
        return _json(Client(REMOTE_ADDR=ip), "/auth/code-sign-in/", {"method": "totp", "email": email, "code": kode})

    def test_satu_64_dihitung_satu_alamat(self, budi, monkeypatch):
        TestAutentikator()._daftar(_masuk_terverifikasi(budi), monkeypatch, T0)
        for i in range(5):
            assert self._coba(budi.email, "000000", f"2a00:1450:4001:81a::{i + 1}").status_code == 400
        assert self._coba(budi.email, "000000", "2a00:1450:4001:81a::99").status_code == 429
        assert self._coba(budi.email, "000000", "2a00:1450:4001:81b::1").status_code == 400

    def test_god_mode_buka_kunci_tanpa_menghapus_atau_mengakhiri_sesi(self, budi, instance, monkeypatch):
        c = _masuk_terverifikasi(budi)
        perangkat, _ = _daftar_passkey(c)
        totp, _ = TestAutentikator()._daftar(c, monkeypatch, T0)
        plafon = batas.PER_EMAIL[0][1]
        for i in range(plafon):
            self._coba(budi.email, "000000", f"198.51.{i // 4}.{i % 4 + 1}")
        monkeypatch.setattr(autentikator, "_sekarang", lambda: T0 + 31)
        assert self._coba(budi.email, totp.at(T0 + 31), "203.0.113.200").status_code == 429

        god = _god_mode(instance)
        r = god.post(f"/api/instances/members/{budi.id}/sign-in-methods/unlock/", {}, format="json")
        assert r.status_code == 200 and r.json()["unlocked"] is True
        assert self._coba(budi.email, totp.at(T0 + 31), "203.0.113.200").status_code == 200
        # Cara masuk dan sesi tetap; tercatat di audit.
        assert KunciSandi.objects.filter(user=budi).exists() and Autentikator.objects.filter(user=budi).exists()
        assert c.get("/api/users/me/").status_code == 200
        assert Session.objects.filter(user_id=str(budi.id)).exists()
        assert LogEntry.objects.filter(
            additional_data__kind="sign_in_method", object_repr=f"Sign-in lockout cleared: {budi.email}"
        ).exists()

    def test_buka_kunci_member_tidak_ada(self, db, instance):
        import uuid

        god = _god_mode(instance)
        r = god.post(f"/api/instances/members/{uuid.uuid4()}/sign-in-methods/unlock/", {}, format="json")
        assert r.status_code == 404


@pytest.mark.contract
class TestNonaktifkanDiriSendiri:
    def test_mencabut_cara_masuk(self, budi, monkeypatch):
        _semua_cara(budi, monkeypatch)
        c = _masuk_terverifikasi(budi)
        r = c.delete("/api/users/me/")
        assert r.status_code == 204, r.content
        assert not KunciSandi.objects.filter(user=budi).exists()
        assert not Autentikator.objects.filter(user=budi).exists()
        assert not KodePemulihan.objects.filter(user=budi).exists()
        assert User.objects.get(pk=budi.pk).is_active is False


@pytest.mark.contract
class TestSimpanDataMasukTidakMenghidupkan:
    def test_salinan_basi_tidak_mengembalikan_is_active(self, budi):
        from plane.authentication.masuk.sesi import _AdapterTanpaSandi

        salinan = User.objects.get(pk=budi.pk)
        assert salinan.is_active
        # Dinonaktifkan di antara pembacaan dan penyimpanan oleh adapter.
        User.objects.filter(pk=budi.pk).update(is_active=False)
        permintaan = RequestFactory().get("/", REMOTE_ADDR="203.0.113.9", HTTP_USER_AGENT="pytest")
        _AdapterTanpaSandi(permintaan, "passkey", salinan).save_user_data(salinan)
        segar = User.objects.get(pk=budi.pk)
        assert segar.is_active is False
        assert segar.last_login_medium == "passkey" and segar.last_login_ip == "203.0.113.9"


# ---------------------------------------------------------------- verifikasi 2af7fb5dc4: email dan kredensial lain

EMAIL_PENYERANG = "penyerang@evil.test"


def _kode_ganti_email(user, email) -> str:
    from django.core.cache import cache

    return json.loads(cache.get(f"magic_email_update_{user.id}_{email}"))["token"]


@pytest.mark.contract
class TestGantiEmailButuhPembuktian:
    """Sesi hasil QR tidak bisa memindah email ke kotak surat penyerang lalu masuk dengan kode email."""

    def test_rantai_qr_ke_email_putus(self, db, instance):
        nina = _tanpa_sandi()
        desktop = _komputer_qr(nina)
        r = _json(desktop, "/api/users/me/email/generate-code/", {"email": EMAIL_PENYERANG})
        assert r.status_code == 403 and r.json()["error_message"] == "VERIFICATION_REQUIRED"
        r = desktop.patch(
            "/api/users/me/email/",
            json.dumps({"email": EMAIL_PENYERANG, "code": "123456"}),
            content_type="application/json",
        )
        assert r.status_code == 403 and r.json()["error_message"] == "VERIFICATION_REQUIRED"
        nina.refresh_from_db()
        assert nina.email == "nina@paradise.test"

    def test_kode_dari_sesi_segar_tidak_dipakai_sesi_basi(self, budi, monkeypatch):
        """Kode yang diminta sesi segar tetap butuh sesi segar saat ditukar."""
        c = _masuk_terverifikasi(budi)
        assert _json(c, "/api/users/me/email/generate-code/", {"email": EMAIL_PENYERANG}).status_code == 200
        kode = _kode_ganti_email(budi, EMAIL_PENYERANG)
        basi = Client(HTTP_USER_AGENT="pytest")
        basi.force_login(budi)
        r = basi.patch(
            "/api/users/me/email/",
            json.dumps({"email": EMAIL_PENYERANG, "code": kode}),
            content_type="application/json",
        )
        assert r.status_code == 403
        assert User.objects.get(pk=budi.pk).email == budi.email

    def test_sesi_segar_tetap_bisa_ganti_email(self, budi):
        c = _masuk_terverifikasi(budi)
        assert _json(c, "/api/users/me/email/generate-code/", {"email": "budi.baru@paradise.test"}).status_code == 200
        kode = _kode_ganti_email(budi, "budi.baru@paradise.test")
        r = c.patch(
            "/api/users/me/email/",
            json.dumps({"email": "budi.baru@paradise.test", "code": kode}),
            content_type="application/json",
        )
        assert r.status_code == 200, r.content
        assert User.objects.get(pk=budi.pk).email == "budi.baru@paradise.test"

    def test_sesi_qr_sesudah_konfirmasi_boleh(self, db, instance):
        nina = _tanpa_sandi()
        desktop = _komputer_qr(nina)
        _kode_email(nina)
        r = _json(desktop, "/api/users/me/sign-in-methods/verify/", {"method": "email_code", "code": "abcd-efgh-ijkl"})
        assert r.status_code == 200
        assert (
            _json(desktop, "/api/users/me/email/generate-code/", {"email": "nina.baru@paradise.test"}).status_code
            == 200
        )


@pytest.mark.contract
class TestNonaktifDanTokenButuhPembuktian:
    def test_nonaktifkan_diri_dari_sesi_basi_ditolak(self, budi):
        c = Client(HTTP_USER_AGENT="pytest")
        c.force_login(budi)
        r = c.delete("/api/users/me/")
        assert r.status_code == 403 and r.json()["error_message"] == "VERIFICATION_REQUIRED"
        assert User.objects.get(pk=budi.pk).is_active is True

    def test_nonaktifkan_diri_atomik(self, budi, monkeypatch):
        from plane.app.views.user import base as tampilan_user

        c = _masuk_terverifikasi(budi)

        def gagal(user):
            raise RuntimeError("putus di tengah")

        monkeypatch.setattr(tampilan_user, "cabut_cara_masuk", gagal)
        try:
            assert c.delete("/api/users/me/").status_code >= 500
        except RuntimeError:
            pass
        assert User.objects.get(pk=budi.pk).is_active is True
        assert Session.objects.filter(user_id=str(budi.id)).exists()

    def test_token_api_dari_sesi_qr_ditolak(self, db, instance):
        from plane.db.models import APIToken

        nina = _tanpa_sandi()
        desktop = _komputer_qr(nina)
        r = _json(desktop, "/api/users/api-tokens/", {"label": "pintu belakang"})
        assert r.status_code == 403 and r.json()["error_message"] == "VERIFICATION_REQUIRED"
        assert not APIToken.objects.filter(user=nina).exists()

    def test_token_api_dari_sesi_segar_boleh(self, budi):
        r = _json(_masuk_terverifikasi(budi), "/api/users/api-tokens/", {"label": "skrip"})
        assert r.status_code == 201, r.content

    def test_token_tidak_bisa_disembunyikan_lewat_is_service(self, budi):
        from plane.db.models import APIToken

        c = _masuk_terverifikasi(budi)
        pk = _json(c, "/api/users/api-tokens/", {"label": "skrip"}).json()["id"]
        c.patch(f"/api/users/api-tokens/{pk}/", json.dumps({"is_service": True}), content_type="application/json")
        assert APIToken.objects.get(pk=pk).is_service is False


@pytest.mark.contract
class TestSimpanDataMasukMengisiNamaTampilan:
    def test_display_name_kosong_terisi(self, budi):
        from plane.authentication.masuk.sesi import _AdapterTanpaSandi

        User.objects.filter(pk=budi.pk).update(display_name="")
        salinan = User.objects.get(pk=budi.pk)
        permintaan = RequestFactory().get("/", REMOTE_ADDR="203.0.113.9", HTTP_USER_AGENT="pytest")
        _AdapterTanpaSandi(permintaan, "passkey", salinan).save_user_data(salinan)
        assert User.objects.get(pk=budi.pk).display_name == "budi"
