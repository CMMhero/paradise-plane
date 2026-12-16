# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: induk/sub-item ke tugas selesai dan lintas project satu divisi
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.
# ruff: noqa: F811  (fixture `org`/`p29` diimpor lalu dipakai sebagai parameter, pola pytest)

"""Keputusan user 2026-12-15.

1. Tugas yang selesai boleh jadi induk atau sub-item tugas lain. Isinya tetap terkunci.
2. Induk dan sub-item boleh berbeda project kalau keduanya satu divisi dan
   penautnya anggota aktif kedua project. Lintas divisi ditolak.

Bentuk uji = fixture `p29`. P1 (SMT1) dan P2 (SMT2) satu divisi Sales;
`staf_lain` dan `manager` anggota keduanya, `sup1` hanya P1. P3 di divisi IT.
"""

import pytest
from rest_framework import status

from plane.db.models import Departemen, DepartemenProject, Divisi, Issue, IssueAssignee, Project, ProjectMember
from plane.tests.contract.app.test_jenjang_p29_app import (  # noqa: F401
    URL_SUB,
    _patch,
    _selesai,
    _tugas,
    _url,
    p29,
)
from plane.tests.contract.app.test_persetujuan_manager_app import (  # noqa: F401
    URL_ISSUES,
    _klien,
    _states,
    org,
)
from plane.utils.induk_divisi import PESAN_BEDA_DIVISI, PESAN_BUKAN_ANGGOTA

pytestmark = [pytest.mark.contract, pytest.mark.django_db]

URL_CARI = "/api/workspaces/{slug}/projects/{project_id}/search-issues/"


def _states_di(org, project):
    """`_states` sekali per project: pemanggilan kedua tidak melihat Triage (manager State menyaringnya)."""
    per_project = org.__dict__.setdefault("states_per_project", {})
    if project.id not in per_project:
        per_project[project.id] = _states(org.ws, project)
    return per_project[project.id]


def _tugas_di(org, project, pembuat, assignees, nama):
    states = _states_di(org, project)
    issue = Issue(name=nama, workspace=org.ws, project=project, state=states["started"])
    issue.save(created_by_id=pembuat.id)
    for a in assignees:
        IssueAssignee.objects.create(issue=issue, assignee=a, project=project, workspace=org.ws)
    return issue


def _p3_divisi_it(org):
    """Project di divisi lain; `staf_lain` dan `manager` dijadikan anggota supaya penolakannya dari divisi."""
    it = Divisi.objects.create(workspace=org.ws, kode="IT", nama="IT")
    dev = Departemen.objects.create(workspace=org.ws, divisi=it, kode="ITDEV", nama="IT Development")
    p3 = Project.objects.create(name="IT Dev", identifier="P3", workspace=org.ws)
    DepartemenProject.objects.create(workspace=org.ws, departemen=dev, project=p3)
    for u in (org.staf_lain, org.manager):
        ProjectMember.objects.update_or_create(
            project=p3, member=u, workspace=org.ws, defaults={"role": 15, "is_active": True}
        )
    return p3


def _assignees(issue):
    return set(IssueAssignee.objects.filter(issue=issue).values_list("assignee_id", flat=True))


class TestTautanKeTugasSelesai:
    def test_tugas_baru_berinduk_tugas_selesai(self, p29):
        induk, _ = _selesai(p29)
        respon = _klien(p29.sup1).post(
            _url(URL_ISSUES, p29), {"name": "Lanjutan", "parent_id": str(induk.id)}, format="json"
        )
        assert respon.status_code == status.HTTP_201_CREATED, getattr(respon, "data", None)
        assert Issue.objects.get(pk=respon.data["id"]).parent_id == induk.id
        assert _assignees(induk) == {p29.staf.id}, "induk selesai tidak ketambahan assignee"

    def test_tugas_selesai_dipasang_dan_dilepas_sebagai_sub_item(self, p29):
        induk = _tugas(p29, p29.sup1, [p29.staf], nama="Induk terbuka")
        anak, _ = _selesai(p29)
        klien = _klien(p29.sup1)
        pasang = klien.post(_url(URL_SUB, p29, induk), {"sub_issue_ids": [str(anak.id)]}, format="json")
        assert pasang.status_code == status.HTTP_200_OK, getattr(pasang, "data", None)
        assert Issue.objects.get(pk=anak.pk).parent_id == induk.id

        lepas = _patch(klien, p29, anak, {"parent_id": None})
        assert lepas.status_code == status.HTTP_200_OK, getattr(lepas, "data", None)
        assert Issue.objects.get(pk=anak.pk).parent_id is None

    def test_isi_tugas_selesai_tetap_terkunci(self, p29):
        anak, _ = _selesai(p29)
        induk = _tugas(p29, p29.sup1, [p29.staf], nama="Induk")
        campur = _patch(_klien(p29.sup1), p29, anak, {"parent_id": str(induk.id), "name": "Diam-diam"})
        assert campur.status_code == status.HTTP_403_FORBIDDEN
        assert Issue.objects.get(pk=anak.pk).name != "Diam-diam"


