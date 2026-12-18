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
from datetime import datetime, timezone as dt_timezone
from uuid import UUID

# Django imports
from django.db import connection, transaction
from django.db.models import Exists, OuterRef, Q, Sum
from django.utils.dateparse import parse_datetime

# Third party imports
from crum import impersonate
from rest_framework import status
from rest_framework.exceptions import NotFound
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

# Module imports
from plane.app.serializers import IssueWorkLogSerializer
from plane.authentication.oidc.validator import foto_absolut
from plane.db.models import (
    DepartemenProject,
    Issue,
    IssueAssignee,
    IssueWorkLog,
    JabatanOrganisasi,
    PersetujuanPenugasan,
    ProjectMember,
    STATUS_PERSETUJUAN_DISETUJUI,
    User,
    WorkspaceMember,
)
from plane.db.models.project import ROLE
from plane.plaza.autentikasi import PlazaAuthentication, konfigurasi_plaza
from plane.utils.hierarki import butuh_persetujuan, gerbang_aktif

GRUP_TERBUKA = ("backlog", "unstarted", "started")
BATAS_TUGAS_TERBUKA = 200


def _iso(nilai):
    """Tanggal apa adanya; waktu selalu dalam UTC, apa pun zona aktif request ini."""
    if isinstance(nilai, datetime):
        nilai = nilai.astimezone(dt_timezone.utc)
    return nilai.isoformat() if nilai else None


def _waktu(teks):
    """ISO 8601 -> datetime sadar zona dalam UTC (tanpa zona = UTC), atau None kalau rusak."""
    try:
        nilai = parse_datetime(teks) if isinstance(teks, str) else None
    except ValueError:
        return None
    if nilai is not None and nilai.tzinfo is None:
        nilai = nilai.replace(tzinfo=dt_timezone.utc)
    return nilai.astimezone(dt_timezone.utc) if nilai is not None else None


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


def _organisasi(user_ids):
    """{user_id: (divisi | None, [departemen])} dari penempatan God Mode (KEP-29).

    Divisi = divisi dari baris berjenjang tertinggi (manager: divisinya sendiri,
    staf/supervisor: divisi departemennya). Departemen = semua departemen tempat
    orang itu ditempatkan. Tempat yang sudah dihapus dilewati.
    """
    baris = (
        JabatanOrganisasi.objects.filter(member_id__in=user_ids)
        .select_related("departemen__divisi", "divisi")
        .order_by("member_id", "-tingkat", "created_at")
    )
    project_departemen = dict(
        DepartemenProject.objects.filter(project__deleted_at__isnull=True).values_list("departemen_id", "project_id")
    )
    hasil = {}
    for b in baris:
        divisi, departemen = hasil.setdefault(b.member_id, (None, []))
        dep = b.departemen if b.departemen and b.departemen.deleted_at is None else None
        div = b.divisi if b.divisi and b.divisi.deleted_at is None else None
        if div is None and dep is not None and dep.divisi.deleted_at is None:
            div = dep.divisi
        if dep is not None and all(d["id"] != str(dep.id) for d in departemen):
            pid = project_departemen.get(dep.id)
            departemen.append({"id": str(dep.id), "project_id": str(pid) if pid else None, "nama": dep.nama})
        if divisi is None and div is not None:
            divisi = {"id": str(div.id), "kode": div.kode, "nama": div.nama, "emoji": div.emoji}
        hasil[b.member_id] = (divisi, departemen)
    return hasil


