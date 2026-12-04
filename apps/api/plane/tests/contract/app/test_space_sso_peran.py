# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: katalog peran per aplikasi SSO (2.19.0)
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.
"""Katalog peran per aplikasi, impor CSV, dan aplikasi PM Asset.

Yang dijaga: validasi kunci, klaim `role` = kunci aplikasi sendiri, kunci yang
hilang dari katalog gagal tertutup, migrasi 0193 tidak mengubah satu klaim pun
untuk aplikasi lama, God Mode menolak menghapus peran yang masih dipakai,
token dicabut saat peran efektif berubah, impor CSV (pratinjau lalu terapkan),
dan migrasi 0194 mendaftarkan PM Asset dengan benar.
"""

import importlib

import pytest
from auditlog.models import LogEntry
from django.apps import apps as django_apps
from django.contrib.auth.hashers import identify_hasher
from django.core.exceptions import ValidationError
from django.test import Client
from oauth2_provider.models import AccessToken

from plane.authentication.oidc import registri
from plane.authentication.oidc.akses import peran_efektif
from plane.authentication.oidc.peran import baca_katalog, ringkas_perubahan
from plane.authentication.oidc.registri import DataAplikasi, daftarkan
from plane.db.models import AksesAplikasi, AplikasiInternal
from plane.tests.contract.app.test_space_sso import (  # noqa: F401  (fixture pytest)
    KEMBALI,
    REDIRECT,
    _api,
    _authorize,
    _klaim_id_token,
    _masuk_dan_tukar,
    _pkce,
    _user,
    admin,
    aplikasi,
    budi,
    oidc_hidup,
)

M0193 = importlib.import_module("plane.db.migrations.0193_aplikasi_daftar_peran")
M0194 = importlib.import_module("plane.db.migrations.0194_aplikasi_pm_asset")

KATALOG_PM = (("superadmin", "Superadmin"), ("admin", "Admin"), ("pic", "PIC"), ("user", "User"))


@pytest.fixture
def pm(db):
    a, rahasia = daftarkan(
        DataAplikasi(
            slug="pm-asset",
            nama="PM Asset",
            base_url="https://app.test",
            redirect_uris=(REDIRECT,),
            post_logout_redirect_uris=(KEMBALI,),
            aktif=True,
            daftar_peran=KATALOG_PM,
            peran_bawaan="user",
        )
    )
    a.rahasia = rahasia
    return a


def _klaim(a, user):
    return _klaim_id_token(_masuk_dan_tukar(a, user)["id_token"])["role"]


class TestKatalog:
    def test_kunci_sah(self):
        assert baca_katalog([{"key": "pic", "label": " PIC "}, {"key": "user_2", "label": "User"}]) == [
            {"key": "pic", "label": "PIC"},
            {"key": "user_2", "label": "User"},
        ]
        assert baca_katalog([{"key": "a" * 32, "label": "x"}])[0]["key"] == "a" * 32

    @pytest.mark.parametrize(
        "nilai",
        [
            None,
            [],
            "admin",
            [{"key": "none", "label": "Nobody"}],
            [{"key": "Admin", "label": "Admin"}],
            [{"key": "1st", "label": "x"}],
            [{"key": "a b", "label": "x"}],
            [{"key": "a" * 33, "label": "x"}],
            [{"key": "pic", "label": ""}],
            [{"key": "pic", "label": "x" * 61}],
            [{"key": "pic", "label": "PIC"}, {"key": "pic", "label": "Again"}],
            [{"key": f"r{i}", "label": "x"} for i in range(21)],
        ],
    )
    def test_kunci_ditolak(self, nilai):
        with pytest.raises(ValidationError):
            baca_katalog(nilai)

    def test_ringkasan_audit(self):
        lama = [{"key": "admin", "label": "Admin"}, {"key": "member", "label": "Member"}]
        baru = [{"key": "member", "label": "Staff"}, {"key": "admin", "label": "Admin"}, {"key": "pic", "label": "PIC"}]
        assert (
            ringkas_perubahan(lama, baru)
            == "added pic; relabelled member (Member -> Staff); reordered to member, admin, pic"
        )
        assert ringkas_perubahan(lama, lama[:1]) == "deleted member"


