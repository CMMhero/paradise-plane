# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: satu aturan "selesai tepat waktu atau terlambat"
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Satu-satunya aturan tepat waktu / terlambat untuk tugas yang sudah selesai.

Dipakai laporan selesai (KEP-62), Dashboard Divisi, dan halaman KPI. Sebelumnya
tiap modul menulis `tanggal_selesai <= target_date` sendiri.

## Aturan (keputusan user 2026-12-22, sama dengan aturan XP Paradise Plaza)

    dicatat sesudah Due date -> tidak pernah terlambat
    selain itu               -> terlambat = hari kantor diajukan > Due date

Tugas yang dibuat sesudah Due date-nya adalah pekerjaan yang lupa dicatat: yang
terlambat pencatatannya, bukan pekerjaannya. Ia tepat waktu, kapan pun kemudian
diajukan atau disetujui. Tugas yang dibuat pada atau sebelum Due date memakai Due
date itu apa adanya, dan tidak bisa dilepas dengan memundurkan Due date ke hari
sebelum tugas dibuat: yang tetap dinilai adalah Due date sebelum dimundurkan.

"Diajukan" = saat pengajuan yang disetujui dibuat, untuk tugas lewat persetujuan;
`completed_at` untuk yang lain. Persetujuan yang lambat tidak pernah membuat tugas
terlambat, juga kalau `completed_at` berisi saat disetujui (APPROVAL_FINISH_TIME =
saat disetujui, atau tugas dari sebelum KEP-84). Pengajuan lama dari sebelum tugas
dibuka lagi tidak dipakai: `completed_at` sesudah keputusannya.

Semua dihitung saat dibaca dari kolom yang tersimpan; tidak ada nilai "terlambat"
yang disimpan, jadi menghitung ulang selalu memberi hasil yang sama.

Tugas TERBUKA yang lewat tenggat ("terlambat sekarang") memakai `batas_terlambat`
dan `q_bisa_terlambat`; halaman KPI menambahkan `q_dicatat_sebelum_tenggat`.

God Mode LATE_FROM_RECORDED_DAY mati = hanya Due date yang dihitung, kapan pun
tugas dicatat. Karena dihitung saat dibaca, laporan lama ikut berubah. `ketepatan`
sendiri murni (tanpa database); aturan itu dibaca `anotasi_ketepatan`.
"""

# Python imports
from datetime import date, timedelta

# Django imports
from django.db.models import BooleanField, DateField, F, OuterRef, Q, Subquery, Value
from django.db.models.functions import Cast, Coalesce, Now, NullIf, TruncDate

# Module imports
from plane.utils import aturan
from plane.utils.aturan.area_tugas import LATE_FROM_RECORDED_DAY
from plane.utils.setelan_instance import zona_kantor

TEPAT_WAKTU = "on_time"
TERLAMBAT = "late"
TANPA_TENGGAT = "no_due_date"

# Jarak wajar antara `diputuskan_pada` dan `completed_at` dalam satu persetujuan.
_JEDA_PUTUSAN = timedelta(minutes=1)


def ketepatan(hari_diajukan: date, target_date: date | None, dicatat_belakangan: bool = False) -> str:
    """TEPAT_WAKTU / TERLAMBAT / TANPA_TENGGAT untuk satu tugas selesai (hari kantor)."""
    if target_date is None:
        return TANPA_TENGGAT
    return TEPAT_WAKTU if dicatat_belakangan or hari_diajukan <= target_date else TERLAMBAT


def ketepatan_tugas(issue) -> str:
    """`ketepatan` untuk Issue selesai yang dimuat dengan `anotasi_ketepatan()`."""
    tenggat = issue.tenggat_dinilai if issue.target_date else None
    return ketepatan(issue.hari_diajukan, tenggat, issue.dicatat_belakangan)


def _saat_diajukan():
    """`created_at` pengajuan yang menyelesaikan tugas ini; NULL kalau tanpa persetujuan."""
    from plane.db.models import STATUS_PERSETUJUAN_DISETUJUI, PersetujuanPenugasan  # noqa: PLC0415

    return Subquery(
        PersetujuanPenugasan.objects.filter(
            issue_id=OuterRef("pk"),
            status=STATUS_PERSETUJUAN_DISETUJUI,
            created_at__lte=OuterRef("completed_at"),
            diputuskan_pada__gte=OuterRef("completed_at") - _JEDA_PUTUSAN,
        )
        .order_by("-created_at")
        .values("created_at")[:1]
    )


def _tenggat_sebelum_dimundurkan(zona):
    """Due date yang masih berlaku saat seseorang memundurkannya ke sebelum hari tugas
    dibuat (sebelum tugas selesai); NULL kalau tidak pernah. `old_value` kosong = ""."""
    from plane.db.models import IssueActivity  # noqa: PLC0415

    return Subquery(
        IssueActivity.objects.filter(
            issue_id=OuterRef("pk"),
            field="target_date",
            created_at__lt=Coalesce(OuterRef("completed_at"), Now()),
        )
        .annotate(
            dari=Cast(NullIf("old_value", Value("")), DateField()),
            ke=Cast(NullIf("new_value", Value("")), DateField()),
            hari_dibuat=TruncDate("issue__created_at", tzinfo=zona, output_field=DateField()),
        )
        .filter(dari__gte=F("hari_dibuat"), ke__lt=F("hari_dibuat"))
        .order_by("created_at")
        .values("dari")[:1],
        output_field=DateField(),
    )


def anotasi_ketepatan() -> dict:
    """Anotasi Issue yang dibutuhkan `ketepatan_tugas` dan semua `q_*` di bawah.

    `tanggal_selesai` = hari kantor `completed_at` (kapan tugas masuk hitungan selesai);
    `hari_diajukan` = hari yang dibandingkan dengan Due date; `dicatat_belakangan` =
    dibuat sesudah Due date, selalu salah tanpa Due date atau saat aturannya mati.
    """
    zona = zona_kantor()
    if aturan.get_bool(LATE_FROM_RECORDED_DAY):
        tenggat_dinilai = Coalesce(_tenggat_sebelum_dimundurkan(zona), F("target_date"), output_field=DateField())
        dicatat_belakangan = Coalesce(
            Cast(Q(tenggat_dinilai__lt=TruncDate("created_at", tzinfo=zona)), BooleanField()), Value(False)
        )
    else:
        tenggat_dinilai = F("target_date")
        dicatat_belakangan = Value(False, output_field=BooleanField())
    return {
        "tenggat_dinilai": tenggat_dinilai,
        "tanggal_selesai": TruncDate("completed_at", tzinfo=zona),
        "hari_diajukan": TruncDate(
            Coalesce(_saat_diajukan(), F("completed_at")), tzinfo=zona, output_field=DateField()
        ),
        "dicatat_belakangan": dicatat_belakangan,
    }


def q_dicatat_sebelum_tenggat() -> Q:
    """Tugas yang masih bisa terlambat. Butuh `anotasi_ketepatan()`."""
    return Q(dicatat_belakangan=False)


def q_tepat_waktu() -> Q:
    """Dicatat belakangan, atau diajukan pada/sebelum Due date. Butuh `anotasi_ketepatan()`."""
    return Q(target_date__isnull=False) & (Q(dicatat_belakangan=True) | Q(hari_diajukan__lte=F("tenggat_dinilai")))


def q_terlambat() -> Q:
    """Diajukan sesudah Due date yang berlaku. Butuh `anotasi_ketepatan()`."""
    return Q(target_date__isnull=False, dicatat_belakangan=False, hari_diajukan__gt=F("tenggat_dinilai"))
