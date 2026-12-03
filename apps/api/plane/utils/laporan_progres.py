# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: laporan progres per orang
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Laporan progres satu orang dalam satu rentang tanggal: pilih tugasnya, minta Claude
mengelompokkannya, lalu susun hasilnya (`laporan_progres_susun`).

## Tugas yang dihitung

Tugas di workspace itu, bukan draft, orangnya penanggung jawab aktif, status bukan
batal/triage, dan ADA PEKERJAAN di rentang itu (hari kantor, `zona_kantor`): selesai
di rentang, ATAU ia berkomentar, ATAU ia tercatat di aktivitas tugas, ATAU tugasnya
dibuat di rentang. Lalu disaring ke yang boleh dilihat PEMBUAT laporan
(`_tugas_terlihat`, sama dengan daftar tugas di halaman KPI).

Lebih dari `BATAS_ITEM` tugas = gagal dengan pesan minta rentang lebih pendek, bukan
dipotong diam-diam: laporan yang kehilangan sebagian pekerjaan lebih buruk daripada
tidak ada laporan.

## Tanggal kerja per tugas

Hari selesai kalau selesainya di rentang; kalau tidak, hari komentar/aktivitas
terakhir orang itu di rentang; kalau tidak ada juga, hari tugas dibuat.
"""

# Python imports
import json
from datetime import datetime, time, timedelta

# Django imports
from django.db.models import Exists, OuterRef, Prefetch, Q, Subquery

# Third party imports
import anthropic

# Module imports
from plane.db.models import (
    CycleIssue,
    FileAsset,
    Issue,
    IssueActivity,
    IssueAssignee,
    IssueComment,
    IssueLabel,
    ModuleIssue,
    StateGroup,
    STATUS_LAPORAN_SELESAI,
)
from plane.utils.claude import ClaudeBerhenti, konfigurasi_claude, minta_json
from plane.utils.exception_logger import log_exception
from plane.utils.kinerja import _tugas_terlihat
from plane.utils.laporan_progres_susun import (
    SKEMA_KELUARAN,
    ItemSumber,
    KeluaranTidakSah,
    baca_keluaran,
    susun_laporan,
)
from plane.utils.setelan_instance import zona_kantor

BATAS_ITEM = 400
RENTANG_MAKS_HARI = 93
_BATAS_DESKRIPSI = 1500
_BATAS_KOMENTAR = 400
_JUMLAH_KOMENTAR = 6
_JUMLAH_LAMPIRAN = 10
_MAX_TOKENS = 32000

_GALAT = {
    "id": {
        "tanpa_kunci": "Claude belum disiapkan. Minta Super Admin mengisi API key di God Mode > Integrations > AI.",
        "terlalu_banyak": (
            "Ada lebih dari {batas} work item di rentang ini. Pilih rentang tanggal yang lebih pendek, lalu buat lagi."
        ),
        "kunci": "API key Claude ditolak. Minta Super Admin memeriksanya di God Mode > Integrations > AI.",
        "izin": "API key Claude tidak punya izin untuk model ini. Minta Super Admin memeriksa akun Anthropic-nya.",
        "model": "Model Claude “{model}” tidak ditemukan. Minta Super Admin memperbaikinya di God Mode.",
        "batas": "Batas pemakaian Claude sedang penuh. Coba lagi beberapa menit lagi.",
        "layanan": "Layanan Claude sedang bermasalah. Coba lagi nanti.",
        "koneksi": "Server tidak bisa menghubungi Claude. Coba lagi nanti.",
        "tolak": "Claude menolak menyusun laporan ini.",
        "terpotong": "Jawaban Claude terpotong karena terlalu panjang. Pilih rentang tanggal yang lebih pendek.",
        "tidak_sah": "Jawaban Claude tidak bisa dibaca. Coba buat lagi.",
        "tak_terduga": "Laporan gagal dibuat karena kesalahan tak terduga. Coba buat lagi.",
    },
    "en": {
        "tanpa_kunci": "Claude is not set up. Ask a Super Admin to add the API key in God Mode > Integrations > AI.",
        "terlalu_banyak": (
            "There are more than {batas} work items in this range. Pick a shorter date range, then generate again."
        ),
        "kunci": "The Claude API key was rejected. Ask a Super Admin to check it in God Mode > Integrations > AI.",
        "izin": "The Claude API key has no access to this model. Ask a Super Admin to check the Anthropic account.",
        "model": "Claude model “{model}” was not found. Ask a Super Admin to fix it in God Mode.",
        "batas": "Claude's usage limit is reached. Try again in a few minutes.",
        "layanan": "The Claude service is having trouble. Try again later.",
        "koneksi": "The server could not reach Claude. Try again later.",
        "tolak": "Claude declined to write this report.",
        "terpotong": "Claude's answer was cut off because it was too long. Pick a shorter date range.",
        "tidak_sah": "Claude's answer could not be read. Generate again.",
        "tak_terduga": "The report failed because of an unexpected error. Generate again.",
    },
}

_NAMA_BAHASA = {"id": "Indonesian (Bahasa Indonesia)", "en": "English"}

SYSTEM_PROMPT = """You write the weekly progress report a manager reads to see what one person worked on.

