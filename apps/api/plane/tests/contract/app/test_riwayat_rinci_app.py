# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: riwayat work item yang rinci
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Tes kontrak: riwayat work item menyebut APA yang berubah, bukan cuma bahwa ada yang berubah.

Dua sisi yang dijaga:
- PENCATATAN (`issue_activities_task`): baris baru membawa nama berkas, id
  lampiran/tautan, isi deskripsi terakhir, dan baris sub-work item di induknya.
- PEMBACAAN (`IssueActivityEndpoint` + `plane/utils/riwayat_rinci.py`): baris
  diberi `rincian` (ukuran/tipe/alamat lampiran, judul tautan, judul work item
  yang dirujuk) dan judul hanya muncul untuk work item yang boleh dilihat pembaca.
Baris lama (tanpa id/nama) tetap terbaca tanpa `rincian`.
"""

import json
from uuid import uuid4

import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from plane.bgtasks.issue_activities_task import (
    KOMENTAR_DESKRIPSI_AKHIR,
    create_attachment_activity,
    delete_attachment_activity,
    delete_issue_relation_activity,
    delete_link_activity,
    track_description,
    track_estimate_points,
    track_parent,
)
from plane.db.models import (
    Estimate,
    EstimatePoint,
    FileAsset,
    Issue,
    IssueActivity,
    IssueComment,
    IssueLink,
    Project,
    ProjectMember,
    State,
    User,
    WorkspaceMember,
)
from plane.utils.ekspor_riwayat import uraikan

URL = "/api/workspaces/{slug}/projects/{project_id}/issues/{issue_id}/history/"


def _orang(nama, workspace, role=15):
    unik = uuid4().hex[:8]
    orang = User.objects.create(email=f"{nama}-{unik}@paradise.test", username=f"{nama}_{unik}", display_name=nama)
    WorkspaceMember.objects.create(workspace=workspace, member=orang, role=role)
    return orang


def _klien(user):
    klien = APIClient()
    klien.force_authenticate(user=user)
    return klien


@pytest.fixture
def papan(db, workspace, create_user):
    project = Project.objects.create(name="Rinci", identifier="RC", workspace=workspace, created_by=create_user)
    ProjectMember.objects.create(project=project, member=create_user, role=20, is_active=True)
    State.objects.create(name="Todo", project=project, workspace=workspace, group="unstarted", default=True)
    return project


def _tugas(project, pembuat, nama="Tugas", **lain):
    tugas = Issue(name=nama, project=project, workspace=project.workspace, **lain)
    tugas.save(created_by_id=pembuat.id)
    return tugas


def _kode(tugas):
    return f"{tugas.project.identifier}-{tugas.sequence_id}"


def _jalankan(fungsi, tugas, actor, requested=None, current=None):
    """Panggil satu fungsi pencatat seperti `issue_activity` memanggilnya, lalu simpan barisnya.

    Fungsi `track_*` menerima dict (sudah diurai `update_issue_activity`); fungsi
    tingkat atas menerima string JSON dari view.
    """
    sudah_diurai = fungsi.__name__.startswith("track_")

    def _kirim(data):
        if sudah_diurai or data is None:
            return data
        return json.dumps(data)

    tertulis = []
    fungsi(
        requested_data=_kirim(requested),
        current_instance=_kirim(current),
        issue_id=str(tugas.id),
        project_id=str(tugas.project_id),
        workspace_id=str(tugas.workspace_id),
        actor_id=str(actor.id),
        issue_activities=tertulis,
        epoch=0,
    )
    return IssueActivity.objects.bulk_create(tertulis)


def _riwayat(klien, project, tugas):
    response = klien.get(
        URL.format(slug=project.workspace.slug, project_id=project.id, issue_id=tugas.id),
        {"activity_type": "issue-property"},
    )
    assert response.status_code == 200, getattr(response, "data", None)
    return response.data


def _lampiran(tugas, pembuat, nama="laporan.pdf", ukuran=2048, tipe="application/pdf"):
    return FileAsset.objects.create(
        attributes={"name": nama, "type": tipe, "size": ukuran},
        asset=f"{tugas.workspace_id}/{uuid4().hex}-{nama}",
        size=ukuran,
        workspace_id=tugas.workspace_id,
        project_id=tugas.project_id,
        issue_id=tugas.id,
        entity_type=FileAsset.EntityTypeContext.ISSUE_ATTACHMENT,
        is_uploaded=True,
        created_by=pembuat,
    )


def _data_lampiran(aset):
    return {"id": str(aset.id), "asset": aset.asset.name, "attributes": aset.attributes}


@pytest.mark.contract
class TestLampiran:
    def test_unggahan_mencatat_nama_berkas_bukan_alamat(self, papan, create_user):
        tugas = _tugas(papan, create_user)
        aset = _lampiran(tugas, create_user)

        (baris,) = _jalankan(create_attachment_activity, tugas, create_user, current=_data_lampiran(aset))

        assert baris.new_value == "laporan.pdf"
        assert str(baris.new_identifier) == str(aset.id)

    def test_penghapusan_mencatat_nama_dan_id(self, papan, create_user):
        tugas = _tugas(papan, create_user)
        aset = _lampiran(tugas, create_user)

        (baris,) = _jalankan(delete_attachment_activity, tugas, create_user, current=_data_lampiran(aset))

        assert baris.old_value == "laporan.pdf"
        assert str(baris.old_identifier) == str(aset.id)

    def test_pemanggil_lama_tanpa_data_tetap_tercatat(self, papan, create_user):
        tugas = _tugas(papan, create_user)

        (baris,) = _jalankan(delete_attachment_activity, tugas, create_user)

        assert baris.verb == "deleted" and baris.old_value is None and baris.old_identifier is None

    def test_riwayat_memberi_ukuran_tipe_dan_alamat_selama_berkas_ada(self, session_client, papan, create_user):
        tugas = _tugas(papan, create_user)
        aset = _lampiran(tugas, create_user)
        _jalankan(create_attachment_activity, tugas, create_user, current=_data_lampiran(aset))

        (baris,) = [b for b in _riwayat(session_client, papan, tugas) if b["field"] == "attachment"]

        lampiran = baris["rincian"]["lampiran"]
        assert lampiran["nama"] == "laporan.pdf"
        assert lampiran["ukuran"] == 2048
        assert lampiran["tipe"] == "application/pdf"
        assert lampiran["url"] == (
            f"/api/assets/v2/workspaces/{papan.workspace.slug}/projects/{papan.id}"
            f"/issues/{tugas.id}/attachments/{aset.id}/"
        )

    def test_berkas_yang_dihapus_tetap_bernama_tanpa_alamat(self, session_client, papan, create_user):
        tugas = _tugas(papan, create_user)
        aset = _lampiran(tugas, create_user)
        _jalankan(create_attachment_activity, tugas, create_user, current=_data_lampiran(aset))
        FileAsset.objects.filter(pk=aset.pk).update(is_deleted=True, deleted_at=timezone.now())
        _jalankan(delete_attachment_activity, tugas, create_user, current=_data_lampiran(aset))

        baris = [b for b in _riwayat(session_client, papan, tugas) if b["field"] == "attachment"]

        assert {b["verb"] for b in baris} == {"created", "deleted"}
        for b in baris:
            assert b["rincian"]["lampiran"]["nama"] == "laporan.pdf"
            assert b["rincian"]["lampiran"]["url"] is None

    def test_baris_lama_tanpa_id_tidak_diberi_rincian(self, session_client, papan, create_user):
        tugas = _tugas(papan, create_user)
        IssueActivity.objects.create(
            issue=tugas, actor=create_user, field="attachment", verb="deleted", project=papan, workspace=papan.workspace
        )

        (baris,) = [b for b in _riwayat(session_client, papan, tugas) if b["field"] == "attachment"]

        assert "rincian" not in baris

    def test_ekspor_menyebut_nama_berkas_yang_dihapus(self, papan, create_user):
        baris = {
            "field": "attachment",
            "verb": "deleted",
            "lama": "laporan.pdf",
            "baru": "",
            "new_identifier": None,
            "old_identifier": None,
            "issue_id": None,
        }
        assert uraikan(baris, "en", set(), {}).dari == "laporan.pdf"
        # Baris unggahan lama menyimpan alamat penyimpanan: tidak ditulis apa adanya.
        lama = {**baris, "verb": "created", "lama": "", "baru": "ws/abc-laporan.pdf"}
        assert uraikan(lama, "en", set(), {}).menjadi == "file"


@pytest.mark.contract
def test_tautan_yang_dihapus_masih_menyebut_judulnya(session_client, papan, create_user):
    tugas = _tugas(papan, create_user)
    tautan = IssueLink.objects.create(
        issue=tugas,
        url="https://contoh.test/spesifikasi",
        title="Spesifikasi",
        project=papan,
        workspace=papan.workspace,
    )
    data = {"id": str(tautan.id), "url": tautan.url, "title": tautan.title}
    tautan.delete()

    (baris,) = _jalankan(delete_link_activity, tugas, create_user, current=data)

    assert str(baris.old_identifier) == str(tautan.id)
    (dibaca,) = [b for b in _riwayat(session_client, papan, tugas) if b["field"] == "link"]
    assert dibaca["rincian"]["tautan"]["judul"] == "Spesifikasi"


@pytest.mark.contract
class TestIndukDanSubTugas:
    def test_mengganti_induk_dicatat_di_induk_lama_dan_baru(self, papan, create_user):
        induk_lama = _tugas(papan, create_user, "Induk lama")
        induk_baru = _tugas(papan, create_user, "Induk baru")
        anak = _tugas(papan, create_user, "Anak", parent=induk_lama)

        tertulis = _jalankan(
            track_parent,
            anak,
            create_user,
            requested={"parent_id": str(induk_baru.id)},
            current={"parent_id": str(induk_lama.id)},
        )

        per_tugas = {(str(b.issue_id), b.field, b.verb) for b in tertulis}
        assert (str(anak.id), "parent", "updated") in per_tugas
        assert (str(induk_lama.id), "sub_issue", "deleted") in per_tugas
        assert (str(induk_baru.id), "sub_issue", "created") in per_tugas
        (ditambah,) = [b for b in tertulis if b.issue_id == induk_baru.id]
        assert ditambah.new_value == _kode(anak) and ditambah.new_identifier == anak.id
        (dilepas,) = [b for b in tertulis if b.issue_id == induk_lama.id]
        assert dilepas.old_value == _kode(anak) and dilepas.old_identifier == anak.id

    def test_riwayat_menyebut_judul_induk_dan_sub_tugas(self, session_client, papan, create_user):
        induk = _tugas(papan, create_user, "Rencana kuartal")
        anak = _tugas(papan, create_user, "Survei vendor")
        _jalankan(track_parent, anak, create_user, requested={"parent_id": str(induk.id)}, current={"parent_id": None})

        (baris_anak,) = [b for b in _riwayat(session_client, papan, anak) if b["field"] == "parent"]
        assert baris_anak["rincian"]["tugas_baru"]["nama"] == "Rencana kuartal"
        assert baris_anak["rincian"]["tugas_baru"]["sequence_id"] == induk.sequence_id
        (baris_induk,) = [b for b in _riwayat(session_client, papan, induk) if b["field"] == "sub_issue"]
        assert baris_induk["rincian"]["tugas_baru"]["nama"] == "Survei vendor"

    def test_judul_work_item_privat_tidak_bocor(self, papan, create_user, workspace):
        rekan = _orang("rekan", workspace)
        ProjectMember.objects.create(project=papan, member=rekan, role=15, is_active=True)
        rahasia = _tugas(papan, create_user, "Rahasia direksi", is_private=True)
        anak = _tugas(papan, create_user, "Terbuka")
        _jalankan(
            track_parent, anak, create_user, requested={"parent_id": str(rahasia.id)}, current={"parent_id": None}
        )

        (baris,) = [b for b in _riwayat(_klien(rekan), papan, anak) if b["field"] == "parent"]

        assert "rincian" not in baris
        assert "Rahasia direksi" not in json.dumps(baris, default=str)


@pytest.mark.contract
def test_relasi_yang_dilepas_menunjuk_lawannya_di_kedua_sisi(session_client, papan, create_user):
    satu = _tugas(papan, create_user, "Satu")
    dua = _tugas(papan, create_user, "Dua")

    tertulis = _jalankan(
        delete_issue_relation_activity,
        satu,
        create_user,
        requested={"related_issue": str(dua.id), "relation_type": "relates_to"},
    )

    lawan = {str(b.issue_id): str(b.old_identifier) for b in tertulis}
    assert lawan == {str(satu.id): str(dua.id), str(dua.id): str(satu.id)}
    (baris_dua,) = [b for b in _riwayat(session_client, papan, dua) if b["field"] == "relates_to"]
    assert baris_dua["rincian"]["tugas_lama"]["nama"] == "Satu"


@pytest.mark.contract
def test_menghapus_estimasi_tercatat(papan, create_user):
    """Dulu `new_estimate.estimate.type` melempar saat estimasi dihapus, dan tidak ada baris sama sekali."""
    tugas = _tugas(papan, create_user)
    estimasi = Estimate.objects.create(name="Poin", type="points", project=papan, workspace=papan.workspace)
    poin = EstimatePoint.objects.create(estimate=estimasi, key=1, value="5", project=papan, workspace=papan.workspace)

    (baris,) = _jalankan(
        track_estimate_points,
        tugas,
        create_user,
        requested={"estimate_point": None},
        current={"estimate_point": str(poin.id)},
    )

    assert baris.verb == "removed"
    assert baris.field == "estimate_points"
    assert baris.old_value == "5"


@pytest.mark.contract
def test_deskripsi_yang_disunting_beruntun_menyimpan_isi_terakhir(papan, create_user):
    tugas = _tugas(papan, create_user)

    (baris,) = _jalankan(
        track_description,
        tugas,
        create_user,
        requested={"description_html": "<p>Ha</p>"},
        current={"description_html": "<p>Lama</p>"},
    )
    assert baris.comment == KOMENTAR_DESKRIPSI_AKHIR

    # Simpan-otomatis berikutnya oleh orang yang sama digabung ke baris yang sama.
    tambahan = _jalankan(
        track_description,
        tugas,
        create_user,
        requested={"description_html": "<p>Halo semua</p>"},
        current={"description_html": "<p>Ha</p>"},
    )

    assert tambahan == []
    baris.refresh_from_db()
    assert baris.old_value == "<p>Lama</p>"
    assert baris.new_value == "<p>Halo semua</p>"
    assert baris.comment == KOMENTAR_DESKRIPSI_AKHIR


@pytest.mark.contract
def test_komentar_yang_dihapus_muncul_di_riwayat_yang_dibuat_tidak(session_client, papan, create_user):
    tugas = _tugas(papan, create_user)
    komentar = IssueComment.objects.create(
        issue=tugas, actor=create_user, comment_html="<p>x</p>", project=papan, workspace=papan.workspace
    )
    for verb in ("created", "updated", "deleted"):
        IssueActivity.objects.create(
            issue=tugas,
            actor=create_user,
            field="comment",
            verb=verb,
            issue_comment=komentar,
            project=papan,
            workspace=papan.workspace,
        )

    baris = [b for b in _riwayat(session_client, papan, tugas) if b["field"] == "comment"]

    assert [b["verb"] for b in baris] == ["deleted"]