@pytest.mark.django_db
class TestPeranEfektif:
    def test_kunci_aplikasi_sendiri(self, pm, budi):
        sari = _user("sari@paradise.test", "Sari")
        assert peran_efektif(budi, pm.application) == "user"
        AksesAplikasi.objects.create(user=budi, aplikasi=pm, peran="pic")
        AksesAplikasi.objects.create(user=sari, aplikasi=pm, peran="superadmin")
        assert peran_efektif(budi, pm.application) == "pic"
        assert _klaim(pm, budi) == "pic"
        assert _klaim(pm, sari) == "superadmin"
        assert _klaim(pm, _user("baru@paradise.test")) == "user"

    def test_kunci_hilang_gagal_tertutup(self, pm, budi):
        """Kunci di luar katalog (hanya bisa lewat DB langsung) tidak pernah diterbitkan."""
        AksesAplikasi.objects.create(user=budi, aplikasi=pm, peran="ghost")
        assert peran_efektif(budi, pm.application) is None
        # Tidak jatuh ke bawaan "user" walau bawaannya sah.
        AplikasiInternal.objects.filter(pk=pm.pk).update(peran_bawaan="ghost")
        AksesAplikasi.objects.filter(user=budi).delete()
        assert peran_efektif(budi, pm.application) is None
        c = Client()
        c.force_login(budi)
        r = _authorize(c, pm, _pkce()[1])
        assert "code=" not in r.get("Location", "")


@pytest.mark.django_db
class TestMigrasi:
    def test_0193_klaim_aplikasi_lama_tidak_berubah(self, aplikasi, budi):
        """Data seperti produksi 2.18.x: admin/member/none + bawaan member/none."""
        sari, eko, dewi = (_user(f"{n}@paradise.test") for n in ("sari", "eko", "dewi"))
        tera = daftarkan(DataAplikasi(slug="tera", nama="Tera", base_url="https://t.test", aktif=True))[0]
        AksesAplikasi.objects.create(user=budi, aplikasi=aplikasi, peran="admin")
        AksesAplikasi.objects.create(user=sari, aplikasi=aplikasi, peran="none")
        AksesAplikasi.objects.create(user=eko, aplikasi=aplikasi, peran="member")
        AksesAplikasi.objects.create(user=budi, aplikasi=tera, peran="admin")
        AplikasiInternal.objects.filter(pk=tera.pk).update(peran_bawaan="none")
        orang = (budi, sari, eko, dewi)

        def aturan_lama(u, a):
            """peran_efektif 2.18.x: pengecualian atau bawaan, none -> None."""
            a = AplikasiInternal.objects.get(pk=a.pk)
            peran = AksesAplikasi.objects.filter(user=u, aplikasi=a).values_list("peran", flat=True).first()
            peran = peran or a.peran_bawaan
            return None if peran == "none" else peran

        sebelum = {(a.slug, u.email): aturan_lama(u, a) for a in (aplikasi, tera) for u in orang}
        assert sebelum[("inquiry", "budi@paradise.test")] == "admin"
        assert sebelum[("tera", "dewi@paradise.test")] is None

        # Keadaan tepat sebelum 0193: kolomnya belum berisi apa-apa yang berarti.
        AplikasiInternal.objects.update(daftar_peran=[])
        M0193._isi(django_apps, None)

        sesudah = {
            (a.slug, u.email): peran_efektif(u, a.application) for a in AplikasiInternal.objects.all() for u in orang
        }
        assert sesudah == sebelum
        assert {tuple(a.kunci_peran) for a in AplikasiInternal.objects.all()} == {("admin", "member")}
        assert _klaim(aplikasi, budi) == "admin"
        assert _klaim(aplikasi, eko) == "member"
        assert _klaim(aplikasi, dewi) == "member"

    def test_0194_pm_asset(self, budi):
        M0194._daftarkan(django_apps, None)
        M0194._daftarkan(django_apps, None)  # idempoten
        pm = AplikasiInternal.objects.select_related("application").get(slug="pm-asset")
        assert (pm.nama, pm.aktif, pm.peran_bawaan) == ("PM Asset", False, "user")
        assert pm.daftar_peran == [{"key": k, "label": label} for k, label in KATALOG_PM]
        assert pm.base_url == "https://pm.paradiseperkasa.com"
        app = pm.application
        assert app.redirect_uris == "https://pm.paradiseperkasa.com/api/auth/callback"
        assert app.post_logout_redirect_uris == "https://pm.paradiseperkasa.com/"
        assert (app.client_type, app.authorization_grant_type, app.algorithm) == (
            "confidential",
            "authorization-code",
            "RS256",
        )
        assert app.skip_authorization and app.hash_client_secret
        identify_hasher(app.client_secret)  # tersimpan ter-hash, polosnya tidak pernah ada
        assert peran_efektif(budi, app) is None  # mati

        # Jalur operator: aktifkan, ambil rahasia baru, lalu klaim memakai kunci PM Asset.
        AplikasiInternal.objects.filter(pk=pm.pk).update(aktif=True)
        app.redirect_uris = REDIRECT
        app.save()
        pm.rahasia = registri.ganti_rahasia(pm)
        assert _klaim(pm, budi) == "user"
        AksesAplikasi.objects.create(user=budi, aplikasi=pm, peran="pic")
        assert _klaim(pm, budi) == "pic"

        # Mundur tidak menghapus aplikasi yang sudah dipakai.
        M0194._hapus(django_apps, None)
        assert AplikasiInternal.objects.filter(slug="pm-asset").exists()
        AksesAplikasi.objects.all().delete()
        AplikasiInternal.objects.filter(pk=pm.pk).update(aktif=False)
        M0194._hapus(django_apps, None)
        assert not AplikasiInternal.objects.filter(slug="pm-asset").exists()


