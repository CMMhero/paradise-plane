# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: endpoint OpenID Connect Space
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Endpoint OIDC di /auth/oidc/ (django-oauth-toolkit, dibungkus aturan Space).

Login memakai sesi Space biasa (cookie `session-id`). Orang yang belum masuk
dikirim ke layar masuk web dengan `next_path=/auth/oidc/lanjut/<token>/`.
Permintaan authorize aslinya disimpan di cache di balik token pendek itu, karena
`next_path` dibatasi 500 karakter dan menolak `%2F%2F` yang pasti ada di
redirect_uri yang di-encode (plane/utils/path_validator.py).
"""

import secrets
from functools import lru_cache
from urllib.parse import urlencode

from django.conf import settings
from django.core.cache import cache
from django.http import HttpResponse, HttpResponseRedirect, JsonResponse
from django.urls import reverse
from django.utils import timezone
from django.utils.decorators import method_decorator
from django.utils.html import format_html
from django.views.decorators.csrf import csrf_exempt
from oauth2_provider import views as dot
from oauth2_provider.models import get_application_model
from oauth2_provider.utils import jwk_from_pem

from plane.authentication.oidc.akses import peran_efektif
from plane.authentication.utils.host import base_host, user_ip
from plane.db.models import LoginActivity

UMUR_LANJUT_DETIK = 15 * 60


def _kunci_lanjut(token: str) -> str:
    return f"oidc:lanjut:{token}"


@lru_cache(maxsize=4)
def _kunci_sah(pem: str) -> bool:
    try:
        jwk_from_pem(pem)
    except Exception:
        return False
    return True


def _tanpa_kunci() -> JsonResponse | None:
    """503 kalau kunci RSA kosong atau rusak: semua endpoint OIDC gagal tertutup."""
    pem = settings.OAUTH2_PROVIDER.get("OIDC_RSA_PRIVATE_KEY") or ""
    if pem and _kunci_sah(pem):
        return None
    return JsonResponse(
        {
            "error": "oidc_not_configured",
            "error_description": "Space sign-in for apps is off: OIDC_RSA_PRIVATE_KEY is missing or invalid.",
        },
        status=503,
    )


class KunciWajibMixin:
    def dispatch(self, request, *args, **kwargs):
        return _tanpa_kunci() or super().dispatch(request, *args, **kwargs)


def _halaman(request, judul: str, isi: str, status: int) -> HttpResponse:
    html = format_html(
        "<!doctype html><html lang='en'><head><meta charset='utf-8'>"
        "<meta name='viewport' content='width=device-width, initial-scale=1'><title>{}</title>"
        "<style>body{{font-family:system-ui,sans-serif;max-width:32rem;margin:15vh auto;padding:0 1rem;"
        "color:#1f2937}}a{{color:#3f76ff}}</style></head>"
        "<body><h1 style='font-size:1.25rem'>{}</h1><p>{}</p><p><a href='{}'>Back to Space</a></p></body></html>",
        judul,
        judul,
        isi,
        base_host(request=request, is_app=True),
    )
    return HttpResponse(html, status=status)


class OtorisasiView(dot.AuthorizationView):
    def dispatch(self, request, *args, **kwargs):
        tolak = _tanpa_kunci()
        if tolak is not None:
            return tolak
        if request.user.is_authenticated:
            client_id = request.GET.get("client_id") or request.POST.get("client_id")
            application = (
                get_application_model().objects.select_related("aplikasi_internal").filter(client_id=client_id).first()
                if client_id
                else None
            )
            if application is not None and peran_efektif(request.user, application) is None:
                internal = getattr(application, "aplikasi_internal", None)
                nama = internal.nama if internal else application.name
                return _halaman(
                    request,
                    f"You don't have access to {nama}",
                    f"Your Space account ({request.user.email}) is not allowed into {nama}. Ask your admin.",
                    status=403,
                )
        return super().dispatch(request, *args, **kwargs)

    def _ke_layar_masuk(self, query: dict) -> HttpResponseRedirect:
        token = secrets.token_urlsafe(18)
        cache.set(_kunci_lanjut(token), urlencode(query, doseq=True), UMUR_LANJUT_DETIK)
        lanjut = reverse("oauth2_provider:lanjut", kwargs={"token": token})
        masuk = base_host(request=self.request, is_app=True).rstrip("/")
        return HttpResponseRedirect(f"{masuk}/?{urlencode({'next_path': lanjut})}")

    def handle_no_permission(self):
        if "none" in self.request.GET.get("prompt", "").split():
            return super().handle_no_permission()
        query = self.request.GET.copy()
        query.pop("prompt", None)
        return self._ke_layar_masuk(query)

    def handle_prompt_login(self):
        # Space tidak memaksa masuk ulang; sesi yang ada sudah cukup. `prompt`
        # dibuang supaya kembalinya tidak berputar.
        query = self.request.GET.copy()
        query.pop("prompt", None)
        return HttpResponseRedirect(f"{reverse('oauth2_provider:authorize')}?{query.urlencode()}")


def lanjut_otorisasi(request, token):
    """Balik dari layar masuk Space ke permintaan authorize aslinya (sekali pakai)."""
    query = cache.get(_kunci_lanjut(token))
    if query is None:
        return _halaman(
            request,
            "This sign-in link has expired",
            "Go back to the app and sign in again.",
            status=400,
        )
    cache.delete(_kunci_lanjut(token))
    return HttpResponseRedirect(f"{reverse('oauth2_provider:authorize')}?{query}")


@method_decorator(csrf_exempt, name="dispatch")
class TokenView(KunciWajibMixin, dot.TokenView):
    pass


@method_decorator(csrf_exempt, name="dispatch")
class RevokeTokenView(KunciWajibMixin, dot.RevokeTokenView):
    pass


@method_decorator(csrf_exempt, name="dispatch")
class UserInfoView(KunciWajibMixin, dot.UserInfoView):
    pass


class DiscoveryView(KunciWajibMixin, dot.ConnectDiscoveryInfoView):
    pass


class JwksView(KunciWajibMixin, dot.JwksInfoView):
    pass


class KeluarView(KunciWajibMixin, dot.RPInitiatedLogoutView):
    """RP-initiated logout: mengakhiri sesi Space lalu kembali ke URI terdaftar."""

    def do_logout(self, application=None, post_logout_redirect_uri=None, state=None, token_user=None):
        user = self.request.user
        if user.is_authenticated:
            user.last_logout_ip = user_ip(request=self.request)
            user.last_logout_time = timezone.now()
            user.save(update_fields=["last_logout_ip", "last_logout_time"])
            # Sebelum logout(): sesudahnya session_key hilang (lihat SignOutAuthEndpoint).
            LoginActivity.catat(
                user=user,
                jenis=LoginActivity.Jenis.LOGOUT,
                request=self.request,
                permukaan="app",
                session_key=self.request.session.session_key or "",
            )
        return super().do_logout(application, post_logout_redirect_uri, state, token_user)
