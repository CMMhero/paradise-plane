# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: masuk di komputer dengan menyetujuinya dari ponsel
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Masuk lewat QR: komputer menampilkan QR, ponsel yang sudah masuk menyetujui.

1. Komputer membuat permintaan (berlaku 120 detik). Alamat QR membawa token
   256 bit; rahasia kedua hanya ada di cookie HttpOnly komputer itu.
2. Ponsel membuka alamatnya, melihat peramban, sistem, IP, dan waktu komputer,
   lalu memilih angka dua digit yang tampil di layar komputer (dari tiga
   pilihan). Angka salah = permintaan ditolak dan mati, jadi menebak gagal.
3. Komputer memeriksa status, lalu menukar permintaan yang disetujui menjadi
   sesi. Hanya cookie komputer itu yang bisa menukarnya, sekali, dalam 60
   detik sesudah disetujui.

Setiap keputusan dicatat di audit God Mode.
"""

import hashlib
import hmac
import secrets
from datetime import timedelta

from django.db import transaction
from django.utils import timezone

from plane.authentication.masuk.perangkat import peramban, sistem
from plane.db.models import PermintaanMasukQr
from plane.utils.ip_address import get_client_ip

UMUR_DETIK = 120
UMUR_TUKAR_DETIK = 60
COOKIE = "masuk-qr"
_SIMPAN_HARI = 90

Status = PermintaanMasukQr.Status


class GagalQr(Exception):
    """`kode` = kunci AUTHENTICATION_ERROR_CODES untuk jawaban ke peramban."""

    def __init__(self, kode: str):
        super().__init__(kode)
        self.kode = kode


def _sidik(rahasia: str) -> str:
    return hashlib.sha256(rahasia.encode()).hexdigest()


def _pilihan(angka: int) -> list[int]:
    angka_lain = set()
    while len(angka_lain) < 2:
        calon = 10 + secrets.randbelow(90)
        if calon != angka:
            angka_lain.add(calon)
    semua = [angka, *angka_lain]
    secrets.SystemRandom().shuffle(semua)
    return semua


def _bersihkan(sekarang) -> None:
    """Permintaan yang tak pernah diputuskan tidak berguna sesudah sehari; jejak keputusan disimpan 90 hari."""
    PermintaanMasukQr.objects.filter(status=Status.MENUNGGU, kedaluwarsa_pada__lt=sekarang - timedelta(days=1)).delete()
    PermintaanMasukQr.objects.filter(created_at__lt=sekarang - timedelta(days=_SIMPAN_HARI)).delete()


def buat(request) -> tuple[PermintaanMasukQr, str]:
    """(permintaan, rahasia untuk cookie komputer)."""
    sekarang = timezone.now()
    _bersihkan(sekarang)
    rahasia = secrets.token_urlsafe(32)
    angka = 10 + secrets.randbelow(90)
    permintaan = PermintaanMasukQr.objects.create(
        token=secrets.token_urlsafe(32),
        rahasia_hash=_sidik(rahasia),
        angka=angka,
        pilihan=_pilihan(angka),
        kedaluwarsa_pada=sekarang + timedelta(seconds=UMUR_DETIK),
        ip_peminta=get_client_ip(request) or "",
        ua_peminta=request.META.get("HTTP_USER_AGENT", "")[:1000],
    )
    return permintaan, rahasia


def milik_peminta(permintaan: PermintaanMasukQr, rahasia: str | None) -> bool:
    return hmac.compare_digest(permintaan.rahasia_hash, _sidik(rahasia or ""))


def status(permintaan: PermintaanMasukQr, sekarang=None) -> str:
    """Status untuk peramban: pending, approved, denied, used, expired."""
    sekarang = sekarang or timezone.now()
    if permintaan.status == Status.DITUKAR:
        return "used"
    if permintaan.status == Status.DITOLAK:
        return "denied"
    if permintaan.status == Status.DISETUJUI:
        batas = permintaan.diputuskan_pada + timedelta(seconds=UMUR_TUKAR_DETIK)
        return "approved" if sekarang <= batas else "expired"
    return "pending" if sekarang <= permintaan.kedaluwarsa_pada else "expired"


def rincian(permintaan: PermintaanMasukQr) -> dict:
    """Yang dilihat ponsel sebelum memutuskan."""
    return {
        "status": status(permintaan),
        "browser": peramban(permintaan.ua_peminta),
        "os": sistem(permintaan.ua_peminta),
        "ip": permintaan.ip_peminta,
        "created_at": permintaan.created_at.isoformat(),
        "expires_at": permintaan.kedaluwarsa_pada.isoformat(),
        "choices": permintaan.pilihan,
    }


def _putuskan(token: str, user, request, angka: int | None) -> tuple[PermintaanMasukQr, bool]:
    """(permintaan, baru diputuskan). Setujui kalau angka cocok, tolak kalau None atau salah.

    Keputusan tidak pernah berubah: orang yang sama mengulang permintaannya
    mendapat keputusan yang sudah ada (False), orang lain ditolak.
    """
    with transaction.atomic():
        permintaan = PermintaanMasukQr.objects.select_for_update().filter(token=token).first()
        if permintaan is None:
            raise GagalQr("QR_EXPIRED")
        if permintaan.status != Status.MENUNGGU:
            if permintaan.user_id == user.id:
                return permintaan, False
            raise GagalQr("QR_ALREADY_DECIDED")
        if timezone.now() > permintaan.kedaluwarsa_pada:
            raise GagalQr("QR_EXPIRED")
        cocok = angka is not None and angka == permintaan.angka
        permintaan.status = Status.DISETUJUI if cocok else Status.DITOLAK
        permintaan.user = user
        permintaan.diputuskan_pada = timezone.now()
        permintaan.ip_penyetuju = get_client_ip(request) or ""
        permintaan.ua_penyetuju = request.META.get("HTTP_USER_AGENT", "")[:1000]
        permintaan.save()
    return permintaan, True


def setujui(token: str, user, request, angka: int) -> tuple[PermintaanMasukQr, bool]:
    return _putuskan(token, user, request, angka)


def tolak(token: str, user, request) -> tuple[PermintaanMasukQr, bool]:
    return _putuskan(token, user, request, None)


def batalkan_persetujuan(user) -> int:
    """Persetujuan `user` yang belum ditukar mati: reset cara masuk, akun dinonaktifkan atau dihapus."""
    return PermintaanMasukQr.objects.filter(user=user, status=Status.DISETUJUI).update(
        status=Status.DITOLAK, updated_at=timezone.now()
    )


def tukar(token: str, rahasia: str | None):
    """User yang menyetujui, sekali, hanya untuk komputer pemegang cookie."""
    with transaction.atomic():
        permintaan = PermintaanMasukQr.objects.select_for_update().filter(token=token).first()
        if permintaan is None:
            raise GagalQr("QR_EXPIRED")
        if not milik_peminta(permintaan, rahasia):
            raise GagalQr("QR_NOT_YOURS")
        keadaan = status(permintaan)
        if keadaan == "pending":
            raise GagalQr("QR_NOT_APPROVED")
        if keadaan != "approved":
            raise GagalQr("QR_EXPIRED")
        permintaan.status = Status.DITUKAR
        permintaan.ditukar_pada = timezone.now()
        permintaan.save(update_fields=["status", "ditukar_pada", "updated_at"])
    return permintaan.user
