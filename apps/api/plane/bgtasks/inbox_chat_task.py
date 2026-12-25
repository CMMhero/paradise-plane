# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: pesan obrolan masuk inbox dengan jeda
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Pesan DM masuk inbox hanya kalau dua menit kemudian masih belum dibaca.

`tulis_inbox_pesan` dijadwalkan saat pesan terkirim (utils/inbox_chat.py,
`jadwalkan_pesan_dm`) dan memeriksa penanda baca saat jatuh tempo.

`sapu_inbox_obrolan` menutup tugas yang hilang: broker mati saat pesan dikirim,
atau antrean terhapus. Tiap lima menit ia mencari percakapan dengan pesan belum
dibaca yang sudah lewat jedanya, lalu memanggil penulis yang sama. Penulisnya
aman diulang, jadi sapuan tidak pernah membuat baris kedua. Lebih tua dari satu
hari dilewati: itu sudah diputuskan dulu, dan mengungkitnya lagi mengagetkan.
"""

from datetime import timedelta

from celery import shared_task
from django.utils import timezone

from plane.db.models import JenisPesan, PesanLangsung
from plane.utils.inbox_chat import JEDA_INBOX, catat_pesan_dm

# Di atas jedanya sendiri, supaya tugas yang tepat waktu selalu lebih dulu.
UMUR_SAPUAN = JEDA_INBOX + timedelta(minutes=1)
UMUR_MAKS = timedelta(days=1)


@shared_task
def tulis_inbox_pesan(pesan_id):
    pesan = PesanLangsung.objects.filter(pk=pesan_id, penerima__isnull=False, dibaca_pada__isnull=True).first()
    if pesan is not None:
        catat_pesan_dm(pesan)


@shared_task
def sapu_inbox_obrolan():
    sekarang = timezone.now()
    kandidat = (
        PesanLangsung.objects.filter(
            penerima__isnull=False,
            dibaca_pada__isnull=True,
            jenis=JenisPesan.TEKS,
            created_at__lte=sekarang - UMUR_SAPUAN,
            created_at__gt=sekarang - UMUR_MAKS,
        )
        .order_by("ruang_id", "penerima_id", "-created_at")
        .distinct("ruang_id", "penerima_id")
    )
    return sum(catat_pesan_dm(pesan) for pesan in kandidat)
