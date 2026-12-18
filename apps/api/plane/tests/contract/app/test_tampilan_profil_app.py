# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: preferensi tampilan per akun (KEP-64)
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""`Profile.theme` adalah JSON bebas, jadi `ProfileEndpoint.patch` menyaring kunci
tampilan: nilai yang tak dikenal dibuang (terbaca sebagai pabrik), nilai sah dan
kunci tema lain (palet custom) tetap tersimpan. Juga migrasi 0199 yang membuat
menu grup Workspace kembali tampil sebelum `is_pinned` berarti sembunyi.
"""

import json
from importlib import import_module
from pathlib import Path

import pytest
from django.apps import apps as django_apps
from django.urls import reverse
from rest_framework import status

from plane.db.models import Profile, Workspace, WorkspaceUserPreference
from plane.license.models import InstanceConfiguration
from plane.utils.bawaan_member import (
    KUNCI,
    NAV_PRIBADI,
    NAV_WORKSPACE,
    baca_bawaan,
    bersihkan_tema,
    gaya_sah,
    periksa_profil,
)

URL = "/api/users/me/profile/"
# Dipakai juga oleh apps/web/tests/tampilan.test.ts: satu aturan untuk hue di web dan API.
KASUS_RONA = json.loads((Path(__file__).parents[2] / "data" / "rona_kasus.json").read_text())


@pytest.fixture
def profil(create_user):
    return Profile.objects.get_or_create(user=create_user)[0]


@pytest.mark.contract
class TestTampilanProfil:
    @pytest.mark.django_db
    def test_nilai_sah_tersimpan(self, session_client, create_user, profil):
        tema = {
            "theme": "dark",
            "skema": "kustom",
            "rona": 15,
            "kepadatan": "rapat",
            "ukuran_teks": "xl",
            "sudut": "bulat",
            "pola": "titik",
            "halaman_awal": "your_work",
        }
        res = session_client.patch(URL, {"theme": tema}, format="json")
        assert res.status_code == status.HTTP_200_OK
        assert Profile.objects.get(user=create_user).theme == tema

    @pytest.mark.django_db
    def test_nilai_tak_dikenal_dibuang_jadi_pabrik(self, session_client, create_user, profil):
        res = session_client.patch(
            URL,
            {
                "theme": {
                    "theme": "custom",
                    "primary": "#123456",
                    "skema": "ungu",
                    "rona": 400,
                    "kepadatan": "rapat",
                    "ukuran_teks": 3,
                    "sudut": None,
                    "pola": "garis",
                    "halaman_awal": "wiki",
                    "volume_suara": True,
                }
            },
            format="json",
        )
        assert res.status_code == status.HTTP_200_OK
        assert Profile.objects.get(user=create_user).theme == {
            "theme": "custom",
            "primary": "#123456",
            "kepadatan": "rapat",
        }

    @pytest.mark.django_db
    @pytest.mark.parametrize("rona", KASUS_RONA["tak_sah"])
    def test_rona_tak_sah_dibuang(self, session_client, create_user, profil, rona):
        session_client.patch(URL, {"theme": {"theme": "light", "rona": rona}}, format="json")
        assert "rona" not in Profile.objects.get(user=create_user).theme

    @pytest.mark.django_db
    @pytest.mark.parametrize("rona", KASUS_RONA["sah"])
    def test_rona_sah_tersimpan_sebagai_bilangan_bulat(self, session_client, create_user, profil, rona):
        session_client.patch(URL, {"theme": {"theme": "light", "rona": rona}}, format="json")
        tersimpan = Profile.objects.get(user=create_user).theme["rona"]
        assert tersimpan == rona
        assert type(tersimpan) is int

    @pytest.mark.parametrize("rona", KASUS_RONA["sah"])
    def test_bawaan_god_mode_menerima_rona_sah(self, rona):
        baru, galat = periksa_profil({"rona": rona})
        assert galat is None
        assert baru == {"rona": int(rona)}
        assert type(baru["rona"]) is int
        assert bersihkan_tema({"rona": rona}) == {"rona": int(rona)}

    @pytest.mark.parametrize("rona", [float("inf"), float("-inf"), float("nan"), 10**400])
    def test_rona_tak_terhingga_atau_raksasa_ditolak_tanpa_galat(self, rona):
        # Tidak bisa dikirim lewat klien uji (JSON menolaknya), jadi diuji langsung.
        assert gaya_sah("rona", rona) is False

    @pytest.mark.parametrize("rona", KASUS_RONA["tak_sah"])
    def test_bawaan_god_mode_menolak_rona_tak_sah(self, rona):
        assert periksa_profil({"rona": rona})[1] == "Invalid rona."
        assert bersihkan_tema({"rona": rona}) == {}

    @pytest.mark.django_db
    def test_patch_tanpa_theme_tidak_menyentuh_theme(self, session_client, create_user, profil):
        Profile.objects.filter(user=create_user).update(theme={"theme": "dark", "skema": "hutan"})
        res = session_client.patch(URL, {"job_title": "Sales"}, format="json")
        assert res.status_code == status.HTTP_200_OK
        assert Profile.objects.get(user=create_user).theme == {"theme": "dark", "skema": "hutan"}


@pytest.mark.contract
class TestMigrasiMenuWorkspace:
    @pytest.mark.django_db
    def test_menu_workspace_disematkan_lagi_menu_pribadi_tidak(self, create_user):
        ws = Workspace.objects.create(name="Uji Tampilan", slug="uji-tampilan", owner=create_user)
        for key in ("wiki", "analytics", "stickies", "departments"):
            WorkspaceUserPreference.objects.create(workspace=ws, user=create_user, key=key, is_pinned=False)

        migrasi = import_module("plane.db.migrations.0199_tampilkan_menu_workspace")
        migrasi.tampilkan_semua(django_apps, None)
        migrasi.tampilkan_semua(django_apps, None)

        semat = dict(
            WorkspaceUserPreference.objects.filter(workspace=ws, user=create_user).values_list("key", "is_pinned")
        )
        assert semat == {"wiki": True, "analytics": True, "stickies": False, "departments": False}


def _simpan_bawaan_navigasi(semat: dict) -> None:
    InstanceConfiguration.objects.update_or_create(
        key=KUNCI,
        defaults={"value": json.dumps({"navigasi": {"pinned": semat}}), "category": "PARADISE"},
    )


@pytest.mark.contract
class TestMigrasiBawaanGodMode:
    """Bawaan God Mode yang menyimpan false untuk menu Workspace sebelum rilis ini
    tidak boleh menyembunyikan menu itu dari member baru."""

    @pytest.mark.django_db
    def test_false_lama_di_bawaan_menu_workspace_dikembalikan(self):
        _simpan_bawaan_navigasi({"chat": False, "wiki": False, "stickies": False, "drafts": True})
        migrasi = import_module("plane.db.migrations.0199_tampilkan_menu_workspace")
        migrasi.pulihkan_bawaan_god_mode(django_apps, None)
        migrasi.pulihkan_bawaan_god_mode(django_apps, None)

        semat = baca_bawaan()["navigasi"]["pinned"]
        assert all(semat[k] is True for k in NAV_WORKSPACE)
        # Menu pribadi memang sudah menghormati is_pinned sebelum rilis ini: tidak disentuh.
        assert semat["stickies"] is False
        assert all(semat[k] is True for k in NAV_PRIBADI if k != "stickies")

    @pytest.mark.django_db
    @pytest.mark.parametrize(
        "mentah", [None, "", "bukan json", "[]", '{"navigasi": []}', '{"navigasi": {"pinned": 3}}']
    )
    def test_bawaan_kosong_atau_rusak_dibiarkan(self, mentah):
        if mentah is not None:
            InstanceConfiguration.objects.create(key=KUNCI, value=mentah, category="PARADISE")
        migrasi = import_module("plane.db.migrations.0199_tampilkan_menu_workspace")
        migrasi.pulihkan_bawaan_god_mode(django_apps, None)
        assert InstanceConfiguration.objects.filter(key=KUNCI).values_list("value", flat=True).first() == mentah

    @pytest.mark.django_db
    def test_member_baru_tetap_melihat_menu_workspace_dan_false_sesudah_rilis_menyembunyikan(
        self, session_client, workspace
    ):
        _simpan_bawaan_navigasi({"chat": False, "wiki": False})
        import_module("plane.db.migrations.0199_tampilkan_menu_workspace").pulihkan_bawaan_god_mode(django_apps, None)
        url = reverse("workspace-user-preference", kwargs={"slug": workspace.slug})

        baru = session_client.get(url).data
        assert all(baru[k]["is_pinned"] is True for k in NAV_WORKSPACE)

        # Sesudah rilis, false di God Mode disengaja dan berlaku untuk baris baru.
        WorkspaceUserPreference.objects.filter(workspace=workspace).delete()
        _simpan_bawaan_navigasi({"chat": False})
        sengaja = session_client.get(url).data
        assert sengaja["chat"]["is_pinned"] is False
        assert sengaja["wiki"]["is_pinned"] is True
