# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: laporan progres mingguan per orang
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Satu laporan progres: pekerjaan satu orang dalam satu rentang tanggal, dikelompokkan Claude.

Laporan milik orang yang membuatnya (`dibuat_oleh`), bukan milik orang yang dilaporkan:
isinya hanya tugas yang boleh dilihat pembuatnya, jadi dua atasan bisa mendapat laporan
berbeda untuk orang dan rentang yang sama.

Status adalah mesin keadaan: antre -> diproses -> selesai | gagal. Membuat ulang
laporan yang selesai/gagal menaikkan `percobaan` dan kembali ke antre. Setiap tulisan
task disaring pada `percobaan` (lihat `pindah`), jadi task basi dari percobaan lama
tidak pernah bisa menimpa hasil percobaan yang lebih baru.
"""

# Python imports
from datetime import timedelta

# Django imports
from django.db import models
from django.db.models import Q
from django.utils import timezone

# Module imports
from .base import BaseModel

STATUS_ANTRE = "queued"
STATUS_DIPROSES = "processing"
STATUS_SELESAI = "completed"
STATUS_GAGAL = "failed"

STATUS_CHOICES = (
    (STATUS_ANTRE, "Queued"),
    (STATUS_DIPROSES, "Processing"),
    (STATUS_SELESAI, "Completed"),
    (STATUS_GAGAL, "Failed"),
)

_TRANSISI = {
    STATUS_ANTRE: frozenset({STATUS_DIPROSES}),
    STATUS_DIPROSES: frozenset({STATUS_SELESAI, STATUS_GAGAL}),
    STATUS_SELESAI: frozenset(),
    STATUS_GAGAL: frozenset(),
}

# Laporan yang antre/diproses lebih lama dari ini dianggap ditinggal worker (mati,
# di-deploy ulang) dan boleh diantrekan lagi.
BATAS_BASI = timedelta(minutes=15)

BAHASA_CHOICES = (("id", "Indonesia"), ("en", "English"))


class LaporanProgres(BaseModel):
    workspace = models.ForeignKey("db.Workspace", related_name="laporan_progres", on_delete=models.CASCADE)
    dibuat_oleh = models.ForeignKey("db.User", related_name="laporan_progres_dibuat", on_delete=models.CASCADE)
    member = models.ForeignKey("db.User", related_name="laporan_progres_tentang", on_delete=models.CASCADE)
    mulai = models.DateField()
    sampai = models.DateField()
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default=STATUS_ANTRE)
    galat = models.TextField(null=True, blank=True)
    bahasa = models.CharField(max_length=2, choices=BAHASA_CHOICES, default="id")
    model = models.CharField(max_length=100, null=True, blank=True)
    # {"groups": [...]}, persis bentuk `groups` di respons API.
    hasil = models.JSONField(default=dict)
    jumlah_item = models.PositiveIntegerField(default=0)
    percobaan = models.PositiveIntegerField(default=0)
    dimulai_pada = models.DateTimeField(null=True, blank=True)
    selesai_pada = models.DateTimeField(null=True, blank=True)

    class Meta:
        verbose_name = "Laporan Progres"
        verbose_name_plural = "Laporan Progres"
        db_table = "laporan_progres"
        ordering = ("-created_at",)
        constraints = [
            models.UniqueConstraint(
                fields=["workspace", "dibuat_oleh", "member", "mulai", "sampai"],
                condition=Q(deleted_at__isnull=True),
                name="laporan_progres_unik_aktif",
            )
        ]

    def __str__(self):
        return f"{self.member_id} {self.mulai}..{self.sampai} {self.status}"

    @property
    def berjalan(self):
        return self.status in (STATUS_ANTRE, STATUS_DIPROSES)

    def basi(self, sekarang=None):
        """Antre/diproses tapi tidak bergerak selama `BATAS_BASI`."""
        if not self.berjalan:
            return False
        terakhir = self.dimulai_pada or self.updated_at
        return terakhir < (sekarang or timezone.now()) - BATAS_BASI

    @classmethod
    def pindah(cls, laporan_id, percobaan, dari, ke, **kolom):
        """Pindah status `dari` -> `ke` hanya kalau barisnya masih di percobaan dan status itu.

        Mengembalikan True kalau pindah. False berarti ada yang mendahului: percobaan
        yang lebih baru, atau proses lain yang sudah mengambil percobaan ini.
        """
        if ke not in _TRANSISI[dari]:
            raise ValueError(f"Illegal progress report transition {dari} -> {ke}")
        return bool(
            cls.objects.filter(pk=laporan_id, percobaan=percobaan, status=dari).update(
                status=ke, updated_at=timezone.now(), **kolom
            )
        )
