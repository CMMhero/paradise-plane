# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: API internal Paradise Plaza
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Contract 2 (paradise/PLAZA.md): tanda tangan HMAC, sakelar God Mode, bentuk tiap endpoint."""

import json
import logging
import time
from unittest import mock
from datetime import date, datetime, timezone as dt_timezone
from urllib.parse import quote
from uuid import UUID, uuid4

import pytest
from django.core.cache import cache
from django.db import connection
from django.test.utils import CaptureQueriesContext
from django.utils import timezone
from rest_framework.test import APIClient, APIRequestFactory, force_authenticate

from plane.db.models import (
    APIToken,
    Departemen,
    DepartemenProject,
    Divisi,
    Estimate,
    EstimatePoint,
    Issue,
    IssueAssignee,
    IssueWorkLog,
    JabatanOrganisasi,
    PersetujuanPenugasan,
    Project,
    ProjectMember,
    STATUS_PERSETUJUAN_DISETUJUI,
    STATUS_PERSETUJUAN_DITOLAK,
    STATUS_PERSETUJUAN_MENUNGGU,
    State,
    TINGKAT_DIREKTUR,
    TINGKAT_MANAGER,
    TINGKAT_LEADER,
    TINGKAT_MEMBER,
    TINGKAT_SEKRETARIS,
    TINGKAT_SUPERVISOR,
    User,
    WorkspaceMember,
)
from plane.bgtasks import webhook_task
from plane.license.api.views.configuration import InstanceConfigurationEndpoint
from plane.license.api.views.member import InstanceMemberEndpoint
from plane.license.models import Instance, InstanceAdmin, InstanceConfiguration
from plane.license.utils.encryption import encrypt_data
from plane.plaza import autentikasi, views as plaza_views
from plane.plaza.autentikasi import tanda_tangan
from plane.utils import aturan
from plane.utils.aturan import area_tugas as B
from plane.utils.aturan.jenis import ke_teks
from plane.utils.saklar_instance import HIERARKI_GERBANG_TUGAS

BASE = "/api/internal/plaza"
BATAS_KUERI_USERS = 70
# Vektor uji bersama Space <-> Plaza: angka yang sama ada di tes klien Plaza
# (apps/server/tests/space-client.test.ts) dan di paradise/PLAZA.md. Dihitung dari
# spesifikasi dengan hmac/openssl, bukan dari kode ini.
KEY_ID = "plaza-test-key"
RAHASIA = "plaza-contract2-test-secret-not-for-production"
VEKTOR_WAKTU = "1797552000"
VEKTOR_GET = (
    "GET",
    "/api/internal/plaza/users/?updated_since=2026-12-18T00%3A00%3A00.000Z",
    b"",
    "b367cb966a894d602727ed879c7f63f0180e2fd7b56c1bc73092ec0dffac127a",
)
VEKTOR_USER = UUID("2f6b8c1a-9d3e-4f5a-8b7c-6d5e4f3a2b1c")
VEKTOR_ISSUE = UUID("7b0c1f2e-4d5a-4c3b-9e8f-0a1b2c3d4e5f")
VEKTOR_POST = (
    "POST",
    f"/api/internal/plaza/issues/{VEKTOR_ISSUE}/worklogs/",
    b'{"user_sub":"2f6b8c1a-9d3e-4f5a-8b7c-6d5e4f3a2b1c","minutes":25,'
    b'"started_at":"2026-12-18T02:00:00Z","note":"Focus block"}',
    "0e35bfa9dfdffdff9f71a7a59926ac88b83c6a6650489d06468d7c57d08292f4",
)


def _setel(**nilai):
    for kunci, isi in nilai.items():
        rahasia = kunci == "PLAZA_SECRET"
        InstanceConfiguration.objects.update_or_create(
            key=kunci,
            defaults={"value": encrypt_data(isi) if rahasia else isi, "category": "PLAZA", "is_encrypted": rahasia},
        )


@pytest.fixture
def plaza(db, settings):
    # Cache sendiri per tes: tanda tangan yang sama di dua tes bukan replay.
    settings.CACHES = {"default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache", "LOCATION": uuid4().hex}}
    _setel(PLAZA_ENABLED="1", PLAZA_KEY_ID=KEY_ID, PLAZA_SECRET=RAHASIA, PLAZA_BASE_URL="https://plaza.example")


def _kirim(method, path, body=None, *, waktu=None, rahasia=RAHASIA, key_id=KEY_ID, client=None):
    mentah = b"" if body is None else json.dumps(body).encode()
    ts = str(int(time.time()) if waktu is None else waktu)
    sig = tanda_tangan(rahasia, method, path, ts, mentah)
    return (client or APIClient()).generic(
        method,
        path,
        data=mentah,
        content_type="application/json",
        HTTP_AUTHORIZATION=f"Plaza {key_id}:{sig}",
        HTTP_X_PLAZA_TIMESTAMP=ts,
    )


def _user(prefix, workspace, **extra):
    unik = uuid4().hex[:8]
    user = User.objects.create(
        email=f"{prefix}-{unik}@paradise.test",
        username=f"{prefix}_{unik}",
        first_name=prefix.capitalize(),
        last_name="Uji",
        display_name=f"{prefix}{unik}",
        **extra,
    )
    WorkspaceMember.objects.create(workspace=workspace, member=user, role=15)
    return user


@pytest.fixture
def org(db, workspace, create_user):
    o = type("Org", (), {})()
    o.ws = workspace
    o.project = Project.objects.create(name="Pump Board", identifier="PMP", workspace=workspace, created_by=create_user)
    for name, group in (("Todo", "unstarted"), ("Doing", "started"), ("Done", "completed")):
        State.objects.create(
            name=name, group=group, color="#000", project=o.project, workspace=workspace, default=name == "Todo"
        )
    o.todo, o.done = (State.objects.get(project=o.project, name=n) for n in ("Todo", "Done"))
    o.ops = Divisi.objects.create(workspace=workspace, kode="OPS", nama="Operations", emoji="🛠️")
    o.maint = Departemen.objects.create(workspace=workspace, divisi=o.ops, kode="MNT", nama="Maintenance")
    DepartemenProject.objects.create(workspace=workspace, departemen=o.maint, project=o.project)
    o.staf = _user("staf", workspace)
    o.manager = _user("manager", workspace)
    JabatanOrganisasi.objects.create(workspace=workspace, member=o.staf, tingkat=TINGKAT_MEMBER, departemen=o.maint)
    JabatanOrganisasi.objects.create(workspace=workspace, member=o.manager, tingkat=TINGKAT_MANAGER, divisi=o.ops)
    # Penempatan di atas sudah menjadikan staf anggota project lewat hierarki; ini menjaminnya.
    ProjectMember.objects.get_or_create(
        project=o.project, member=o.staf, defaults={"workspace": workspace, "role": 15, "is_active": True}
    )
    return o


def _issue(org, name="Fix pump", **extra):
    issue = Issue(name=name, project=org.project, workspace=org.ws, state=org.todo, **extra)
    issue.save(created_by_id=org.manager.id)
    return issue


def _assign(issue, user):
    IssueAssignee.objects.create(issue=issue, assignee=user, project=issue.project, workspace=issue.workspace)


@pytest.mark.django_db
class TestTandaTangan:
    def test_vektor_bersama(self):
        for method, path, body, hex_harapan in (VEKTOR_GET, VEKTOR_POST):
            assert tanda_tangan(RAHASIA, method, path, VEKTOR_WAKTU, body) == hex_harapan

    def _kirim_vektor(self, vektor, monkeypatch):
        monkeypatch.setattr(autentikasi.time, "time", lambda: int(VEKTOR_WAKTU) + 5)
        method, path, body, sig = vektor
        return APIClient().generic(
            method,
            path,
            data=body,
            content_type="application/json",
            HTTP_AUTHORIZATION=f"Plaza {KEY_ID}:{sig}",
            HTTP_X_PLAZA_TIMESTAMP=VEKTOR_WAKTU,
        )

    def test_vektor_post_diterima_ujung_ke_ujung(self, plaza, org, monkeypatch):
        user = User.objects.create(id=VEKTOR_USER, email="vektor@paradise.test", username="vektor")
        ProjectMember.objects.create(project=org.project, member=user, workspace=org.ws, role=15)
        issue = Issue(id=VEKTOR_ISSUE, name="Vector", project=org.project, workspace=org.ws, state=org.todo)
        issue.save()
        r = self._kirim_vektor(VEKTOR_POST, monkeypatch)
        assert r.status_code == 201, r.content
        assert (r.json()["minutes"], r.json()["note"]) == (25, "Focus block")

    def test_vektor_get_dengan_query_terkode_diterima(self, plaza, monkeypatch):
        r = self._kirim_vektor(VEKTOR_GET, monkeypatch)
        assert r.status_code == 200, r.content

    def test_tanda_tangan_sah_diterima(self, plaza):
        r = _kirim("GET", f"{BASE}/holidays/?year=2026")
        assert r.status_code == 200
        assert r.json() == []

    @pytest.mark.parametrize(
        "ubah",
        [
            {"rahasia": "rahasia-lain"},
            {"key_id": "kunci-lain"},
            {"geser": -301},
            {"geser": 301},
        ],
        ids=["rahasia_salah", "key_id_salah", "kedaluwarsa", "dari_masa_depan"],
    )
    def test_tanda_tangan_salah_401_tanpa_rincian(self, plaza, ubah, caplog, monkeypatch):
        if "geser" in ubah:
            sekarang = int(time.time())
            monkeypatch.setattr(autentikasi.time, "time", lambda: sekarang)
            ubah = {"waktu": sekarang + ubah["geser"]}
        with caplog.at_level(logging.WARNING, logger="plane.api"):
            r = _kirim("GET", f"{BASE}/holidays/", **ubah)
        assert r.status_code == 401
        assert r.json() == {"detail": "Unauthorized"}
        assert r["WWW-Authenticate"] == "Plaza"
        assert any(rec.getMessage() == "plaza auth rejected" for rec in caplog.records)

    def test_body_diubah_ditolak(self, plaza, org):
        ts = str(int(time.time()))
        path = f"{BASE}/issues/{_issue(org).id}/worklogs/"
        sig = tanda_tangan(RAHASIA, "POST", path, ts, b'{"minutes":5}')
        r = APIClient().generic(
            "POST",
            path,
            data=b'{"minutes":500}',
            content_type="application/json",
            HTTP_AUTHORIZATION=f"Plaza {KEY_ID}:{sig}",
            HTTP_X_PLAZA_TIMESTAMP=ts,
        )
        assert r.status_code == 401

    def test_query_ikut_ditandatangani(self, plaza):
        ts = str(int(time.time()))
        sig = tanda_tangan(RAHASIA, "GET", f"{BASE}/holidays/?year=2026", ts, b"")
        r = APIClient().get(
            f"{BASE}/holidays/?year=2027", HTTP_AUTHORIZATION=f"Plaza {KEY_ID}:{sig}", HTTP_X_PLAZA_TIMESTAMP=ts
        )
        assert r.status_code == 401

    def test_replay_ditolak(self, plaza):
        ts = int(time.time())
        assert _kirim("GET", f"{BASE}/holidays/", waktu=ts).status_code == 200
        assert _kirim("GET", f"{BASE}/holidays/", waktu=ts).status_code == 401
        assert _kirim("GET", f"{BASE}/holidays/", waktu=ts - 1).status_code == 200

    @pytest.mark.parametrize(
        "headers",
        [{}, {"HTTP_AUTHORIZATION": "Bearer x"}, {"HTTP_AUTHORIZATION": f"Plaza {KEY_ID}:abc"}],
        ids=["tanpa_header", "skema_lain", "tanpa_timestamp"],
    )
    def test_header_rusak_401(self, plaza, headers):
        assert APIClient().get(f"{BASE}/holidays/", **headers).status_code == 401

    @pytest.mark.parametrize("ts", ["\u00b2", "\u0661\u0662\u0663", "9" * 400, "1" * 13, "-1", "1.5", " 12"])
    def test_timestamp_rusak_401_bukan_500(self, plaza, ts):
        r = APIClient().get(
            f"{BASE}/holidays/", HTTP_AUTHORIZATION=f"Plaza {KEY_ID}:{'a' * 64}", HTTP_X_PLAZA_TIMESTAMP=ts
        )
        assert r.status_code == 401

    def test_sesi_space_tidak_berlaku(self, plaza, create_user):
        client = APIClient()
        client.force_login(create_user)
        assert client.get(f"{BASE}/holidays/").status_code == 401


@pytest.mark.django_db
class TestSakelar:
    def test_mati_404_walau_tanda_tangan_sah(self, plaza):
        _setel(PLAZA_ENABLED="0")
        assert _kirim("GET", f"{BASE}/holidays/").status_code == 404

    def test_tanpa_rahasia_404(self, plaza):
        _setel(PLAZA_SECRET="")
        assert _kirim("GET", f"{BASE}/users/").status_code == 404

    def test_mati_404_tanpa_header(self, plaza):
        _setel(PLAZA_ENABLED="0")
        assert APIClient().get(f"{BASE}/users/").status_code == 404


@pytest.mark.django_db
class TestGodMode:
    def test_kartu_plaza_menyimpan_dan_menghidupkan(self, settings, create_user):
        settings.CACHES = {"default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache", "LOCATION": "gm"}}
        instance = Instance.objects.create(
            instance_name="uji",
            instance_id=f"uji-plaza-{uuid4().hex[:8]}",
            current_version="uji",
            last_checked_at=timezone.now(),
        )
        InstanceAdmin.objects.create(instance=instance, user=create_user, role=20)
        assert _kirim("GET", f"{BASE}/holidays/").status_code == 404

        request = APIRequestFactory().patch(
            "/api/instances/configurations/",
            {"PLAZA_ENABLED": "1", "PLAZA_KEY_ID": KEY_ID, "PLAZA_SECRET": RAHASIA, "PLAZA_BASE_URL": "https://p.test"},
            format="json",
        )
        force_authenticate(request, user=create_user)
        assert InstanceConfigurationEndpoint.as_view()(request).status_code == 200

        tersimpan = InstanceConfiguration.objects.get(key="PLAZA_SECRET")
        assert tersimpan.is_encrypted and tersimpan.value != RAHASIA
        assert _kirim("GET", f"{BASE}/holidays/").status_code == 200


@pytest.mark.django_db
class TestUsers:
    def test_bentuk_dan_organisasi(self, plaza, org):
        r = _kirim("GET", f"{BASE}/users/")
        assert r.status_code == 200
        per_sub = {u["sub"]: u for u in r.json()}
        staf = per_sub[str(org.staf.id)]
        assert staf == {
            "sub": str(org.staf.id),
            "email": org.staf.email,
            "display_name": org.staf.display_name,
            "full_name": "Staf Uji",
            "avatar_url": None,
            "is_active": True,
            "level": "staff",
            "division": {"id": str(org.ops.id), "kode": "OPS", "nama": "Operations", "emoji": "🛠️"},
            "departments": [
                {
                    "id": str(org.maint.id),
                    "project_id": str(org.project.id),
                    "nama": "Maintenance",
                    "level": "staff",
                    "is_lead": False,
                }
            ],
            "lead_of": [],
        }
        manager = per_sub[str(org.manager.id)]
        assert (manager["level"], manager["division"]["id"], manager["departments"]) == ("manager", str(org.ops.id), [])

    def test_lead_adalah_penyetuju_departemen(self, plaza, org):
        """Lead = orang yang bisa menyetujui pengajuan staf di departemen itu (calon_penyetuju)."""
        spv = _user("spv", org.ws)
        leader = _user("leader", org.ws)
        gudang = Departemen.objects.create(workspace=org.ws, divisi=org.ops, kode="WH", nama="Warehouse")
        JabatanOrganisasi.objects.create(workspace=org.ws, member=spv, tingkat=TINGKAT_SUPERVISOR, departemen=org.maint)
        JabatanOrganisasi.objects.create(workspace=org.ws, member=spv, tingkat=TINGKAT_SUPERVISOR, departemen=gudang)
        JabatanOrganisasi.objects.create(workspace=org.ws, member=leader, tingkat=TINGKAT_LEADER, departemen=org.maint)
        polos = _user("polos", org.ws)

        per_sub = {u["sub"]: u for u in _kirim("GET", f"{BASE}/users/").json()}
        orang = {
            nama: per_sub[str(u.id)]
            for nama, u in (
                ("spv", spv),
                ("leader", leader),
                ("staf", org.staf),
                ("manager", org.manager),
                ("polos", polos),
            )
        }
        assert {n: o["level"] for n, o in orang.items()} == {
            "spv": "supervisor",
            "leader": "leader",
            "staf": "staff",
            "manager": "manager",
            "polos": None,
        }
        assert sorted((d["nama"], d["level"], d["is_lead"]) for d in orang["spv"]["departments"]) == [
            ("Maintenance", "supervisor", True),
            ("Warehouse", "supervisor", False),
        ]
        assert [(d["level"], d["is_lead"]) for d in orang["leader"]["departments"]] == [("leader", False)]
        assert {n: o["lead_of"] for n, o in orang.items()} == {
            "spv": [str(org.maint.id)],
            "leader": [],
            "staf": [],
            "manager": [str(org.maint.id)],
            "polos": [],
        }
        assert orang["polos"]["departments"] == []

    def test_biaya_kueri_tidak_tumbuh_per_orang_atau_departemen(self, plaza, org):
        """Dulu ~3.000 kueri per panggilan: `divisi_diawasi` per calon, per departemen, per orang.
        Sekarang dibagi dalam satu request. Batasnya sengaja longgar sedikit di atas hasil ukur."""
        for i in range(8):
            dep = Departemen.objects.create(workspace=org.ws, divisi=org.ops, kode=f"D{i}", nama=f"Dept {i}")
            proyek = Project.objects.create(
                name=f"Proyek {i}", identifier=f"PX{i}", workspace=org.ws, created_by=org.manager
            )
            DepartemenProject.objects.create(workspace=org.ws, departemen=dep, project=proyek)
            for j, tingkat in enumerate((TINGKAT_SUPERVISOR, TINGKAT_LEADER, TINGKAT_MEMBER, TINGKAT_MEMBER)):
                JabatanOrganisasi.objects.create(
                    workspace=org.ws, member=_user(f"p{i}{j}", org.ws), tingkat=tingkat, departemen=dep
                )
        with CaptureQueriesContext(connection) as ctx:
            r = _kirim("GET", f"{BASE}/users/")
        assert r.status_code == 200
        assert len(ctx) <= BATAS_KUERI_USERS, f"{len(ctx)} kueri"

    def test_tepi_lead_sekretaris_direktur_departemen_kosong(self, plaza, org):
        """Perilaku yang didokumentasikan di PLAZA.md, persis seperti kodenya.

        Sekretaris menyetujui semua departemen (sama dengan antrean persetujuan). Direktur
        hanya bila DIRECTOR_APPROVES = semua. Departemen tanpa orang tidak punya lead, dan
        manager divisi hanya muncul di `lead_of`, tidak di `departments`.
        """
        sekretaris = _user("sek", org.ws)
        direktur = _user("dir", org.ws)
        for u, t in ((sekretaris, TINGKAT_SEKRETARIS), (direktur, TINGKAT_DIREKTUR)):
            JabatanOrganisasi.objects.create(workspace=org.ws, member=u, tingkat=t)
        kosong = Departemen.objects.create(workspace=org.ws, divisi=org.ops, kode="VAC", nama="Vacant")
        proyek = Project.objects.create(name="Vacant", identifier="VAC", workspace=org.ws, created_by=org.manager)
        DepartemenProject.objects.create(workspace=org.ws, departemen=kosong, project=proyek)

        def lead_of():
            r = _kirim("GET", f"{BASE}/users/", client=APIClient())
            return {u["sub"]: u["lead_of"] for u in r.json()}

        semua = sorted([str(org.maint.id), str(kosong.id)])
        awal = lead_of()
        assert awal[str(sekretaris.id)] == semua
        assert awal[str(org.manager.id)] == semua
        assert awal[str(direktur.id)] == []
        assert awal[str(org.staf.id)] == []

        cache.clear()
        InstanceConfiguration.objects.update_or_create(
            key=B.DIRECTOR_APPROVES,
            defaults={"value": ke_teks(aturan.REGISTRI[B.DIRECTOR_APPROVES], B.DIREKTUR_SEMUA), "category": "PARADISE"},
        )
        assert lead_of()[str(direktur.id)] == semua

    def test_nonaktif_ditandai_bot_tidak_ada(self, plaza, org):
        mati = _user("mati", org.ws, is_active=False)
        bot = _user("bot", org.ws, is_bot=True)
        per_sub = {u["sub"]: u for u in _kirim("GET", f"{BASE}/users/").json()}
        assert per_sub[str(mati.id)]["is_active"] is False
        assert per_sub[str(mati.id)]["division"] is None
        assert str(bot.id) not in per_sub

    def test_anggota_dikeluarkan_is_active_false(self, plaza, org):
        WorkspaceMember.objects.filter(member=org.staf).update(is_active=False)
        per_sub = {u["sub"]: u for u in _kirim("GET", f"{BASE}/users/").json()}
        assert per_sub[str(org.staf.id)]["is_active"] is False
        assert per_sub[str(org.manager.id)]["is_active"] is True

    def test_perubahan_tanpa_updated_at_tetap_terkirim(self, plaza, org, create_user):
        """God Mode menonaktifkan lewat `save(update_fields=["is_active"])`; hapus akun dan
        undangan menulis keanggotaan lewat `update()`. Tak satu pun menyentuh `updated_at`,
        jadi klien yang masih mengirim `updated_since` tetap harus menerima semua orang."""
        sejak = timezone.now()
        instance = Instance.objects.create(
            instance_name="uji",
            instance_id=f"uji-plaza-{uuid4().hex[:8]}",
            current_version="uji",
            last_checked_at=timezone.now(),
        )
        InstanceAdmin.objects.create(instance=instance, user=create_user, role=20, is_verified=True)
        request = APIRequestFactory().patch(
            f"/api/instances/members/{org.staf.pk}/", {"is_active": False}, format="json"
        )
        force_authenticate(request, user=create_user)
        assert InstanceMemberEndpoint.as_view()(request, pk=org.staf.pk).status_code == 200
        WorkspaceMember.objects.filter(member=org.manager).update(is_active=False)

        r = _kirim("GET", f"{BASE}/users/?updated_since={quote(sejak.isoformat())}")
        assert r.status_code == 200
        aktif = {u["sub"]: u["is_active"] for u in r.json()}
        assert (aktif.get(str(org.staf.id)), aktif.get(str(org.manager.id))) == (False, False)


@pytest.mark.django_db
class TestIssue:
    def test_bentuk_lengkap(self, plaza, org):
        estimasi = Estimate.objects.create(name="Points", type="points", project=org.project, workspace=org.ws)
        titik = EstimatePoint.objects.create(estimate=estimasi, key=2, value="5", project=org.project, workspace=org.ws)
        issue = _issue(
            org,
            description_html="<p>Replace the <b>seal</b></p>",
            priority="high",
            estimate_point=titik,
            start_date=date(2026, 12, 1),
            target_date=date(2026, 12, 10),
        )
        _assign(issue, org.staf)
        _issue(org, name="Sub", parent=issue)
        IssueWorkLog.objects.create(issue=issue, project=org.project, workspace=org.ws, logged_by=org.staf, duration=30)
        IssueWorkLog.objects.create(issue=issue, project=org.project, workspace=org.ws, logged_by=org.staf, duration=15)
        issue.state = org.done
        # Tanpa pengguna aktif, BaseModel.save mengosongkan created_by; pertahankan pembuatnya.
        issue.save(created_by_id=org.manager.id)
        diputuskan = datetime(2026, 12, 11, 3, 0, tzinfo=dt_timezone.utc)
        PersetujuanPenugasan.objects.create(
            workspace=org.ws,
            project=org.project,
            issue=issue,
            pemohon=org.staf,
            penerima=org.staf,
            status=STATUS_PERSETUJUAN_DISETUJUI,
            diputuskan_oleh=org.manager,
            diputuskan_pada=diputuskan,
        )
        issue.refresh_from_db()

        r = _kirim("GET", f"{BASE}/issues/{issue.id}/")
        assert r.status_code == 200
        assert r.json() == {
            "id": str(issue.id),
            "project_id": str(org.project.id),
            "ref": f"PMP-{issue.sequence_id}",
            "name": "Fix pump",
            "description_text": "Replace the seal",
            "priority": "high",
            "state_group": "completed",
            "estimate": {"value": "5", "kind": "points", "key": 2, "points": 5},
            "start_date": "2026-12-01",
            "target_date": "2026-12-10",
            "completed_at": issue.completed_at.isoformat(),
            "completed_by": None,
            "created_at": issue.created_at.isoformat(),
            "created_by": str(org.manager.id),
            "assignee_ids": [str(org.staf.id)],
            "sub_issue_count": 1,
            "logged_minutes": 45,
            "approval_status": "approved",
            "approved_at": diputuskan.isoformat(),
            "archived": False,
        }
        assert issue.completed_at is not None

    def test_tanpa_estimasi_tanpa_persetujuan(self, plaza, org):
        body = _kirim("GET", f"{BASE}/issues/{_issue(org).id}/").json()
        assert body["estimate"] is None
        assert (body["approval_status"], body["approved_at"], body["completed_at"]) == ("none", None, None)

    @pytest.mark.parametrize(
        "jenis,nilai,harapan",
        [("categories", "L", None), ("time", "90", 90), ("points", "2.5", 2.5), ("points", "?", None)],
    )
    def test_estimasi_membawa_urutan_dan_angka(self, plaza, org, jenis, nilai, harapan):
        estimasi = Estimate.objects.create(name=jenis, type=jenis, project=org.project, workspace=org.ws)
        titik = EstimatePoint.objects.create(
            estimate=estimasi, key=3, value=nilai, project=org.project, workspace=org.ws
        )
        body = _kirim("GET", f"{BASE}/issues/{_issue(org, estimate_point=titik).id}/").json()
        assert body["estimate"] == {"value": nilai, "kind": jenis, "key": 3, "points": harapan}

    def test_selesai_lalu_diarsipkan_tetap_terbaca(self, plaza, org):
        """Plane mengarsipkan tugas selesai secara otomatis; XP membaca ulang belakangan."""
        selesai, di_project_arsip = _issue(org), _issue(org)
        for i in (selesai, di_project_arsip):
            i.state = org.done
            i.save()
        Issue.objects.filter(pk=selesai.pk).update(archived_at=date(2026, 12, 1))
        body = _kirim("GET", f"{BASE}/issues/{selesai.id}/").json()
        assert (body["state_group"], body["archived"]) == ("completed", True)
        assert body["completed_at"] is not None
        Project.objects.filter(pk=org.project.pk).update(archived_at=timezone.now())
        assert _kirim("GET", f"{BASE}/issues/{di_project_arsip.id}/").json()["archived"] is True

    def test_draf_triage_dan_terhapus_404(self, plaza, org):
        draf, triage, terhapus = _issue(org), _issue(org), _issue(org)
        Issue.objects.filter(pk=draf.pk).update(is_draft=True)
        state = State.objects.create(
            name="Triage", group="triage", color="#000", project=org.project, workspace=org.ws, is_triage=True
        )
        Issue.objects.filter(pk=triage.pk).update(state=state)
        terhapus.delete()
        for i in (draf, triage, terhapus):
            assert _kirim("GET", f"{BASE}/issues/{i.id}/").status_code == 404

    def test_tidak_ada_404(self, plaza):
        assert _kirim("GET", f"{BASE}/issues/{uuid4()}/").status_code == 404


URL_TUGAS = "/api/workspaces/{slug}/projects/{project_id}/issues/"
URL_PERSETUJUAN = "/api/workspaces/{slug}/projects/{project_id}/persetujuan-penugasan/"


def _klien(user):
    client = APIClient()
    client.force_authenticate(user=user)
    return client


@pytest.mark.django_db
class TestPersetujuanAlurNyata:
    """`approval_status` lewat alur Space yang sebenarnya (KEP-55), bukan baris buatan tangan.

    Aturan XP yang dijaga: tugas dihitung selesai saat `state_group` = completed dan
    `approval_status` bukan pending. Penyelesaian staf ditahan di In Progress sampai disetujui.
    """

    @pytest.fixture(autouse=True)
    def gerbang(self, monkeypatch):
        monkeypatch.setenv(HIERARKI_GERBANG_TUGAS, "1")

    def _buat(self, org, oleh):
        r = _klien(oleh).post(
            URL_TUGAS.format(slug=org.ws.slug, project_id=org.project.id),
            {"name": "Tugas", "assignee_ids": [str(oleh.id)]},
            format="json",
        )
        assert r.status_code == 201, r.content
        return r.json()["id"]

    def _selesaikan(self, org, oleh, issue_id):
        r = _klien(oleh).patch(
            f"{URL_TUGAS.format(slug=org.ws.slug, project_id=org.project.id)}{issue_id}/",
            {"state_id": str(org.done.id)},
            format="json",
        )
        assert r.status_code in (200, 204), r.content

    def _putuskan(self, org, aksi, issue_id, **extra):
        baris = PersetujuanPenugasan.objects.get(issue_id=issue_id, status=STATUS_PERSETUJUAN_MENUNGGU)
        r = _klien(org.manager).post(
            f"{URL_PERSETUJUAN.format(slug=org.ws.slug, project_id=org.project.id)}{baris.id}/",
            {"aksi": aksi, **extra},
            format="json",
        )
        assert r.status_code == 200, r.content

    def _baca(self, issue_id):
        # Dua GET yang sama dalam satu detik adalah replay (401); tiap baca di sini disengaja.
        cache.clear()
        body = _kirim("GET", f"{BASE}/issues/{issue_id}/").json()
        return body["state_group"], body["approval_status"], body["approved_at"]

    def _completed_by(self, issue_id):
        cache.clear()
        return _kirim("GET", f"{BASE}/issues/{issue_id}/").json()["completed_by"]

    def test_staf_selesai_ditahan_lalu_disetujui(self, plaza, org, django_capture_on_commit_callbacks, monkeypatch):
        issue_id = self._buat(org, org.staf)
        self._selesaikan(org, org.staf, issue_id)
        assert self._baca(issue_id) == ("started", "pending", None)

        terkirim = []
        monkeypatch.setattr(
            webhook_task, "model_activity", type("Rekam", (), {"delay": staticmethod(lambda **k: terkirim.append(k))})
        )
        with django_capture_on_commit_callbacks(execute=True):
            self._putuskan(org, "setujui", issue_id)
        disetujui = PersetujuanPenugasan.objects.get(issue_id=issue_id).diputuskan_pada
        assert self._baca(issue_id) == ("completed", "approved", disetujui.isoformat())
        assert self._completed_by(issue_id) == str(org.staf.id)
        assert [(k["model_name"], k["model_id"], k["requested_data"]) for k in terkirim] == [
            ("issue", issue_id, {"state_id": str(org.done.id)})
        ]

    def test_webhook_gagal_tidak_menggagalkan_persetujuan(
        self, plaza, org, django_capture_on_commit_callbacks, monkeypatch, caplog
    ):
        """Broker mati sesudah commit tidak boleh menjadi galat: keputusannya sudah tersimpan."""
        issue_id = self._buat(org, org.staf)
        self._selesaikan(org, org.staf, issue_id)

        def putus(**_):
            raise ConnectionError("broker mati")

        monkeypatch.setattr(webhook_task, "model_activity", type("Rekam", (), {"delay": staticmethod(putus)}))
        with django_capture_on_commit_callbacks(execute=True):
            self._putuskan(org, "setujui", issue_id)
        assert self._baca(issue_id)[:2] == ("completed", "approved")

    def test_staf_ditolak_kembali_ke_progres(self, plaza, org):
        issue_id = self._buat(org, org.staf)
        self._selesaikan(org, org.staf, issue_id)
        self._putuskan(org, "tolak", issue_id, alasan="belum lengkap")
        assert self._baca(issue_id) == ("started", "rejected", None)
        assert PersetujuanPenugasan.objects.get(issue_id=issue_id).status == STATUS_PERSETUJUAN_DITOLAK

    def test_atasan_menyelesaikan_tugas_staf_tanpa_persetujuan(self, plaza, org):
        issue_id = self._buat(org, org.staf)
        self._selesaikan(org, org.manager, issue_id)
        assert self._baca(issue_id) == ("completed", "none", None)
        assert self._completed_by(issue_id) == str(org.manager.id)

    def test_dibuka_kembali_menghapus_penyelesai(self, plaza, org):
        issue_id = self._buat(org, org.staf)
        self._selesaikan(org, org.manager, issue_id)
        assert self._completed_by(issue_id) == str(org.manager.id)
        r = _klien(org.manager).patch(
            f"{URL_TUGAS.format(slug=org.ws.slug, project_id=org.project.id)}{issue_id}/",
            {"state_id": str(org.todo.id)},
            format="json",
        )
        assert r.status_code in (200, 204), r.content
        assert self._completed_by(issue_id) is None

    def test_orang_tanpa_jenjang_ikut_ditahan(self, plaza, org):
        tanpa_jenjang = _user("polos", org.ws)
        ProjectMember.objects.create(project=org.project, member=tanpa_jenjang, workspace=org.ws, role=15)
        issue = _issue(org)
        _assign(issue, tanpa_jenjang)
        self._selesaikan(org, tanpa_jenjang, str(issue.id))
        assert self._baca(issue.id) == ("started", "pending", None)


@pytest.mark.django_db
class TestCompletedByTakBisaDitulis:
    """`completed_by` memberi XP di Plaza: klien tidak boleh menulisnya, lewat UI maupun token API."""

    def _selesai(self, org):
        issue = _issue(org)
        _assign(issue, org.staf)
        issue._completed_by_override = org.manager
        issue.state = org.done
        issue.save()
        issue.refresh_from_db()
        assert issue.completed_by_id == org.manager.id
        return issue

    def test_patch_ui_tidak_mengubah(self, plaza, org):
        # Tugas yang sudah selesai dikunci (403), jadi celahnya ada di tugas yang masih terbuka.
        issue = _issue(org)
        _assign(issue, org.staf)
        r = _klien(org.manager).patch(
            f"{URL_TUGAS.format(slug=org.ws.slug, project_id=org.project.id)}{issue.id}/",
            {"completed_by": str(org.staf.id), "name": "Ganti nama"},
            format="json",
        )
        assert r.status_code in (200, 204), r.content
        issue.refresh_from_db()
        assert (issue.name, issue.completed_by_id) == ("Ganti nama", None)

    def test_patch_token_api_tidak_mengubah(self, plaza, org):
        issue = _issue(org)
        _assign(issue, org.staf)
        ProjectMember.objects.update_or_create(
            project=org.project,
            member=org.manager,
            defaults={"workspace": org.ws, "role": 20, "is_active": True},
        )
        token = APIToken.objects.create(user=org.manager, label="uji", token="plaza-completed-by-token")
        r = APIClient().patch(
            f"/api/v1/workspaces/{org.ws.slug}/projects/{org.project.id}/issues/{issue.id}/",
            {"completed_by": str(org.staf.id), "name": "Ganti nama"},
            format="json",
            HTTP_X_API_KEY=token.token,
        )
        assert r.status_code in (200, 204), r.content
        issue.refresh_from_db()
        assert (issue.name, issue.completed_by_id) == ("Ganti nama", None)

    def test_pindah_antar_status_selesai_tidak_mencap_ulang(self, plaza, org):
        done2 = State.objects.create(
            name="Verified", group="completed", color="#000", project=org.project, workspace=org.ws
        )
        issue = self._selesai(org)
        waktu = issue.completed_at
        issue = Issue.objects.get(pk=issue.pk)
        issue._completed_by_override = org.staf
        issue.state = done2
        issue.save()
        issue.refresh_from_db()
        assert (issue.state_id, issue.completed_by_id, issue.completed_at) == (done2.id, org.manager.id, waktu)

    @pytest.mark.parametrize(
        "dotted",
        [
            "plane.app.serializers.issue.IssueCreateSerializer",
            "plane.api.serializers.issue.IssueSerializer",
            "plane.api.serializers.issue.IssueExpandSerializer",
            "plane.space.serializer.issue.IssueCreateSerializer",
            "plane.space.serializer.issue.IssueSerializer",
        ],
    )
    def test_serializer_menolak_completed_by(self, dotted):
        modul, nama = dotted.rsplit(".", 1)
        kelas = getattr(__import__(modul, fromlist=[nama]), nama)
        assert kelas().fields["completed_by"].read_only is True


@pytest.mark.django_db
class TestTugasTerbuka:
    def test_hanya_terbuka_dan_milik_orangnya(self, plaza, org):
        terbuka = _issue(org, name="Open", target_date=date(2026, 12, 20))
        selesai = _issue(org, name="Closed")
        milik_lain = _issue(org, name="Other")
        _assign(terbuka, org.staf)
        _assign(selesai, org.staf)
        _assign(milik_lain, org.manager)
        selesai.state = org.done
        selesai.save()

        r = _kirim("GET", f"{BASE}/users/{org.staf.id}/issues/?open=1")
        assert r.status_code == 200
        assert r.json() == [
            {
                "id": str(terbuka.id),
                "project_id": str(org.project.id),
                "project_name": "Pump Board",
                "ref": f"PMP-{terbuka.sequence_id}",
                "name": "Open",
                "priority": "none",
                "state_group": "unstarted",
                "target_date": "2026-12-20",
            }
        ]

    def test_orang_tidak_dikenal_404(self, plaza):
        assert _kirim("GET", f"{BASE}/users/{uuid4()}/issues/?open=1").status_code == 404


@pytest.mark.django_db
class TestWorklog:
    def _body(self, org, **ubah):
        return {
            "user_sub": str(org.staf.id),
            "minutes": 25,
            "started_at": "2026-12-18T02:00:00Z",
            "note": "Focus",
            **ubah,
        }

    def test_dibuat_atas_nama_orangnya_dan_idempoten(self, plaza, org):
        issue = _issue(org)
        path = f"{BASE}/issues/{issue.id}/worklogs/"
        pertama = _kirim("POST", path, self._body(org))
        assert pertama.status_code == 201
        assert pertama.json() == {
            "id": pertama.json()["id"],
            "issue_id": str(issue.id),
            "user_sub": str(org.staf.id),
            "minutes": 25,
            "started_at": "2026-12-18T02:00:00+00:00",
            "note": "Focus",
        }
        ulang = _kirim("POST", path, self._body(org, minutes=40))
        assert ulang.status_code == 200
        assert ulang.json()["id"] == pertama.json()["id"]
        assert ulang.json()["minutes"] == 25
        log = IssueWorkLog.objects.get(issue=issue)
        assert (log.logged_by_id, log.created_by_id, log.duration) == (org.staf.id, org.staf.id, 25)

        lain = _kirim("POST", path, self._body(org, started_at="2026-12-18T03:00:00Z"))
        assert lain.status_code == 201
        assert IssueWorkLog.objects.filter(issue=issue).count() == 2

    @pytest.mark.parametrize("menit", [0, 1441, None])
    def test_durasi_tidak_sah_400(self, plaza, org, menit):
        r = _kirim("POST", f"{BASE}/issues/{_issue(org).id}/worklogs/", self._body(org, minutes=menit))
        assert r.status_code == 400
        assert not IssueWorkLog.objects.exists()

    @pytest.mark.parametrize(
        "mulai",
        ["besok", "2026-13-45T02:00:00Z", 1766016000, None, "0001-01-01T00:00:00+14:00", "9999-12-31T23:59:59-14:00"],
    )
    def test_started_at_rusak_400(self, plaza, org, mulai):
        r = _kirim("POST", f"{BASE}/issues/{_issue(org).id}/worklogs/", self._body(org, started_at=mulai))
        assert (r.status_code, r.json()) == (400, {"error": "invalid_started_at"})

    def test_orang_nonaktif_403(self, plaza, org):
        User.objects.filter(pk=org.staf.pk).update(is_active=False)
        r = _kirim("POST", f"{BASE}/issues/{_issue(org).id}/worklogs/", self._body(org))
        assert (r.status_code, r.json()) == (403, {"error": "user_inactive"})

    def test_bukan_anggota_project_403(self, plaza, org):
        luar = _user("luar", org.ws)
        r = _kirim("POST", f"{BASE}/issues/{_issue(org).id}/worklogs/", self._body(org, user_sub=str(luar.id)))
        assert (r.status_code, r.json()) == (403, {"error": "not_a_project_member"})

    @pytest.mark.parametrize("sub", ["bukan-uuid", None])
    def test_orang_tidak_dikenal_400(self, plaza, org, sub):
        r = _kirim("POST", f"{BASE}/issues/{_issue(org).id}/worklogs/", self._body(org, user_sub=sub))
        assert (r.status_code, r.json()) == (400, {"error": "unknown_user"})

    def test_tamu_403(self, plaza, org):
        ProjectMember.objects.filter(project=org.project, member=org.staf).update(role=5)
        r = _kirim("POST", f"{BASE}/issues/{_issue(org).id}/worklogs/", self._body(org))
        assert (r.status_code, r.json()) == (403, {"error": "insufficient_project_role"})
        assert not IssueWorkLog.objects.exists()

    def test_tugas_arsip_draf_triage_dan_project_terarsip_404(self, plaza, org):
        arsip, draf, triage = _issue(org), _issue(org), _issue(org)
        Issue.objects.filter(pk=arsip.pk).update(archived_at=date(2026, 12, 1))
        Issue.objects.filter(pk=draf.pk).update(is_draft=True)
        state = State.objects.create(
            name="Triage", group="triage", color="#000", project=org.project, workspace=org.ws, is_triage=True
        )
        Issue.objects.filter(pk=triage.pk).update(state=state)
        for i in (arsip, draf, triage):
            assert _kirim("POST", f"{BASE}/issues/{i.id}/worklogs/", self._body(org)).status_code == 404
        biasa = _issue(org)
        Project.objects.filter(pk=org.project.pk).update(archived_at=timezone.now())
        assert _kirim("POST", f"{BASE}/issues/{biasa.id}/worklogs/", self._body(org)).status_code == 404
        assert not IssueWorkLog.objects.exists()

    def test_idempoten_lintas_zona_waktu(self, plaza, org):
        path = f"{BASE}/issues/{_issue(org).id}/worklogs/"
        pertama = _kirim("POST", path, self._body(org, started_at="2026-12-18T09:00:00+07:00"))
        ulang = _kirim("POST", path, self._body(org, started_at="2026-12-18T02:00:00Z"))
        assert (pertama.status_code, ulang.status_code) == (201, 200)
        assert pertama.json()["id"] == ulang.json()["id"]
        assert pertama.json()["started_at"] == "2026-12-18T02:00:00+00:00"

    def test_kunci_penahan_pakai_utc(self, plaza, org, monkeypatch):
        from django.db import connection as koneksi

        kunci = []
        asli = koneksi.cursor
        issue = _issue(org)

        class Pengintai:
            def __init__(self, kursor):
                self._k = kursor

            def execute(self, sql, params=None):
                if "pg_advisory_xact_lock" in sql:
                    kunci.append(params[0])
                return self._k.execute(sql, params)

            def __getattr__(self, nama):
                return getattr(self._k, nama)

            def __enter__(self):
                self._k.__enter__()
                return self

            def __exit__(self, *a):
                return self._k.__exit__(*a)

        monkeypatch.setattr(koneksi, "cursor", lambda: Pengintai(asli()))
        _kirim("POST", f"{BASE}/issues/{issue.id}/worklogs/", self._body(org, started_at="2026-12-18T09:00:00+07:00"))
        assert kunci and kunci[0].endswith("2026-12-18T02:00:00+00:00")

    @pytest.mark.parametrize("badan", [[1, 2], "teks", 5])
    def test_badan_bukan_objek_400(self, plaza, org, badan):
        r = _kirim("POST", f"{BASE}/issues/{_issue(org).id}/worklogs/", badan)
        assert r.status_code == 400
        assert not IssueWorkLog.objects.exists()


@pytest.mark.django_db
class TestPindahStatus:
    """Widget Kanban Plaza: pindah grup status atas nama orangnya, lewat gerbang PATCH Space."""

    @pytest.fixture(autouse=True)
    def latar(self, monkeypatch):
        monkeypatch.setenv(HIERARKI_GERBANG_TUGAS, "1")
        self.aktivitas = mock.MagicMock()
        self.webhook = mock.MagicMock()
        monkeypatch.setattr(plaza_views, "issue_activity", self.aktivitas)
        monkeypatch.setattr(plaza_views, "model_activity", self.webhook)

    def _tugas_staf(self, org):
        issue = _issue(org)
        _assign(issue, org.staf)
        return issue

    def _pindah(self, issue, oleh, grup, **kw):
        return _kirim("POST", f"{BASE}/issues/{issue.id}/state/", {"user_sub": str(oleh.id), "state_group": grup}, **kw)

    def test_pindah_atas_nama_orangnya_dengan_aktivitas_dan_webhook(self, plaza, org):
        doing = State.objects.get(project=org.project, name="Doing")
        issue = self._tugas_staf(org)
        r = self._pindah(issue, org.staf, "started")
        assert (r.status_code, r.json()) == (
            200,
            {"id": str(issue.id), "state_group": "started", "state_name": "Doing"},
        )
        issue.refresh_from_db()
        assert (issue.state_id, issue.updated_by_id) == (doing.id, org.staf.id)
        aktivitas = self.aktivitas.delay.call_args.kwargs
        assert (aktivitas["type"], aktivitas["actor_id"], aktivitas["notification"]) == (
            "issue.activity.updated",
            str(org.staf.id),
            True,
        )
        assert json.loads(aktivitas["requested_data"]) == {"state_id": str(doing.id)}
        assert json.loads(aktivitas["current_instance"])["state_id"] == str(org.todo.id)
        webhook = self.webhook.delay.call_args.kwargs
        assert (webhook["model_name"], webhook["model_id"], webhook["requested_data"]) == (
            "issue",
            str(issue.id),
            {"state_id": str(doing.id)},
        )

    def test_ulang_ke_grup_yang_sama_200_tanpa_aktivitas(self, plaza, org):
        issue = self._tugas_staf(org)
        assert self._pindah(issue, org.staf, "started").status_code == 200
        ulang = self._pindah(issue, org.staf, "started", waktu=int(time.time()) - 1)
        assert (ulang.status_code, ulang.json()["state_group"]) == (200, "started")
        assert self.aktivitas.delay.call_count == 1
        assert self.webhook.delay.call_count == 1

    def test_bukan_anggota_project_403(self, plaza, org):
        luar = _user("luar", org.ws)
        issue = self._tugas_staf(org)
        r = self._pindah(issue, luar, "started")
        assert (r.status_code, r.json()) == (403, {"error": "forbidden"})
        issue.refresh_from_db()
        assert issue.state_id == org.todo.id
        self.aktivitas.delay.assert_not_called()

    def test_tamu_dan_staf_yang_tidak_terlibat_403(self, plaza, org):
        issue = _issue(org)
        assert self._pindah(issue, org.staf, "started").json() == {"error": "forbidden"}
        _assign(issue, org.staf)
        ProjectMember.objects.filter(project=org.project, member=org.staf).update(role=5)
        assert self._pindah(issue, org.staf, "started", waktu=int(time.time()) - 1).status_code == 403
        issue.refresh_from_db()
        assert issue.state_id == org.todo.id

    def test_tugas_privat_yang_tak_terlihat_403(self, plaza, org):
        rekan = _user("rekan", org.ws)
        ProjectMember.objects.create(project=org.project, member=rekan, workspace=org.ws, role=15)
        issue = self._tugas_staf(org)
        Issue.objects.filter(pk=issue.pk).update(is_private=True)
        assert self._pindah(issue, rekan, "started").status_code == 403

    def test_staf_ke_selesai_409_tanpa_pengajuan(self, plaza, org):
        issue = self._tugas_staf(org)
        r = self._pindah(issue, org.staf, "completed")
        assert (r.status_code, r.json()) == (409, {"error": "approval_required"})
        issue.refresh_from_db()
        assert (issue.state_id, issue.completed_at) == (org.todo.id, None)
        assert not PersetujuanPenugasan.objects.filter(issue=issue).exists()
        self.aktivitas.delay.assert_not_called()

    def test_atasan_menyelesaikan_mengisi_completed_at(self, plaza, org):
        issue = self._tugas_staf(org)
        r = self._pindah(issue, org.manager, "completed")
        assert (r.status_code, r.json()["state_group"], r.json()["state_name"]) == (200, "completed", "Done")
        issue.refresh_from_db()
        assert issue.state_id == org.done.id
        assert issue.completed_at is not None
        assert issue.completed_by_id == org.manager.id
        cache.clear()
        dibaca = _kirim("GET", f"{BASE}/issues/{issue.id}/").json()
        assert (dibaca["state_group"], dibaca["approval_status"]) == ("completed", "none")

    def test_tanpa_status_di_grup_409(self, plaza, org):
        issue = self._tugas_staf(org)
        r = self._pindah(issue, org.manager, "backlog")
        assert (r.status_code, r.json()) == (409, {"error": "no_state"})

    def test_memilih_status_bawaan_lalu_urutan_terawal(self, plaza, org):
        for nama, grup in (("Review", "started"), ("Ready", "unstarted")):
            State.objects.create(name=nama, group=grup, color="#000", project=org.project, workspace=org.ws)
        State.objects.filter(project=org.project, name__in=("Review", "Ready")).update(sequence=1)
        issue = self._tugas_staf(org)
        assert self._pindah(issue, org.staf, "started").json()["state_name"] == "Review"
        assert self._pindah(issue, org.staf, "unstarted", waktu=int(time.time()) - 1).json()["state_name"] == "Todo"

    def test_tanda_tangan_salah_401_tanpa_perubahan(self, plaza, org):
        issue = self._tugas_staf(org)
        r = self._pindah(issue, org.staf, "started", rahasia="bukan-rahasianya")
        assert r.status_code == 401
        issue.refresh_from_db()
        assert issue.state_id == org.todo.id

    def test_tidak_dikenal_dan_badan_rusak(self, plaza, org):
        issue = self._tugas_staf(org)
        r = _kirim("POST", f"{BASE}/issues/{uuid4()}/state/", {"user_sub": str(org.staf.id), "state_group": "started"})
        assert r.status_code == 404
        r = _kirim("POST", f"{BASE}/issues/{issue.id}/state/", {"user_sub": str(uuid4()), "state_group": "started"})
        assert (r.status_code, r.json()) == (404, {"error": "unknown_user"})
        r = _kirim("POST", f"{BASE}/issues/{issue.id}/state/", {"user_sub": str(org.staf.id), "state_group": "triage"})
        assert (r.status_code, r.json()) == (400, {"error": "invalid_state_group"})
        r = _kirim("POST", f"{BASE}/issues/{issue.id}/state/", [1])
        assert (r.status_code, r.json()) == (400, {"error": "invalid_body"})

    def test_dibatasi_per_orang(self, plaza, org, monkeypatch):
        monkeypatch.setattr(plaza_views.PlazaStatusThrottle, "rate", "2/minute")
        issue = self._tugas_staf(org)
        sekarang = int(time.time())
        kode = [self._pindah(issue, org.staf, "started", waktu=sekarang - i).status_code for i in range(3)]
        assert kode == [200, 200, 429]
        assert self._pindah(issue, org.manager, "started", waktu=sekarang - 3).status_code == 200
