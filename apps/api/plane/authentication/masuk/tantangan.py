# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: tantangan WebAuthn sekali pakai
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Tantangan WebAuthn di cache, dikunci oleh tantangannya sendiri.

Peramban mengembalikan tantangan di dalam clientDataJSON, jadi tidak perlu sesi
atau cookie untuk menemukannya. `pakai()` mengambil sekaligus menghapus: dari
dua permintaan yang membawa tantangan yang sama, hanya yang berhasil menghapus
yang lolos.
"""

import base64
import binascii
import json
import secrets

from django.core.cache import cache
from webauthn.helpers import bytes_to_base64url

UMUR_DETIK = 5 * 60

MASUK = "masuk"
DAFTAR = "daftar"
KONFIRMASI = "konfirmasi"
SETUJUI_QR = "setujui_qr"
# God Mode sign-in: its own purpose, so an app sign-in challenge never opens God Mode and back.
MASUK_ADMIN = "masuk_admin"


def _kunci(tantangan: str) -> str:
    return f"masuk:tantangan:{tantangan}"


def buat(tujuan: str, **data) -> bytes:
    tantangan = secrets.token_bytes(32)
    cache.set(_kunci(bytes_to_base64url(tantangan)), {"tujuan": tujuan, **data}, UMUR_DETIK)
    return tantangan


def dari_kredensial(credential) -> str:
    """Tantangan (base64url) yang tertulis di clientDataJSON, atau "" kalau rusak."""
    try:
        mentah = credential["response"]["clientDataJSON"]
        isi = json.loads(base64.urlsafe_b64decode(mentah + "=" * (-len(mentah) % 4)))
        tantangan = isi["challenge"]
    except (KeyError, TypeError, ValueError, binascii.Error):
        return ""
    return tantangan if isinstance(tantangan, str) and len(tantangan) <= 128 else ""


def pakai(tantangan: str, tujuan: str) -> dict | None:
    """Data tantangan kalau masih hidup dan tujuannya cocok; sesudahnya tantangan mati."""
    if not tantangan:
        return None
    kunci = _kunci(tantangan)
    isi = cache.get(kunci)
    if not isi or not cache.delete(kunci):
        return None
    return isi if isi.get("tujuan") == tujuan else None
