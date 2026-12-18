# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: batas salah kode per akun
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Batas kode salah per akun, di samping batas per alamat jaringan (rate_limit.py).

Kode 6 digit hanya aman kalau tebakannya sedikit. Batas per IP saja tidak cukup:
penyerang berganti alamat. Jadi setiap email punya dua jendela, 5 salah per 15
menit dan 20 salah per hari. Penghitungnya dikunci dari email yang diketik, ada
atau tidak akunnya, supaya jawaban untuk email asing sama persis.
"""

import hashlib

from django.core.cache import cache

# (detik, salah maksimum)
JENDELA = ((15 * 60, 5), (24 * 60 * 60, 20))


def _kunci(lingkup: str, identitas: str, detik: int) -> str:
    sidik = hashlib.sha256(identitas.encode()).hexdigest()[:32]
    return f"masuk:gagal:{lingkup}:{detik}:{sidik}"


def terkunci(lingkup: str, identitas: str) -> bool:
    return any((cache.get(_kunci(lingkup, identitas, detik)) or 0) >= maks for detik, maks in JENDELA)


def catat_gagal(lingkup: str, identitas: str) -> None:
    for detik, _ in JENDELA:
        kunci = _kunci(lingkup, identitas, detik)
        # add() hanya memasang TTL pada salah pertama; incr() tidak memperpanjangnya.
        cache.add(kunci, 0, detik)
        try:
            cache.incr(kunci)
        except ValueError:
            cache.set(kunci, 1, detik)
