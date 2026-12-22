# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: API internal untuk Paradise Plaza
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""`GET users/<sub>/work-year/?year=YYYY`: angka kerja satu orang untuk Plaza Wrapped.

Bentuk lengkapnya ada di paradise/PLAZA.md ("Work year"). Plaza adalah layanan: ia
hanya menanyakan `sub` orang yang Wrapped-nya sedang dibuka, dan jawabannya hanya
berisi angka orang itu serta total/peringkat tanpa nama orang lain. Semua hitungan
dibatasi satu tahun kalender Asia/Jakarta dan dikerjakan dengan sekumpulan kueri
berkelompok (tidak ada kueri per tugas atau per orang).
"""

# Python imports
from collections import defaultdict
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

# Django imports
from django.db.models import Avg, Count, DurationField, ExpressionWrapper, F, Q, Sum
from django.db.models.functions import TruncDate
from django.utils import timezone

# Third party imports
from rest_framework import status
from rest_framework.exceptions import NotFound
from rest_framework.response import Response

# Module imports
from plane.db.models import (
    DepartemenProject,
    Issue,
    IssueComment,
    IssueWorkLog,
    JabatanOrganisasi,
    PersetujuanPenugasan,
    STATUS_PERSETUJUAN_DISETUJUI,
    STATUS_PERSETUJUAN_DITOLAK,
    STATUS_PERSETUJUAN_MENUNGGU,
    User,
)
from plane.plaza.views import JENJANG_PLAZA, PlazaView, _iso, _ref

JAKARTA = ZoneInfo("Asia/Jakarta")
GRUP_STATUS = ("backlog", "unstarted", "started", "completed", "cancelled")
TAHUN_PERTAMA = 2020
MAKS_DEPARTEMEN = 8
MAKS_PROJECT_TERATAS = 5


def batas_tahun(tahun):
    """[awal, akhir) tahun kalender Asia/Jakarta sebagai waktu sadar zona."""
    return datetime(tahun, 1, 1, tzinfo=JAKARTA), datetime(tahun + 1, 1, 1, tzinfo=JAKARTA)


def _hari_kantor(hari):
    """Sabtu dan Minggu ikut hari Senin berikutnya, supaya akhir pekan tidak memutus deret."""
    return hari + timedelta(days=(7 - hari.weekday()) if hari.weekday() >= 5 else 0)


def deret_terpanjang(hari_aktif):
    """Deret hari kantor beruntun terpanjang dari kumpulan tanggal aktif (0 bila kosong)."""
    kunci = sorted({_hari_kantor(h) for h in hari_aktif})
    terbaik = jalan = 0
    sebelumnya = None
    for k in kunci:
        berikutnya = _hari_kantor(sebelumnya + timedelta(days=1)) if sebelumnya else None
        jalan = jalan + 1 if berikutnya == k else 1
        terbaik = max(terbaik, jalan)
        sebelumnya = k
    return terbaik


def _tugas_dasar():
    """Tugas yang dihitung: termasuk arsip (selesai otomatis diarsipkan), tanpa draf dan triage."""
    return Issue.objects.filter(is_draft=False).exclude(state__group="triage")


def _ringkas(issue):
    return {"ref": _ref(issue), "name": issue.name, "at": _iso(issue.created_at)}


def _penempatan(user_id):
    """Divisi dan departemen orang ini dari penempatan God Mode (aturan sama dengan `_organisasi`)."""
    baris = (
        JabatanOrganisasi.objects.filter(member_id=user_id)
        .select_related("departemen__divisi", "divisi")
        .order_by("-tingkat", "created_at")
    )
    level, divisi, departemen = None, None, []
    for b in baris:
        if level is None:
            level = JENJANG_PLAZA.get(b.tingkat)
        dep = b.departemen if b.departemen and b.departemen.deleted_at is None else None
        div = b.divisi if b.divisi and b.divisi.deleted_at is None else None
        if div is None and dep is not None and dep.divisi.deleted_at is None:
            div = dep.divisi
        if dep is not None and all(d["id"] != dep.id for d in departemen):
            departemen.append({"id": dep.id, "nama": dep.nama, "level": JENJANG_PLAZA.get(b.tingkat)})
        if divisi is None and div is not None:
            divisi = {"id": div.id, "kode": div.kode, "nama": div.nama, "emoji": div.emoji}
    return level, divisi, departemen[:MAKS_DEPARTEMEN]


def _peringkat(jumlah_per_orang, user_id):
    """(peringkat, dari) di antara orang yang punya tugas selesai; peringkat None bila orang ini 0."""
    saya = jumlah_per_orang.get(user_id, 0)
    dari = sum(1 for n in jumlah_per_orang.values() if n > 0)
    if saya <= 0:
        return None, dari
    return 1 + sum(1 for n in jumlah_per_orang.values() if n > saya), dari


def _organisasi_kerja(user_id, awal, akhir):
    """Divisi dan departemen dengan total tugas selesai tahun ini, bagian orang ini, dan peringkatnya.

    Tiga kueri tetap berapa pun jumlah departemen: peta project, selesai per
    (project, penerima tugas) dan selesai per project. Peringkat hanya angka; tidak
    ada nama atau id orang lain di jawaban.
    """
    level, divisi, departemen = _penempatan(user_id)
    dep_ids = {d["id"] for d in departemen}
    peta = defaultdict(list)  # id departemen -> id project
    dep_divisi = {}
    semua = DepartemenProject.objects.filter(
        project__deleted_at__isnull=True, departemen__deleted_at__isnull=True
    ).filter(Q(departemen_id__in=dep_ids) | Q(departemen__divisi_id=divisi["id"] if divisi else None))
    for dep_id, project_id, divisi_id in semua.values_list("departemen_id", "project_id", "departemen__divisi_id"):
        peta[dep_id].append(project_id)
        dep_divisi[dep_id] = divisi_id
    project_ids = {p for ps in peta.values() for p in ps}
    selesai_tahun = Q(state__group="completed", completed_at__gte=awal, completed_at__lt=akhir)
    per_orang = defaultdict(lambda: defaultdict(int))  # project -> penerima -> jumlah
    total = defaultdict(int)  # project -> jumlah
    if project_ids:
        for project_id, penerima, n in (
            _tugas_dasar()
            .filter(selesai_tahun, project_id__in=project_ids, issue_assignee__deleted_at__isnull=True)
            .order_by()
            .values_list("project_id", "issue_assignee__assignee_id")
            .annotate(n=Count("id", distinct=True))
        ):
            per_orang[project_id][penerima] = n
        for project_id, n in (
            _tugas_dasar()
            .filter(selesai_tahun, project_id__in=project_ids)
            .order_by()
            .values_list("project_id")
            .annotate(n=Count("id"))
        ):
            total[project_id] = n

    def angka(project_ids_unit):
        orang = defaultdict(int)
        for p in project_ids_unit:
            for penerima, n in per_orang[p].items():
                orang[penerima] += n
        jumlah = sum(total[p] for p in project_ids_unit)
        punya = orang.get(user_id, 0)
        rank, dari = _peringkat(orang, user_id)
        return {
            "completed_items": jumlah,
            "my_completed": punya,
            "share": round(punya / jumlah, 4) if jumlah else None,
            "rank": rank,
            "of": dari,
        }

    hasil_dep = [
        {
            "id": str(d["id"]),
            "nama": d["nama"],
            "level": d["level"],
            "project_id": str(peta[d["id"]][0]) if peta.get(d["id"]) else None,
            **angka(peta.get(d["id"], [])),
        }
        for d in departemen
    ]
    hasil_div = None
    if divisi:
        unit = [p for dep_id, ps in peta.items() if dep_divisi[dep_id] == divisi["id"] for p in ps]
        hasil_div = {
            "id": str(divisi["id"]),
            "kode": divisi["kode"],
            "nama": divisi["nama"],
            "emoji": divisi["emoji"],
            **angka(unit),
        }
    return {"level": level, "division": hasil_div, "departments": hasil_dep}


class PlazaWorkYearEndpoint(PlazaView):
    """Angka kerja satu orang untuk satu tahun, sekali jalan, untuk Plaza Wrapped."""

    def get(self, request, sub):
        try:
            tahun = int(request.query_params.get("year", ""))
        except ValueError:
            tahun = None
        if tahun is None or not TAHUN_PERTAMA <= tahun <= timezone.now().year + 1:
            return Response({"error": "year must be a year number"}, status=status.HTTP_400_BAD_REQUEST)
        user = User.objects.filter(pk=sub, is_bot=False).first()
        if user is None:
            raise NotFound()
        awal, akhir = batas_tahun(tahun)
        dibuat = Q(created_by_id=user.id, created_at__gte=awal, created_at__lt=akhir)
        ditugaskan = Q(
            issue_assignee__assignee_id=user.id,
            issue_assignee__deleted_at__isnull=True,
            issue_assignee__created_at__gte=awal,
            issue_assignee__created_at__lt=akhir,
        )
        selesai = Q(
            issue_assignee__assignee_id=user.id,
            issue_assignee__deleted_at__isnull=True,
            state__group="completed",
            completed_at__gte=awal,
            completed_at__lt=akhir,
        )
        dasar = _tugas_dasar()

        # Tugas yang diberikan kepadanya tahun ini, menurut status sekarang.
        status_akhir = dict.fromkeys(GRUP_STATUS, 0)
        for grup, n in (
            dasar.filter(ditugaskan).order_by().values_list("state__group").annotate(n=Count("id", distinct=True))
        ):
            if grup in status_akhir:
                status_akhir[grup] = n
        diterima = sum(status_akhir.values())

        pernah = dasar.filter(dibuat)
        jumlah_dibuat = pernah.count()
        pertama = pernah.select_related("project").order_by("created_at", "id").first()
        terakhir = pernah.select_related("project").order_by("-created_at", "-id").first() if pertama else None

        # Selesai, dihitung per penerima tugas; lama = dari dibuat sampai selesai.
        durasi = ExpressionWrapper(F("completed_at") - F("created_at"), output_field=DurationField())
        selesai_qs = dasar.filter(selesai)
        tanggal_selesai = TruncDate("completed_at", tzinfo=JAKARTA)
        # Tanggal selesai dihitung di zona Jakarta (bukan zona aktif Django).
        tepat = (
            selesai_qs.filter(target_date__isnull=False)
            .annotate(hari=tanggal_selesai)
            .aggregate(
                rated=Count("id", distinct=True),
                on_time=Count("id", distinct=True, filter=Q(hari__lte=F("target_date"))),
            )
        )
        tercepat = selesai_qs.select_related("project").annotate(lama=durasi).order_by("lama", "id").first()
        terlama = (
            selesai_qs.select_related("project").annotate(lama=durasi).order_by("-lama", "-id").first()
            if tercepat
            else None
        )
        jumlah_selesai = selesai_qs.count()

        def lama(issue):
            if issue is None:
                return None
            return {
                "ref": _ref(issue),
                "name": issue.name,
                "seconds": max(0, int(issue.lama.total_seconds())),
                "completed_at": _iso(issue.completed_at),
            }

        # Project yang disentuh (membuat atau diberi tugas).
        project_rows = list(
            dasar.filter(dibuat | ditugaskan)
            .order_by()
            .values_list("project_id", "project__name")
            .annotate(n=Count("id", distinct=True))
            .order_by("-n", "project__name")
        )

        # Persetujuan: yang ia ajukan (pemohon) dan yang ia putuskan (penyetuju).
        diajukan = dict.fromkeys(("total", "approved", "rejected", "pending"), 0)
        peta_status = {
            STATUS_PERSETUJUAN_DISETUJUI: "approved",
            STATUS_PERSETUJUAN_DITOLAK: "rejected",
            STATUS_PERSETUJUAN_MENUNGGU: "pending",
        }
        for st, n in (
            PersetujuanPenugasan.objects.filter(pemohon_id=user.id, created_at__gte=awal, created_at__lt=akhir)
            .order_by()
            .values_list("status")
            .annotate(n=Count("id"))
        ):
            if st in peta_status:
                diajukan[peta_status[st]] = n
            diajukan["total"] += n
        diputus = dict.fromkeys(("total", "approved", "rejected"), 0)
        rata = None
        keputusan = PersetujuanPenugasan.objects.filter(
            diputuskan_oleh_id=user.id, diputuskan_pada__gte=awal, diputuskan_pada__lt=akhir
        )
        for st, n in keputusan.order_by().values_list("status").annotate(n=Count("id")):
            if st in peta_status and st != STATUS_PERSETUJUAN_MENUNGGU:
                diputus[peta_status[st]] = n
                diputus["total"] += n
        if diputus["total"]:
            rata = keputusan.aggregate(
                r=Avg(ExpressionWrapper(F("diputuskan_pada") - F("created_at"), output_field=DurationField()))
            )["r"]

        # Komentar dan catatan waktu.
        komentar_qs = IssueComment.objects.filter(actor_id=user.id, created_at__gte=awal, created_at__lt=akhir)
        catatan = IssueWorkLog.objects.filter(logged_by_id=user.id, logged_at__gte=awal, logged_at__lt=akhir).aggregate(
            entries=Count("id"), minutes=Sum("duration")
        )

        # Irama: jumlah kejadian per hari Jakarta dari tiga sumber (dibuat, selesai, komentar).
        per_hari = defaultdict(int)
        for hari, n in (
            pernah.annotate(hari=TruncDate("created_at", tzinfo=JAKARTA))
            .order_by()
            .values_list("hari")
            .annotate(n=Count("id"))
        ):
            per_hari[hari] += n
        for hari, n in (
            selesai_qs.annotate(hari=tanggal_selesai)
            .order_by()
            .values_list("hari")
            .annotate(n=Count("id", distinct=True))
        ):
            per_hari[hari] += n
        jumlah_komentar = 0
        for hari, n in (
            komentar_qs.annotate(hari=TruncDate("created_at", tzinfo=JAKARTA))
            .order_by()
            .values_list("hari")
            .annotate(n=Count("id"))
        ):
            per_hari[hari] += n
            jumlah_komentar += n
        per_hari = {h: n for h, n in per_hari.items() if isinstance(h, date) and awal.date() <= h < akhir.date()}
        per_bulan, per_pekan = [0] * 12, [0] * 7
        for hari, n in per_hari.items():
            per_bulan[hari.month - 1] += n
            per_pekan[hari.weekday()] += n

        def tersibuk(daftar, dasar_indeks):
            puncak = max(daftar)
            return daftar.index(puncak) + dasar_indeks if puncak > 0 else None

        return Response(
            {
                "year": tahun,
                "user_sub": str(user.id),
                "timezone": "Asia/Jakarta",
                "organization": _organisasi_kerja(user.id, awal, akhir),
                "items": {
                    "created": jumlah_dibuat,
                    "assigned": diterima,
                    "completed": jumlah_selesai,
                    "by_state_group": status_akhir,
                    "first_created": _ringkas(pertama) if pertama else None,
                    "last_created": _ringkas(terakhir) if terakhir else None,
                    "fastest": lama(tercepat),
                    "longest": lama(terlama),
                    "on_time": {
                        "rated": tepat["rated"],
                        "on_time": tepat["on_time"],
                        "rate": round(tepat["on_time"] / tepat["rated"], 4) if tepat["rated"] else None,
                    },
                    "projects": {
                        "count": len(project_rows),
                        "top": [
                            {"id": str(pid), "name": nama, "items": n}
                            for pid, nama, n in project_rows[:MAKS_PROJECT_TERATAS]
                        ],
                    },
                },
                "approvals": {
                    "requested": diajukan,
                    "decided": {
                        **diputus,
                        "avg_hours": round(rata.total_seconds() / 3600, 1) if rata is not None else None,
                    },
                },
                "comments": jumlah_komentar,
                "worklog": {"entries": catatan["entries"] or 0, "minutes": catatan["minutes"] or 0},
                "rhythm": {
                    "active_days": len(per_hari),
                    "longest_streak": deret_terpanjang(per_hari.keys()),
                    "busiest_weekday": tersibuk(per_pekan, 1),
                    "busiest_month": tersibuk(per_bulan, 1),
                    "by_month": per_bulan,
                    "by_weekday": per_pekan,
                },
            }
        )
