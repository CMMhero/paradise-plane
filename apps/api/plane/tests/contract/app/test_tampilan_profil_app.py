# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: preferensi tampilan per akun (KEP-64)
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""`Profile.theme` adalah JSON bebas, jadi `ProfileEndpoint.patch` menyaring kunci
tampilan: nilai yang tak dikenal dibuang (terbaca sebagai pabrik), nilai sah dan
kunci tema lain (palet custom) tetap tersimpan. Juga migrasi 0199 yang membuat
menu grup Workspace kembali tampil sebelum `is_pinned` berarti sembunyi.
"""

from importlib import import_module

import pytest
from django.apps import apps as django_apps
from rest_framework import status

from plane.db.models import Profile, Workspace, WorkspaceUserPreference

URL = "/api/users/me/profile/"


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
    def test_rona_bool_atau_pecahan_ditolak(self, session_client, create_user, profil):
        for rona in (True, 12.5, "120", -1):
            session_client.patch(URL, {"theme": {"theme": "light", "rona": rona}}, format="json")
            assert "rona" not in Profile.objects.get(user=create_user).theme, rona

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
