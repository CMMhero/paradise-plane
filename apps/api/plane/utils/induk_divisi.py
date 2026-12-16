# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: induk dan sub-item lintas project satu divisi
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Induk dan sub-item boleh berbeda project selama keduanya satu divisi.

Keputusan user 2026-12-15: tugas di IT SAP boleh jadi induk tugas di IT
Development, karena keduanya di bawah divisi IT. Tidak boleh lintas divisi.
Yang menautkan harus anggota aktif kedua project: departemen yang tidak bisa ia
buka juga tidak bisa ia tautkan. Project tanpa departemen hanya bisa menaut ke
dirinya sendiri.
"""

PESAN_BEDA_DIVISI = "Induk dan sub-item harus berada di departemen yang satu divisi."
PESAN_BUKAN_ANGGOTA = "Kamu bukan anggota departemen tugas itu, jadi tidak bisa menautkannya."


def project_satu_divisi(project_id):
    """Id project yang tugasnya boleh jadi induk atau sub-item tugas di `project_id`."""
    from plane.db.models import DepartemenProject  # noqa: PLC0415
    from plane.utils.hierarki import project_divisi  # noqa: PLC0415

    divisi_id = (
        DepartemenProject.objects.filter(project_id=project_id, departemen__deleted_at__isnull=True)
        .values_list("departemen__divisi_id", flat=True)
        .first()
    )
    return {str(p) for p in project_divisi(divisi_id)} | {str(project_id)}


def galat_tautan_induk(project_anak, project_induk, actor):
    """Pesan galat kalau `actor` tak boleh menautkan tugas di dua project ini, atau None."""
    from plane.db.models import ProjectMember  # noqa: PLC0415

    if str(project_anak) == str(project_induk):
        return None
    if str(project_induk) not in project_satu_divisi(project_anak):
        return PESAN_BEDA_DIVISI
    if actor is None:
        return PESAN_BUKAN_ANGGOTA
    keanggotaan = ProjectMember.objects.filter(
        project_id__in=[project_anak, project_induk], member=actor, is_active=True
    ).values_list("project_id", flat=True)
    if len(set(keanggotaan)) < 2:
        return PESAN_BUKAN_ANGGOTA
    return None
