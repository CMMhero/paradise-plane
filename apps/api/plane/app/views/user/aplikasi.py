# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: aplikasi internal milik orang yang sedang masuk
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""GET /api/users/me/apps/: aplikasi internal yang boleh dibuka orang ini, dengan perannya.

Untuk Screen di lobby Plaza (tab aplikasi internal) dan penjelajah NAS-nya.
Hanya aplikasi aktif dengan peran efektif selain "none" yang keluar; aturannya
sama persis dengan yang dipakai saat token SSO lahir (`peran_dari`), jadi yang
tampil di sini = yang benar-benar bisa dimasuki. Tanpa rahasia, tanpa URI
redirect, tanpa data orang lain.
"""

from django.urls import reverse
from rest_framework import status
from rest_framework.response import Response

from plane.app.views.base import BaseAPIView
from plane.authentication.oidc.akses import peran_dari
from plane.authentication.oidc.peran import label_peran
from plane.db.models import AksesAplikasi, AplikasiInternal


def aplikasi_milik(user) -> list[dict]:
    """Aplikasi aktif yang boleh dimasuki `user`, urut nama. Kosong untuk akun nonaktif."""
    if not getattr(user, "is_active", False):
        return []
    pengecualian = dict(AksesAplikasi.objects.filter(user=user).values_list("aplikasi_id", "peran"))
    hasil = []
    for a in AplikasiInternal.objects.filter(aktif=True).order_by("nama"):
        peran = peran_dari(a, pengecualian.get(a.id))
        if peran is None:
            continue
        hasil.append(
            {
                "slug": a.slug,
                "name": a.nama,
                "description": a.deskripsi,
                "base_url": a.base_url,
                "logo_url": reverse("oauth2_provider:logo", kwargs={"slug": a.slug}),
                "role": peran,
                "role_label": label_peran(a, peran),
            }
        )
    return hasil


class AplikasiSayaEndpoint(BaseAPIView):
    def get(self, request):
        return Response(aplikasi_milik(request.user), status=status.HTTP_200_OK)