class PlazaUsersEndpoint(PlazaView):
    def get(self, request):
        anggota_aktif = WorkspaceMember.objects.filter(
            member_id=OuterRef("pk"), is_active=True, deleted_at__isnull=True
        )
        users = (
            User.objects.filter(is_bot=False, member_workspace__isnull=False)
            .annotate(punya_anggota_aktif=Exists(anggota_aktif))
            .select_related("avatar_asset")
        )
        since_teks = request.query_params.get("updated_since")
        if since_teks:
            since = _waktu(since_teks)
            if since is None:
                return Response({"error": "invalid_updated_since"}, status=status.HTTP_400_BAD_REQUEST)
            # Keanggotaan workspace (dikeluarkan = is_active false), penempatan, nama
            # divisi/departemen dan tautan departemen-project juga mengubah isi baris orangnya.
            users = users.filter(
                Q(updated_at__gte=since)
                | Q(member_workspace__updated_at__gte=since)
                | Q(jabatan_organisasi__departemen__project_departemen__updated_at__gte=since)
                | Q(jabatan_organisasi__departemen__project_departemen__project__updated_at__gte=since)
                | Q(jabatan_organisasi__updated_at__gte=since)
                | Q(jabatan_organisasi__departemen__updated_at__gte=since)
                | Q(jabatan_organisasi__departemen__divisi__updated_at__gte=since)
                | Q(jabatan_organisasi__divisi__updated_at__gte=since)
            )
        users = list(users.distinct().order_by("created_at"))
        organisasi = _organisasi([u.id for u in users])
        data = []
        for u in users:
            divisi, departemen = organisasi.get(u.id, (None, []))
            data.append(
                {
                    "sub": str(u.id),
                    "email": u.email,
                    "display_name": u.display_name,
                    "full_name": u.full_name or u.display_name,
                    "avatar_url": foto_absolut(u),
                    "is_active": u.is_active and u.punya_anggota_aktif,
                    "division": divisi,
                    "departments": departemen,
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


def _persetujuan(issue, assignee_ids):
    """(approval_required, approved_at) untuk tugas ini.

    `approval_required` dari konfigurasi: gerbang hierarki menyala dan salah satu
    assignee jenjangnya wajib persetujuan (God Mode, `butuh_persetujuan`). Bukan dari
    ada-tidaknya baris, supaya Plaza tidak memberi XP sebelum baris persetujuannya
    ditulis. Baris yang sudah ada tetap dihitung wajib walau konfigurasinya berubah
    belakangan. `approved_at` hanya terisi kalau baris terakhir disetujui; menunggu
    atau ditolak = null.
    """
    terakhir = PersetujuanPenugasan.objects.filter(issue_id=issue.id).order_by("-created_at").first()
    wajib = terakhir is not None
    if not wajib and gerbang_aktif():
        for user in User.objects.filter(pk__in=assignee_ids):
            if butuh_persetujuan(user, issue.project_id, [user.id]):
                wajib = True
                break
    disetujui = terakhir is not None and terakhir.status == STATUS_PERSETUJUAN_DISETUJUI
    return wajib, _iso(terakhir.diputuskan_pada) if disetujui else None


class PlazaIssueEndpoint(PlazaView):
    def get(self, request, issue_id):
        issue = (
            Issue.issue_objects.filter(pk=issue_id)
            .select_related("project", "state", "estimate_point__estimate")
            .first()
        )
        if issue is None:
            raise NotFound()
        titik = issue.estimate_point
        estimate = (
            {"value": titik.value, "kind": titik.estimate.type}
            if titik is not None and titik.deleted_at is None and titik.estimate.deleted_at is None
            else None
        )
        assignee_ids = list(
            IssueAssignee.objects.filter(issue_id=issue.id).order_by("created_at").values_list("assignee_id", flat=True)
        )
        perlu_persetujuan, disetujui_pada = _persetujuan(issue, assignee_ids)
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
                "created_at": _iso(issue.created_at),
                "created_by": str(issue.created_by_id) if issue.created_by_id else None,
                "assignee_ids": [str(a) for a in assignee_ids],
                "sub_issue_count": Issue.issue_objects.filter(parent_id=issue.id).count(),
                "logged_minutes": IssueWorkLog.objects.filter(issue_id=issue.id).aggregate(t=Sum("duration"))["t"] or 0,
                "approval_required": perlu_persetujuan,
                "approved_at": disetujui_pada,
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


class PlazaHolidaysEndpoint(PlazaView):
    """Space tidak menyimpan hari libur kantor; Plaza memakai daftarnya sendiri."""

    def get(self, request):
        return Response([])
