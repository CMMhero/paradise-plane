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
from urllib.parse import parse_qs, urlencode

import requests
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
from plane.db.models import AplikasiInternal, LoginActivity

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
        # `prompt=none` (masuk diam-diam) dijawab di sini, bukan oleh DOT: DOT
        # 3.4.1 meneruskannya ke validator oauthlib yang tidak punya
        # validate_silent_login, jadi authorize meledak 500 untuk tamu MAUPUN
        # orang yang sudah masuk.
        diam = "none" in request.GET.get("prompt", "").split()
        if diam and not request.user.is_authenticated:
            return self._galat_ke_aplikasi("login_required")
        if request.user.is_authenticated:
            client_id = request.GET.get("client_id") or request.POST.get("client_id")
            application = (
                get_application_model().objects.select_related("aplikasi_internal").filter(client_id=client_id).first()
                if client_id
                else None
            )
            if application is not None and peran_efektif(request.user, application) is None:
                if diam:
                    return self._galat_ke_aplikasi("access_denied")
                internal = getattr(application, "aplikasi_internal", None)
                nama = internal.nama if internal else application.name
                return _halaman(
                    request,
                    f"You don't have access to {nama}",
                    f"Your Space account ({request.user.email}) is not allowed into {nama}. Ask your admin.",
                    status=403,
                )
            if diam:
                # Sudah masuk dan boleh: Space memang tidak pernah bertanya,
                # jadi lanjutkan sebagai authorize biasa tanpa `prompt`.
                query = request.GET.copy()
                query.pop("prompt", None)
                return HttpResponseRedirect(f"{reverse('oauth2_provider:authorize')}?{query.urlencode()}")
        return super().dispatch(request, *args, **kwargs)

    def _galat_ke_aplikasi(self, galat: str) -> HttpResponse:
        """Galat OIDC (Core 3.1.2.6) ke redirect_uri yang TERDAFTAR untuk client ini.

        client_id atau redirect_uri yang tidak cocok tidak pernah dialihkan
        (supaya authorize tidak jadi open redirect); orangnya melihat halaman.
        """
        client_id = self.request.GET.get("client_id")
        diminta = self.request.GET.get("redirect_uri", "")
        application = get_application_model().objects.filter(client_id=client_id).first() if client_id else None
        # Alamat tujuan diambil dari daftar TERDAFTAR, bukan dari permintaan.
        terdaftar = application.redirect_uris.split() if application else []
        redirect_uri = next((u for u in terdaftar if u == diminta), None)
        if redirect_uri is None:
            return _halaman(
                self.request,
                "This sign-in request is not valid",
                "Go back to the app and sign in again.",
                status=400,
            )
        params = {"error": galat}
        state = self.request.GET.get("state")
        if state:
            params["state"] = state
        pemisah = "&" if "?" in redirect_uri else "?"
        return HttpResponseRedirect(f"{redirect_uri}{pemisah}{urlencode(params)}")

    def _ke_layar_masuk(self, query: dict) -> HttpResponseRedirect:
        token = secrets.token_urlsafe(18)
        cache.set(_kunci_lanjut(token), urlencode(query, doseq=True), UMUR_LANJUT_DETIK)
        lanjut = reverse("oauth2_provider:lanjut", kwargs={"token": token})
        masuk = base_host(request=self.request, is_app=True).rstrip("/")
        return HttpResponseRedirect(f"{masuk}/?{urlencode({'next_path': lanjut})}")

    def handle_no_permission(self):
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


def info_lanjut(request, token):
    """Aplikasi di balik token lanjut, untuk layar masuk Space (publik, tanpa memakai token).

    Layar masuk memakai ini supaya judul, logo, dan panelnya milik aplikasi yang
    meminta masuk, bukan Space. Isinya hanya data tampilan yang memang publik di
    aplikasinya sendiri.
    """
    query = cache.get(_kunci_lanjut(token))
    client_id = (parse_qs(query).get("client_id") or [""])[0] if query else ""
    internal = (
        AplikasiInternal.objects.filter(application__client_id=client_id, aktif=True).first() if client_id else None
    )
    if internal is None:
        return JsonResponse({"error": "not_found"}, status=404)
    return JsonResponse(
        {
            "slug": internal.slug,
            "name": internal.nama,
            "description": internal.deskripsi,
            "logo_url": reverse("oauth2_provider:logo", kwargs={"slug": internal.slug}),
            "base_url": internal.base_url,
        }
    )


UMUR_LOGO_DETIK = 6 * 60 * 60
BATAS_LOGO_BYTE = 256 * 1024


def logo_aplikasi(request, slug):
    """Logo aplikasi, diambil Space dari `<base_url>/favicon.svg` lalu disimpan sebentar.

    Peramban orang yang masuk dari luar kantor tidak bisa mencapai aplikasi yang
    hanya ada di jaringan kantor, tapi Space bisa. Jadi peramban cukup bicara ke
    Space. SVG dari aplikasi disajikan dengan CSP `sandbox` supaya skrip di
    dalamnya tidak pernah jalan di origin Space.
    """
    internal = AplikasiInternal.objects.filter(slug=slug).first()
    if internal is None:
        return HttpResponse(status=404)
    kunci = f"oidc:logo:{internal.slug}:{internal.base_url}"
    isi = cache.get(kunci)
    if isi is None:
        try:
            jawab = requests.get(internal.logo_url, timeout=3, allow_redirects=False)
            ok = jawab.status_code == 200 and len(jawab.content) <= BATAS_LOGO_BYTE and b"<svg" in jawab.content[:2048]
            isi = jawab.content if ok else b""
        except requests.RequestException:
            isi = b""
        # Kegagalan juga disimpan, lebih singkat, supaya aplikasi yang mati tidak memperlambat layar masuk.
        cache.set(kunci, isi, UMUR_LOGO_DETIK if isi else 60)
    if not isi:
        return HttpResponse(status=404)
    jawab = HttpResponse(isi, content_type="image/svg+xml")
    jawab["Content-Security-Policy"] = "default-src 'none'; style-src 'unsafe-inline'; sandbox"
    jawab["X-Content-Type-Options"] = "nosniff"
    jawab["Cache-Control"] = "public, max-age=3600"
    return jawab
