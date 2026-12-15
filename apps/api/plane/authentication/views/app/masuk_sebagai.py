# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: Super Admin melihat aplikasi sebagai member
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

# Django imports
from django.contrib.auth import login, logout
from django.http import HttpResponseRedirect
from django.views import View

# Module imports
from plane.db.models import User
from plane.license.api.views.masuk_sebagai import tukar_token
from plane.utils.host import base_host

# Sesi pinjaman jauh lebih pendek dari sesi biasa.
UMUR_SESI_DETIK = 2 * 60 * 60
KUNCI_SESI = "impersonated_by"


class ImpersonateEnterEndpoint(View):
    """Tukar token God Mode menjadi sesi aplikasi hanya-baca atas nama member."""

    def get(self, request):
        isi = tukar_token(request.GET.get("token", ""))
        target = User.objects.filter(pk=isi["target"], is_active=True, is_bot=False).first() if isi else None
        if not target:
            return HttpResponseRedirect(f"{base_host(request, is_app=True)}/?error=impersonate_invalid")

        # Sengaja TANPA `user_login`: itu mencatat LoginActivity dan "login terakhir"
        # atas nama member, padahal yang membuka adalah Super Admin.
        login(request=request, user=target)
        request.session.set_expiry(UMUR_SESI_DETIK)
        request.session[KUNCI_SESI] = isi["admin"]
        request.session.save()
        return HttpResponseRedirect(f"{base_host(request, is_app=True)}/")


class ImpersonateExitEndpoint(View):
    """Akhiri sesi pinjaman dan kembali ke God Mode. Hanya berlaku untuk sesi pinjaman."""

    def post(self, request):
        if request.session.get(KUNCI_SESI):
            logout(request)
        return HttpResponseRedirect(f"{base_host(request, is_admin=True)}/")
