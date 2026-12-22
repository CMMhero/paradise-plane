# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: AI membuat banyak work item sekaligus
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Tes kontrak `POST .../projects/<id>/ai-work-items/`. Claude selalu di-mock.

Yang dijaga: endpoint hanya mengusulkan (tidak ada work item atau draft yang lahir),
hanya anggota project yang boleh memanggil, prompt hanya memuat pilihan project itu,
id karangan Claude dibuang, dan galat disajikan sebagai kode yang bisa diterjemahkan web.
"""

# Python imports
import json
from unittest.mock import patch
from uuid import uuid4

# Third party imports
import pytest
from rest_framework import status
from rest_framework.test import APIClient

# Module imports
from plane.db.models import DraftIssue, Issue, Label, Project, ProjectMember, State, User, WorkspaceMember
from plane.utils.ai_work_items import SYSTEM_PROMPT_ISI
from plane.utils.claude import ClaudeBerhenti, KonfigurasiClaude

URL = "/api/workspaces/{slug}/projects/{project_id}/ai-work-items/"
KONFIGURASI = KonfigurasiClaude(api_key="sk-ant-test", model="claude-opus-5-5")
MINTA = "plane.app.views.external.ai_work_items.minta_json"
KONFIG = "plane.app.views.external.ai_work_items.konfigurasi_claude"


def _orang(workspace, nama, peran=15):
    unik = uuid4().hex[:8]
    user = User.objects.create(email=f"{nama}-{unik}@plane.so", username=f"{nama}_{unik}", display_name=nama)
    WorkspaceMember.objects.create(workspace=workspace, member=user, role=peran)
    return user


def _klien(user):
    klien = APIClient()
    klien.force_authenticate(user=user)
    return klien


@pytest.fixture
def org(db, workspace, create_user):
    rina = _orang(workspace, "rina")
    luar = _orang(workspace, "luar")
    project = Project.objects.create(name="Gudang", identifier="GUD", workspace=workspace)
    lain = Project.objects.create(name="Lain", identifier="LAN", workspace=workspace)
    for user in (create_user, rina):
        ProjectMember.objects.create(project=project, member=user, workspace=workspace, role=15)
    ProjectMember.objects.create(project=lain, member=luar, workspace=workspace, role=15)
    todo = State.objects.create(name="Todo", group="unstarted", color="#000", project=project, workspace=workspace)
    label = Label.objects.create(name="Gudang-label", project=project, workspace=workspace)
    label_lain = Label.objects.create(name="RahasiaLain", project=lain, workspace=workspace)
    return {
        "admin": create_user,
        "rina": rina,
        "luar": luar,
        "project": project,
        "todo": todo,
        "label": label,
        "label_lain": label_lain,
    }


def _jawaban(*items):
    return json.dumps({"items": list(items)})


def _item(**ubah):
    dasar = {
        "title": "Hitung stok",
        "description": "Cek rak A",
        "priority": "high",
        "state_id": None,
        "label_ids": [],
        "assignee_ids": [],
        "module_ids": [],
        "parent_id": None,
        "estimate_point_id": None,
        "start_date": None,
        "target_date": None,
    }
    return {**dasar, **ubah}


def _post(user, slug, project, **isi):
    return _klien(user).post(URL.format(slug=slug, project_id=project.id), isi, format="json")


@pytest.mark.contract
class TestAkses:
    def test_bukan_anggota_project_ditolak(self, org, workspace):
        with patch(KONFIG, return_value=KONFIGURASI), patch(MINTA) as minta:
            response = _post(org["luar"], workspace.slug, org["project"], prompt="buat tugas")
        assert response.status_code == status.HTTP_403_FORBIDDEN
        minta.assert_not_called()

    def test_belum_disiapkan_400(self, org, workspace):
        with patch(KONFIG, return_value=None):
            response = _post(org["admin"], workspace.slug, org["project"], prompt="buat tugas")
        assert response.status_code == status.HTTP_400_BAD_REQUEST
        assert response.data["code"] == "llm_not_configured"

    def test_prompt_kosong_400(self, org, workspace):
        with patch(KONFIG, return_value=KONFIGURASI):
            response = _post(org["admin"], workspace.slug, org["project"], prompt="   ")
        assert response.status_code == status.HTTP_400_BAD_REQUEST
        assert response.data["code"] == "prompt_required"


@pytest.mark.contract
class TestUsulan:
    def test_hanya_mengusulkan_dan_membuang_id_karangan(self, org, workspace):
        jawaban = _jawaban(
            _item(
                state_id=str(org["todo"].id),
                label_ids=[str(org["label"].id), str(org["label_lain"].id)],
                assignee_ids=[str(org["rina"].id), str(org["luar"].id)],
                description="<b>tebal</b>",
            ),
            _item(title="Kirim laporan", target_date="2026-12-11"),
        )
        with patch(KONFIG, return_value=KONFIGURASI), patch(MINTA, return_value=jawaban):
            response = _post(org["admin"], workspace.slug, org["project"], prompt="1. hitung stok\n2. kirim laporan")

        assert response.status_code == status.HTTP_200_OK
        satu, dua = response.data["items"]
        assert satu["state_id"] == str(org["todo"].id)
        assert satu["label_ids"] == [str(org["label"].id)]
        assert satu["assignee_ids"] == [str(org["rina"].id)]
        assert satu["description_html"] == "<p>&lt;b&gt;tebal&lt;/b&gt;</p>"
        assert satu["description"] == "<b>tebal</b>"
        assert dua["target_date"] == "2026-12-11"
        assert response.data["parents"] == []
        assert response.data["model"] == "claude-opus-5-5"
        # Tidak ada work item atau draft yang lahir: pembuatan lewat endpoint yang ada.
        assert not Issue.objects.exists()
        assert not DraftIssue.objects.exists()

    def test_prompt_hanya_memuat_pilihan_project_itu(self, org, workspace):
        with patch(KONFIG, return_value=KONFIGURASI), patch(MINTA, return_value=_jawaban(_item())) as minta:
            _post(
                org["admin"],
                workspace.slug,
                org["project"],
                prompt="buat tugas",
                current={"name": "Judul awal", "bukan_kunci": "x"},
            )
        pesan = minta.call_args.kwargs["pesan_user"]
        assert "Gudang-label" in pesan
        assert "RahasiaLain" not in pesan
        assert str(org["rina"].id) in pesan
        assert str(org["luar"].id) not in pesan
        assert "Judul awal" in pesan
        assert "bukan_kunci" not in pesan
        assert "Today: 2026-" in pesan


@pytest.mark.contract
class TestIsiFormulir:
    def test_satu_usulan_tanpa_judul_dan_id_karangan(self, org, workspace):
        jawaban = _jawaban(
            _item(
                title="Judul lain",
                state_id=str(org["todo"].id),
                label_ids=[str(org["label"].id), str(org["label_lain"].id)],
                assignee_ids=[str(org["luar"].id)],
            )
        )
        with patch(KONFIG, return_value=KONFIGURASI), patch(MINTA, return_value=jawaban) as minta:
            response = _post(
                org["admin"],
                workspace.slug,
                org["project"],
                mode="fill",
                current={"name": "Hitung stok gudang", "description_html": "<p>rak A</p>"},
            )

        assert response.status_code == status.HTTP_200_OK
        usulan = response.data["suggestion"]
        assert "name" not in usulan
        assert "parent_index" not in usulan
        # State yang jelas disebut boleh diusulkan; web hanya memakainya kalau formulir kosong.
        assert usulan["state_id"] == str(org["todo"].id)
        assert usulan["parent_id"] is None
        assert usulan["relations"] == []
        assert usulan["label_ids"] == [str(org["label"].id)]
        assert usulan["assignee_ids"] == []
        assert usulan["priority"] == "high"
        assert usulan["description_html"] == "<p>Cek rak A</p>"
        assert response.data["model"] == "claude-opus-5-5"
        assert minta.call_args.kwargs["system"] == SYSTEM_PROMPT_ISI
        pesan = minta.call_args.kwargs["pesan_user"]
        assert pesan.endswith("Title: Hitung stok gudang\nDescription: rak A\n</request>")
        assert not Issue.objects.exists()

    def test_tanpa_judul_400_tanpa_memanggil_claude(self, org, workspace):
        with patch(KONFIG, return_value=KONFIGURASI), patch(MINTA) as minta:
            response = _post(org["admin"], workspace.slug, org["project"], mode="fill", current={"name": "  "})
        assert response.status_code == status.HTTP_400_BAD_REQUEST
        assert response.data["code"] == "title_required"
        minta.assert_not_called()


@pytest.mark.contract
class TestGalat:
    @pytest.mark.parametrize(
        ("galat", "kode", "status_http"),
        [
            (ClaudeBerhenti("refusal"), "llm_refused", status.HTTP_422_UNPROCESSABLE_ENTITY),
            (ClaudeBerhenti("max_tokens"), "llm_truncated", status.HTTP_422_UNPROCESSABLE_ENTITY),
        ],
    )
    def test_berhenti_dipetakan_ke_kode(self, org, workspace, galat, kode, status_http):
        with patch(KONFIG, return_value=KONFIGURASI), patch(MINTA, side_effect=galat):
            response = _post(org["admin"], workspace.slug, org["project"], prompt="buat tugas")
        assert response.status_code == status_http
        assert response.data["code"] == kode

    def test_jawaban_bukan_json_502(self, org, workspace):
        with patch(KONFIG, return_value=KONFIGURASI), patch(MINTA, return_value="bukan json"):
            response = _post(org["admin"], workspace.slug, org["project"], prompt="buat tugas")
        assert response.status_code == status.HTTP_502_BAD_GATEWAY
        assert response.data["code"] == "llm_invalid"

    def test_tanpa_item_422(self, org, workspace):
        with patch(KONFIG, return_value=KONFIGURASI), patch(MINTA, return_value=_jawaban()):
            response = _post(org["admin"], workspace.slug, org["project"], prompt="halo")
        assert response.status_code == status.HTTP_422_UNPROCESSABLE_ENTITY
        assert response.data["code"] == "no_items"


@pytest.mark.contract
class TestKandidatWorkItem:
    def test_rujukan_divalidasi_ke_project_itu(self, org, workspace):
        lama = Issue.objects.create(name="Audit stok", project=org["project"], workspace=workspace, state=org["todo"])
        ref = f"GUD-{lama.sequence_id}"
        jawaban = _jawaban(
            _item(
                parent_id=str(lama.id),
                relations=[
                    {"type": "blocked_by", "item_id": str(lama.id), "item_number": None},
                    {"type": "relates_to", "item_id": str(uuid4()), "item_number": None},
                ],
            ),
            _item(title="Anak", parent_item_number=1),
        )
        with patch(KONFIG, return_value=KONFIGURASI), patch(MINTA, return_value=jawaban) as minta:
            response = _post(org["admin"], workspace.slug, org["project"], prompt=f"lanjutan {ref.lower()}")
        assert response.status_code == status.HTTP_200_OK
        satu, dua = response.data["items"]
        assert satu["parent_id"] == str(lama.id)
        assert satu["relations"] == [{"relation_type": "blocked_by", "issue_id": str(lama.id), "index": None}]
        assert dua["parent_index"] == 0
        kandidat = response.data["parents"][0]
        assert kandidat["id"] == str(lama.id)
        assert kandidat["ref"] == ref
        assert kandidat["state_name"] == "Todo"
        assert ref in minta.call_args.kwargs["pesan_user"]
