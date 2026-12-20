# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: wizard sambutan (onboarding)
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Kemajuan wizard sambutan di `profile.onboarding_step["wizard_step"]`.

- Profil baru mulai dari "profile"; profil lama tanpa kunci tidak dipaksa.
- PATCH `users/me/profile/` menggabungkan onboarding_step, jadi klien lama yang
  mengirim objek tanpa `wizard_step` tidak menghapus kemajuan wizard.
- Nilai di luar daftar langkah ditolak.
"""

from importlib import import_module
from uuid import uuid4

import pytest
from django.apps import apps as django_apps
from rest_framework.test import APIClient

from plane.db.models import Profile, User
from plane.db.models.user import WIZARD_STEPS


def _user():
    unik = uuid4().hex[:8]
    return User.objects.create(email=f"wiz-{unik}@plane.so", username=f"wiz_{unik}", first_name="Wiz")


def _klien(user):
    client = APIClient()
    client.force_authenticate(user=user)
    return client


@pytest.mark.contract
@pytest.mark.django_db
class TestWizardSambutan:
    def test_profil_baru_mulai_dari_langkah_profil(self):
        profil = Profile.objects.create(user=_user())
        assert profil.onboarding_step["wizard_step"] == "profile"
        assert WIZARD_STEPS[0] == "profile" and WIZARD_STEPS[-1] == "done"

    def test_simpan_langkah(self):
        user = _user()
        Profile.objects.create(user=user)
        res = _klien(user).patch(
            "/api/users/me/profile/", {"onboarding_step": {"wizard_step": "appearance"}}, format="json"
        )
        assert res.status_code == 200, res.data
        langkah = Profile.objects.get(user=user).onboarding_step
        assert langkah["wizard_step"] == "appearance"
        # kunci lama tetap ada
        assert langkah["profile_complete"] is False

    def test_klien_lama_tidak_menghapus_kemajuan(self):
        user = _user()
        Profile.objects.create(user=user, onboarding_step={"profile_complete": False, "wizard_step": "tour"})
        badan = {
            "onboarding_step": {
                "profile_complete": True,
                "workspace_join": True,
                "workspace_create": True,
                "workspace_invite": True,
            }
        }
        res = _klien(user).patch("/api/users/me/profile/", badan, format="json")
        assert res.status_code == 200, res.data
        langkah = Profile.objects.get(user=user).onboarding_step
        assert langkah["wizard_step"] == "tour"
        assert langkah["profile_complete"] is True

    def test_langkah_tidak_dikenal_ditolak(self):
        user = _user()
        Profile.objects.create(user=user)
        klien = _klien(user)
        res = klien.patch("/api/users/me/profile/", {"onboarding_step": {"wizard_step": "hack"}}, format="json")
        assert res.status_code == 400
        res = klien.patch("/api/users/me/profile/", {"onboarding_step": "x"}, format="json")
        assert res.status_code == 400
        assert Profile.objects.get(user=user).onboarding_step["wizard_step"] == "profile"

    def test_akun_lama_tanpa_kunci_tidak_dipaksa(self):
        user = _user()
        Profile.objects.create(user=user, onboarding_step={"profile_complete": True}, is_onboarded=True)
        res = _klien(user).get("/api/users/me/profile/")
        assert res.status_code == 200
        assert "wizard_step" not in res.data["onboarding_step"]

    def test_migrasi_hanya_menandai_yang_belum_onboarded(self):
        belum = Profile.objects.create(user=_user(), onboarding_step={"profile_complete": False})
        sudah = Profile.objects.create(user=_user(), onboarding_step={"profile_complete": True}, is_onboarded=True)
        lanjut = Profile.objects.create(user=_user(), onboarding_step={"wizard_step": "tour"})
        migrasi = import_module("plane.db.migrations.0202_wizard_sambutan")
        migrasi.tandai_belum_onboarded(django_apps, None)
        belum.refresh_from_db()
        sudah.refresh_from_db()
        lanjut.refresh_from_db()
        assert belum.onboarding_step == {"profile_complete": False, "wizard_step": "profile"}
        assert "wizard_step" not in sudah.onboarding_step
        assert lanjut.onboarding_step["wizard_step"] == "tour"
