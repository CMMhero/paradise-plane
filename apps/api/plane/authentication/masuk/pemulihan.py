# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: kode pemulihan sekali pakai
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Sepuluh kode pemulihan, ditawarkan saat cara masuk kuat pertama ditambahkan.

Format `xxxxx-xxxxx` dari 31 huruf dan angka yang tidak mirip satu sama lain
(tanpa 0/o, 1/l/i), sekitar 49 bit per kode. Disimpan sebagai PBKDF2 dengan
iterasi rendah: kodenya acak dan panjang, jadi hash lambat untuk kata sandi
manusia tidak perlu, sementara memeriksa sepuluh kode tetap di bawah 100 ms.
"""

import re
import secrets

from django.contrib.auth.hashers import PBKDF2PasswordHasher
from django.db import transaction
from django.utils import timezone

from plane.db.models import KodePemulihan

JUMLAH = 10
_ALFABET = "abcdefghjkmnpqrstuvwxyz23456789"
_POLA = re.compile(rf"^[{_ALFABET}]{{10}}$")
_ITERASI = 20_000
_HASHER = PBKDF2PasswordHasher()


def _satu() -> str:
    huruf = "".join(secrets.choice(_ALFABET) for _ in range(10))
    return f"{huruf[:5]}-{huruf[5:]}"


def _hash(kode: str) -> str:
    return _HASHER.encode(kode, _HASHER.salt(), iterations=_ITERASI)


def normalkan(teks) -> str:
    """Bentuk kanonik `xxxxx-xxxxx`, atau "" kalau bukan kode pemulihan."""
    bersih = re.sub(r"[\s-]+", "", str(teks or "")).lower()
    return f"{bersih[:5]}-{bersih[5:]}" if _POLA.match(bersih) else ""


def buat_set(user) -> list[str]:
    """Ganti semua kode orang ini dengan sepuluh kode baru. Teks aslinya hanya dikembalikan di sini."""
    kode = [_satu() for _ in range(JUMLAH)]
    with transaction.atomic():
        KodePemulihan.objects.filter(user=user).delete()
        KodePemulihan.objects.bulk_create([KodePemulihan(user=user, sandi=_hash(k)) for k in kode])
    return kode


def sisa(user) -> int:
    return KodePemulihan.objects.filter(user=user, dipakai_pada__isnull=True).count()


_TIRUAN: list[str] = []


def _hash_tiruan() -> str:
    if not _TIRUAN:
        _TIRUAN.append(_hash(_satu()))
    return _TIRUAN[0]


def pakai(user, kode: str) -> bool:
    """Habiskan satu kode yang cocok. Dua permintaan dengan kode yang sama: hanya satu yang lolos.

    Selalu tepat JUMLAH kali PBKDF2, ada atau tidak akunnya, berapa pun kode yang
    tersisa, dan di mana pun yang cocok, supaya waktu jawaban tidak membocorkan apa-apa.
    """
    baris = list(KodePemulihan.objects.filter(user=user, dipakai_pada__isnull=True)[:JUMLAH]) if user else []
    sandi = [b.sandi for b in baris] + [_hash_tiruan()] * (JUMLAH - len(baris))
    cocok = None
    for i, hash_kode in enumerate(sandi):
        if _HASHER.verify(kode, hash_kode) and i < len(baris) and cocok is None:
            cocok = baris[i]
    if cocok is None:
        return False
    return KodePemulihan.objects.filter(pk=cocok.pk, dipakai_pada__isnull=True).update(dipakai_pada=timezone.now()) == 1


def hapus(user) -> int:
    return KodePemulihan.objects.filter(user=user).delete()[0]