class TestLintasProject:
    def test_induk_dari_departemen_lain_satu_divisi(self, p29):
        induk = _tugas(p29, p29.staf_lain, [p29.staf_lain], nama="Task IT SAP")
        _states_di(p29, p29.p2)
        respon = _klien(p29.staf_lain).post(
            _url(URL_ISSUES, p29, project=p29.p2), {"name": "Task IT Dev", "parent_id": str(induk.id)}, format="json"
        )
        assert respon.status_code == status.HTTP_201_CREATED, getattr(respon, "data", None)
        anak = Issue.objects.get(pk=respon.data["id"])
        assert (anak.project_id, anak.parent_id) == (p29.p2.id, induk.id)

    def test_penaut_harus_anggota_kedua_project(self, p29):
        induk = _tugas_di(p29, p29.p2, p29.staf_lain, [p29.staf_lain], "Di P2")
        respon = _klien(p29.sup1).post(
            _url(URL_ISSUES, p29), {"name": "Di P1", "parent_id": str(induk.id)}, format="json"
        )
        assert respon.status_code == status.HTTP_400_BAD_REQUEST
        assert PESAN_BUKAN_ANGGOTA in str(respon.data)

    def test_lintas_divisi_ditolak(self, p29):
        p3 = _p3_divisi_it(p29)
        induk = _tugas(p29, p29.staf_lain, [p29.staf_lain], nama="Sales")
        _states_di(p29, p3)
        buat = _klien(p29.staf_lain).post(
            _url(URL_ISSUES, p29, project=p3), {"name": "IT", "parent_id": str(induk.id)}, format="json"
        )
        assert buat.status_code == status.HTTP_400_BAD_REQUEST
        assert PESAN_BEDA_DIVISI in str(buat.data)

        anak = _tugas_di(p29, p3, p29.manager, [p29.manager], "IT lama")
        sub = _klien(p29.manager).post(_url(URL_SUB, p29, induk), {"sub_issue_ids": [str(anak.id)]}, format="json")
        assert sub.status_code == status.HTTP_400_BAD_REQUEST
        assert Issue.objects.get(pk=anak.pk).parent_id is None

    def test_pencarian_induk_selingkup_divisi(self, p29):
        p3 = _p3_divisi_it(p29)
        satu_divisi = _tugas(p29, p29.staf_lain, [p29.staf_lain], nama="Kandidat P1")
        beda_divisi = _tugas_di(p29, p3, p29.staf_lain, [p29.staf_lain], "Kandidat P3")
        sendiri = _tugas_di(p29, p29.p2, p29.staf_lain, [p29.staf_lain], "Tugas ini")
        respon = _klien(p29.staf_lain).get(
            _url(URL_CARI, p29, project=p29.p2), {"parent": "true", "issue_id": str(sendiri.id)}
        )
        assert respon.status_code == status.HTTP_200_OK
        ids = {r["id"] for r in respon.json()}
        assert str(satu_divisi.id) in ids
        assert str(beda_divisi.id) not in ids

    def test_assignee_naik_hanya_yang_anggota_project_induk(self, p29):
        induk = _tugas(p29, p29.manager, [p29.staf_lain], nama="Induk P1")
        anak = _tugas_di(p29, p29.p2, p29.manager, [p29.staf_lain, p29.sup2], "Anak P2")
        respon = _klien(p29.manager).post(
            _url(URL_SUB, p29, induk), {"sub_issue_ids": [str(anak.id)]}, format="json"
        )
        assert respon.status_code == status.HTTP_200_OK, getattr(respon, "data", None)
        assert p29.sup2.id not in _assignees(induk), "sup2 bukan anggota P1"
        assert p29.staf_lain.id in _assignees(induk)
