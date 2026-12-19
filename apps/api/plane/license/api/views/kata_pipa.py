# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: jawaban Kata Pipa hanya di God Mode
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""`GET`/`PUT /api/instances/plaza/kata-pipa-answers/`.

Daftar jawaban Kata Pipa adalah bocoran, jadi Plaza tidak punya layarnya lagi.
God Mode membacanya lewat Space: endpoint ini (khusus instance admin) mencetak
token Plaza 60 detik dengan `role: "admin"` untuk admin yang sedang bertindak,
lalu memanggil `/api/games/kata-pipa/answers` di Plaza dari server ke server.
Peramban tidak pernah butuh peran admin Plaza.

Plaza dicapai lewat jaringan compose (`PLAZA_INTERNAL_URL`, bawaan
`http://plaza:3000/plaza`), bukan lewat host publik: di dalam container Space
host publik menunjuk ke IP server sendiri (paradise/PLAZA.md, langkah 4).
"""

# Python imports
import logging
import re
import uuid
from datetime import datetime, timezone as dt_timezone

# Third party imports
import requests
from auditlog.models import LogEntry
from oauth2_provider.settings import oauth2_settings
from rest_framework import status
from rest_framework.response import Response

# Module imports
from plane.authentication.session import BaseSessionAuthentication
from plane.license.api.views.base import BaseAPIView
from plane.license.audit_godmode import catat_godmode
from plane.license.utils.instance_value import get_configuration_value
from plane.plaza.autentikasi import konfigurasi_plaza
from plane.plaza.fitur import fitur_aktif
from plane.plaza.token import AUDIENS, PERAN_ADMIN, kunci_oidc, tandatangani

ALAMAT_INTERNAL_BAWAAN = "http://plaza:3000/plaza"
JALUR = "/api/games/kata-pipa/answers"
UMUR_DETIK = 60
BATAS_WAKTU_DETIK = 5
MINIMUM_KATA = 30
MAKSIMUM_KATA = 5000
KATA = re.compile(r"^[A-Z]{5}$")

logger = logging.getLogger("plane.api")


class _SesiDenganTantangan(BaseSessionAuthentication):
    # Dengan header tantangan, DRF menjawab 401 (bukan 403) untuk orang yang belum masuk.
    def authenticate_header(self, request):
        return "Session"


class _GagalPlaza(Exception):
    def __init__(self, pesan: str, kode_http: int = status.HTTP_502_BAD_GATEWAY):
        super().__init__(pesan)
        self.pesan = pesan
        self.kode_http = kode_http


def alamat_internal() -> str:
    (alamat,) = get_configuration_value([{"key": "PLAZA_INTERNAL_URL", "default": ALAMAT_INTERNAL_BAWAAN}])
    return ((alamat or "").strip() or ALAMAT_INTERNAL_BAWAAN).rstrip("/")


def _token_admin(request, kunci) -> str:
    sekarang = int(datetime.now(dt_timezone.utc).timestamp())
    return tandatangani(
        kunci,
        {
            "iss": oauth2_settings.oidc_issuer(request._request),
            "aud": AUDIENS,
            "sub": str(request.user.id),
            "role": PERAN_ADMIN,
            "features": fitur_aktif(),
            "iat": sekarang,
            "exp": sekarang + UMUR_DETIK,
            "jti": uuid.uuid4().hex,
        },
    )


def _jawaban(isi) -> dict:
    """Hanya kata dan penanda daftar bawaan yang diteruskan; bentuk lain dianggap rusak."""
    kata = isi.get("words") if isinstance(isi, dict) else None
    if not isinstance(kata, list) or not all(isinstance(k, str) and KATA.match(k) for k in kata):
        raise _GagalPlaza("Plaza sent an answer list Space could not read.")
    return {"words": sorted(kata), "custom": isi.get("custom") is True}


def _panggil_plaza(request, metode: str, badan: dict | None = None) -> dict:
    kunci = kunci_oidc()
    if kunci is None:
        raise _GagalPlaza(
            "Plaza sign-in is off: OIDC_RSA_PRIVATE_KEY is missing or invalid.", status.HTTP_503_SERVICE_UNAVAILABLE
        )
    alamat = alamat_internal()
    try:
        jawaban = requests.request(
            metode,
            f"{alamat}{JALUR}",
            json=badan,
            headers={"Authorization": f"Bearer {_token_admin(request, kunci)}", "Accept": "application/json"},
            timeout=BATAS_WAKTU_DETIK,
            allow_redirects=False,
        )
    except requests.RequestException as galat:
        logger.warning("plaza kata pipa unreachable", extra={"method": metode, "error": type(galat).__name__})
        raise _GagalPlaza(
            f"Plaza did not answer at {alamat}. Check that the Plaza server is running and joined "
            "Space's network, or fix the internal address in the Plaza settings above."
        )
    if jawaban.status_code == 200:
        try:
            return _jawaban(jawaban.json())
        except ValueError:
            raise _GagalPlaza("Plaza sent an answer list Space could not read.")
    logger.warning("plaza kata pipa refused", extra={"method": metode, "status": jawaban.status_code})
    if jawaban.status_code == 404:
        raise _GagalPlaza("Plaza has Games turned off, or the internal address does not point at Plaza.")
    if jawaban.status_code in (401, 403):
        raise _GagalPlaza("Plaza refused Space's sign-in. Check Plaza's OIDC_ISSUER and that your account is active.")
    if jawaban.status_code == 400:
        raise _GagalPlaza("Plaza refused the list. It needs 30 or more different five-letter words.", 400)
    raise _GagalPlaza(f"Plaza answered with an error ({jawaban.status_code}).")


def _galat(pesan: str, kode_http: int) -> Response:
    return Response({"error": pesan}, status=kode_http, headers={"Cache-Control": "no-store"})


class InstancePlazaKataPipaAnswersEndpoint(BaseAPIView):
    authentication_classes = [_SesiDenganTantangan]

    def get(self, request):
        if konfigurasi_plaza() is None:
            return _galat("Paradise Plaza is off.", status.HTTP_404_NOT_FOUND)
        try:
            return Response(_panggil_plaza(request, "GET"), headers={"Cache-Control": "no-store"})
        except _GagalPlaza as galat:
            return _galat(galat.pesan, galat.kode_http)

    def put(self, request):
        if konfigurasi_plaza() is None:
            return _galat("Paradise Plaza is off.", status.HTTP_404_NOT_FOUND)
        masuk = request.data.get("words") if isinstance(request.data, dict) else None
        if not isinstance(masuk, list) or not all(isinstance(k, str) for k in masuk):
            return _galat("Send the words as a list.", status.HTTP_400_BAD_REQUEST)
        kata = sorted({k.strip().upper() for k in masuk if k.strip()})
        salah = [k for k in kata if not KATA.match(k)]
        if salah:
            return _galat(f"Not five letters A to Z: {', '.join(salah[:5])}", status.HTTP_400_BAD_REQUEST)
        if not MINIMUM_KATA <= len(kata) <= MAKSIMUM_KATA:
            return _galat(
                f"Needs {MINIMUM_KATA} to {MAKSIMUM_KATA} different words, got {len(kata)}.",
                status.HTTP_400_BAD_REQUEST,
            )
        try:
            sebelum = _panggil_plaza(request, "GET")
            sesudah = _panggil_plaza(request, "PUT", {"words": kata})
        except _GagalPlaza as galat:
            return _galat(galat.pesan, galat.kode_http)
        lama, baru = set(sebelum["words"]), set(sesudah["words"])
        # Kata-katanya sendiri tidak masuk jejak audit: itu bocoran, cukup jumlahnya.
        catat_godmode(
            request,
            kind="kata_pipa_answers",
            label="Kata Pipa answers",
            action=LogEntry.Action.UPDATE,
            changes={"words": [len(lama), len(baru)]},
            detail=f"Kata Pipa answers: {len(baru)} words ({len(baru - lama)} added, {len(lama - baru)} removed)",
            extra={"added": len(baru - lama), "removed": len(lama - baru)},
        )
        return Response(sesudah, headers={"Cache-Control": "no-store"})
