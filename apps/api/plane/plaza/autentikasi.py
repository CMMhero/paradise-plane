# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: tanda tangan HMAC Paradise Plaza
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Plaza memanggil Space server-ke-server dengan tanda tangan HMAC (Contract 2).

    Authorization: Plaza <key-id>:<hex>
    X-Plaza-Timestamp: <detik unix>

`<hex>` = HMAC-SHA256(rahasia, "<METHOD>\\n<path>\\n<timestamp>\\n<sha256 hex body>"),
dengan `<path>` = path permintaan PERSIS seperti dikirim, termasuk query string
(`/api/internal/plaza/users/?updated_since=...`). Body kosong di-hash sebagai
string kosong. Contoh hitungan lengkapnya ada di paradise/PLAZA.md.

Semua kegagalan menjadi 401 yang sama tanpa rincian; alasannya hanya ke log.
Tanda tangan yang sama tidak diterima dua kali selama jendela waktunya.
"""

# Python imports
import hashlib
import hmac
import logging
import os
import time
from dataclasses import dataclass

# Django imports
from django.core.cache import cache

# Third party imports
from rest_framework.authentication import BaseAuthentication
from rest_framework.exceptions import AuthenticationFailed

# Module imports
from plane.license.utils.instance_value import get_configuration_value

SKEMA = "Plaza"
HEADER_WAKTU = "HTTP_X_PLAZA_TIMESTAMP"
TOLERANSI_DETIK = 300

logger = logging.getLogger("plane.api")


@dataclass(frozen=True)
class KonfigurasiPlaza:
    key_id: str
    rahasia: str
    base_url: str


def konfigurasi_plaza() -> KonfigurasiPlaza | None:
    """Kunci Plaza dari God Mode, atau None = integrasi mati (endpoint 404).

    Mati juga kalau sakelarnya menyala tapi key id atau rahasianya kosong:
    rahasia kosong berarti siapa pun bisa menandatangani.
    """
    aktif, key_id, rahasia, base_url = get_configuration_value(
        [
            {"key": "PLAZA_ENABLED", "default": os.environ.get("PLAZA_ENABLED", "0")},
            {"key": "PLAZA_KEY_ID", "default": os.environ.get("PLAZA_KEY_ID", "plaza")},
            {"key": "PLAZA_SECRET", "default": os.environ.get("PLAZA_SECRET", "")},
            {"key": "PLAZA_BASE_URL", "default": os.environ.get("PLAZA_BASE_URL", "")},
        ]
    )
    key_id, rahasia = (key_id or "").strip(), (rahasia or "").strip()
    if str(aktif).strip() != "1" or not key_id or not rahasia:
        return None
    return KonfigurasiPlaza(key_id=key_id, rahasia=rahasia, base_url=(base_url or "").strip())


def kanonik(method: str, path: str, timestamp: str, body: bytes) -> bytes:
    return f"{method.upper()}\n{path}\n{timestamp}\n{hashlib.sha256(body).hexdigest()}".encode()


def tanda_tangan(rahasia: str, method: str, path: str, timestamp: str, body: bytes) -> str:
    return hmac.new(rahasia.encode(), kanonik(method, path, timestamp, body), hashlib.sha256).hexdigest()


class LayananPlaza:
    """Pelaku permintaan yang lolos tanda tangan. Bukan akun Space."""

    is_authenticated = True
    is_anonymous = False
    is_active = True
    id = None
    pk = None

    def __init__(self, key_id: str):
        self.key_id = key_id

    def __str__(self):
        return f"plaza:{self.key_id}"


class PlazaAuthentication(BaseAuthentication):
    """Memeriksa tanda tangan. View wajib memasang `request.plaza_konfigurasi` dulu."""

    def authenticate_header(self, request):
        return SKEMA

    def authenticate(self, request):
        konfigurasi: KonfigurasiPlaza = request.plaza_konfigurasi
        alasan = self._alasan_tolak(request, konfigurasi)
        if alasan:
            logger.warning(
                "plaza auth rejected",
                extra={"reason": alasan, "method": request.method, "path": request.path},
            )
            raise AuthenticationFailed("Unauthorized")
        return LayananPlaza(konfigurasi.key_id), None

    def _alasan_tolak(self, request, konfigurasi: KonfigurasiPlaza) -> str | None:
        skema, _, kredensial = request.META.get("HTTP_AUTHORIZATION", "").partition(" ")
        key_id, _, hex_masuk = kredensial.strip().rpartition(":")
        if skema != SKEMA or not key_id or not hex_masuk:
            return "malformed_header"
        if not hmac.compare_digest(key_id.encode(), konfigurasi.key_id.encode()):
            return "unknown_key"
        timestamp = request.META.get(HEADER_WAKTU, "")
        if not (timestamp.isascii() and timestamp.isdigit() and len(timestamp) <= 12):
            return "malformed_timestamp"
        if abs(time.time() - int(timestamp)) > TOLERANSI_DETIK:
            return "stale_timestamp"
        harapan = tanda_tangan(konfigurasi.rahasia, request.method, request.get_full_path(), timestamp, request.body)
        if not hmac.compare_digest(harapan.encode(), hex_masuk.lower().encode()):
            return "bad_signature"
        # Timestamp boleh sampai 300 detik di depan jam Space, jadi tanda tangan
        # yang sama bisa sah selama 600 detik. Kuncinya disimpan selama itu.
        if not cache.add(f"plaza:sig:{harapan}", 1, timeout=2 * TOLERANSI_DETIK):
            return "replay"
        return None
