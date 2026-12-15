# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: sesi "lihat sebagai member" hanya-baca
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Tolak semua perubahan dari sesi pinjaman Super Admin.

Sesi hasil "Sign in as" (God Mode > Members) hanya untuk melihat. Tanpa ini,
satu klik salah menyetujui, mengomentari, atau menghapus atas nama member, dan
jejaknya tercatat sebagai perbuatan orang itu.
"""

from django.http import JsonResponse

_AMAN = {"GET", "HEAD", "OPTIONS"}
_BOLEH = {"/auth/impersonate/exit/"}


class ImpersonationReadOnlyMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        if request.method not in _AMAN and request.path not in _BOLEH:
            sesi = getattr(request, "session", None)
            if sesi is not None and sesi.get("impersonated_by"):
                return JsonResponse(
                    {"error": "You are viewing as another member. This view is read-only."},
                    status=403,
                )
        return self.get_response(request)
