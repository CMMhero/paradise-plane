# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: API internal untuk Paradise Plaza
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""`/api/internal/plaza/`: Contract 2 di paradise/PLAZA.md.

Plaza adalah layanan, bukan orang: tidak ada sesi, tidak ada CSRF, tidak ada
saringan akses per orang. Orang dikenali lewat `sub` yang sama dengan klaim
OIDC Space, yaitu `str(User.id)`. Saat integrasinya mati semua endpoint 404,
sebelum tanda tangan diperiksa.
"""

# Python imports
import json
import logging
import math
from datetime import datetime, timezone as dt_timezone
from types import SimpleNamespace
from uuid import UUID

# Django imports
from django.core.serializers.json import DjangoJSONEncoder
from django.db import connection, transaction
from django.db.models import Exists, OuterRef, Sum
from django.utils import timezone
from django.utils.dateparse import parse_datetime

# Third party imports
from crum import impersonate
from rest_framework import status
from rest_framework.exceptions import NotFound
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import SimpleRateThrottle
from rest_framework.views import APIView

# Module imports
from plane.app.permissions import ROLE as IZIN, allow_permission
from plane.app.serializers import IssueCreateSerializer, IssueDetailSerializer, IssueWorkLogSerializer
from plane.bgtasks.issue_activities_task import issue_activity
from plane.bgtasks.webhook_task import model_activity
from plane.authentication.oidc.validator import foto_absolut
from plane.db.models import (
    DepartemenProject,
    Issue,
    IssueAssignee,
    IssueWorkLog,
    JabatanOrganisasi,
    PersetujuanPenugasan,
    ProjectMember,
    State,
    STATUS_PERSETUJUAN_DISETUJUI,
    STATUS_PERSETUJUAN_DITOLAK,
    STATUS_PERSETUJUAN_MENUNGGU,
    TINGKAT_ASISTEN_MANAGER,
    TINGKAT_CABANG,
    TINGKAT_DIREKTUR,
    TINGKAT_LEADER,
    TINGKAT_MANAGER,
    TINGKAT_MEMBER,
    TINGKAT_SEKRETARIS,
    TINGKAT_SUPERVISOR,
    User,
    WorkspaceMember,
)
from plane.db.models.project import ROLE
from plane.plaza.autentikasi import PlazaAuthentication, konfigurasi_plaza
from plane.utils.akses_privat import boleh_lihat_tugas
from plane.utils.hierarki import (
    calon_penyetuju,
    divisi_diawasi,
    galat_ubah_tugas,
    peta_tingkat,
    saring_penyetuju,
    selesai_perlu_persetujuan,
)
from plane.utils.host import base_host

GRUP_TERBUKA = ("backlog", "unstarted", "started")
# Kode jenjang yang dibaca Plaza: stabil dan berbahasa Inggris, lepas dari angka
# `tingkat` dan label God Mode yang bisa berganti nama (Direktur Cabang -> Branch Manager).
JENJANG_PLAZA = {
    TINGKAT_MEMBER: "staff",
    TINGKAT_LEADER: "leader",
    TINGKAT_SUPERVISOR: "supervisor",
    TINGKAT_ASISTEN_MANAGER: "assistant_manager",
    TINGKAT_MANAGER: "manager",
    TINGKAT_CABANG: "branch_manager",
    TINGKAT_SEKRETARIS: "secretary",
    TINGKAT_DIREKTUR: "director",
}
SISTEM_ANGKA = ("points", "time")
BATAS_TUGAS_TERBUKA = 200

logger = logging.getLogger("plane.api")


def _iso(nilai):
    """Tanggal apa adanya; waktu selalu dalam UTC, apa pun zona aktif request ini."""
    if isinstance(nilai, datetime):
        nilai = nilai.astimezone(dt_timezone.utc)
    return nilai.isoformat() if nilai else None


def _waktu(teks):
    """ISO 8601 -> datetime sadar zona dalam UTC (tanpa zona = UTC), atau None kalau rusak.

    Tanggal di ujung kalender (tahun 1 dengan zona +, tahun 9999 dengan zona -) tidak
    punya padanan UTC; itu juga dianggap rusak.
    """
    if not isinstance(teks, str):
        return None
    try:
        nilai = parse_datetime(teks)
        if nilai is None:
            return None
        if nilai.tzinfo is None:
            nilai = nilai.replace(tzinfo=dt_timezone.utc)
        return nilai.astimezone(dt_timezone.utc)
    except (ValueError, OverflowError):
        return None


def _angka(teks):
    """Nilai estimasi points/time sebagai angka, atau None kalau teksnya bukan angka."""
    try:
        nilai = float(teks)
    except (TypeError, ValueError):
        return None
    if not math.isfinite(nilai):
        return None
    return int(nilai) if nilai.is_integer() else nilai


def _uuid(teks):
    try:
        return UUID(str(teks))
    except ValueError:
        return None


def _ref(issue):
    return f"{issue.project.identifier}-{issue.sequence_id}"


class PlazaView(APIView):
    authentication_classes = [PlazaAuthentication]
    permission_classes = [IsAuthenticated]
    throttle_classes = []

    def initial(self, request, *args, **kwargs):
        konfigurasi = konfigurasi_plaza()
        if konfigurasi is None:
            raise NotFound()
        request.plaza_konfigurasi = konfigurasi
        super().initial(request, *args, **kwargs)


def _pemimpin_departemen(project_departemen):
    """{departemen_id: {user_id}}: siapa yang menyetujui pengajuan staf di departemen itu.

    Fungsi yang sama dengan antrean persetujuan (`calon_penyetuju` lalu
    `saring_penyetuju` untuk pemohon dan pembuat berjenjang staf), jadi "lead" di
    Plaza selalu orang yang memang bisa menyetujui. Departemen tanpa project tidak
    punya penyetuju.
    """
    # Satu request, satu hitungan: `divisi_diawasi` (~5 kueri) per orang dan penyetuju per
    # project. Tanpa ini tiap departemen menghitung ulang semua calonnya (~3.000 kueri).
    diawasi = {}
    per_project = {}

    def awasi(user_id, workspace_id):
        kunci = (user_id, workspace_id)
        if kunci not in diawasi:
            diawasi[kunci] = divisi_diawasi(user_id, workspace_id)
        return diawasi[kunci]

    hasil = {}
    for dep_id, (project_id, workspace_id) in project_departemen.items():
        kunci = (workspace_id, project_id)
        if kunci not in per_project:
            peta = peta_tingkat(workspace_id, project_id)
            calon = calon_penyetuju(workspace_id, project_id, peta=peta, diawasi=awasi)
            per_project[kunci] = frozenset(saring_penyetuju(calon, peta, pemohon_id=None))
        hasil[dep_id] = per_project[kunci]
    return hasil


def _organisasi(user_ids):
    """{user_id: {level, division, departments, lead_of}} dari penempatan God Mode (KEP-29).

    Jenjang dan divisi dari baris berjenjang tertinggi (manager: divisinya sendiri,
    staf/supervisor: divisi departemennya). Departemen = semua departemen tempat
    orang itu ditempatkan, masing-masing dengan jenjangnya di sana. `lead_of` =
    departemen yang pengajuan stafnya boleh ia setujui, ditempatkan di sana atau
    tidak (manager duduk di divisi). Tempat yang sudah dihapus dilewati.
    """
    baris = (
        JabatanOrganisasi.objects.filter(member_id__in=user_ids)
        .select_related("departemen__divisi", "divisi")
        .order_by("member_id", "-tingkat", "created_at")
    )
    project_departemen = {
        dep_id: (project_id, workspace_id)
        for dep_id, project_id, workspace_id in DepartemenProject.objects.filter(
            project__deleted_at__isnull=True, departemen__deleted_at__isnull=True
        ).values_list("departemen_id", "project_id", "workspace_id")
    }
    pemimpin = _pemimpin_departemen(project_departemen)
    lead_of = {}
    for dep_id, ids in pemimpin.items():
        for uid in ids:
            lead_of.setdefault(uid, []).append(str(dep_id))
    hasil = {}
    for b in baris:
        orang = hasil.setdefault(
            b.member_id,
            {
                "level": JENJANG_PLAZA.get(b.tingkat),
                "division": None,
                "departments": [],
                "lead_of": sorted(lead_of.get(b.member_id, ())),
            },
        )
        dep = b.departemen if b.departemen and b.departemen.deleted_at is None else None
        div = b.divisi if b.divisi and b.divisi.deleted_at is None else None
        if div is None and dep is not None and dep.divisi.deleted_at is None:
            div = dep.divisi
        if dep is not None and all(d["id"] != str(dep.id) for d in orang["departments"]):
            pid = project_departemen.get(dep.id, (None, None))[0]
            orang["departments"].append(
                {
                    "id": str(dep.id),
                    "project_id": str(pid) if pid else None,
                    "nama": dep.nama,
                    "level": JENJANG_PLAZA.get(b.tingkat),
                    "is_lead": b.member_id in pemimpin.get(dep.id, ()),
                }
            )
        if orang["division"] is None and div is not None:
            orang["division"] = {"id": str(div.id), "kode": div.kode, "nama": div.nama, "emoji": div.emoji}
    return hasil


class PlazaUsersEndpoint(PlazaView):
    """Seluruh daftar orang, selalu lengkap.

    Tidak ada mode `updated_since`: penonaktifan dari God Mode, hapus akun, undangan
    yang menghidupkan lagi keanggotaan, dan penempatan yang dicabut ditulis lewat
    `update()`/`update_fields` tanpa menyentuh `updated_at`, jadi saringan waktu
    selalu bisa melewatkan orang. Kantornya kecil; daftar penuh murah dan benar.
    """

    def get(self, request):
        anggota_aktif = WorkspaceMember.objects.filter(
            member_id=OuterRef("pk"), is_active=True, deleted_at__isnull=True
        )
        users = list(
            User.objects.filter(is_bot=False, member_workspace__isnull=False)
            .annotate(punya_anggota_aktif=Exists(anggota_aktif))
            .select_related("avatar_asset")
            .distinct()
            .order_by("created_at")
        )
        organisasi = _organisasi([u.id for u in users])
        data = []
        for u in users:
            org = organisasi.get(u.id, {"level": None, "division": None, "departments": [], "lead_of": []})
            data.append(
                {
                    "sub": str(u.id),
                    "email": u.email,
                    "display_name": u.display_name,
                    "full_name": u.full_name or u.display_name,
                    "avatar_url": foto_absolut(u),
                    "is_active": u.is_active and u.punya_anggota_aktif,
                    **org,
                }
            )
        return Response(data)


def _tugas_ringkas(issue):
    return {
        "id": str(issue.id),
        "project_id": str(issue.project_id),
        "project_name": issue.project.name,
        "ref": _ref(issue),
        "name": issue.name,
        "priority": issue.priority,
        "state_group": issue.state.group if issue.state_id else None,
        "target_date": _iso(issue.target_date),
    }


STATUS_PERSETUJUAN_PLAZA = {
    STATUS_PERSETUJUAN_MENUNGGU: "pending",
    STATUS_PERSETUJUAN_DISETUJUI: "approved",
    STATUS_PERSETUJUAN_DITOLAK: "rejected",
}


def _persetujuan(issue_id):
    """(approval_status, approved_at) dari baris persetujuan terbaru tugas ini.

    Sejak KEP-55 penyelesaian staf ditahan: tugasnya tidak masuk grup `completed`
    sampai atasan menyetujui, dan baris menunggu baru ditulis saat itu. Jadi status
    `completed` sudah berarti selesai yang sah; `pending` di tugas yang `completed`
    hanya ada pada data sebelum KEP-55.
    """
    terakhir = (
        PersetujuanPenugasan.objects.filter(issue_id=issue_id)
        .order_by("-created_at")
        .values_list("status", "diputuskan_pada")
        .first()
    )
    if terakhir is None:
        return "none", None
    status_baris, diputuskan_pada = terakhir
    return (
        STATUS_PERSETUJUAN_PLAZA[status_baris],
        _iso(diputuskan_pada) if status_baris == STATUS_PERSETUJUAN_DISETUJUI else None,
    )


class PlazaIssueEndpoint(PlazaView):
    """Satu tugas, termasuk yang sudah diarsipkan (Plane mengarsipkan otomatis tugas
    selesai, sedangkan XP bisa membaca ulang belakangan). Draf dan triage 404."""

    def get(self, request, issue_id):
        issue = (
            Issue.objects.filter(pk=issue_id, is_draft=False)
            .exclude(state__group="triage")
            .select_related("project", "state", "estimate_point__estimate")
            .first()
        )
        if issue is None:
            raise NotFound()
        titik = issue.estimate_point
        estimate = (
            {
                "value": titik.value,
                "kind": titik.estimate.type,
                "key": titik.key,
                "points": _angka(titik.value) if titik.estimate.type in SISTEM_ANGKA else None,
            }
            if titik is not None and titik.deleted_at is None and titik.estimate.deleted_at is None
            else None
        )
        assignee_ids = list(
            IssueAssignee.objects.filter(issue_id=issue.id).order_by("created_at").values_list("assignee_id", flat=True)
        )
        status_persetujuan, disetujui_pada = _persetujuan(issue.id)
        return Response(
            {
                "id": str(issue.id),
                "project_id": str(issue.project_id),
                "ref": _ref(issue),
                "name": issue.name,
                "description_text": (issue.description_stripped or "").strip(),
                "priority": issue.priority,
                "state_group": issue.state.group if issue.state_id else None,
                "estimate": estimate,
                "start_date": _iso(issue.start_date),
                "target_date": _iso(issue.target_date),
                "completed_at": _iso(issue.completed_at),
                "completed_by": str(issue.completed_by_id) if issue.completed_by_id else None,
                "created_at": _iso(issue.created_at),
                "created_by": str(issue.created_by_id) if issue.created_by_id else None,
                "assignee_ids": [str(a) for a in assignee_ids],
                "sub_issue_count": Issue.issue_objects.filter(parent_id=issue.id).count(),
                "logged_minutes": IssueWorkLog.objects.filter(issue_id=issue.id).aggregate(t=Sum("duration"))["t"] or 0,
                "approval_status": status_persetujuan,
                "approved_at": disetujui_pada,
                "archived": issue.archived_at is not None or issue.project.archived_at is not None,
            }
        )


class PlazaUserIssuesEndpoint(PlazaView):
    """Tugas terbuka yang ditugaskan ke orang ini, untuk pemilih tugas timer fokus."""

    def get(self, request, sub):
        if not User.objects.filter(pk=sub, is_bot=False).exists():
            raise NotFound()
        issues = (
            Issue.issue_objects.filter(
                issue_assignee__assignee_id=sub,
                issue_assignee__deleted_at__isnull=True,
                state__group__in=GRUP_TERBUKA,
            )
            .select_related("project", "state")
            .distinct()
            .order_by("target_date", "-updated_at")[:BATAS_TUGAS_TERBUKA]
        )
        return Response([_tugas_ringkas(i) for i in issues])


class PlazaWorklogEndpoint(PlazaView):
    """Catat waktu kerja atas nama orangnya. Idempoten pada (orang, tugas, started_at).

    Validasi durasi memakai serializer yang sama dengan tombol Log time di Space
    (1 sampai 1440 menit). Orangnya harus akun aktif dan anggota aktif project
    tugas itu dengan peran Admin atau Member (tamu ditolak), sama seperti syarat mencatat
    waktu lewat UI. Tugas yang diarsipkan, draf, triage, atau di project terarsip itu 404.
    """

    def post(self, request, issue_id):
        if not isinstance(request.data, dict):
            return Response({"error": "invalid_body"}, status=status.HTTP_400_BAD_REQUEST)
        issue = Issue.issue_objects.filter(pk=issue_id).select_related("project").first()
        if issue is None:
            raise NotFound()
        sub = _uuid(request.data.get("user_sub"))
        user = User.objects.filter(pk=sub, is_bot=False).first() if sub else None
        if user is None:
            return Response({"error": "unknown_user"}, status=status.HTTP_400_BAD_REQUEST)
        if not user.is_active:
            return Response({"error": "user_inactive"}, status=status.HTTP_403_FORBIDDEN)
        peran = (
            ProjectMember.objects.filter(project_id=issue.project_id, member=user, is_active=True)
            .values_list("role", flat=True)
            .first()
        )
        if peran is None:
            return Response({"error": "not_a_project_member"}, status=status.HTTP_403_FORBIDDEN)
        if peran not in (ROLE.ADMIN.value, ROLE.MEMBER.value):
            return Response({"error": "insufficient_project_role"}, status=status.HTTP_403_FORBIDDEN)
        mulai = _waktu(request.data.get("started_at"))
        if mulai is None:
            return Response({"error": "invalid_started_at"}, status=status.HTTP_400_BAD_REQUEST)
        serializer = IssueWorkLogSerializer(
            data={
                "duration": request.data.get("minutes"),
                "description": request.data.get("note") or "",
                "logged_at": mulai,
            }
        )
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        with transaction.atomic():
            # Dua kiriman ulang yang tiba bersamaan tidak boleh sama-sama menulis:
            # kunci ini menahan yang kedua sampai yang pertama selesai.
            with connection.cursor() as kursor:
                kursor.execute(
                    "SELECT pg_advisory_xact_lock(hashtext(%s))",
                    [f"plaza-worklog:{user.id}:{issue.id}:{mulai.isoformat()}"],
                )
            log = IssueWorkLog.objects.filter(issue=issue, logged_by=user, logged_at=mulai).first()
            dibuat = log is None
            if dibuat:
                with impersonate(user):
                    log = serializer.save(project_id=issue.project_id, issue_id=issue.id, logged_by=user)
        return Response(
            {
                "id": str(log.id),
                "issue_id": str(issue.id),
                "user_sub": str(user.id),
                "minutes": log.duration,
                "started_at": _iso(log.logged_at),
                "note": log.description,
            },
            status=status.HTTP_201_CREATED if dibuat else status.HTTP_200_OK,
        )


GRUP_STATUS = ("backlog", "unstarted", "started", "completed", "cancelled")


class PlazaStatusThrottle(SimpleRateThrottle):
    # Satu geser Kanban = satu panggilan. Dihitung per orang, bukan per layanan:
    # semua panggilan Plaza berbagi satu pelaku, jadi kunci bawaan DRF akan
    # membuat satu orang yang rusak menghabiskan jatah seluruh kantor.
    scope = "plaza_state"
    rate = "60/minute"

    def get_cache_key(self, request, view):
        data = request.data if isinstance(request.data, dict) else {}
        return self.cache_format % {"scope": self.scope, "ident": str(data.get("user_sub") or "-")[:64]}


@allow_permission(allowed_roles=[IZIN.ADMIN, IZIN.MEMBER], creator=True, model=Issue)
def _gerbang_peran_patch(_view, request, slug, project_id, pk):
    """Gerbang peran PATCH tugas di Space, dipakai apa adanya: None = lolos, Response 403 = tidak."""
    return None


def _alasan_tolak_status(user, issue):
    """Gerbang `IssueViewSet.partial_update` untuk perubahan status, urutan dan fungsinya sama.

    Tenggat dan `is_private` tidak diperiksa: isi perubahannya hanya `state_id`.
    """
    if not user.is_active:
        return "user_inactive"
    if _gerbang_peran_patch(
        None, SimpleNamespace(user=user), slug=issue.workspace.slug, project_id=issue.project_id, pk=issue.id
    ):
        return "project_role"
    if not boleh_lihat_tugas(issue, user):
        return "private"
    return None


def _status_tujuan(project_id, grup):
    """Status bawaan project di grup itu, kalau tidak ada yang urutannya paling awal."""
    return (
        State.objects.filter(project_id=project_id, group=grup).order_by("-default", "sequence", "created_at").first()
    )


class PlazaIssueStateEndpoint(PlazaView):
    """Pindahkan tugas ke grup status lain atas nama orangnya (widget Kanban Plaza).

    Bukan tulis langsung: gerbang peran, privat, kunci selesai, hierarki, dan
    persetujuan sama dengan PATCH tugas di Space, lalu `IssueCreateSerializer`
    yang menyimpan (completed_at, completed_by, pengajuan yang gugur saat dibuka
    kembali), lalu aktivitas, notifikasi, dan webhook yang sama.
    Bedanya satu: perpindahan yang di Space akan ditahan jadi pengajuan
    persetujuan (KEP-55) ditolak 409 di sini, tanpa menulis pengajuan.
    """

    throttle_classes = [PlazaStatusThrottle]

    def post(self, request, issue_id):
        if not isinstance(request.data, dict):
            return Response({"error": "invalid_body"}, status=status.HTTP_400_BAD_REQUEST)
        grup = request.data.get("state_group")
        if grup not in GRUP_STATUS:
            return Response({"error": "invalid_state_group"}, status=status.HTTP_400_BAD_REQUEST)
        issue = Issue.issue_objects.filter(pk=issue_id).select_related("project", "state", "workspace").first()
        if issue is None:
            raise NotFound()
        sub = _uuid(request.data.get("user_sub"))
        user = User.objects.filter(pk=sub, is_bot=False).first() if sub else None
        if user is None:
            return Response({"error": "unknown_user"}, status=status.HTTP_404_NOT_FOUND)

        alasan = _alasan_tolak_status(user, issue)
        if alasan is None and issue.state_id and issue.state.group == grup:
            return Response(self._hasil(issue))
        tujuan = None if alasan else _status_tujuan(issue.project_id, grup)
        perubahan = {"state_id": str(tujuan.id)} if tujuan else {}
        if alasan is None and tujuan is not None:
            alasan = galat_ubah_tugas(issue.project_id, issue, actor=user, perubahan=perubahan)
        if alasan:
            logger.info(
                "plaza state change rejected",
                extra={"reason": alasan, "issue_id": str(issue.id), "user_sub": str(user.id)},
            )
            return Response({"error": "forbidden"}, status=status.HTTP_403_FORBIDDEN)
        if tujuan is None:
            return Response({"error": "no_state"}, status=status.HTTP_409_CONFLICT)
        penerima = list(issue.issue_assignee.values_list("assignee_id", flat=True))
        if selesai_perlu_persetujuan(
            issue.project_id,
            user,
            tujuan,
            penerima,
            sudah_selesai=bool(issue.state_id) and issue.state.group == "completed",
        ):
            return Response({"error": "approval_required"}, status=status.HTTP_409_CONFLICT)

        sebelum = json.dumps(IssueDetailSerializer(issue).data, cls=DjangoJSONEncoder)
        serializer = IssueCreateSerializer(
            issue,
            data=perubahan,
            partial=True,
            context={"project_id": issue.project_id, "actor": user, "akses_ubah_diperiksa": True},
        )
        if not serializer.is_valid():
            return Response(
                {"error": "invalid_change", "detail": serializer.errors}, status=status.HTTP_400_BAD_REQUEST
            )
        with impersonate(user):
            issue = serializer.save()
        asal = base_host(request=request, is_app=True)
        issue_activity.delay(
            type="issue.activity.updated",
            requested_data=json.dumps(perubahan),
            actor_id=str(user.id),
            issue_id=str(issue.id),
            project_id=str(issue.project_id),
            current_instance=sebelum,
            epoch=int(timezone.now().timestamp()),
            notification=True,
            origin=asal,
        )
        model_activity.delay(
            model_name="issue",
            model_id=str(issue.id),
            requested_data=perubahan,
            current_instance=sebelum,
            actor_id=user.id,
            slug=issue.workspace.slug,
            origin=asal,
        )
        return Response(self._hasil(issue))

    @staticmethod
    def _hasil(issue):
        return {
            "id": str(issue.id),
            "state_group": issue.state.group if issue.state_id else None,
            "state_name": issue.state.name if issue.state_id else None,
        }


class PlazaHolidaysEndpoint(PlazaView):
    """Space tidak menyimpan hari libur kantor; Plaza memakai daftarnya sendiri."""

    def get(self, request):
        return Response([])
