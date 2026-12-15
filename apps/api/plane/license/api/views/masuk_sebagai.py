# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: Super Admin melihat aplikasi sebagai member
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

""""Sign in as": Super Admin membuka aplikasi seolah-olah dirinya member lain.

Alurnya dua langkah karena God Mode dan aplikasi memakai cookie sesi berbeda
(`admin-session-id` vs `session-id`):

1. God Mode memanggil `POST members/<id>/impersonate/` (endpoint ini). Server
   menyimpan token sekali pakai di cache selama 60 detik dan membalas URL
   `/auth/impersonate/?token=...`.
2. Browser membuka URL itu (`plane/authentication/views/app/masuk_sebagai.py`),
   yang menukar token menjadi sesi aplikasi atas nama member itu.

Sesi hasil tukar hanya-baca (`plane/middleware/masuk_sebagai.py`): melihat tampilan
member tidak boleh berarti bertindak atas namanya (menyetujui, mengomentari).
"""

# Python imports
import secrets

# Django imports
from django.core.cache import cache

# Third Party imports
from rest_framework import status
from rest_framework.response import Response

# Module imports
from plane.db.models import User, adalah_akun_terhapus
from plane.license.api.views.base import BaseAPIView
from plane.license.audit_godmode import catat_godmode
from plane.utils.host import base_host

KUNCI_TOKEN = "masuk-sebagai:{token}"
UMUR_TOKEN_DETIK = 60


def tukar_token(token: str) -> dict | None:
    """Ambil isi token SEKALI. Token tak dikenal, kedaluwarsa, atau sudah dipakai = None."""
    if not token:
        return None
    kunci = KUNCI_TOKEN.format(token=token)
    isi = cache.get(kunci)
    # `delete` mengembalikan jumlah kunci yang terhapus: dua permintaan serentak
    # dengan token sama, hanya satu yang lolos.
    if not isi or not cache.delete(kunci):
        return None
    return isi


class InstanceMemberImpersonateEndpoint(BaseAPIView):
    """Buat tautan sekali pakai untuk melihat aplikasi sebagai member. Hanya Super Admin."""

    def post(self, request, pk):
        target = User.objects.filter(pk=pk, is_bot=False).first()
        if not target or adalah_akun_terhapus(target.email):
            return Response({"error": "Account not found."}, status=status.HTTP_404_NOT_FOUND)
        if not target.is_active:
            return Response({"error": "This account is inactive."}, status=status.HTTP_400_BAD_REQUEST)
        if target.pk == request.user.pk:
            return Response({"error": "That is already your own account."}, status=status.HTTP_400_BAD_REQUEST)

        token = secrets.token_urlsafe(32)
        cache.set(
            KUNCI_TOKEN.format(token=token),
            {"target": str(target.pk), "admin": str(request.user.pk)},
            UMUR_TOKEN_DETIK,
        )
        catat_godmode(
            request,
            kind="account_impersonation",
            label=f"View as: {target.email}",
            object_pk=str(target.pk),
            detail="Super Admin opened the app as this member (read-only)",
        )
        return Response(
            {"url": f"{base_host(request, is_app=True)}/auth/impersonate/?token={token}"},
            status=status.HTTP_200_OK,
        )
