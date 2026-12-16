# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: assignee anak naik ke induk dan module
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Assignee sub-work item otomatis ikut jadi assignee induknya dan anggota module-nya.

Keputusan user 2026-11-12: orang yang mengerjakan sebagian sebuah tugas ikut
tercatat di tugas induknya (berantai ke atas) dan di module tempat tugas-tugas
itu berada, tanpa ada yang menambahkan tangan.

Aturan:

* Hanya MENAMBAH. Melepas assignee dari anak tidak mencabutnya dari induk: induk
  bisa saja dipegang orang itu karena alasan lain, dan menebaknya berarti
  menghapus data.
* Berlaku untuk seluruh rantai induk (anak, induk, kakek, ...), dengan batas
  kedalaman dan penjaga siklus.
* Module: anggota module = assignee semua tugas di rantai itu yang berada di
  module tersebut. Module milik induk ikut, karena induk kini ditugaskan ke
  orang itu juga.
* Sengaja TIDAK melewati gerbang penugasan hierarki (`galat_penugasan`): ini
  turunan dari penugasan yang sudah lolos gerbang pada anaknya, bukan penugasan
  baru oleh seseorang.
* Kecuali satu aturan: orang yang tidak bisa ditugaskan langsung oleh pelaku
  karena jenjangnya di atas pelaku (`atasan_di_antara`) tidak dinaikkan ke induk.
  Tanpa itu, staf yang memasang sub-item milik atasannya ke tugas induk diam-diam
  menugaskan atasannya ke induk itu. Naiknya tetap terjadi saat atasan sendiri
  yang memicunya.
* Induk boleh di project lain yang satu divisi (`induk_divisi.py`). Hanya orang
  yang anggota aktif project induk yang naik, dan induk yang selesai terkunci
  (P29) dilewati: tautan ke tugas selesai tidak mengubah isinya.

Dipanggil sesudah assignee, induk, atau module sebuah tugas berubah (serializer
buat/ubah tugas, tambah sub-work item, tambah tugas ke module). Idempoten dan
murah: dua baca, tulis hanya yang belum ada.
"""

from django.db import IntegrityError

BATAS_KEDALAMAN = 20


def _rantai(issue_id):
    """[issue, induk, kakek, ...] sebagai baris (id, parent_id, project_id, workspace_id, created_by_id)."""
    from plane.db.models import Issue  # noqa: PLC0415

    hasil, terlihat, kini = [], set(), issue_id
    while kini is not None and kini not in terlihat and len(hasil) <= BATAS_KEDALAMAN:
        terlihat.add(kini)
        baris = (
            Issue.objects.filter(pk=kini)
            .values_list("id", "parent_id", "project_id", "workspace_id", "created_by_id")
            .first()
        )
        if baris is None:
            break
        hasil.append(baris)
        kini = baris[1]
    return hasil


def naikkan_assignee(issue_id, actor):
    """Sebarkan assignee `issue_id` ke induknya dan ke module-module di rantai itu.

    `actor` = orang yang tindakannya memicu kenaikan ini (None = tanpa pelaku,
    dihitung Staf). Mengembalikan (jumlah assignee induk ditambah, jumlah anggota
    module ditambah).
    """
    from plane.db.models import Issue, IssueAssignee, ModuleIssue, ModuleMember, ProjectMember  # noqa: PLC0415
    from plane.utils import aturan  # noqa: PLC0415
    from plane.utils.atasan import atasan_di_antara  # noqa: PLC0415
    from plane.utils.aturan.area_tugas import BUBBLE_SUBITEM_ASSIGNEES  # noqa: PLC0415
    from plane.utils.kunci_selesai import tugas_terkunci  # noqa: PLC0415

    if not aturan.get_bool(BUBBLE_SUBITEM_ASSIGNEES):
        return 0, 0
    rantai = _rantai(issue_id)
    if not rantai:
        return 0, 0
    asal = set(IssueAssignee.objects.filter(issue_id=issue_id).values_list("assignee_id", flat=True))
    if not asal:
        return 0, 0

    terkunci = {
        i.id
        for i in Issue.objects.filter(id__in=[b[0] for b in rantai[1:]]).select_related("state")
        if tugas_terkunci(i)
    }
    ditambah_induk = 0
    for induk_id, _, project_id, workspace_id, pembuat_id in rantai[1:]:
        if induk_id in terkunci:
            continue
        ada = set(IssueAssignee.objects.filter(issue_id=induk_id).values_list("assignee_id", flat=True))
        baru = asal - ada
        baru -= atasan_di_antara(actor, workspace_id, project_id, baru)
        baru &= set(
            ProjectMember.objects.filter(project_id=project_id, member_id__in=baru, is_active=True).values_list(
                "member_id", flat=True
            )
        )
        if not baru:
            continue
        try:
            IssueAssignee.objects.bulk_create(
                [
                    IssueAssignee(
                        issue_id=induk_id,
                        assignee_id=uid,
                        project_id=project_id,
                        workspace_id=workspace_id,
                        created_by_id=pembuat_id,
                        updated_by_id=pembuat_id,
                    )
                    for uid in baru
                ],
                ignore_conflicts=True,
            )
        except IntegrityError:
            continue
        ditambah_induk += len(baru)

    ditambah_module = 0
    ids_rantai = [b[0] for b in rantai]
    module_ke_proj = {
        module_id: (project_id, workspace_id)
        for module_id, project_id, workspace_id in ModuleIssue.objects.filter(issue_id__in=ids_rantai).values_list(
            "module_id", "project_id", "workspace_id"
        )
    }
    for module_id, (project_id, workspace_id) in module_ke_proj.items():
        ada = set(ModuleMember.objects.filter(module_id=module_id).values_list("member_id", flat=True))
        baru = asal - ada
        baru &= set(
            ProjectMember.objects.filter(project_id=project_id, member_id__in=baru, is_active=True).values_list(
                "member_id", flat=True
            )
        )
        if not baru:
            continue
        try:
            ModuleMember.objects.bulk_create(
                [
                    ModuleMember(module_id=module_id, member_id=uid, project_id=project_id, workspace_id=workspace_id)
                    for uid in baru
                ],
                ignore_conflicts=True,
            )
        except IntegrityError:
            continue
        ditambah_module += len(baru)
    return ditambah_induk, ditambah_module