You receive that person's work items for a date range, one JSON object per line. Each object has: ref (the \
item's unique reference), project, title, state and state_group, labels, modules, cycle, parent (ref and \
title), work_date (the day of the person's latest work on it), description, the latest comments (author, date, \
text), and attachment names.

Group the work into projects, applications, or work streams, the way a manager reads a weekly report.
- Strong signals for a group are labels, modules, the parent item, and the project. When those are missing or \
too generic, infer the group from the title, description, comments, and attachment names.
- Many small one-off requests or support tickets belong together in one group, such as "Support". Inside it, \
merge related tickets into one row.
- One row may merge several items about the same piece of work. Keep unrelated work in separate rows.
- Every input ref must appear in exactly one row. Never invent a ref, and never drop one.

Writing rules:
- Write every name, title, detail, and description in the report language given in the user message, even when \
the items are written in another language.
- Group names are short: the product, application, or work stream name.
- Group description: one sentence saying what the group is.
- Row title: a short noun phrase naming the piece of work.
- Row detail: one to three plain sentences describing what was done and the outcome. State facts found in the \
items. No filler, no praise, no guesses, no invented facts. If the items say little, write less.

Two example rows, in Indonesian, to show the expected style:

Group: CIPL Generator
Title: Rekonsiliasi PO & packing list vendor
Detail: CIPL MEITECH EKA BINTAN dan OTS SAIPEM TRIPATRA dicocokkan dengan MTO 3 November. Format packing list \
vendor diseragamkan, termasuk layout LS Metal dan EEW.

Group: Reporting & analisis
Title: Balance CTA vs JGC & audit dokumen
Detail: Balance material CTA 5 November dibandingkan dengan JGC ZSR03. Set dokumen impor diaudit: PIB BC 2.0 \
dicocokkan dengan LS, commercial invoice, dan packing list.
"""


class TerlaluBanyak(Exception):
    """Lebih dari `BATAS_ITEM` tugas di rentang itu."""


class GagalLaporan(Exception):
    """Laporan tidak bisa dibuat. Pesannya sudah dalam bahasa laporan, siap ditampilkan."""


def pesan_galat(bahasa, kunci, **isi):
    return _GALAT[bahasa][kunci].format(**isi)


def _ke_waktu(hari):
    return datetime.combine(hari, time.min, tzinfo=zona_kantor())


def _ref(issue):
    return f"{issue.project.identifier}-{issue.sequence_id}"


def _potong(teks, batas):
    teks = (teks or "").strip()
    return teks if len(teks) <= batas else teks[: batas - 1].rstrip() + "…"


def _tugas_berkegiatan(workspace_id, member_id, awal, akhir):
    """Tugas milik `member_id` yang punya pekerjaan di [awal, akhir), dengan waktu kegiatan terakhirnya."""
    komentar = IssueComment.objects.filter(
        issue_id=OuterRef("pk"), actor_id=member_id, created_at__gte=awal, created_at__lt=akhir
    )
    aktivitas = IssueActivity.objects.filter(
        issue_id=OuterRef("pk"), actor_id=member_id, created_at__gte=awal, created_at__lt=akhir
    )
    milik = IssueAssignee.objects.filter(issue_id=OuterRef("pk"), assignee_id=member_id, deleted_at__isnull=True)
    return (
        Issue.objects.filter(workspace_id=workspace_id, is_draft=False)
        .exclude(state__group__in=[StateGroup.CANCELLED.value, StateGroup.TRIAGE.value])
        .filter(Exists(milik))
        .filter(
            Q(completed_at__gte=awal, completed_at__lt=akhir)
            | Exists(komentar)
            | Exists(aktivitas)
            | Q(created_at__gte=awal, created_at__lt=akhir)
        )
        .annotate(
            komentar_terakhir=Subquery(komentar.order_by("-created_at").values("created_at")[:1]),
            aktivitas_terakhir=Subquery(aktivitas.order_by("-created_at").values("created_at")[:1]),
        )
    )


def pilih_tugas(penyusun, workspace_id, member_id, mulai, sampai):
    """Tugas laporan, sudah disaring ke yang boleh dilihat `penyusun`, lengkap dengan relasinya.

    Melempar `TerlaluBanyak` kalau lebih dari `BATAS_ITEM`.
    """
    awal, akhir = _ke_waktu(mulai), _ke_waktu(sampai + timedelta(days=1))
    terlihat = _tugas_terlihat(penyusun, _tugas_berkegiatan(workspace_id, member_id, awal, akhir))
    ids = list(terlihat.order_by("id").values_list("id", flat=True)[: BATAS_ITEM + 1])
    if len(ids) > BATAS_ITEM:
        raise TerlaluBanyak
    return list(
        _tugas_berkegiatan(workspace_id, member_id, awal, akhir)
        .filter(id__in=ids)
        .select_related("project", "state", "parent", "parent__project")
        .prefetch_related(
            Prefetch(
                "label_issue",
                queryset=IssueLabel.objects.filter(label__deleted_at__isnull=True).select_related("label"),
                to_attr="label_aktif",
            ),
            Prefetch(
                "issue_module",
                queryset=ModuleIssue.objects.filter(module__deleted_at__isnull=True).select_related("module"),
                to_attr="modul_aktif",
            ),
            Prefetch(
                "issue_cycle",
                queryset=CycleIssue.objects.filter(cycle__deleted_at__isnull=True).select_related("cycle"),
                to_attr="siklus_aktif",
            ),
            Prefetch(
                "issue_comments",
                queryset=IssueComment.objects.select_related("actor").order_by("-created_at")[:_JUMLAH_KOMENTAR],
                to_attr="komentar_terbaru",
            ),
            Prefetch(
                "assets",
                queryset=FileAsset.objects.filter(
                    entity_type=FileAsset.EntityTypeContext.ISSUE_ATTACHMENT, is_uploaded=True
                ).order_by("created_at")[:_JUMLAH_LAMPIRAN],
                to_attr="lampiran",
            ),
        )
    )


def tanggal_kerja(issue, mulai, sampai):
    """Hari kantor pekerjaan terakhir `member` pada `issue` (aturan di docstring modul)."""
    zona = zona_kantor()
    awal, akhir = _ke_waktu(mulai), _ke_waktu(sampai + timedelta(days=1))
    if issue.completed_at and awal <= issue.completed_at < akhir:
        return issue.completed_at.astimezone(zona).date()
    kegiatan = [t for t in (issue.komentar_terakhir, issue.aktivitas_terakhir) if t]
    return (max(kegiatan) if kegiatan else issue.created_at).astimezone(zona).date()


def _konteks(issue, tanggal, induk_terlihat):
    zona = zona_kantor()
    induk = issue.parent if issue.parent_id in induk_terlihat else None
    return {
        "ref": _ref(issue),
        "project": issue.project.name,
        "title": issue.name,
        "state": issue.state.name if issue.state else None,
        "state_group": issue.state.group if issue.state else None,
        "labels": [il.label.name for il in issue.label_aktif],
        "modules": [mi.module.name for mi in issue.modul_aktif],
        "cycle": issue.siklus_aktif[0].cycle.name if issue.siklus_aktif else None,
        "parent": {"ref": _ref(induk), "title": induk.name} if induk else None,
        "work_date": tanggal.isoformat(),
        "description": _potong(issue.description_stripped, _BATAS_DESKRIPSI),
        "comments": [
            {
                "author": (k.actor.display_name if k.actor else None) or "system",
                "date": k.created_at.astimezone(zona).date().isoformat(),
                "text": _potong(k.comment_stripped, _BATAS_KOMENTAR),
            }
            for k in reversed(issue.komentar_terbaru)
        ],
        "attachments": [a.attributes.get("name") for a in issue.lampiran if a.attributes.get("name")],
    }


def _pesan_user(bahasa, nama, mulai, sampai, konteks):
    baris = "\n".join(json.dumps(k, ensure_ascii=False, separators=(",", ":")) for k in konteks)
    return (
        f"Report language: {_NAMA_BAHASA[bahasa]}\n"
        f"Person: {nama}\n"
        f"Date range: {mulai.isoformat()} to {sampai.isoformat()}\n"
        f"Work items ({len(konteks)}):\n{baris}"
    )


def _galat_claude(galat, bahasa, model):
    if isinstance(galat, anthropic.AuthenticationError):
        return pesan_galat(bahasa, "kunci")
    if isinstance(galat, anthropic.PermissionDeniedError):
        return pesan_galat(bahasa, "izin")
    if isinstance(galat, anthropic.NotFoundError):
        return pesan_galat(bahasa, "model", model=model)
    if isinstance(galat, anthropic.RateLimitError):
        return pesan_galat(bahasa, "batas")
    if isinstance(galat, anthropic.APIStatusError):
        return pesan_galat(bahasa, "layanan")
    return pesan_galat(bahasa, "koneksi")


def hasilkan_laporan(laporan):
    """`{"groups", "item_count", "model"}` untuk `laporan`, atau `GagalLaporan`."""
    bahasa = laporan.bahasa
    konfigurasi = konfigurasi_claude()
    if konfigurasi is None:
        raise GagalLaporan(pesan_galat(bahasa, "tanpa_kunci"))
    try:
        tugas = pilih_tugas(laporan.dibuat_oleh, laporan.workspace_id, laporan.member_id, laporan.mulai, laporan.sampai)
    except TerlaluBanyak as galat:
        raise GagalLaporan(pesan_galat(bahasa, "terlalu_banyak", batas=BATAS_ITEM)) from galat
    if not tugas:
        return {"groups": [], "item_count": 0, "model": konfigurasi.model}

    tanggal = {t.id: tanggal_kerja(t, laporan.mulai, laporan.sampai) for t in tugas}
    tugas.sort(key=lambda t: (tanggal[t.id], t.project.identifier, t.sequence_id))
    induk_terlihat = set(
        _tugas_terlihat(
            laporan.dibuat_oleh, Issue.objects.filter(id__in={t.parent_id for t in tugas if t.parent_id})
        ).values_list("id", flat=True)
    )
    nama = laporan.member.display_name or laporan.member.email
    try:
        teks = minta_json(
            konfigurasi,
            system=SYSTEM_PROMPT,
            pesan_user=_pesan_user(
                bahasa, nama, laporan.mulai, laporan.sampai, [_konteks(t, tanggal[t.id], induk_terlihat) for t in tugas]
            ),
            skema=SKEMA_KELUARAN,
            effort="medium",
            max_tokens=_MAX_TOKENS,
        )
        keluaran = baca_keluaran(teks)
    except ClaudeBerhenti as galat:
        log_exception(galat, warning=True)
        raise GagalLaporan(pesan_galat(bahasa, "tolak" if galat.alasan == "refusal" else "terpotong")) from galat
    except KeluaranTidakSah as galat:
        log_exception(galat)
        raise GagalLaporan(pesan_galat(bahasa, "tidak_sah")) from galat
    except anthropic.APIError as galat:
        log_exception(galat)
        raise GagalLaporan(_galat_claude(galat, bahasa, konfigurasi.model)) from galat

    sumber = [
        ItemSumber(
            id=str(t.id),
            project_id=str(t.project_id),
            ref=_ref(t),
            name=t.name,
            tanggal=tanggal[t.id],
            selesai=bool(t.state and t.state.group == StateGroup.COMPLETED.value),
        )
        for t in tugas
    ]
    return {**susun_laporan(sumber, keluaran, bahasa), "model": konfigurasi.model}


def laporan_json(laporan):
    """Bentuk `TProgressReport` di kontrak API."""
    selesai = laporan.status == STATUS_LAPORAN_SELESAI
    member = laporan.member
    return {
        "id": str(laporan.id),
        "member": {
            "id": str(member.id),
            "display_name": member.display_name or member.email,
            "avatar_url": member.avatar_url,
        },
        "start": laporan.mulai.isoformat(),
        "end": laporan.sampai.isoformat(),
        "status": laporan.status,
        "error": laporan.galat,
        "language": laporan.bahasa,
        "model": laporan.model,
        "generated_at": laporan.selesai_pada.isoformat() if selesai and laporan.selesai_pada else None,
        "item_count": laporan.jumlah_item if selesai else 0,
        "groups": laporan.hasil.get("groups", []) if selesai else [],
    }
