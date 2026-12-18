# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: pengaturan pribadi member dari God Mode
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Super Admin mengatur bahasa, awal pekan, dan saklar notifikasi milik member.

Yang dijaga: hanya Super Admin yang boleh, kolom di luar daftar putih tidak
tersentuh, dan masukan tak sah ditolak SEBELUM satu kolom pun ditulis.
"""

from uuid import uuid4

import pytest
from django.test import RequestFactory
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIRequestFactory, force_authenticate

from plane.db.models import Profile, User, UserNotificationPreference
from plane.license.api.views.member import InstanceMemberPreferenceEndpoint
from plane.license.models import Instance, InstanceAdmin

URL = "/api/instances/members/{}/preferences/"


def _buat_user(prefix):
    unik = uuid4().hex[:8]
    return User.objects.create(email=f"{prefix}-{unik}@plane.so", username=f"{prefix}_{unik}")


@pytest.fixture
def super_admin(db):
    instance = Instance.objects.create(
        instance_name="uji",
        instance_id=f"uji-pref-{uuid4().hex[:8]}",
        current_version="uji",
        last_checked_at=timezone.now(),
    )
    user = _buat_user("super")
    InstanceAdmin.objects.create(instance=instance, user=user, role=20)
    return user


@pytest.fixture
def staf(db):
    return _buat_user("staf")


def _get(aktor, pk):
    request = RequestFactory().get(URL.format(pk))
    if aktor is not None:
        force_authenticate(request, user=aktor)
    return InstanceMemberPreferenceEndpoint.as_view()(request, pk=pk)


def _patch(aktor, pk, badan):
    request = APIRequestFactory().patch(URL.format(pk), badan, format="json")
    if aktor is not None:
        force_authenticate(request, user=aktor)
    return InstanceMemberPreferenceEndpoint.as_view()(request, pk=pk)


@pytest.mark.contract
class TestMemberPreferensiGodMode:
    @pytest.mark.django_db
    def test_super_admin_membaca_bawaan(self, super_admin, staf):
        response = _get(super_admin, staf.id)
        assert response.status_code == status.HTTP_200_OK, getattr(response, "data", None)
        assert response.data["profile"]["language"] == "id"
        assert response.data["notifications"]["approval"] is True
        # Bawaan staf: ringkasan harian hidup, pengingat per tugas mati (KEP-43).
        assert response.data["notifications"]["daily_digest"] is True
        assert response.data["notifications"]["deadline_reminder"] is False
        assert response.data["notifications"]["ikut_bawaan_jabatan"] is True

    @pytest.mark.django_db
    def test_anggota_biasa_TIDAK_bisa_membaca_maupun_menulis(self, super_admin, staf):
        lain = _buat_user("lain")
        assert _get(lain, staf.id).status_code == status.HTTP_403_FORBIDDEN
        assert _patch(lain, staf.id, {"profile": {"language": "id"}}).status_code == status.HTTP_403_FORBIDDEN
        assert not Profile.objects.filter(user=staf).exists(), (
            "ditolak = tidak ada yang ditulis, termasuk baris Profile"
        )

    @pytest.mark.django_db
    def test_tanpa_login_ditolak(self, super_admin, staf):
        assert _patch(None, staf.id, {"profile": {"language": "id"}}).status_code in (
            status.HTTP_401_UNAUTHORIZED,
            status.HTTP_403_FORBIDDEN,
        )

    @pytest.mark.django_db
    def test_ubah_profil_dan_notifikasi_sekaligus(self, super_admin, staf):
        response = _patch(
            super_admin,
            staf.id,
            {
                "profile": {"language": "id", "start_of_the_week": 1},
                "notifications": {"daily_digest": True, "comment": True},
            },
        )
        assert response.status_code == status.HTTP_200_OK, getattr(response, "data", None)
        profil = Profile.objects.get(user=staf)
        assert (profil.language, profil.start_of_the_week) == ("id", 1)
        notif = UserNotificationPreference.objects.get(user=staf, workspace=None, project=None)
        assert notif.daily_digest is True and notif.comment is True
        # yang tidak dikirim tidak disentuh
        assert notif.approval is True and notif.mention is False

    @pytest.mark.django_db
    def test_ubah_zona_waktu_dan_tema(self, super_admin, staf):
        response = _patch(super_admin, staf.id, {"profile": {"timezone": "Asia/Makassar", "theme": "dark"}})
        assert response.status_code == status.HTTP_200_OK, getattr(response, "data", None)
        assert response.data["profile"]["timezone"] == "Asia/Makassar"
        assert response.data["profile"]["theme"] == "dark"
        staf.refresh_from_db()
        assert staf.user_timezone == "Asia/Makassar"
        assert Profile.objects.get(user=staf).theme["theme"] == "dark"

    @pytest.mark.django_db
    def test_ganti_tema_tidak_menghapus_palet_custom(self, super_admin, staf):
        palet = {"theme": "custom", "primary": "#ff0000", "background": "#000000", "darkPalette": True}
        Profile.objects.create(user=staf, theme=palet)
        response = _patch(super_admin, staf.id, {"profile": {"theme": "light"}})
        assert response.status_code == status.HTTP_200_OK
        assert Profile.objects.get(user=staf).theme == {**palet, "theme": "light"}

    @pytest.mark.django_db
    def test_preferensi_tampilan_kosong_dibaca_sebagai_pabrik(self, super_admin, staf):
        """KEP-64: profil lama tanpa kunci tampilan = pabrik, sama dengan apps/web."""
        Profile.objects.create(user=staf, theme={"theme": "dark"})
        profil = _get(super_admin, staf.id).data["profile"]
        assert (profil["skema"], profil["font"], profil["gerak"]) == ("bara", "jakarta", "halus")

    @pytest.mark.django_db
    def test_ubah_tampilan_digabung_ke_theme_tanpa_menghapus_palet(self, super_admin, staf):
        palet = {"theme": "custom", "primary": "#ff0000", "background": "#000000", "darkPalette": True}
        Profile.objects.create(user=staf, theme=palet)
        response = _patch(super_admin, staf.id, {"profile": {"skema": "hutan", "font": "geist"}})
        assert response.status_code == status.HTTP_200_OK, getattr(response, "data", None)
        assert Profile.objects.get(user=staf).theme == {**palet, "skema": "hutan", "font": "geist"}
        assert response.data["profile"]["skema"] == "hutan"
        assert response.data["profile"]["gerak"] == "halus"

    @pytest.mark.django_db
    def test_volume_suara_dibaca_pabrik_lalu_bisa_diubah(self, super_admin, staf):
        """Volume & bisu suara pemberitahuan tinggal di theme, sama seperti KEP-64."""
        Profile.objects.create(user=staf, theme={"theme": "dark"})
        profil = _get(super_admin, staf.id).data["profile"]
        assert (profil["volume_suara"], profil["suara_bisu"]) == (80, False)

        response = _patch(super_admin, staf.id, {"profile": {"volume_suara": 35, "suara_bisu": True}})
        assert response.status_code == status.HTTP_200_OK, getattr(response, "data", None)
        assert Profile.objects.get(user=staf).theme == {"theme": "dark", "volume_suara": 35, "suara_bisu": True}

    @pytest.mark.django_db
    @pytest.mark.parametrize(
        "badan",
        [
            {"volume_suara": 101},
            {"volume_suara": -1},
            {"volume_suara": True},
            {"volume_suara": "50"},
            {"suara_bisu": 1},
        ],
    )
    def test_volume_suara_tak_sah_ditolak(self, super_admin, staf, badan):
        Profile.objects.create(user=staf, theme={"theme": "light"})
        response = _patch(super_admin, staf.id, {"profile": badan})
        assert response.status_code == status.HTTP_400_BAD_REQUEST
        assert Profile.objects.get(user=staf).theme == {"theme": "light"}

    @pytest.mark.django_db
    def test_kunci_tampilan_lama_glow_tombol_diabaikan(self, super_admin, staf):
        """glow & tombol dicabut: sisa kunci itu di theme lama tidak ikut dibaca."""
        Profile.objects.create(user=staf, theme={"theme": "dark", "glow": "mati", "tombol": "datar"})
        profil = _get(super_admin, staf.id).data["profile"]
        assert "glow" not in profil and "tombol" not in profil
        assert profil["gerak"] == "halus"

    @pytest.mark.django_db
    @pytest.mark.parametrize(
        "badan", [{"gerak": "mati"}, {"skema": 1}, {"gerak": ["kurangi"]}, {"skema": "BARA"}, {"font": ""}]
    )
    def test_nilai_tampilan_tak_sah_ditolak(self, super_admin, staf, badan):
        Profile.objects.create(user=staf, theme={"theme": "light"})
        response = _patch(super_admin, staf.id, {"profile": badan})
        assert response.status_code == status.HTTP_400_BAD_REQUEST
        assert Profile.objects.get(user=staf).theme == {"theme": "light"}

    @pytest.mark.django_db
    def test_tema_kosong_dibaca_sebagai_system(self, super_admin, staf):
        assert _get(super_admin, staf.id).data["profile"]["theme"] == "system"

    @pytest.mark.django_db
    def test_kolom_di_luar_daftar_putih_diabaikan(self, super_admin, staf):
        response = _patch(
            super_admin, staf.id, {"profile": {"is_onboarded": True, "billing_address_country": "X", "language": "id"}}
        )
        assert response.status_code == status.HTTP_200_OK
        profil = Profile.objects.get(user=staf)
        assert profil.language == "id"
        assert profil.is_onboarded is False and profil.billing_address_country == "INDIA"

    @pytest.mark.django_db
    def test_saklar_yang_dicabut_tidak_lagi_diatur_dari_god_mode(self, super_admin, staf):
        """Tiga kolom Profile upstream yang tak pernah dibaca apps/web edisi ini
        dicabut dari God Mode (30 Okt 2026): tidak ditulis, tidak dikembalikan."""
        response = _patch(
            super_admin,
            staf.id,
            {
                "profile": {
                    "notification_view_mode": "compact",
                    "is_app_rail_docked": False,
                    "is_smooth_cursor_enabled": True,
                }
            },
        )
        assert response.status_code == status.HTTP_200_OK
        profil = Profile.objects.get(user=staf)
        assert profil.notification_view_mode == "full"
        assert profil.is_app_rail_docked is True and profil.is_smooth_cursor_enabled is False
        assert set(response.data["profile"]) == {
            "language",
            "timezone",
            "theme",
            "start_of_the_week",
            # KEP-64: preferensi tampilan.
            "skema",
            "rona",
            "font",
            "gerak",
            "kepadatan",
            "ukuran_teks",
            "sudut",
            "pola",
            "halaman_awal",
            # Suara pemberitahuan.
            "volume_suara",
            "suara_bisu",
        }

    @pytest.mark.django_db
    @pytest.mark.parametrize(
        "badan",
        [
            {"profile": {"language": "klingon"}},
            {"profile": {"start_of_the_week": 9}},
            {"profile": {"start_of_the_week": True}},
            {"profile": {"timezone": "Mars/Olympus"}},
            {"profile": {"theme": "custom"}},
            {"profile": {"theme": "neon"}},
            {"notifications": {"comment": "ya"}},
            {"profile": "bukan-objek"},
        ],
    )
    def test_masukan_tak_sah_ditolak_dan_tidak_menulis_apa_pun(self, super_admin, staf, badan):
        # bagian sah ikut dikirim: kalau validasi bocor, `daily_digest` ikut tersimpan
        response = _patch(super_admin, staf.id, {"notifications": {"daily_digest": True}, **badan})
        assert response.status_code == status.HTTP_400_BAD_REQUEST
        notif = UserNotificationPreference.objects.filter(user=staf, workspace=None, project=None).first()
        assert notif is None or notif.daily_digest is False

    @pytest.mark.django_db
    def test_akun_tak_ada_404(self, super_admin):
        assert _get(super_admin, uuid4()).status_code == status.HTTP_404_NOT_FOUND