@pytest.mark.django_db
class TestGodModePeran:
    def _url(self, a):
        return f"/api/instances/apps/{a.id}/roles/"

    def test_hanya_instance_admin(self, admin, budi, aplikasi):
        c = _api(budi)
        assert c.put(self._url(aplikasi), {"roles": []}, format="json").status_code == 403
        url = f"/api/instances/apps/{aplikasi.id}/access/import/"
        assert c.post(url, {"csv": "a@b.c,admin"}, format="json").status_code == 403

    def test_kelola_katalog_dan_audit(self, admin, budi, aplikasi):
        c = _api(admin)
        awal = LogEntry.objects.count()
        katalog = [
            {"key": "superadmin", "label": "Superadmin"},
            {"key": "admin", "label": "Administrator"},
            {"key": "member", "label": "Member"},
            {"key": "guest", "label": "Guest"},
        ]
        r = c.put(self._url(aplikasi), {"roles": katalog}, format="json")
        assert r.status_code == 200, r.content
        assert r.json()["roles"] == katalog
        # Urutkan ulang dan hapus guest (tidak dipakai).
        r = c.put(self._url(aplikasi), {"roles": [katalog[2], katalog[0], katalog[1]]}, format="json")
        assert [p["key"] for p in r.json()["roles"]] == ["member", "superadmin", "admin"]
        # Kunci tidak sah ditolak, katalog tidak berubah.
        for salah in ([{"key": "none", "label": "x"}], [{"key": "Bad", "label": "x"}], []):
            assert c.put(self._url(aplikasi), {"roles": salah}, format="json").status_code == 400
        assert AplikasiInternal.objects.get(pk=aplikasi.pk).kunci_peran == ["member", "superadmin", "admin"]
        # Katalog tidak bisa diubah lewat PATCH aplikasi.
        r = c.patch(f"/api/instances/apps/{aplikasi.id}/", {"roles": katalog}, format="json")
        assert r.status_code == 400

        assert LogEntry.objects.count() == awal + 2
        entri = list(LogEntry.objects.filter(additional_data__kind="internal_app").order_by("timestamp"))
        assert entri[0].changes["roles"][1] == katalog
        assert (
            entri[0].changes_text
            == "Changed the roles of inquiry: added superadmin, guest; relabelled admin (Admin -> Administrator)"
        )
        assert "deleted guest" in entri[1].changes_text and "reordered" in entri[1].changes_text
        assert all(e.actor_id == admin.id for e in entri)

    def test_hapus_peran_terpakai_ditolak(self, admin, budi, aplikasi):
        c = _api(admin)
        sari = _user("sari@paradise.test")
        c.put(self._url(aplikasi), {"roles": [*aplikasi.daftar_peran, {"key": "pic", "label": "PIC"}]}, format="json")
        akses = f"/api/instances/apps/{aplikasi.id}/access/"
        for u in (budi, sari):
            assert c.post(akses, {"user_id": str(u.id), "role": "PIC"}, format="json").status_code == 201
        assert c.get(f"/api/instances/apps/{aplikasi.id}/").json()["role_counts"] == {"pic": 2}

        r = c.put(self._url(aplikasi), {"roles": aplikasi.daftar_peran}, format="json")
        assert r.status_code == 400
        assert (
            r.json()["error"]
            == '"PIC" cannot be deleted: 2 people have it as an override. Move them to another role first.'
        )
        # "Ganti nama" kunci = hapus + tambah, jadi ikut ditolak.
        ganti = [*aplikasi.daftar_peran, {"key": "pic2", "label": "PIC"}]
        assert c.put(self._url(aplikasi), {"roles": ganti}, format="json").status_code == 400
        # Peran bawaan juga tidak bisa dihapus.
        r = c.put(
            self._url(aplikasi),
            {"roles": [{"key": "admin", "label": "Admin"}, {"key": "pic", "label": "PIC"}]},
            format="json",
        )
        assert r.status_code == 400 and "default role" in r.json()["error"]
        assert AplikasiInternal.objects.get(pk=aplikasi.pk).kunci_peran == ["admin", "member", "pic"]

        # Kunci yang tidak ada di aplikasi ini ditolak saat ditulis.
        r = c.post(akses, {"user_id": str(budi.id), "role": "superadmin"}, format="json")
        assert r.status_code == 400 and "admin, member, pic" in r.json()["error"]
        r = c.patch(f"/api/instances/apps/{aplikasi.id}/", {"default_role": "superadmin"}, format="json")
        assert r.status_code == 400
        r = c.patch(f"/api/instances/apps/{aplikasi.id}/", {"default_role": "pic"}, format="json")
        assert r.status_code == 200 and r.json()["default_role"] == "pic"
        # Bawaan pindah ke pic: member kini bisa dihapus.
        r = c.put(
            self._url(aplikasi),
            {"roles": [{"key": "admin", "label": "Admin"}, {"key": "pic", "label": "PIC"}]},
            format="json",
        )
        assert r.status_code == 200
        akses_rows = c.get(akses).json()
        assert [d["role"] for d in akses_rows] == ["pic", "pic"]

    def test_token_dicabut_saat_peran_berubah(self, admin, budi, pm):
        c = _api(admin)
        sari = _user("sari@paradise.test")
        akses = f"/api/instances/apps/{pm.id}/access/"
        _masuk_dan_tukar(pm, budi)
        _masuk_dan_tukar(pm, sari)
        # Override sama dengan bawaan: peran efektif tetap, token tetap.
        assert c.post(akses, {"user_id": str(budi.id), "role": "user"}, format="json").status_code == 201
        assert AccessToken.objects.filter(user=budi).exists()
        # Berganti peran: token dicabut, masuk lagi membawa peran baru.
        assert c.post(akses, {"user_id": str(budi.id), "role": "pic"}, format="json").status_code == 200
        assert not AccessToken.objects.filter(user=budi).exists()
        assert _klaim(pm, budi) == "pic"
        # Bawaan berganti: orang tanpa pengecualian kehilangan token, yang punya tidak.
        assert c.patch(f"/api/instances/apps/{pm.id}/", {"default_role": "admin"}, format="json").status_code == 200
        assert not AccessToken.objects.filter(user=sari).exists()
        assert AccessToken.objects.filter(user=budi).exists()
        assert _klaim(pm, sari) == "admin"
        # Reset ke bawaan (pic -> admin): dicabut juga.
        row = AksesAplikasi.objects.get(user=budi, aplikasi=pm)
        assert c.delete(f"{akses}{row.id}/").status_code == 204
        assert not AccessToken.objects.filter(user=budi).exists()


