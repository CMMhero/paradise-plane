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
import math
from datetime import datetime, timezone as dt_timezone
from urllib.parse import urljoin
from uuid import UUID

# Django imports
from django.conf import settings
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
from plane.authentication.oidc.validator import foto_absolut, sampul_absolut
from plane.db.models import (
    DepartemenProject,
    Issue,
    IssueAssignee,
    IssueComment,
    IssueWorkLog,
    JabatanOrganisasi,
    PersetujuanPenugasan,
    ProjectMember,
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
    Workspace,
    WorkspaceMember,
)
from plane.db.models.project import ROLE
from plane.plaza.autentikasi import PlazaAuthentication, konfigurasi_plaza
from plane.plaza.fakta_xp import ada_berkas_di_html, fakta_xp
from plane.utils.inbox_plaza import ingatkan_bungkus
from plane.utils.hierarki import calon_penyetuju, divisi_diawasi, peta_tingkat, saring_penyetuju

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
            .select_related("avatar_asset", "cover_image_asset")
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
                    "cover_url": sampul_absolut(u),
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


BATAS_KOMENTAR = 50
BATAS_CATATAN = 30
BATAS_TEKS = 500


def _aktivitas(issue_ids):
    """Komentar internal dan catatan waktu bercatatan per tugas, mentah, untuk bonus aktivitas Plaza.

    Satu query tiap jenis untuk seluruh halaman; irisan terbaru-N per tugas diambil di memori.
    Hasil: {issue_id: (komentar, catatan)}, tiap daftar urut lama ke baru.
    """
    hasil = {i: ([], []) for i in issue_ids}
    if not hasil:
        return hasil
    for c in (
        IssueComment.objects.filter(issue_id__in=hasil.keys(), access="INTERNAL")
        .select_related("actor")
        .order_by("issue_id", "-created_at")
    ):
        daftar = hasil[c.issue_id][0]
        if len(daftar) < BATAS_KOMENTAR:
            daftar.append(
                {
                    "by": str(c.actor_id) if c.actor_id else None,
                    "at": _iso(c.created_at),
                    "text": (c.comment_stripped or "").strip()[:BATAS_TEKS],
                    "is_bot": bool(c.actor and c.actor.is_bot),
                    "has_media": ada_berkas_di_html(c.comment_html),
                }
            )
    for w in (
        IssueWorkLog.objects.filter(issue_id__in=hasil.keys())
        .exclude(description="")
        .order_by("issue_id", "-logged_at")
    ):
        daftar = hasil[w.issue_id][1]
        if len(daftar) < BATAS_CATATAN:
            daftar.append(
                {
                    "by": str(w.logged_by_id),
                    "at": _iso(w.logged_at),
                    "minutes": w.duration,
                    "note": (w.description or "").strip()[:BATAS_TEKS],
                }
            )
    return {i: (k[::-1], n[::-1]) for i, (k, n) in hasil.items()}


def _rincian(issue, aktivitas=None, fakta=None):
    """Bentuk satu tugas untuk Plaza (Contract 2 `GET issues/<id>/`).

    `aktivitas` dan `fakta` diberikan oleh halaman banyak tugas, yang mengambilnya sekali.
    """
    aktivitas = aktivitas or _aktivitas([issue.id])
    fakta = fakta or fakta_xp([issue], aktivitas)
    komentar, catatan = aktivitas[issue.id]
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
    return {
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
        "comments": komentar,
        "worklogs": catatan,
        "xp": fakta[issue.id],
    }


def _tugas_terbaca():
    """Tugas yang boleh dibaca Plaza: termasuk arsip, tanpa draf dan triage."""
    return (
        Issue.objects.filter(is_draft=False)
        .exclude(state__group="triage")
        .select_related("project", "state", "estimate_point__estimate")
    )


class PlazaIssueEndpoint(PlazaView):
    """Satu tugas, termasuk yang sudah diarsipkan (Plane mengarsipkan otomatis tugas
    selesai, sedangkan XP bisa membaca ulang belakangan). Draf dan triage 404."""

    def get(self, request, issue_id):
        issue = _tugas_terbaca().filter(pk=issue_id).first()
        if issue is None:
            raise NotFound()
        return Response(_rincian(issue))


BATAS_HALAMAN_SELESAI = 200
MAKS_HALAMAN_SELESAI = 500


