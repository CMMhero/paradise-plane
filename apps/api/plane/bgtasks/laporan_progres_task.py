# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: laporan progres per orang
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Membuat satu laporan progres di worker.

Tanpa retry otomatis: setiap percobaan memanggil Claude dan berbayar. Orangnya
menekan "buat lagi" sendiri kalau gagal.

Aman dijalankan dua kali dan aman kalau basi: task mengambil laporan dengan
memindahkan antre -> diproses untuk `percobaan` itu saja, dan menulis hasilnya
dengan syarat yang sama. Kalau laporan sudah diantrekan ulang (percobaan naik),
semua tulisan task lama tidak mengenai baris apa pun.
"""

# Third party imports
from celery import shared_task

# Django imports
from django.utils import timezone

# Module imports
from plane.db.models import (
    LaporanProgres,
    STATUS_LAPORAN_ANTRE,
    STATUS_LAPORAN_DIPROSES,
    STATUS_LAPORAN_GAGAL,
    STATUS_LAPORAN_SELESAI,
)
from plane.utils.exception_logger import log_exception
from plane.utils.laporan_progres import GagalLaporan, hasilkan_laporan, pesan_galat


@shared_task
def buat_laporan_progres(laporan_id, percobaan):
    if not LaporanProgres.pindah(
        laporan_id, percobaan, STATUS_LAPORAN_ANTRE, STATUS_LAPORAN_DIPROSES, dimulai_pada=timezone.now()
    ):
        return
    laporan = LaporanProgres.objects.select_related("dibuat_oleh", "member").get(pk=laporan_id)
    try:
        hasil = hasilkan_laporan(laporan)
    except GagalLaporan as galat:
        galat_teks = str(galat)
    except Exception as galat:  # noqa: BLE001  laporan tidak boleh tertahan di "diproses"
        log_exception(galat)
        galat_teks = pesan_galat(laporan.bahasa, "tak_terduga")
    else:
        LaporanProgres.pindah(
            laporan_id,
            percobaan,
            STATUS_LAPORAN_DIPROSES,
            STATUS_LAPORAN_SELESAI,
            hasil={"groups": hasil["groups"]},
            jumlah_item=hasil["item_count"],
            model=hasil["model"],
            galat=None,
            selesai_pada=timezone.now(),
        )
        return
    LaporanProgres.pindah(
        laporan_id,
        percobaan,
        STATUS_LAPORAN_DIPROSES,
        STATUS_LAPORAN_GAGAL,
        galat=galat_teks,
        selesai_pada=timezone.now(),
    )
