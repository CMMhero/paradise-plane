# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: bawaan member baru di God Mode
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

# Third Party imports
from rest_framework import status
from rest_framework.response import Response

# Module imports
from plane.license.audit_godmode import catat_godmode
from plane.license.api.views.base import BaseAPIView
from plane.db.models import Session
from plane.utils import password_bawaan
from plane.utils.cache import invalidate_cache
from plane.utils.bawaan_member import (
    BAGIAN_MASSAL,
    PABRIK,
    baca_bawaan,
    periksa_perubahan,
    simpan_bawaan,
    terapkan_ke_semua,
)


class InstanceMemberDefaultsEndpoint(BaseAPIView):
    """Baca/ubah setelan yang diterima akun baru (KEP-44). Hanya Super Admin.

    `PATCH` parsial per bagian (`profile`, `email`, `keanggotaan`); semua dicek
    sebelum ditulis. Balasan selalu memuat `pabrik` supaya UI bisa mengembalikan.
    """

    def _balas(self, bawaan, kode=status.HTTP_200_OK):
        return Response({**bawaan, "pabrik": PABRIK}, status=kode)

    def get(self, request):
        return self._balas(baca_bawaan())

    def patch(self, request):
        bawaan, galat = periksa_perubahan(request.data)
        if galat:
            return Response({"error": galat}, status=status.HTTP_400_BAD_REQUEST)
        simpan_bawaan(bawaan)
        catat_godmode(
            request,
            kind="member_defaults",
            label="Member defaults",
            changes={"sections": ["", ", ".join(sorted(k for k in request.data if k in bawaan))]},
            detail="New-member defaults updated",
        )
        return self._balas(bawaan)


class InstanceMemberDefaultsApplyEndpoint(BaseAPIView):
    """Samakan member LAMA dengan bawaan sekarang. Hanya Super Admin.

    `POST {"sections": ["navigasi", "work_items", "tampilan"]}`. Sengaja tombol terpisah dari
    Simpan: menimpa pilihan puluhan orang harus disengaja, bukan efek samping.
    Profil dan email tidak bisa diterapkan massal (pilihan pribadi).
    """

    def post(self, request):
        bagian = request.data.get("sections") if isinstance(request.data, dict) else None
        if not isinstance(bagian, list) or not bagian or set(bagian) - BAGIAN_MASSAL:
            return Response(
                {"error": "Sections must be a non-empty list of 'navigasi', 'work_items', and/or 'tampilan'."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        hasil = terapkan_ke_semua(set(bagian))
        catat_godmode(
            request,
            kind="member_defaults_apply",
            label="Member defaults: applied to all members",
            changes={"sections": ["", ", ".join(sorted(bagian))]},
            detail="Defaults applied to existing members",
        )
        return Response({"updated": hasil}, status=status.HTTP_200_OK)


class InstanceProjectDefaultsEndpoint(BaseAPIView):
    """Baca/ubah bawaan project baru (`plane/utils/bawaan_project.py`). Hanya Super Admin."""

    def _balas(self, bawaan):
        from plane.utils.bawaan_project import PABRIK as PABRIK_PROJECT

        return Response({**bawaan, "pabrik": PABRIK_PROJECT}, status=status.HTTP_200_OK)

    def get(self, request):
        from plane.utils.bawaan_project import baca_bawaan as baca_bawaan_project

        return self._balas(baca_bawaan_project())

    # /api/instances/ disimpan di cache 2 jam dan memuat bawaan ini untuk apps/web.
    @invalidate_cache(path="/api/instances/", user=False)
    def patch(self, request):
        from plane.utils import bawaan_project

        bawaan, galat = bawaan_project.periksa_perubahan(request.data)
        if galat:
            return Response({"error": galat}, status=status.HTTP_400_BAD_REQUEST)
        bawaan_project.simpan_bawaan(bawaan)
        catat_godmode(
            request,
            kind="project_defaults",
            label="Project defaults",
            changes={"sections": ["", ", ".join(sorted(k for k in request.data if k in bawaan))]},
            detail="New-project defaults updated",
        )
        return self._balas(bawaan)


class InstanceDefaultPasswordEndpoint(BaseAPIView):
    """Password bawaan akun baru dan akun yang belum pernah menggantinya. Hanya Super Admin.

    `GET` membalas teks bawaan dan berapa akun aktif yang masih memakainya.
    `PATCH {"password": "..."}` mengganti bawaan DAN password semua akun yang masih
    memakai bawaan lama, lalu mengakhiri sesi mereka (aturan yang sama dengan reset
    password dari editor member). Akun yang sudah memilih password sendiri tidak tersentuh.
    """

    def get(self, request):
        return Response(password_bawaan.hitung(), status=status.HTTP_200_OK)

    def patch(self, request):
        baru = request.data.get("password") if isinstance(request.data, dict) else None
        if not isinstance(baru, str) or len(baru) < password_bawaan.PANJANG_MIN:
            return Response(
                {"error": f"Password must be at least {password_bawaan.PANJANG_MIN} characters."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        lama, _ = password_bawaan.baca()
        if baru == lama:
            return Response({**password_bawaan.hitung(), "updated": 0}, status=status.HTTP_200_OK)

        jumlah, ids = password_bawaan.ganti(baru)
        # Sesi lama harus ikut mati, kalau tidak password baru tidak berarti apa-apa.
        # Session.user_id adalah CharField (jebakan D2), cocokkan sebagai string.
        sesi = Session.objects.filter(user_id__in=ids).delete()[0] if ids else 0
        catat_godmode(
            request,
            kind="default_password",
            label="Default password",
            changes={"accounts_updated": ["", str(jumlah)]},
            detail=f"Default password changed; {jumlah} account(s) still on it were updated, {sesi} session(s) ended",
        )
        return Response(
            {**password_bawaan.hitung(), "updated": jumlah, "sessions_ended": sesi},
            status=status.HTTP_200_OK,
        )
