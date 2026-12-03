# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: laporan progres per orang
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Tes kontrak laporan progres (`/laporan-progres/`). Claude selalu di-mock.

Yang dijaga:

1. Wewenang: diri sendiri boleh, orang di luar jangkauan 403, laporan milik orang
   lain 404 (detail maupun xlsx), Claude belum disiapkan 400 `llm_not_configured`.
2. POST tidak dobel: laporan yang masih antre/diproses dikembalikan apa adanya,
   yang basi (> 15 menit) atau sudah selesai diantrekan ulang dengan percobaan baru.
3. Aturan pemilihan tugas dan tanggal kerjanya, dengan batas hari kantor (WIB).
4. Task: percobaan basi tidak pernah menulis, kegagalan tercatat sebagai `failed`.
"""

from datetime import date, datetime, timedelta
from unittest.mock import patch
from uuid import uuid4
from zoneinfo import ZoneInfo

import pytest
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient

from plane.bgtasks.laporan_progres_task import buat_laporan_progres
from plane.db.models import (
    Issue,
    IssueActivity,
    IssueAssignee,
    IssueComment,
    LaporanProgres,
    Project,
    ProjectMember,
    State,
    StateGroup,
    STATUS_LAPORAN_ANTRE,
    STATUS_LAPORAN_DIPROSES,
    STATUS_LAPORAN_GAGAL,
    STATUS_LAPORAN_SELESAI,
    User,
    WorkspaceMember,
)
from plane.utils.claude import KonfigurasiClaude
from plane.utils.laporan_progres import GagalLaporan, hasilkan_laporan, pilih_tugas, tanggal_kerja

URL = "/api/workspaces/{slug}/laporan-progres/"
URL_DETAIL = "/api/workspaces/{slug}/laporan-progres/{id}/"
URL_XLSX = "/api/workspaces/{slug}/laporan-progres/{id}/xlsx/"
WIB = ZoneInfo("Asia/Jakarta")
KONFIGURASI = KonfigurasiClaude(api_key="sk-ant-test", model="claude-opus-5-5")
MULAI, SAMPAI = date(2026, 11, 2), date(2026, 11, 8)

SELESAI = StateGroup.COMPLETED.value
JALAN = StateGroup.STARTED.value
BATAL = StateGroup.CANCELLED.value


def _wib(bulan, hari, jam=12, menit=0):
    return datetime(2026, bulan, hari, jam, menit, tzinfo=WIB)


def _orang(workspace, nama, peran=15):
    unik = uuid4().hex[:8]
    user = User.objects.create(email=f"{nama}-{unik}@plane.so", username=f"{nama}_{unik}", display_name=nama)
    WorkspaceMember.objects.create(workspace=workspace, member=user, role=peran)
    return user


def _klien(user):
    klien = APIClient()
    klien.force_authenticate(user=user)
    return klien


def _tugas(project, states, grup, orang, nama, dibuat, selesai=None, draft=False):
    issue = Issue(name=nama, workspace=project.workspace, project=project, state=states[grup], is_draft=draft)
    issue.save()
    # update(), bukan save(): save() mengisi completed_at = sekarang.
    Issue.all_objects.filter(pk=issue.pk).update(created_at=dibuat, completed_at=selesai)
    for user in orang:
        IssueAssignee.objects.create(issue=issue, assignee=user, project=project, workspace=project.workspace)
    return Issue.all_objects.get(pk=issue.pk)


def _komentar(issue, penulis, saat, teks="ok"):
    komentar = IssueComment(
        issue=issue, project=issue.project, workspace=issue.workspace, actor=penulis, comment_html=f"<p>{teks}</p>"
    )
    komentar.save()
    IssueComment.objects.filter(pk=komentar.pk).update(created_at=saat)


def _aktivitas(issue, pelaku, saat):
    aktivitas = IssueActivity.objects.create(
        issue=issue, project=issue.project, workspace=issue.workspace, actor=pelaku, verb="updated", field="priority"
    )
    IssueActivity.objects.filter(pk=aktivitas.pk).update(created_at=saat)


def _laporan(workspace, pembuat, member, **kolom):
    return LaporanProgres.objects.create(
        workspace=workspace, dibuat_oleh=pembuat, member=member, mulai=MULAI, sampai=SAMPAI, **kolom
    )


@pytest.fixture
def org(db, workspace, create_user):
    staf_a = _orang(workspace, "staf-a")
    staf_b = _orang(workspace, "staf-b")
    project = Project.objects.create(name="Gudang", identifier="GUD", workspace=workspace)
    rahasia = Project.objects.create(name="Rahasia", identifier="RHS", workspace=workspace)
    for user in (staf_a, staf_b, create_user):
        ProjectMember.objects.create(project=project, member=user, workspace=workspace, role=15)
    ProjectMember.objects.create(project=rahasia, member=staf_a, workspace=workspace, role=15)

    def _status(proj):
        return {
            grup: State.objects.create(name=grup, group=grup, color="#000000", project=proj, workspace=workspace)
            for grup in (JALAN, SELESAI, BATAL)
        }

    return {
        "admin": create_user,
        "staf_a": staf_a,
        "staf_b": staf_b,
        "project": project,
        "rahasia": rahasia,
        "s": _status(project),
        "s_rahasia": _status(rahasia),
    }


@pytest.fixture
def claude_siap():
    with patch("plane.app.views.workspace.laporan_progres.konfigurasi_claude", return_value=KONFIGURASI):
        yield


@pytest.fixture
def antrean():
    with patch("plane.app.views.workspace.laporan_progres.buat_laporan_progres.delay") as delay:
        yield delay


def _post(user, slug, member, mulai=MULAI, sampai=SAMPAI):
    return _klien(user).post(
        URL.format(slug=slug),
        {"member": str(member.id), "start": mulai.isoformat(), "end": sampai.isoformat()},
        format="json",
    )


@pytest.mark.contract
class TestWewenang:
    def test_diri_sendiri_boleh_dan_diantrekan_sesudah_commit(
        self, org, workspace, claude_siap, antrean, django_capture_on_commit_callbacks
    ):
        with django_capture_on_commit_callbacks(execute=True):
            response = _post(org["staf_a"], workspace.slug, org["staf_a"])

        assert response.status_code == status.HTTP_202_ACCEPTED
        assert response.data["status"] == STATUS_LAPORAN_ANTRE
        assert response.data["member"]["id"] == str(org["staf_a"].id)
        assert (response.data["start"], response.data["end"]) == ("2026-11-02", "2026-11-08")
        assert response.data["groups"] == []
        antrean.assert_called_once_with(response.data["id"], 0)

    def test_admin_workspace_boleh_melaporkan_staf(self, org, workspace, claude_siap, antrean):
        response = _post(org["admin"], workspace.slug, org["staf_a"])
        assert response.status_code == status.HTTP_202_ACCEPTED

    def test_orang_di_luar_jangkauan_403(self, org, workspace, claude_siap, antrean):
        response = _post(org["staf_a"], workspace.slug, org["staf_b"])
        assert response.status_code == status.HTTP_403_FORBIDDEN
        assert not LaporanProgres.objects.exists()

        lihat = _klien(org["staf_a"]).get(
            URL.format(slug=workspace.slug),
            {"member": str(org["staf_b"].id), "start": "2026-11-02", "end": "2026-11-08"},
        )
        assert lihat.status_code == status.HTTP_403_FORBIDDEN

    def test_laporan_milik_orang_lain_404(self, org, workspace):
        milik_b = _laporan(workspace, org["staf_b"], org["staf_b"], status=STATUS_LAPORAN_SELESAI)
        klien = _klien(org["staf_a"])

        assert klien.get(URL_DETAIL.format(slug=workspace.slug, id=milik_b.id)).status_code == 404
        assert klien.get(URL_XLSX.format(slug=workspace.slug, id=milik_b.id)).status_code == 404
        sendiri = _klien(org["staf_b"]).get(URL_DETAIL.format(slug=workspace.slug, id=milik_b.id))
        assert sendiri.status_code == 200

    def test_claude_belum_disiapkan_400(self, org, workspace, antrean):
        with patch("plane.app.views.workspace.laporan_progres.konfigurasi_claude", return_value=None):
            response = _post(org["staf_a"], workspace.slug, org["staf_a"])
        assert response.status_code == status.HTTP_400_BAD_REQUEST
        assert response.data["code"] == "llm_not_configured"
        antrean.assert_not_called()

    @pytest.mark.parametrize(
        "mulai,sampai",
        [(date(2026, 11, 8), date(2026, 11, 2)), (date(2026, 1, 1), date(2026, 4, 4))],
    )
    def test_rentang_salah_400(self, org, workspace, claude_siap, antrean, mulai, sampai):
        response = _post(org["staf_a"], workspace.slug, org["staf_a"], mulai, sampai)
        assert response.status_code == status.HTTP_400_BAD_REQUEST

    def test_rentang_93_hari_masih_boleh(self, org, workspace, claude_siap, antrean):
        response = _post(org["staf_a"], workspace.slug, org["staf_a"], date(2026, 1, 1), date(2026, 4, 3))
        assert response.status_code == status.HTTP_202_ACCEPTED


@pytest.mark.contract
class TestAntrean:
    def test_post_saat_masih_diproses_tidak_dobel(
        self, org, workspace, claude_siap, antrean, django_capture_on_commit_callbacks
    ):
        with django_capture_on_commit_callbacks(execute=True):
            pertama = _post(org["staf_a"], workspace.slug, org["staf_a"])
        LaporanProgres.objects.filter(pk=pertama.data["id"]).update(
            status=STATUS_LAPORAN_DIPROSES, dimulai_pada=timezone.now()
        )
        with django_capture_on_commit_callbacks(execute=True):
            kedua = _post(org["staf_a"], workspace.slug, org["staf_a"])

        assert kedua.data["id"] == pertama.data["id"]
        assert kedua.data["status"] == STATUS_LAPORAN_DIPROSES
        assert LaporanProgres.objects.get().percobaan == 0
        assert antrean.call_count == 1

    def test_yang_basi_diantrekan_ulang(self, org, workspace, claude_siap, antrean, django_capture_on_commit_callbacks):
        laporan = _laporan(
            workspace,
            org["staf_a"],
            org["staf_a"],
            status=STATUS_LAPORAN_DIPROSES,
            dimulai_pada=timezone.now() - timedelta(minutes=20),
        )
        with django_capture_on_commit_callbacks(execute=True):
            response = _post(org["staf_a"], workspace.slug, org["staf_a"])

        laporan.refresh_from_db()
        assert response.data["id"] == str(laporan.id)
        assert (laporan.status, laporan.percobaan, laporan.dimulai_pada) == (STATUS_LAPORAN_ANTRE, 1, None)
        antrean.assert_called_once_with(str(laporan.id), 1)

    def test_yang_selesai_dibuat_ulang_dari_nol(
        self, org, workspace, claude_siap, antrean, django_capture_on_commit_callbacks
    ):
        laporan = _laporan(
            workspace,
            org["staf_a"],
            org["staf_a"],
            status=STATUS_LAPORAN_SELESAI,
            percobaan=3,
            hasil={"groups": [{"name": "lama"}]},
            jumlah_item=4,
            model="claude-opus-5-5",
            selesai_pada=timezone.now(),
        )
        with django_capture_on_commit_callbacks(execute=True):
            response = _post(org["staf_a"], workspace.slug, org["staf_a"])

        laporan.refresh_from_db()
        assert (laporan.status, laporan.percobaan, laporan.hasil, laporan.jumlah_item) == (
            STATUS_LAPORAN_ANTRE,
            4,
            {},
            0,
        )
        assert response.data["groups"] == [] and response.data["generated_at"] is None
        antrean.assert_called_once_with(str(laporan.id), 4)

    def test_get_dengan_query_mengembalikan_null_lalu_laporannya(self, org, workspace, claude_siap, antrean):
        params = {"member": str(org["staf_a"].id), "start": "2026-11-02", "end": "2026-11-08"}
        klien = _klien(org["staf_a"])
        assert klien.get(URL.format(slug=workspace.slug), params).data is None

        dibuat = _post(org["staf_a"], workspace.slug, org["staf_a"])
        assert klien.get(URL.format(slug=workspace.slug), params).data["id"] == dibuat.data["id"]


@pytest.mark.contract
class TestXlsx:
    def test_409_sebelum_selesai(self, org, workspace):
        laporan = _laporan(workspace, org["staf_a"], org["staf_a"])
        response = _klien(org["staf_a"]).get(URL_XLSX.format(slug=workspace.slug, id=laporan.id))
        assert response.status_code == status.HTTP_409_CONFLICT

    def test_unduhan_selesai(self, org, workspace):
        laporan = _laporan(
            workspace,
            org["staf_a"],
            org["staf_a"],
            status=STATUS_LAPORAN_SELESAI,
            hasil={
                "groups": [
                    {
                        "name": "Support",
                        "description": "Tiket.",
                        "status": "done",
                        "period_start": "2026-11-03",
                        "period_end": "2026-11-03",
                        "item_count": 1,
                        "rows": [
                            {
                                "date": "2026-11-03",
                                "title": "Printer",
                                "detail": "Diganti.",
                                "items": [{"id": "x", "project_id": "p", "ref": "GUD-1", "name": "Printer"}],
                            }
                        ],
                    }
                ]
            },
            jumlah_item=1,
        )
        response = _klien(org["staf_a"]).get(URL_XLSX.format(slug=workspace.slug, id=laporan.id))

        assert response.status_code == status.HTTP_200_OK
        assert response["Content-Type"].startswith("application/vnd.openxmlformats")
        assert 'filename="Progress Update 2026-11-02 - 2026-11-08 staf-a.xlsx"' in response["Content-Disposition"]
        assert response.content[:2] == b"PK"


@pytest.mark.contract
class TestPemilihanTugas:
    def test_aturan_pemilihan_dan_tanggal_kerja(self, org):
        a, b = org["staf_a"], org["staf_b"]
        p, s = org["project"], org["s"]
        dipilih = {
            "selesai di rentang": (
                _tugas(p, s, SELESAI, [a], "selesai di rentang", _wib(10, 1), _wib(11, 5)),
                date(2026, 11, 5),
            ),
            "komentar": (_tugas(p, s, JALAN, [a], "komentar", _wib(10, 1)), date(2026, 11, 6)),
            "aktivitas": (_tugas(p, s, JALAN, [a], "aktivitas", _wib(10, 1)), date(2026, 11, 7)),
            "dibuat di rentang": (_tugas(p, s, JALAN, [a], "dibuat di rentang", _wib(11, 3)), date(2026, 11, 3)),
            "selesai 23.30 WIB hari terakhir": (
                _tugas(p, s, SELESAI, [a], "selesai 23.30 WIB hari terakhir", _wib(10, 1), _wib(11, 8, 23, 30)),
                date(2026, 11, 8),
            ),
        }
        _komentar(dipilih["komentar"][0], a, _wib(11, 4))
        _komentar(dipilih["komentar"][0], a, _wib(11, 6))
        _aktivitas(dipilih["aktivitas"][0], a, _wib(11, 7))

        _tugas(p, s, SELESAI, [a], "selesai sebelum rentang", _wib(10, 1), _wib(10, 30))
        _tugas(p, s, SELESAI, [a], "selesai 00.30 WIB sesudah rentang", _wib(10, 1), _wib(11, 9, 0, 30))
        _tugas(p, s, BATAL, [a], "batal", _wib(11, 3))
        _tugas(p, s, JALAN, [a], "draft", _wib(11, 3), draft=True)
        _tugas(p, s, JALAN, [b], "milik orang lain", _wib(11, 3))
        orang_lain = _tugas(p, s, JALAN, [a], "komentar orang lain saja", _wib(10, 1))
        _komentar(orang_lain, b, _wib(11, 5))
        dilepas = _tugas(p, s, JALAN, [a], "penanggung jawab dilepas", _wib(11, 3))
        IssueAssignee.objects.filter(issue=dilepas).delete()
        tak_terlihat = _tugas(org["rahasia"], org["s_rahasia"], JALAN, [a], "project rahasia", _wib(11, 3))

        terpilih = pilih_tugas(org["admin"], p.workspace_id, a.id, MULAI, SAMPAI)

        assert sorted(t.name for t in terpilih) == sorted(dipilih)
        for t in terpilih:
            assert tanggal_kerja(t, MULAI, SAMPAI) == dipilih[t.name][1], t.name
        # Tugas di project yang tidak dianggotai penyusun tidak ikut; staf_a sendiri melihatnya.
        assert tak_terlihat.id in {t.id for t in pilih_tugas(a, p.workspace_id, a.id, MULAI, SAMPAI)}

    def test_lebih_dari_batas_gagal_dengan_pesan(self, org, workspace):
        laporan = _laporan(workspace, org["staf_a"], org["staf_a"], bahasa="en")
        laporan = LaporanProgres.objects.select_related("dibuat_oleh", "member").get(pk=laporan.pk)
        for n in range(3):
            _tugas(org["project"], org["s"], JALAN, [org["staf_a"]], f"t{n}", _wib(11, 3))
        with (
            patch("plane.utils.laporan_progres.BATAS_ITEM", 2),
            patch("plane.utils.laporan_progres.konfigurasi_claude", return_value=KONFIGURASI),
            pytest.raises(GagalLaporan, match="more than 2 work items"),
        ):
            hasilkan_laporan(laporan)

    def test_hasilkan_laporan_menggabungkan_jawaban_claude(self, org, workspace):
        a = org["staf_a"]
        satu = _tugas(org["project"], org["s"], SELESAI, [a], "Ganti printer", _wib(10, 1), _wib(11, 4))
        _tugas(org["project"], org["s"], JALAN, [a], "Dilewatkan Claude", _wib(11, 6))
        laporan = LaporanProgres.objects.select_related("dibuat_oleh", "member").get(
            pk=_laporan(workspace, a, a, bahasa="id").pk
        )
        jawaban = (
            '{"groups":[{"name":"Support","description":"Tiket.","rows":'
            f'[{{"title":"Printer","detail":"Diganti.","refs":["GUD-{satu.sequence_id}","XX-1"]}}]}}]}}'
        )
        with (
            patch("plane.utils.laporan_progres.konfigurasi_claude", return_value=KONFIGURASI),
            patch("plane.utils.laporan_progres.minta_json", return_value=jawaban) as minta,
        ):
            hasil = hasilkan_laporan(laporan)

        assert hasil["model"] == "claude-opus-5-5"
        assert hasil["item_count"] == 2
        assert [g["name"] for g in hasil["groups"]] == ["Support", "Lainnya"]
        assert hasil["groups"][0]["status"] == "done"
        assert hasil["groups"][1]["rows"][0]["title"] == "Dilewatkan Claude"
        pesan_user = minta.call_args.kwargs["pesan_user"]
        assert "Report language: Indonesian" in pesan_user
        assert f'"ref":"GUD-{satu.sequence_id}"' in pesan_user


@pytest.mark.contract
class TestTask:
    def test_percobaan_basi_tidak_menyentuh_apa_pun(self, org, workspace):
        laporan = _laporan(workspace, org["staf_a"], org["staf_a"], percobaan=2)
        with patch("plane.bgtasks.laporan_progres_task.hasilkan_laporan") as hasilkan:
            buat_laporan_progres(str(laporan.id), 1)
        hasilkan.assert_not_called()
        laporan.refresh_from_db()
        assert (laporan.status, laporan.dimulai_pada) == (STATUS_LAPORAN_ANTRE, None)

    def test_hasil_ditulis_untuk_percobaan_yang_sama(self, org, workspace):
        laporan = _laporan(workspace, org["staf_a"], org["staf_a"], percobaan=1)
        hasil = {"groups": [{"name": "Support"}], "item_count": 3, "model": "claude-opus-5-5"}
        with patch("plane.bgtasks.laporan_progres_task.hasilkan_laporan", return_value=hasil):
            buat_laporan_progres(str(laporan.id), 1)
        laporan.refresh_from_db()
        assert laporan.status == STATUS_LAPORAN_SELESAI
        assert (laporan.hasil, laporan.jumlah_item, laporan.model) == (
            {"groups": [{"name": "Support"}]},
            3,
            "claude-opus-5-5",
        )
        assert laporan.dimulai_pada and laporan.selesai_pada

        with patch("plane.bgtasks.laporan_progres_task.hasilkan_laporan") as lagi:
            buat_laporan_progres(str(laporan.id), 1)
        lagi.assert_not_called()

    def test_diantrekan_ulang_di_tengah_jalan_hasil_lama_dibuang(self, org, workspace):
        laporan = _laporan(workspace, org["staf_a"], org["staf_a"], percobaan=1)

        def _diantrekan_ulang(_laporan):
            LaporanProgres.objects.filter(pk=laporan.pk).update(status=STATUS_LAPORAN_ANTRE, percobaan=2)
            return {"groups": [{"name": "basi"}], "item_count": 1, "model": "claude-opus-5-5"}

        with patch("plane.bgtasks.laporan_progres_task.hasilkan_laporan", side_effect=_diantrekan_ulang):
            buat_laporan_progres(str(laporan.id), 1)
        laporan.refresh_from_db()
        assert (laporan.status, laporan.percobaan, laporan.hasil) == (STATUS_LAPORAN_ANTRE, 2, {})

    def test_gagal_tercatat_dengan_pesannya(self, org, workspace):
        laporan = _laporan(workspace, org["staf_a"], org["staf_a"])
        with patch("plane.bgtasks.laporan_progres_task.hasilkan_laporan", side_effect=GagalLaporan("Kunci ditolak.")):
            buat_laporan_progres(str(laporan.id), 0)
        laporan.refresh_from_db()
        assert (laporan.status, laporan.galat) == (STATUS_LAPORAN_GAGAL, "Kunci ditolak.")

    def test_galat_tak_terduga_tidak_meninggalkan_diproses(self, org, workspace):
        laporan = _laporan(workspace, org["staf_a"], org["staf_a"], bahasa="en")
        with patch("plane.bgtasks.laporan_progres_task.hasilkan_laporan", side_effect=RuntimeError("boom")):
            buat_laporan_progres(str(laporan.id), 0)
        laporan.refresh_from_db()
        assert laporan.status == STATUS_LAPORAN_GAGAL
        assert laporan.galat.startswith("The report failed")
