# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: fakta tugas untuk aturan XP Paradise Plaza
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Blok `xp` di `GET issues/<id>/` (Contract 2): fakta mentah untuk aturan XP VX01_v2.

Space hanya mengirim fakta, Plaza yang menilai: tidak ada bobot, telat, atau bukti yang
diputuskan di sini. Semua kueri dikerjakan sekali untuk seluruh halaman, jadi
`issues/completed/` dengan 500 tugas tetap memakai jumlah kueri yang sama dengan satu tugas.
"""

# Python imports
import re
from collections import Counter, defaultdict
from datetime import date, datetime, time, timedelta, timezone as dt_timezone
from zoneinfo import ZoneInfo

# Django imports
from django.db.models import OuterRef, Q, Subquery
from django.utils.html import strip_tags

# Module imports
from plane.db.models import (
    FileAsset,
    Issue,
    IssueActivity,
    IssueLink,
    IssueRelation,
    PersetujuanPenugasan,
    STATUS_PERSETUJUAN_DISETUJUI,
    STATUS_PERSETUJUAN_DITOLAK,
    STATUS_PERSETUJUAN_MENUNGGU,
    State,
)

JAKARTA = ZoneInfo("Asia/Jakarta")
PRIORITAS = frozenset(("urgent", "high", "medium", "low", "none"))
BATAS_LAMPIRAN = 30
BATAS_SUB = 20
BATAS_PERUBAHAN = 30
BATAS_HARI = 120
BATAS_CATATAN_PENYETUJU = 500
STATUS_PLAZA = {
    STATUS_PERSETUJUAN_MENUNGGU: "pending",
    STATUS_PERSETUJUAN_DISETUJUI: "approved",
    STATUS_PERSETUJUAN_DITOLAK: "rejected",
}
LETAK_BERKAS = {
    FileAsset.EntityTypeContext.ISSUE_ATTACHMENT: "item",
    FileAsset.EntityTypeContext.ISSUE_DESCRIPTION: "description",
    FileAsset.EntityTypeContext.COMMENT_DESCRIPTION: "comment",
}
# Awal teks `IssueActivity.comment` yang ditulis `Issue.catat_tanggal_otomatis` untuk
# tanggal yang diisi atau dimajukan sistem, bukan orang.
AWALAN_OTOMATIS = "automatically"
# Peninjauan penyetuju dihitung sejak sesaat sebelum pengajuan: atasan kadang memeriksa dulu,
# baru staf menekan selesai.
JEDA_TINJAU = timedelta(hours=1)
# Suntingan sesaat setelah tugas ditulis adalah menyiapkan tugas, bukan meninjau hasilnya.
JEDA_MENYIAPKAN = timedelta(minutes=5)
# Bidang yang menunjukkan orang membaca tugasnya. Status, arsip, siklus, dan baris "approval"
# sengaja tidak ada: itu tindakan menyetujui atau menolak itu sendiri, atau sekadar merapikan.
BIDANG_TINJAU = frozenset(
    ("name", "description", "priority", "target_date", "start_date", "labels", "assignees", "parent")
)
AWALAN_ESTIMASI = "estimate_"
BIDANG_TEKS = frozenset(("name", "description"))
BIDANG_DAFTAR = frozenset(("labels", "assignees"))
TAG_BERKAS = ("<img", "<image-component", "<file-component")


def ada_berkas_di_html(html):
    return any(tag in (html or "") for tag in TAG_BERKAS)


def _iso(waktu):
    return waktu.astimezone(dt_timezone.utc).isoformat() if waktu else None


def _hari(waktu):
    return waktu.astimezone(JAKARTA).date()


def _tanggal(teks):
    """Nilai tanggal di log aktivitas; kosong, "None", atau rusak menjadi None."""
    try:
        return date.fromisoformat((teks or "").strip()[:10]).isoformat()
    except ValueError:
        return None


def _aktivitas_per_tugas(issue_ids, project_ids, penyetuju):
    """Perubahan tenggat dan prioritas, saat mulai, hari-hari orang menyentuh tugasnya, dan
    suntingan para `penyetuju` ({issue_id: {user_id}}) untuk fakta peninjauan."""
    status_mulai = set(
        State.all_state_objects.filter(project_id__in=project_ids, group="started").values_list("id", flat=True)
    )
    hasil = defaultdict(lambda: {"tenggat": [], "prioritas": [], "mulai": None, "hari": set(), "suntingan": []})
    baris = (
        IssueActivity.objects.filter(issue_id__in=issue_ids)
        .order_by("created_at", "id")
        .values_list(
            "issue_id",
            "field",
            "old_value",
            "new_value",
            "old_identifier",
            "new_identifier",
            "comment",
            "actor_id",
            "actor__is_bot",
            "created_at",
        )
    )
    for issue_id, bidang, lama, baru, id_lama, id_baru, catatan, aktor_id, bot, saat in baris.iterator():
        tugas = hasil[issue_id]
        otomatis = (catatan or "").startswith(AWALAN_OTOMATIS)
        if (
            not otomatis
            and not bot
            and aktor_id in penyetuju.get(issue_id, ())
            and (bidang in BIDANG_TINJAU or (bidang or "").startswith(AWALAN_ESTIMASI))
        ):
            tugas["suntingan"].append((saat, aktor_id, bidang, lama, baru, id_lama, id_baru))
        if bidang == "target_date":
            tugas["tenggat"].append(
                {
                    "at": _iso(saat),
                    "by": str(aktor_id) if aktor_id else None,
                    "from": _tanggal(lama),
                    "to": _tanggal(baru),
                    "auto": otomatis,
                }
            )
        elif bidang == "priority":
            lama, baru = (n if n in PRIORITAS else "none" for n in (lama, baru))
            tugas["prioritas"].append({"at": _iso(saat), "from": lama, "to": baru})
        elif bidang == "state" and tugas["mulai"] is None and id_baru in status_mulai:
            tugas["mulai"] = _iso(saat)
        if aktor_id and not bot and not otomatis and bidang != "archived_at":
            tugas["hari"].add(_hari(saat))
    return hasil


def _kata(html):
    return Counter(re.findall(r"\w+", strip_tags((html or "").replace("<", " <")).lower()))


def _suntingan_bersih(baris):
    """[{field, words}] yang benar-benar berubah: satu per bidang, tanpa yang dikembalikan lagi.

    `baris` urut lama ke baru dan milik satu orang. `words` adalah jumlah kata yang ditambah atau
    dibuang pada judul dan deskripsi, None untuk bidang lain; Plaza yang menilai apakah itu berarti.
    """
    per_bidang = defaultdict(list)
    for _, _, bidang, *nilai in baris:
        per_bidang[bidang].append(nilai)
    hasil = []
    for bidang, perubahan in per_bidang.items():
        kata = None
        if bidang in BIDANG_DAFTAR:
            # Tiap label atau orang punya baris sendiri: ditambah lalu dibuang berarti tidak berubah.
            selisih = Counter()
            for lama, baru, id_lama, id_baru in perubahan:
                if lama:
                    selisih[id_lama or lama] -= 1
                if baru:
                    selisih[id_baru or baru] += 1
            berubah = any(selisih.values())
        else:
            awal, akhir = perubahan[0][0] or "", perubahan[-1][1] or ""
            if bidang in BIDANG_TEKS:
                a, b = _kata(awal), _kata(akhir)
                kata = sum(((a - b) + (b - a)).values())
                # Gambar atau berkas yang disisipkan tanpa kata tetap perubahan (0 kata).
                berubah = kata > 0 or ada_berkas_di_html(awal) != ada_berkas_di_html(akhir)
            else:
                berubah = awal != akhir
        if berubah:
            hasil.append({"field": bidang, "words": kata})
    return hasil


def _isi_tinjauan(issue, daftar, suntingan, tautan):
    """Isi `review` tiap keputusan: apa yang dilakukan penyetuju pada tugas ini sebelum memutuskan.

    Jendelanya dibuka `JEDA_TINJAU` sebelum pengajuan, tidak pernah sebelum tugas selesai
    disiapkan atau sebelum keputusan sebelumnya di tugas yang sama, jadi satu suntingan tidak
    dihitung untuk dua keputusan. Komentar dan berkas dibaca Plaza dari `comments` dan
    `attachments` dengan jendela yang sama. File yang hanya dibuka tidak dicatat Space.
    """
    sebelumnya = None
    for p in daftar:
        diajukan, diputuskan, oleh = p.pop("_jendela")
        if not (diputuskan and oleh):
            p["review"] = None
            continue
        sejak = max(
            w for w in (diajukan - JEDA_TINJAU, issue.created_at + JEDA_MENYIAPKAN, sebelumnya) if w is not None
        )
        p["review"] = {
            "since": _iso(sejak),
            "edits": _suntingan_bersih([s for s in suntingan if s[1] == oleh and sejak < s[0] < diputuskan]),
            "links": sum(1 for siapa, saat in tautan if siapa == oleh and sejak < saat < diputuskan),
        }
        sebelumnya = diputuskan
    return daftar


def _persetujuan_per_tugas(issue_ids):
    """Semua pengajuan tugas, lama ke baru, dengan jeda dari keputusan penyetuju itu sebelumnya.

    `_jendela` hanya untuk `_isi_tinjauan`, yang membuangnya lagi.
    """
    sebelumnya = (
        PersetujuanPenugasan.objects.filter(
            diputuskan_oleh_id=OuterRef("diputuskan_oleh_id"), diputuskan_pada__lt=OuterRef("diputuskan_pada")
        )
        .order_by("-diputuskan_pada")
        .values("diputuskan_pada")[:1]
    )
    hasil = defaultdict(list)
    for p in (
        PersetujuanPenugasan.objects.filter(issue_id__in=issue_ids)
        .annotate(putusan_sebelumnya=Subquery(sebelumnya))
        .order_by("created_at")
    ):
        jeda = (
            (p.diputuskan_pada - p.putusan_sebelumnya).total_seconds()
            if p.diputuskan_pada and p.putusan_sebelumnya
            else None
        )
        hasil[p.issue_id].append(
            {
                "status": STATUS_PLAZA[p.status],
                "requested_by": str(p.pemohon_id) if p.pemohon_id else None,
                "requested_at": _iso(p.created_at),
                "by": str(p.diputuskan_oleh_id) if p.diputuskan_oleh_id else None,
                "at": _iso(p.diputuskan_pada),
                "note": (p.alasan or "").strip()[:BATAS_CATATAN_PENYETUJU],
                "seconds_since_previous": jeda,
                "_jendela": (p.created_at, p.diputuskan_pada, p.diputuskan_oleh_id),
            }
        )
    return hasil


def _lampiran_per_tugas(issue_ids):
    hasil = defaultdict(list)
    for f in (
        FileAsset.objects.filter(is_uploaded=True, is_deleted=False, entity_type__in=LETAK_BERKAS)
        .filter(Q(issue_id__in=issue_ids) | Q(comment__issue_id__in=issue_ids, comment__deleted_at__isnull=True))
        .select_related("comment")
        .order_by("-created_at")
    ):
        daftar = hasil[f.issue_id or f.comment.issue_id]
        if len(daftar) < BATAS_LAMPIRAN:
            daftar.append(
                {
                    "by": str(f.created_by_id) if f.created_by_id else None,
                    "at": _iso(f.created_at),
                    "on": LETAK_BERKAS[f.entity_type],
                }
            )
    return {i: daftar[::-1] for i, daftar in hasil.items()}


def _awal_bulan(waktu):
    return _hari(waktu).replace(day=1)


def _buatan_per_bulan(issues):
    """{(pembuat, awal bulan Jakarta): jumlah tugas yang ia buat bulan itu}, untuk kuota prioritas."""
    pasangan = {(i.created_by_id, _awal_bulan(i.created_at)) for i in issues if i.created_by_id}
    if not pasangan:
        return {}
    awal = datetime.combine(min(b for _, b in pasangan), time.min, JAKARTA)
    akhir = datetime.combine(max(b for _, b in pasangan) + timedelta(days=32), time.min, JAKARTA)
    hasil = defaultdict(int)
    for pembuat, saat in Issue.objects.filter(
        created_by_id__in={p for p, _ in pasangan}, created_at__gte=awal, created_at__lt=akhir, is_draft=False
    ).values_list("created_by_id", "created_at"):
        hasil[(pembuat, _awal_bulan(saat))] += 1
    return hasil


def fakta_xp(issues, aktivitas):
    """{issue_id: blok `xp`} untuk sekumpulan tugas.

    `aktivitas` adalah hasil `_aktivitas` di `views.py`: hari berkomentar ikut dihitung sebagai
    hari tugas disentuh.
    """
    ids = [i.id for i in issues]
    if not ids:
        return {}
    persetujuan = _persetujuan_per_tugas(ids)
    penyetuju = {i: {p["_jendela"][2] for p in daftar} - {None} for i, daftar in persetujuan.items()}
    log = _aktivitas_per_tugas(ids, {i.project_id for i in issues}, penyetuju)
    lampiran = _lampiran_per_tugas(ids)
    buatan = _buatan_per_bulan(issues)
    tautan = defaultdict(list)
    for issue_id, oleh, saat in IssueLink.objects.filter(issue_id__in=ids).values_list(
        "issue_id", "created_by_id", "created_at"
    ):
        tautan[issue_id].append((oleh, saat))
    sub = defaultdict(list)
    for s in Issue.issue_objects.filter(parent_id__in=ids).order_by("created_at").values("id", "name", "parent_id"):
        if len(sub[s["parent_id"]]) < BATAS_SUB:
            sub[s["parent_id"]].append({"id": str(s["id"]), "name": s["name"]})
    penahan = defaultdict(list)
    for issue_id, penahan_id, selesai in IssueRelation.objects.filter(
        issue_id__in=ids, relation_type="blocked_by", related_issue__deleted_at__isnull=True
    ).values_list("issue_id", "related_issue_id", "related_issue__completed_at"):
        penahan[issue_id].append({"id": str(penahan_id), "completed_at": _iso(selesai)})

    hasil = {}
    for i in issues:
        catatan = log[i.id]
        hari = catatan["hari"] | {
            _hari(datetime.fromisoformat(k["at"])) for k in aktivitas[i.id][0] if k["by"] and not k["is_bot"]
        }
        hasil[i.id] = {
            "description_has_media": ada_berkas_di_html(i.description_html),
            "attachments": lampiran.get(i.id, []),
            "link_count": len(tautan[i.id]),
            "approvals": _isi_tinjauan(i, persetujuan[i.id], catatan["suntingan"], tautan[i.id]),
            "due_changes": catatan["tenggat"][:BATAS_PERUBAHAN],
            "priority_changes": catatan["prioritas"][:BATAS_PERUBAHAN],
            "started_at": catatan["mulai"],
            "parent_id": str(i.parent_id) if i.parent_id else None,
            "sub_issues": sub[i.id],
            "blocked_by": penahan[i.id],
            "update_days": [h.isoformat() for h in sorted(hari)][-BATAS_HARI:],
            "creator_month_items": buatan.get((i.created_by_id, _awal_bulan(i.created_at)), 0),
        }
    return hasil
