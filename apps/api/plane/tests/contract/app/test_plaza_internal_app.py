# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: API internal Paradise Plaza
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Contract 2 (paradise/PLAZA.md): tanda tangan HMAC, sakelar God Mode, bentuk tiap endpoint."""

import json
import logging
import time
from datetime import date, datetime, timedelta, timezone as dt_timezone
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
    FileAsset,
    Issue,
    IssueAssignee,
    IssueActivity,
    IssueComment,
    IssueLink,
    IssueRelation,
    IssueWorkLog,
    JabatanOrganisasi,
    Notification,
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
    UserNotificationPreference,
    WorkspaceMember,
)
from plane.bgtasks import webhook_task
from plane.license.api.views.configuration import InstanceConfigurationEndpoint
from plane.license.api.views.member import InstanceMemberEndpoint
from plane.license.models import Instance, InstanceAdmin, InstanceConfiguration
from plane.license.utils.encryption import encrypt_data
from plane.plaza import autentikasi
from plane.plaza.autentikasi import tanda_tangan
from plane.plaza.fakta_xp import fakta_xp
from plane.plaza.views import _aktivitas
from plane.utils import aturan
from plane.utils.aturan import area_tugas as B
from plane.utils.aturan.jenis import ke_teks
from plane.utils.preferensi_email import SAKLAR_NOTIFIKASI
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
    def test_cover_url_absolut(self, plaza, org, settings):
        settings.WEB_URL = "https://space.test"
        org.staf.cover_image = "https://images.unsplash.com/foto.jpg"
        org.staf.save(update_fields=["cover_image"])
        r = _kirim("GET", f"{BASE}/users/")
        per_sub = {u["sub"]: u for u in r.json()}
        assert per_sub[str(org.staf.id)]["cover_url"] == "https://images.unsplash.com/foto.jpg"

        asset = FileAsset.objects.create(
            attributes={"name": "c.png", "type": "image/png", "size": 10},
            asset="cover/c.png",
            size=10,
            entity_type=FileAsset.EntityTypeContext.USER_COVER,
            created_by=org.staf,
        )
        org.staf.cover_image_asset = asset
        org.staf.save(update_fields=["cover_image_asset"])
        # Detik lain: permintaan yang sama dalam satu detik ditolak sebagai ulangan.
        r = _kirim("GET", f"{BASE}/users/", waktu=int(time.time()) + 1)
        per_sub = {u["sub"]: u for u in r.json()}
        assert per_sub[str(org.staf.id)]["cover_url"] == f"https://space.test/api/assets/v2/static/{asset.id}/"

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
            "cover_url": None,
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
        isi = r.json()
        # Tiga daftar ini punya tesnya sendiri (`test_komentar_dan_catatan_selalu_ada`, `TestFaktaXp`).
        assert (isi.pop("comments"), isi.pop("worklogs")) == ([], [])
        assert isi.pop("xp")["sub_issues"][0]["name"] == "Sub"
        assert isi == {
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

    def test_komentar_dan_catatan_selalu_ada(self, plaza, org):
        sepi = _issue(org)
        body = _kirim("GET", f"{BASE}/issues/{sepi.id}/").json()
        assert (body["comments"], body["worklogs"]) == ([], [])

        ramai = _issue(org)
        for n in range(52):
            IssueComment.objects.create(
                issue=ramai, project=org.project, workspace=org.ws, actor=org.staf, comment_html=f"<p>c{n}</p>"
            )
        IssueComment.objects.create(
            issue=ramai, project=org.project, workspace=org.ws, actor=None, comment_html=f"<p>{'x' * 600}</p>"
        )
        gone = IssueComment.objects.create(
            issue=ramai, project=org.project, workspace=org.ws, actor=org.staf, comment_html="<p>gone</p>"
        )
        gone.delete()
        IssueComment.objects.create(
            issue=ramai,
            project=org.project,
            workspace=org.ws,
            actor=org.staf,
            comment_html="<p>eksternal</p>",
            access="EXTERNAL",
        )
        IssueWorkLog.objects.create(
            issue=ramai, project=org.project, workspace=org.ws, logged_by=org.staf, duration=5, description="ok"
        )
        IssueWorkLog.objects.create(issue=ramai, project=org.project, workspace=org.ws, logged_by=org.staf, duration=5)
        body = _kirim("GET", f"{BASE}/issues/{ramai.id}/").json()
        assert len(body["comments"]) == 50
        assert body["comments"][-1]["by"] is None and len(body["comments"][-1]["text"]) == 500
        assert all(c["text"] not in ("gone", "eksternal") for c in body["comments"])
        assert [w["note"] for w in body["worklogs"]] == ["ok"]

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


@pytest.mark.django_db
class TestFaktaXp:
    """Blok `xp`: fakta mentah untuk aturan XP VX01_v2 di Plaza."""

    def _xp(self, issue):
        return _kirim("GET", f"{BASE}/issues/{issue.id}/").json()["xp"]

    def _ajukan(self, org, issue, status, menit, alasan="", oleh=None):
        saat = datetime(2026, 12, 9, 2, 0, tzinfo=dt_timezone.utc) + timedelta(minutes=menit)
        return PersetujuanPenugasan.objects.create(
            workspace=org.ws,
            project=org.project,
            issue=issue,
            pemohon=org.staf,
            penerima=org.staf,
            status=status,
            diputuskan_oleh=oleh or org.manager,
            diputuskan_pada=saat,
            alasan=alasan,
        )

    def test_tugas_sepi_tetap_lengkap(self, plaza, org):
        issue = _issue(org)
        assert self._xp(issue) == {
            "description_has_media": False,
            "attachments": [],
            "link_count": 0,
            "approvals": [],
            "due_changes": [],
            "priority_changes": [],
            "started_at": None,
            "parent_id": None,
            "sub_issues": [],
            "blocked_by": [],
            "update_days": [],
            "creator_month_items": 1,
        }

    def test_tenggat_isian_sistem_ditandai_otomatis(self, plaza, org):
        """KEP-41 mengisi due date yang kosong saat selesai. Plaza tidak boleh membayarnya sebagai tepat waktu."""
        issue = _issue(org)
        issue.state = org.done
        issue.save()
        issue.refresh_from_db()
        (isian,) = self._xp(issue)["due_changes"]
        assert (isian["from"], isian["to"], isian["auto"]) == (None, issue.target_date.isoformat(), True)

    def test_perubahan_orang_dan_hari_tersentuh(self, plaza, org):
        issue = _issue(org)
        mulai = State.objects.get(project=org.project, name="Doing")
        umum = {"issue": issue, "project": org.project, "workspace": org.ws, "actor": org.staf, "verb": "updated"}
        for bidang, lama, baru, id_baru, saat in (
            # 17.30 UTC = 00.30 hari berikutnya di Jakarta.
            ("target_date", "2026-12-10", "None", None, datetime(2026, 12, 7, 17, 30, tzinfo=dt_timezone.utc)),
            ("priority", "none", "urgent", None, datetime(2026, 12, 8, 3, 0, tzinfo=dt_timezone.utc)),
            ("state", "Todo", "Doing", mulai.id, datetime(2026, 12, 9, 3, 0, tzinfo=dt_timezone.utc)),
        ):
            log = IssueActivity.objects.create(
                field=bidang, old_value=lama, new_value=baru, new_identifier=id_baru, **umum
            )
            IssueActivity.objects.filter(pk=log.pk).update(created_at=saat)
        sistem = IssueActivity.objects.create(field="name", **{**umum, "actor": None})
        IssueActivity.objects.filter(pk=sistem.pk).update(created_at=datetime(2026, 12, 20, tzinfo=dt_timezone.utc))
        xp = self._xp(issue)
        assert xp["due_changes"] == [
            {"at": "2026-12-07T17:30:00+00:00", "by": str(org.staf.id), "from": "2026-12-10", "to": None, "auto": False}
        ]
        assert xp["priority_changes"] == [{"at": "2026-12-08T03:00:00+00:00", "from": "none", "to": "urgent"}]
        assert xp["started_at"] == "2026-12-09T03:00:00+00:00"
        assert xp["update_days"] == ["2026-12-08", "2026-12-09"]

    def test_persetujuan_dengan_catatan_dan_jeda(self, plaza, org):
        lain, issue = _issue(org), _issue(org)
        self._ajukan(org, lain, STATUS_PERSETUJUAN_DISETUJUI, 0)
        self._ajukan(org, issue, STATUS_PERSETUJUAN_DITOLAK, 0.2, alasan="Foto hasilnya belum ada")
        self._ajukan(org, issue, STATUS_PERSETUJUAN_DISETUJUI, 60)
        tolak, setuju = self._xp(issue)["approvals"]
        assert (tolak["status"], tolak["note"], tolak["by"]) == (
            "rejected",
            "Foto hasilnya belum ada",
            str(org.manager.id),
        )
        assert (tolak["seconds_since_previous"], setuju["seconds_since_previous"]) == (12, 3588)
        assert self._xp(lain)["approvals"][0]["seconds_since_previous"] is None

    def _tinjauan(self, org, suntingan, *, menit_ajukan=0, menit_putus=60, status=STATUS_PERSETUJUAN_DISETUJUI):
        """Fakta `review` satu keputusan. `suntingan`: (menit, field, lama, baru, extra)."""
        awal = datetime(2026, 12, 9, 2, 0, tzinfo=dt_timezone.utc)
        issue = _issue(org)
        Issue.objects.filter(pk=issue.pk).update(created_at=awal - timedelta(days=3))
        for menit, bidang, lama, baru, extra in suntingan:
            log = IssueActivity.objects.create(
                **{
                    "issue": issue,
                    "project": org.project,
                    "workspace": org.ws,
                    "actor": org.manager,
                    "verb": "updated",
                    "field": bidang,
                    "old_value": lama,
                    "new_value": baru,
                    **extra,
                }
            )
            IssueActivity.objects.filter(pk=log.pk).update(created_at=awal + timedelta(minutes=menit))
        p = self._ajukan(org, issue, status, menit_putus)
        PersetujuanPenugasan.objects.filter(pk=p.pk).update(created_at=awal + timedelta(minutes=menit_ajukan))
        return self._xp(issue)["approvals"][0]["review"]

    def test_tinjauan_hanya_suntingan_penyetuju_di_jendelanya(self, plaza, org):
        tinjauan = self._tinjauan(
            org,
            [
                (-90, "priority", "low", "high", {}),  # terlalu lama sebelum pengajuan
                (-30, "priority", "high", "urgent", {}),  # sesaat sebelum pengajuan
                (10, "description", "<p>Pompa</p>", "<p>Pompa</p><p>Tekanan dicek 4 bar</p>", {}),
                (15, "start_date", "", "2026-12-01", {"actor": org.staf}),  # orang lain
                (20, "target_date", "", "2026-12-09", {"comment": "automatically set"}),  # sistem
                (30, "approval", None, "Bagus", {"verb": "approved"}),  # tindakan menyetujui
                (31, "state", "Doing", "Done", {}),
                (70, "name", "Fix pump", "Fix the main pump", {}),  # sesudah keputusan
            ],
        )
        assert tinjauan == {
            "since": "2026-12-09T01:00:00+00:00",
            "edits": [{"field": "priority", "words": None}, {"field": "description", "words": 4}],
            "links": 0,
        }

    def test_tinjauan_suntingan_yang_dikembalikan_tidak_dihitung(self, plaza, org):
        label, lain = uuid4(), uuid4()
        tinjauan = self._tinjauan(
            org,
            [
                (5, "priority", "low", "high", {}),
                (6, "priority", "high", "low", {}),
                (7, "labels", "", "QC", {"new_identifier": label}),
                (8, "labels", "QC", "", {"old_identifier": label}),
                (9, "assignees", "", "budi", {"new_identifier": lain}),
                (10, "name", "Fix pump", "Fix pumps", {}),
                (11, "name", "Fix pumps", "Fix pump", {}),
                (12, "description", "<p>a b</p>", "<p>a b c</p>", {}),
                (13, "description", "<p>a b c</p>", "<p>a b c d</p>", {}),
            ],
        )
        assert tinjauan["edits"] == [{"field": "assignees", "words": None}, {"field": "description", "words": 2}]

    def test_tinjauan_tidak_dihitung_dua_kali_untuk_dua_keputusan(self, plaza, org):
        awal = datetime(2026, 12, 9, 2, 0, tzinfo=dt_timezone.utc)
        issue = _issue(org)
        Issue.objects.filter(pk=issue.pk).update(created_at=awal - timedelta(days=3))
        for menit, status in ((10, STATUS_PERSETUJUAN_DITOLAK), (30, STATUS_PERSETUJUAN_DISETUJUI)):
            p = self._ajukan(org, issue, status, menit)
            PersetujuanPenugasan.objects.filter(pk=p.pk).update(created_at=awal + timedelta(minutes=menit - 5))
        tautan = IssueLink.objects.create(issue=issue, project=org.project, workspace=org.ws, url="https://example.com")
        IssueLink.objects.filter(pk=tautan.pk).update(
            created_at=awal + timedelta(minutes=8), created_by_id=org.manager.id
        )
        tolak, setuju = self._xp(issue)["approvals"]
        assert (tolak["review"]["links"], setuju["review"]["links"]) == (1, 0)
        assert setuju["review"]["since"] == "2026-12-09T02:10:00+00:00"

    def test_tinjauan_kosong_selama_belum_diputuskan(self, plaza, org):
        issue = _issue(org)
        PersetujuanPenugasan.objects.create(
            workspace=org.ws,
            project=org.project,
            issue=issue,
            pemohon=org.staf,
            penerima=org.staf,
            status=STATUS_PERSETUJUAN_MENUNGGU,
        )
        (p,) = self._xp(issue)["approvals"]
        assert p["review"] is None and "_jendela" not in p

    def test_berkas_tautan_induk_dan_penahan(self, plaza, org):
        issue = _issue(org, description_html='<p>Lihat <image-component src="x"></image-component></p>')
        anak = _issue(org, name="Sub", parent=issue)
        komentar = IssueComment.objects.create(
            issue=issue, project=org.project, workspace=org.ws, actor=org.staf, comment_html="<p>Hasil</p>"
        )
        umum = {"workspace": org.ws, "project": org.project, "created_by": org.staf, "size": 1, "attributes": {}}
        T = FileAsset.EntityTypeContext
        pada_tugas = {"issue": issue, "entity_type": T.ISSUE_ATTACHMENT, **umum}
        FileAsset.objects.create(asset="a", is_uploaded=True, **pada_tugas)
        FileAsset.objects.create(
            asset="b", comment=komentar, entity_type=T.COMMENT_DESCRIPTION, is_uploaded=True, **umum
        )
        FileAsset.objects.create(asset="c", is_uploaded=False, **pada_tugas)
        IssueLink.objects.create(issue=issue, project=org.project, workspace=org.ws, url="https://example.com")
        IssueRelation.objects.create(
            issue=anak, related_issue=issue, relation_type="blocked_by", project=org.project, workspace=org.ws
        )
        xp = self._xp(issue)
        assert xp["description_has_media"] is True
        assert [a["on"] for a in xp["attachments"]] == ["item", "comment"]
        assert xp["link_count"] == 1
        assert xp["sub_issues"] == [{"id": str(anak.id), "name": "Sub"}]
        # Satu kiriman saja: dua permintaan yang sama dalam satu detik ditolak sebagai ulangan.
        xp_anak = self._xp(anak)
        assert (xp_anak["parent_id"], xp_anak["blocked_by"]) == (
            str(issue.id),
            [{"id": str(issue.id), "completed_at": None}],
        )

    def test_kuota_dihitung_per_pembuat_dan_bulan_jakarta(self, plaza, org):
        a, b, c = _issue(org), _issue(org), _issue(org)
        # 30 Nov 23.30 di Jakarta, dan 1 Des 00.30 di Jakarta (UTC-nya masih 30 Nov).
        Issue.objects.filter(pk=a.pk).update(created_at=datetime(2026, 11, 30, 16, 30, tzinfo=dt_timezone.utc))
        for i in (b, c):
            Issue.objects.filter(pk=i.pk).update(created_at=datetime(2026, 11, 30, 17, 30, tzinfo=dt_timezone.utc))
        assert (self._xp(a)["creator_month_items"], self._xp(b)["creator_month_items"]) == (1, 2)

    def test_jumlah_kueri_tidak_naik_per_tugas(self, plaza, org):
        def kueri_fakta(n):
            issues = [_issue(org) for _ in range(n)]
            with CaptureQueriesContext(connection) as ctx:
                fakta_xp(issues, _aktivitas([i.id for i in issues]))
            return len(ctx)

        assert kueri_fakta(1) == kueri_fakta(6)


@pytest.mark.django_db
class TestCompletedIssues:
    def _selesai(self, org, n, saat):
        hasil = []
        for k in range(n):
            i = _issue(org, name=f"Done {k}")
            i.state = org.done
            i.save()
            Issue.objects.filter(pk=i.pk).update(completed_at=saat)
            hasil.append(i)
        return hasil

    def test_hanya_selesai_berurutan_dan_berhalaman(self, plaza, org):
        saat = datetime(2025, 3, 1, 2, 0, tzinfo=dt_timezone.utc)
        selesai = self._selesai(org, 5, saat)  # satu completed_at: urutan kedua dari id
        _issue(org, name="Open")
        draf = self._selesai(org, 1, saat)[0]
        Issue.objects.filter(pk=draf.pk).update(is_draft=True)
        diarsip = self._selesai(org, 1, saat)[0]
        Issue.objects.filter(pk=diarsip.pk).update(archived_at=date(2025, 4, 1))
        harap = sorted(str(i.id) for i in [*selesai, diarsip])

        terkumpul, path = [], f"{BASE}/issues/completed/?limit=2"
        for _ in range(10):
            r = _kirim("GET", path)
            assert r.status_code == 200
            body = r.json()
            assert len(body["results"]) <= 2
            terkumpul += [b["id"] for b in body["results"]]
            if body["next"] is None:
                break
            path = (
                f"{BASE}/issues/completed/?limit=2&after_at={quote(body['next']['after_at'])}"
                f"&after_id={body['next']['after_id']}"
            )
        assert terkumpul == harap
        assert all(b["state_group"] == "completed" for b in r.json()["results"])

    def test_bentuk_sama_dengan_satu_tugas(self, plaza, org):
        i = self._selesai(org, 1, datetime(2025, 1, 2, tzinfo=dt_timezone.utc))[0]
        _assign(i, org.staf)
        baris = _kirim("GET", f"{BASE}/issues/completed/").json()["results"][0]
        assert baris == _kirim("GET", f"{BASE}/issues/{i.id}/").json()

    @pytest.mark.parametrize("query", ["limit=abc", "after_at=2025-01-01T00:00:00Z", "after_at=bad&after_id=bad"])
    def test_query_rusak_400(self, plaza, query):
        assert _kirim("GET", f"{BASE}/issues/completed/?{query}").status_code == 400

    def test_mati_404(self, plaza):
        _setel(PLAZA_ENABLED="0")
        assert _kirim("GET", f"{BASE}/issues/completed/").status_code == 404


@pytest.mark.django_db
class TestWorkspaceLogo:
    @pytest.mark.parametrize(
        "logo,harapan",
        [
            ("/api/assets/v2/static/abc/", "https://space.example.com/api/assets/v2/static/abc/"),
            ("https://cdn.example.com/logo.png", "https://cdn.example.com/logo.png"),
            ("http://cdn.example.com/logo.png", None),
            ("", None),
        ],
    )
    def test_logo_absolut_https_atau_kosong(self, plaza, workspace, settings, logo, harapan):
        settings.WEB_URL = "https://space.example.com"
        workspace.logo = logo
        workspace.save()
        r = _kirim("GET", f"{BASE}/workspace/")
        assert r.status_code == 200
        assert r.json() == {"name": workspace.name, "logo_url": harapan}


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


class TestPengingatBungkus:
    def _kirim(self, org, user=None, packs=4):
        user = user or org.staf
        return _kirim("POST", f"{BASE}/users/{user.id}/pack-reminder/", {"packs": packs})

    def _baris(self, user):
        return Notification.objects.filter(receiver=user, entity_name="plaza")

    def test_satu_baris_dalam_tujuh_hari(self, plaza, org):
        r = self._kirim(org)
        assert (r.status_code, r.json()) == (200, {"sent": True, "reason": None})
        baris = self._baris(org.staf).get()
        assert (baris.workspace_id, baris.project_id, baris.triggered_by_id) == (org.ws.id, None, None)
        assert baris.data["issue_activity"]["field"] == "plaza"
        assert baris.data["issue_activity"]["new_value"] == "4"
        assert self._kirim(org, packs=5).json() == {"sent": False, "reason": "recent"}
        assert self._baris(org.staf).count() == 1

    def test_minggu_berikutnya_mengganti_yang_belum_dibaca(self, plaza, org):
        self._kirim(org)
        self._baris(org.staf).update(created_at=timezone.now() - timedelta(days=8))
        assert self._kirim(org, packs=6).json()["sent"] is True
        assert self._baris(org.staf).get().data["issue_activity"]["new_value"] == "6"
        # Yang sudah dibaca adalah riwayat orangnya: tetap ada.
        self._baris(org.staf).update(created_at=timezone.now() - timedelta(days=8), read_at=timezone.now())
        # Jumlah lain: isi yang sama dalam detik yang sama ditolak sebagai putar ulang.
        assert self._kirim(org, packs=5).status_code == 200
        assert self._baris(org.staf).count() == 2

    def test_saklar_mati(self, plaza, org):
        UserNotificationPreference.objects.filter(user=org.staf).delete()
        nilai = {kunci: True for kunci in SAKLAR_NOTIFIKASI} | {"inbox_plaza": False}
        UserNotificationPreference.objects.create(user=org.staf, ikut_bawaan_jabatan=False, **nilai)
        assert self._kirim(org).json() == {"sent": False, "reason": "off"}
        assert not self._baris(org.staf).exists()

    def test_tampil_di_inbox(self, plaza, org):
        self._kirim(org)
        klien = APIClient()
        klien.force_authenticate(user=org.staf)
        r = klien.get(f"/api/workspaces/{org.ws.slug}/users/notifications/?type=")
        assert [b["entity_name"] for b in r.json()] == ["plaza"]

    @pytest.mark.parametrize("packs", [0, -1, "4", True, None, 1.5])
    def test_jumlah_rusak_400(self, plaza, org, packs):
        assert self._kirim(org, packs=packs).status_code == 400

    def test_orang_tak_dikenal_400_bukan_404(self, plaza, org):
        assert _kirim("POST", f"{BASE}/users/{uuid4()}/pack-reminder/", {"packs": 1}).status_code == 400
        User.objects.filter(pk=org.staf.pk).update(is_active=False)
        assert self._kirim(org).status_code == 400