class PlazaCompletedIssuesEndpoint(PlazaView):
    """Semua tugas selesai sepanjang masa, berhalaman, untuk backfill XP Plaza.

    Urut (completed_at, id). Halaman berikutnya: kirim `after_at` dan `after_id`
    dari `next`. `limit` 1 sampai 500 (bawaan 200). Bentuk tiap baris sama dengan
    `GET issues/<id>/`.
    """

    def get(self, request):
        try:
            batas = int(request.query_params.get("limit", BATAS_HALAMAN_SELESAI))
        except ValueError:
            return Response({"error": "limit must be an integer"}, status=status.HTTP_400_BAD_REQUEST)
        batas = max(1, min(batas, MAKS_HALAMAN_SELESAI))
        qs = _tugas_terbaca().filter(state__group="completed", completed_at__isnull=False)
        after_at, after_id = request.query_params.get("after_at"), request.query_params.get("after_id")
        if after_at is not None or after_id is not None:
            waktu, kunci = _waktu(after_at), _uuid(after_id)
            if waktu is None or kunci is None:
                return Response({"error": "after_at and after_id go together"}, status=status.HTTP_400_BAD_REQUEST)
            qs = qs.filter(Q(completed_at__gt=waktu) | Q(completed_at=waktu, id__gt=kunci))
        baris = list(qs.order_by("completed_at", "id")[: batas + 1])
        lagi = len(baris) > batas
        baris = baris[:batas]
        aktivitas = _aktivitas([i.id for i in baris])
        fakta = fakta_xp(baris, aktivitas)
        akhir = baris[-1] if lagi and baris else None
        return Response(
            {
                "results": [_rincian(i, aktivitas, fakta) for i in baris],
                "next": {"after_at": _iso(akhir.completed_at), "after_id": str(akhir.id)} if akhir else None,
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


class PlazaPackReminderEndpoint(PlazaView):
    """Satu baris inbox "N bungkus belum dibuka" untuk satu orang (plane/utils/inbox_plaza.py).

    Aman diulang: dalam tujuh hari hanya yang pertama menulis. 400 (bukan 404) untuk
    orang yang tidak dikenal, karena Plaza membaca 404 sebagai "Space belum punya
    endpoint ini".
    """

    def post(self, request, sub):
        jumlah = request.data.get("packs") if isinstance(request.data, dict) else None
        if not isinstance(jumlah, int) or isinstance(jumlah, bool) or not 1 <= jumlah <= 100_000:
            return Response({"error": "invalid_packs"}, status=status.HTTP_400_BAD_REQUEST)
        user = User.objects.filter(pk=sub, is_bot=False, is_active=True).first()
        anggota = (
            WorkspaceMember.objects.filter(member=user, is_active=True, workspace__deleted_at__isnull=True)
            .select_related("workspace")
            .order_by("created_at")
            .first()
            if user
            else None
        )
        if anggota is None:
            return Response({"error": "unknown_user"}, status=status.HTTP_400_BAD_REQUEST)
        # Pemanggilnya layanan, bukan orang: baris ini tidak punya pembuat.
        with impersonate(None):
            alasan = ingatkan_bungkus(user, anggota.workspace, jumlah)
        return Response({"sent": alasan is None, "reason": alasan})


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


def logo_workspace_absolut(workspace) -> str | None:
    """Logo workspace sebagai URL absolut https yang bisa dibuka browser mana pun.

    `logo_url` bisa berupa path relatif aset (`/api/assets/v2/static/<id>/`, publik dan
    mengalihkan ke tautan bertanda tangan) atau URL penuh. Path relatif disambung ke
    `WEB_URL`, asal publik Space, sama seperti foto profil.
    """
    url = workspace.logo_url
    if not url:
        return None
    if url.startswith("/"):
        url = urljoin(f"{(settings.WEB_URL or '').rstrip('/')}/", url)
    return url if url.startswith("https://") else None


class PlazaWorkspaceEndpoint(PlazaView):
    """Nama dan logo kantor, untuk layar Display yang tidak punya sesi Space.

    Kantornya satu workspace; bila ada lebih, yang tertua. Tanpa workspace: 404.
    """

    def get(self, request):
        workspace = Workspace.objects.order_by("created_at").first()
        if workspace is None:
            raise NotFound()
        return Response({"name": workspace.name, "logo_url": logo_workspace_absolut(workspace)})


class PlazaHolidaysEndpoint(PlazaView):
    """Space tidak menyimpan hari libur kantor; Plaza memakai daftarnya sendiri."""

    def get(self, request):
        return Response([])