@pytest.mark.django_db
class TestImporCSV:
    def _url(self, a):
        return f"/api/instances/apps/{a.id}/access/import/"

    def test_pratinjau_lalu_terapkan(self, admin, budi, pm):
        c = _api(admin)
        sari = _user("sari@paradise.test")
        eko = _user("eko@paradise.test")
        _user("mati@paradise.test", is_active=False)
        AksesAplikasi.objects.create(user=eko, aplikasi=pm, peran="admin")
        _masuk_dan_tukar(pm, budi)
        csv = (
            "﻿Email;Role\n"
            " BUDI@paradise.test ; PIC \n"
            "sari@paradise.test;superadmin\n"
            "eko@paradise.test;admin\n"
            "dewi@paradise.test;user\n"
            "mati@paradise.test;user\n"
            "sari@paradise.test;admin\n"
            "\n"
            "budi@paradise.test;pic;\n"
            "eko@paradise.test;boss\n"
            "broken line\n"
        )
        awal = LogEntry.objects.count()
        r = c.post(self._url(pm), {"csv": csv}, format="json")
        assert r.status_code == 200, r.content
        d = r.json()
        assert d["applied"] is False
        assert (d["set"], d["unchanged"]) == (2, 0)
        assert sorted((x["email"], x["from"], x["to"]) for x in d["changes"]) == [
            ("budi@paradise.test", None, "pic"),
            ("sari@paradise.test", None, "admin"),
        ]
        assert d["unknown_emails"] == ["dewi@paradise.test", "mati@paradise.test"]
        assert d["unknown_roles"] == [{"line": 10, "email": "eko@paradise.test", "role": "boss"}]
        assert d["duplicates"] == ["sari@paradise.test", "budi@paradise.test", "eko@paradise.test"]
        assert d["invalid_lines"] == [11]
        # Pratinjau tidak menulis apa pun.
        assert LogEntry.objects.count() == awal
        assert not AksesAplikasi.objects.filter(user__in=[budi, sari]).exists()

        r = c.post(self._url(pm), {"csv": csv, "apply": True}, format="json")
        assert r.status_code == 200 and r.json()["applied"] is True and r.json()["set"] == 2
        assert dict(AksesAplikasi.objects.filter(aplikasi=pm).values_list("user__email", "peran")) == {
            "budi@paradise.test": "pic",
            "sari@paradise.test": "admin",
            "eko@paradise.test": "admin",
        }
        assert not AccessToken.objects.filter(user=budi).exists()
        entri = list(LogEntry.objects.order_by("timestamp")[awal:])
        assert [e.additional_data["kind"] for e in entri] == ["app_access", "app_access", "internal_app"]
        assert all(e.changes_text.endswith("(CSV import)") for e in entri[:2])
        assert entri[2].changes["role_import"] == [None, {"set": 2, "unchanged": 0}]

        # Menjalankan ulang tidak mengubah apa pun.
        d = c.post(self._url(pm), {"csv": csv, "apply": True}, format="json").json()
        assert (d["set"], d["unchanged"]) == (0, 2)
        assert LogEntry.objects.count() == awal + 3

    def test_koma_tanpa_kepala_dan_none(self, admin, budi, pm):
        c = _api(admin)
        AksesAplikasi.objects.create(user=budi, aplikasi=pm, peran="pic")
        sari = _user("sari@paradise.test")
        d = c.post(
            self._url(pm), {"csv": "budi@paradise.test,NONE\nsari@paradise.test,user\n", "apply": True}, format="json"
        ).json()
        # sari sudah "user" lewat peran bawaan: tidak ada pengecualian yang ditulis.
        assert (d["set"], d["unchanged"]) == (1, 1)
        assert d["changes"][0]["from_label"] == "PIC" and d["changes"][0]["to_label"] == "No access"
        assert AksesAplikasi.objects.get(user=budi).peran == "none"
        assert not AksesAplikasi.objects.filter(user=sari).exists()

    def test_berkas_salah(self, admin, pm):
        c = _api(admin)
        assert c.post(self._url(pm), {"csv": ""}, format="json").status_code == 400
        assert c.post(self._url(pm), {}, format="json").status_code == 400
        assert c.post(self._url(pm), {"csv": "x" * 1_000_001}, format="json").status_code == 400
