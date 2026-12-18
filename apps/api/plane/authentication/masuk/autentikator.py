# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: aplikasi autentikator (TOTP)
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Kode 6 digit dari aplikasi autentikator (Google Authenticator, Microsoft
Authenticator, 1Password, dst.): TOTP RFC 6238, 30 detik, SHA1 supaya semua
aplikasi bisa membacanya.

Kode dari langkah sekarang atau satu langkah sebelumnya diterima (orang sering
mengetik kode yang baru saja berganti). Satu langkah hanya sekali: langkah yang
diterima dicatat atomik, kode dari langkah itu atau yang lebih lama ditolak.
"""

import hmac
import re
import time

import pyotp
from django.db import transaction
from django.utils import timezone

from plane.db.models import Autentikator
from plane.license.utils.encryption import decrypt_data, encrypt_data

PENERBIT = "Paradise Space"
LANGKAH_DETIK = 30
DIGIT = 6
_POLA_KODE = re.compile(r"^\d{6}$")


def _sekarang() -> float:
    return time.time()


class SudahAda(Exception):
    """Akun ini sudah punya autentikator aktif; hapus dulu sebelum mendaftar ulang."""


def normalkan(kode) -> str:
    """Enam digit tanpa spasi, atau "" kalau bukan kode."""
    teks = re.sub(r"\s+", "", str(kode or ""))
    return teks if _POLA_KODE.match(teks) else ""


def _langkah_cocok(rahasia: str, kode: str, sekarang: float) -> int | None:
    """Langkah 30 detik yang menghasilkan `kode` (yang terbaru dulu), atau None.

    Kedua langkah selalu dihitung supaya waktunya sama apa pun hasilnya.
    """
    totp = pyotp.TOTP(rahasia, digits=DIGIT, interval=LANGKAH_DETIK)
    langkah = int(sekarang // LANGKAH_DETIK)
    cocok = None
    for calon in (langkah - 1, langkah):
        if hmac.compare_digest(totp.generate_otp(calon), kode):
            cocok = calon
    return cocok


def mulai(user) -> tuple[str, str]:
    """Rahasia baru yang belum aktif, plus URI otpauth untuk QR-nya.

    Mengulang sebelum konfirmasi mengganti rahasia yang menunggu, tidak pernah
    rahasia yang sudah aktif.
    """
    rahasia = pyotp.random_base32()
    with transaction.atomic():
        baris = Autentikator.objects.select_for_update().filter(user=user).first()
        if baris is not None and baris.aktif_sejak is not None:
            raise SudahAda
        if baris is None:
            Autentikator.objects.create(user=user, rahasia=encrypt_data(rahasia))
        else:
            baris.rahasia = encrypt_data(rahasia)
            baris.langkah_terakhir = 0
            baris.save(update_fields=["rahasia", "langkah_terakhir", "updated_at"])
    uri = pyotp.TOTP(rahasia, digits=DIGIT, interval=LANGKAH_DETIK).provisioning_uri(
        name=user.email, issuer_name=PENERBIT
    )
    return rahasia, uri


def konfirmasi(user, kode: str) -> bool | None:
    """Aktifkan autentikator yang menunggu. True = baru aktif, None = sudah aktif sebelumnya
    dan kodenya cocok (permintaan yang diulang), False = kode salah atau tidak ada yang menunggu."""
    with transaction.atomic():
        baris = Autentikator.objects.select_for_update().filter(user=user).first()
        if baris is None:
            return False
        langkah = _langkah_cocok(decrypt_data(baris.rahasia), kode, _sekarang())
        if langkah is None:
            return False
        if baris.aktif_sejak is not None:
            return None
        sekarang = timezone.now()
        baris.aktif_sejak = sekarang
        baris.langkah_terakhir = langkah
        baris.terakhir_dipakai = sekarang
        baris.save(update_fields=["aktif_sejak", "langkah_terakhir", "terakhir_dipakai", "updated_at"])
    return True


_TIRUAN: list[str] = []


def _rahasia_tiruan() -> str:
    """Rahasia terenkripsi palsu supaya email tanpa autentikator memakan waktu yang sama."""
    if not _TIRUAN:
        _TIRUAN.append(encrypt_data(pyotp.random_base32()))
    return _TIRUAN[0]


def periksa(user, kode: str) -> bool:
    """Kode masuk yang sah dan belum pernah dipakai. Langkahnya dicatat atomik."""
    baris = Autentikator.objects.filter(user=user, aktif_sejak__isnull=False).first() if user is not None else None
    rahasia = decrypt_data(baris.rahasia if baris is not None else _rahasia_tiruan())
    langkah = _langkah_cocok(rahasia, kode, _sekarang()) if rahasia else None
    if baris is None or langkah is None:
        return False
    return (
        Autentikator.objects.filter(pk=baris.pk, langkah_terakhir__lt=langkah).update(
            langkah_terakhir=langkah, terakhir_dipakai=timezone.now()
        )
        == 1
    )


def aktif(user) -> Autentikator | None:
    return Autentikator.objects.filter(user=user, aktif_sejak__isnull=False).first()


def hapus(user) -> int:
    return Autentikator.objects.filter(user=user).delete()[0]
