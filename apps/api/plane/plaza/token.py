# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: token masuk Plaza dari sesi Space
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""`GET /api/plaza/token/`: Contract 4 di paradise/PLAZA.md.

Plaza tinggal di dalam Space (`/plaza/*` di host yang sama), jadi web Space
meminta token pendek dengan sesinya sendiri lalu mengirimnya ke `/plaza/api/*`
sebagai `Authorization: Bearer`. Token ditandatangani RS256 dengan kunci OIDC
yang sama dan `kid` yang sama dengan ID token, sehingga Plaza cukup memeriksa
JWKS Space yang sudah terbit. Tidak ada kunci baru yang perlu dibagikan.

Sesi "Sign in as" boleh meminta token, tapi `sub`-nya orang yang dilihat dan
tokennya membawa `view_as: true` supaya Plaza menolak semua tulisan, sama
seperti middleware hanya-baca di sisi Space.
"""

# Python imports
import json
import uuid
from datetime import datetime, timezone as dt_timezone
from urllib.parse import urlsplit

# Django imports
from django.conf import settings

# Third party imports
from jwcrypto import jwt
from oauth2_provider.settings import oauth2_settings
from oauth2_provider.utils import jwk_from_pem
from rest_framework import status
from rest_framework.response import Response
from rest_framework.throttling import UserRateThrottle

# Module imports
from plane.app.views.base import BaseAPIView
from plane.authentication.oidc.akses import peran_dari
from plane.authentication.views.app.masuk_sebagai import KUNCI_SESI as KUNCI_LIHAT_SEBAGAI
from plane.db.models import TANPA_AKSES, AksesAplikasi, AplikasiInternal, WorkspaceMember
from plane.plaza.autentikasi import konfigurasi_plaza
from plane.plaza.fitur import fitur_aktif

AUDIENS = "plaza"
SLUG_APLIKASI = "plaza"
UMUR_DETIK = 10 * 60
PERAN_ADMIN = "admin"
PERAN_MEMBER = "member"


class PlazaTokenThrottle(UserRateThrottle):
    # Klien memperbarui sekitar sekali per 9 menit per tab. 30 per menit cukup
    # untuk banyak tab dan muat ulang beruntun, dan tetap memotong loop yang rusak.
    scope = "plaza_token"
    rate = "30/minute"


def peran_plaza(user) -> str | None:
    """`admin` atau `member` untuk Plaza, atau None kalau God Mode memberi `none`.

    Sumbernya penugasan peran aplikasi internal `plaza` yang sama dengan klaim
    OIDC. Sakelar `aktif` aplikasi itu tidak dibaca di sini: ia hanya mengatur
    login OIDC cadangan Plaza, bukan akses lewat Space. Peran yang tidak dikenal
    Plaza, dan aplikasi yang belum didaftarkan, menjadi `member`.
    """
    aplikasi = AplikasiInternal.objects.filter(slug=SLUG_APLIKASI).first()
    if aplikasi is None:
        return PERAN_MEMBER
    pengecualian = AksesAplikasi.objects.filter(user=user, aplikasi=aplikasi).values_list("peran", flat=True).first()
    if (pengecualian if pengecualian is not None else aplikasi.peran_bawaan) == TANPA_AKSES:
        return None
    return PERAN_ADMIN if peran_dari(aplikasi, pengecualian) == PERAN_ADMIN else PERAN_MEMBER


def kunci_oidc():
    """Kunci penanda ID token, atau None kalau kosong atau rusak (gagal tertutup)."""
    pem = oauth2_settings.OIDC_RSA_PRIVATE_KEY or ""
    if not pem:
        return None
    try:
        return jwk_from_pem(pem)
    except Exception:
        return None


def tandatangani(kunci, klaim: dict) -> str:
    # Header yang sama dengan ID token DOT (OAuth2Validator.finalize_id_token).
    header = {"typ": "JWT", "alg": "RS256", "kid": kunci.thumbprint()}
    token = jwt.JWT(header=json.dumps(header), claims=json.dumps(klaim))
    token.make_signed_token(kunci)
    return token.serialize()


def _asal(url: str | None) -> str | None:
    bagian = urlsplit(url or "")
    return f"{bagian.scheme}://{bagian.netloc}".lower() if bagian.scheme and bagian.netloc else None


def dari_space(request) -> bool:
    """Hanya halaman Space sendiri yang boleh meminta token.

    Tidak bergantung pada setelan CORS. Peramban mengirim `Origin` pada fetch
    lintas asal, jadi kalau ada ia harus asal web Space. Tanpa `Origin`,
    `Sec-Fetch-Site` (kalau ada) harus `same-origin` atau `none`. Klien di luar
    peramban tidak mengirim keduanya dan tetap butuh cookie sesi.
    """
    asal = request.META.get("HTTP_ORIGIN")
    if asal:
        return asal.lower() in {_asal(settings.WEB_URL), _asal(settings.APP_BASE_URL)} - {None}
    return request.META.get("HTTP_SEC_FETCH_SITE", "same-origin") in ("same-origin", "none")


def _galat(kode: str, pesan: str, kode_http: int) -> Response:
    return Response({"error": kode, "message": pesan}, status=kode_http, headers={"Cache-Control": "no-store"})


class PlazaTokenEndpoint(BaseAPIView):
    throttle_classes = [PlazaTokenThrottle]

    def get(self, request):
        if konfigurasi_plaza() is None:
            return _galat("not_found", "Not found.", status.HTTP_404_NOT_FOUND)
        if not dari_space(request):
            return _galat("cross_origin", "Plaza tokens are only issued to Space itself.", status.HTTP_403_FORBIDDEN)
        user = request.user
        anggota = WorkspaceMember.objects.filter(member=user, is_active=True, workspace__deleted_at__isnull=True)
        if not user.is_active or not anggota.exists():
            return _galat("inactive_member", "Only active workspace members can open Plaza.", status.HTTP_403_FORBIDDEN)
        peran = peran_plaza(user)
        if peran is None:
            return _galat("no_access", "Plaza access is turned off for this account.", status.HTTP_403_FORBIDDEN)
        kunci = kunci_oidc()
        if kunci is None:
            return _galat(
                "oidc_not_configured",
                "Plaza sign-in is off: OIDC_RSA_PRIVATE_KEY is missing or invalid.",
                status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        sekarang = int(datetime.now(dt_timezone.utc).timestamp())
        fitur = fitur_aktif()
        klaim = {
            "iss": oauth2_settings.oidc_issuer(request._request),
            "aud": AUDIENS,
            "sub": str(user.id),
            "role": peran,
            "features": fitur,
            "iat": sekarang,
            "exp": sekarang + UMUR_DETIK,
            "jti": uuid.uuid4().hex,
        }
        if request.session.get(KUNCI_LIHAT_SEBAGAI):
            klaim["view_as"] = True
        return Response(
            {
                "token": tandatangani(kunci, klaim),
                "expires_at": datetime.fromtimestamp(klaim["exp"], dt_timezone.utc).isoformat(),
                "features": fitur,
            },
            headers={"Cache-Control": "no-store"},
        )
