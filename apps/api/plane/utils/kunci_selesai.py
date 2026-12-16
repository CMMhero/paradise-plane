# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: tugas selesai terkunci (P29, keputusan 6)
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Tugas di status `completed` tidak bisa diubah oleh siapa pun, admin dan Super Admin termasuk.

Perubahan yang boleh: membuka kembali (memindahkan status keluar dari selesai, tanpa
perubahan lain di permintaan yang sama) dan menautkan induk/sub-item. Tautan induk
bukan isi tugas: keputusan user 2026-12-15, tugas baru boleh merujuk tugas yang sudah
selesai sebagai induknya alih-alih menduplikasinya, dan tugas selesai boleh dipasang
atau dilepas sebagai sub-item. Yang boleh membuka
kembali: Super Admin, admin workspace, dan atasan (REOPEN_MIN_LEVEL ke atas, bawaan
Supervisor) yang semua assignee-nya bawahannya. Leader tidak: ia tidak menyetujui,
jadi ia juga tidak membatalkan hasil persetujuan.

Kuncinya sendiri bisa dimatikan di God Mode (LOCK_COMPLETED_TASKS). Pemeriksa kunci
memakai `tugas_terkunci`, bukan `tugas_selesai`: yang kedua hanya fakta statusnya.

Kenapa tidak bergantung pada katup gerbang hierarki: kunci ini bukan tangga
jenjang, ia sifat tugas yang sudah selesai. Alur persetujuan (setujui ke selesai,
tolak ke In Progress) menulis langsung lewat `_pindahkan_tugas` dan tidak lewat sini.
"""

from plane.utils import aturan
from plane.utils.aturan.area_tugas import LOCK_COMPLETED_TASKS, REOPEN_MIN_LEVEL

PESAN_TERKUNCI = (
    "Tugas ini sudah selesai dan dikunci. Buka kembali tugasnya (pindahkan statusnya "
    "keluar dari selesai) sebelum mengubah apa pun."
)
PESAN_BUKA_SAJA = "Tugas yang selesai hanya bisa dibuka kembali. Simpan perubahan status dulu, baru ubah yang lain."
PESAN_TAK_BOLEH_BUKA = (
    "Tugas yang selesai hanya bisa dibuka kembali oleh atasan assignee-nya, admin workspace, atau Super Admin."
)

# Kunci yang boleh ikut terkirim bersama pembukaan kembali: urutan kartu saat
# diseret antarkolom papan, bukan isi tugas.
_KUNCI_BUKA = frozenset({"state_id", "state", "sort_order"})
# Isi PATCH yang hanya menautkan atau melepas induk, sah selama tugasnya selesai.
KUNCI_INDUK = frozenset({"parent_id", "parent"})


def tugas_selesai(issue):
    """True kalau status tugas ini berada di grup `completed`."""
    if issue is None or getattr(issue, "state_id", None) is None:
        return False
    return getattr(issue.state, "group", None) == "completed"


def tugas_terkunci(issue):
    """True kalau `issue` selesai DAN kunci tugas selesai menyala di God Mode."""
    return tugas_selesai(issue) and aturan.get_bool(LOCK_COMPLETED_TASKS)


# Nilai `hak_buka_kembali`: semua tugas selesai di project itu, atau hanya yang
# semua assignee-nya bawahan pelaku. None = tidak bisa membuka kembali.
BUKA_SEMUA = "semua"
BUKA_BAWAHAN = "bawahan"


def hak_buka_kembali(actor, workspace_id, project_id):
    """BUKA_SEMUA, BUKA_BAWAHAN, atau None untuk `actor` di project ini.

    Satu jawaban untuk `boleh_buka_kembali` dan untuk `bisa-ditugaskan/` (klien
    menyembunyikan pilihan status), supaya keduanya tidak berbeda pendapat.
    """
    from plane.utils.hierarki import adalah_admin_penuh, divisi_diawasi, tingkat_anggota  # noqa: PLC0415

    if actor is None or getattr(actor, "is_anonymous", True):
        return None
    if adalah_admin_penuh(actor, workspace_id):
        return BUKA_SEMUA
    tingkat = tingkat_anggota(actor.id, workspace_id, project_id)
    if tingkat is None or tingkat < aturan.get_int(REOPEN_MIN_LEVEL):
        return None
    if str(project_id) not in {str(p) for p in divisi_diawasi(actor.id, workspace_id)}:
        return None
    return BUKA_BAWAHAN


def boleh_buka_kembali(actor, issue):
    """Super Admin, admin workspace, atau REOPEN_MIN_LEVEL+ yang semua assignee-nya bawahannya."""
    from plane.utils.hierarki import _bawahan_ids  # noqa: PLC0415

    hak = hak_buka_kembali(actor, issue.workspace_id, issue.project_id)
    if hak != BUKA_BAWAHAN:
        return hak == BUKA_SEMUA
    assignee_ids = set(issue.issue_assignee.values_list("assignee_id", flat=True))
    return assignee_ids <= _bawahan_ids(actor.id, issue.workspace_id, issue.project_id)


def _status_tujuan(issue, perubahan):
    nilai = perubahan.get("state_id", perubahan.get("state"))
    return getattr(nilai, "pk", nilai)


def galat_tugas_selesai(issue, actor, perubahan=None):
    """Pesan galat kalau `issue` selesai dan permintaan ini bukan pembukaan kembali atau tautan induk.

    `perubahan` = isi PATCH. None = penulisan apa pun selain status (komentar,
    tautan, lampiran, ...), yang selalu ditolak selama tugasnya selesai.
    """
    if not tugas_terkunci(issue):
        return None
    if not hasattr(perubahan, "get"):
        return PESAN_TERKUNCI
    if perubahan.keys() and set(perubahan.keys()) <= KUNCI_INDUK:
        return None
    tujuan = _status_tujuan(issue, perubahan)
    if tujuan is None or str(tujuan) == str(issue.state_id):
        return PESAN_TERKUNCI

    from plane.db.models import State  # noqa: PLC0415

    grup = State.objects.filter(pk=tujuan, project_id=issue.project_id).values_list("group", flat=True).first()
    if grup is None or grup == "completed":
        return PESAN_TERKUNCI
    if set(perubahan.keys()) - _KUNCI_BUKA:
        return PESAN_BUKA_SAJA
    if not boleh_buka_kembali(actor, issue):
        return PESAN_TAK_BOLEH_BUKA
    return None
