# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: dua email pengingat harian tambahan
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Dua email pengingat di luar Rekap Harian (permintaan user 2026-12-09, ITDEV-1):

1. **Task Harus Selesai 7 Hari Kedepan** (semua karyawan, edisi pagi): tugas yang
   di-assign ke penerima dengan tenggat sampai 7 hari lagi, plus yang sudah lewat.
   Subjek: "Space – Task Harus Selesai 7 Hari Kedepan – (Nama)".
2. **Task Terbuat Hari Ini** (atasan saja, edisi sore): tugas yang DIBUAT hari ini
   di project yang diawasinya, per project. Subjek: "Space – Task Terbuat Hari
   Ini – (Nama)". "Atasan" = yang punya bagian tim di Rekap Harian
   (`_punya_bagian_tim`, God Mode DIGEST_TEAM_MIN_LEVEL), jadi satu definisi.

Tanpa saklar dan jam sendiri: email 1 ikut saklar `daily_digest` dan jam
DIGEST_MORNING_TIME; email 2 ikut `daily_digest_sore` dan DIGEST_EVENING_TIME,
keduanya pada DIGEST_WEEKDAYS (slot di jadwal_kantor). Sekali per hari dijamin
penanda `JadwalTerlaksana`, seperti ringkasan lain. Selalu berbahasa Indonesia.
Email yang isinya kosong tidak dikirim.
"""

import logging
from collections import defaultdict
from datetime import date, datetime, time, timedelta

from celery import shared_task

from plane.bgtasks.daily_digest_email import (
    GELAP,
    HIJAU,
    JINGGA,
    MERAH,
    Kelompok,
    _ket,
    _kode,
    _tautan,
    _warna_ket,
    kelompokkan,
    nama_penerima,
)
from plane.bgtasks.deadline_reminder_email import _base_url
from plane.bgtasks.daily_digest_task import (
    TugasWorkspace,
    _koneksi,
    _punya_bagian_tim,
    penerima_dan_saklar,
)
from plane.bgtasks.deadline_reminder_task import hari_ini_kantor
from plane.db.models import Issue, IssueAssignee
from plane.utils.email_merek import (
    WARNA,
    bungkus,
    buat_pesan,
    daftar_tugas,
    judul_bagian,
    judul_html,
    label_daftar,
    sapaan_html,
    tanggal,
    tombol,
    ubin_angka,
    url_preferensi,
)
from plane.utils.exception_logger import log_exception
from plane.utils.hierarki import _bawahan_ids, divisi_diawasi, tingkat_efektif
from plane.utils.setelan_instance import zona_kantor

logger = logging.getLogger("plane")

HARI_DEPAN = 7
BATAS_BARIS = 25

PRIORITAS = {"urgent": "Mendesak", "high": "Tinggi", "medium": "Sedang", "low": "Rendah"}


def _meta(issue, *bagian) -> str:
    prioritas = PRIORITAS.get(issue.priority)
    return " · ".join(b for b in (*bagian, f"Prioritas {prioritas}" if prioritas else "") if b)


def _baris(issue, hari_ini, *bagian, dengan_tenggat=True):
    return {
        "kode": _kode(issue),
        "judul": issue.name,
        "url": _tautan(issue),
        "meta": _meta(issue, *bagian),
        "tanggal": tanggal(issue.target_date, "id", pendek=True) if issue.target_date else "tanpa tenggat",
        "ket": _ket(issue, hari_ini, "id") if dengan_tenggat else "",
        "warna": _warna_ket(issue, hari_ini),
    }


def _daftar(judul, tugas, hari_ini, warna, batas=BATAS_BARIS, bagian_meta=lambda i: ()):
    if not tugas:
        return ""
    baris = [_baris(i, hari_ini, *bagian_meta(i)) for i in tugas[:batas]]
    lain = f"+{len(tugas) - batas} lainnya" if len(tugas) > batas else ""
    return label_daftar(f"{judul} ({len(tugas)})", warna) + daftar_tugas(baris, lain)


def _kerangka(subjek, pratajuk, penerima, slug, isi, alasan):
    url = _base_url()
    return bungkus(
        isi + tombol("Buka aplikasi", f"{url}/{slug}/" if url and slug else url),
        bahasa="id",
        judul=subjek,
        pratajuk=pratajuk,
        alasan=alasan,
        url_preferensi=url_preferensi(slug),
        email_penerima=getattr(penerima, "email", ""),
    )


def _salam(penerima):
    nama = nama_penerima(penerima)
    return f"Halo {nama}," if nama else "Halo,"


# ---------------------------------------------------------------- 1. tenggat 7 hari


def subjek_tenggat(penerima) -> str:
    nama = nama_penerima(penerima)
    return "Space – Task Harus Selesai 7 Hari Kedepan" + (f" – {nama}" if nama else "")


def susun_tenggat(penerima, kelompok: Kelompok, hari_ini, slug=""):
    """(subjek, teks, html). `kelompok` = tugas penerima dalam jendela 7 hari + terlambat."""
    subjek = subjek_tenggat(penerima)
    n = len(kelompok.lewat) + len(kelompok.hari) + len(kelompok.depan)
    pratajuk = f"{n} tugas harus selesai dalam {HARI_DEPAN} hari ke depan"
    if kelompok.lewat:
        pratajuk += f", {len(kelompok.lewat)} sudah terlambat"
    tgl = tanggal(hari_ini, "id")
    isi = (
        judul_html(f"Tugas harus selesai {HARI_DEPAN} hari ke depan")
        + sapaan_html(_salam(penerima), tgl)
        + ubin_angka(
            [
                ("Terlambat", len(kelompok.lewat), MERAH, ""),
                ("Hari ini", len(kelompok.hari), JINGGA, ""),
                (f"1–{HARI_DEPAN} hari lagi", len(kelompok.depan), GELAP, ""),
            ]
        )
        + _daftar("Terlambat", kelompok.lewat, hari_ini, MERAH)
        + _daftar("Hari ini", kelompok.hari, hari_ini, JINGGA)
        + _daftar("Akan jatuh tempo", kelompok.depan, hari_ini, GELAP)
    )
    teks = [_salam(penerima), "", f"Tugas harus selesai {HARI_DEPAN} hari ke depan, {tgl}.", ""]
    for judul, daftar in (
        ("TERLAMBAT", kelompok.lewat),
        ("HARI INI", kelompok.hari),
        ("AKAN JATUH TEMPO", kelompok.depan),
    ):
        if daftar:
            teks.append(f"{judul} ({len(daftar)})")
            teks += [
                f"  {_kode(i)}  {i.name}  ({tanggal(i.target_date, 'id', pendek=True)}, {_ket(i, hari_ini, 'id')})"
                for i in daftar[:BATAS_BARIS]
            ]
            teks.append("")
    html = _kerangka(subjek, pratajuk, penerima, slug, isi, "Anda menerima email ini karena rekap harian Anda menyala.")
    return subjek, "\n".join(teks), html


def _kirim_tenggat(tanggal_iso=None):
    hari_ini = date.fromisoformat(tanggal_iso) if tanggal_iso else hari_ini_kantor()
    koneksi, efrom = _koneksi()
    terkirim = kosong = gagal = 0
    from plane.db.models import Workspace  # noqa: PLC0415

    for ws in Workspace.objects.all():
        penerima = penerima_dan_saklar(ws.id, "daily_digest")
        if not penerima:
            continue
        data = TugasWorkspace(ws.id, hari_ini, HARI_DEPAN)
        for orang, _ in penerima:
            try:
                sendiri = [i for i in data.tugas if orang.id in data.assignee[i.id]]
                k = kelompokkan(sendiri, hari_ini, HARI_DEPAN)
                if not k:
                    kosong += 1
                    continue
                subjek, teks, html = susun_tenggat(orang, k, hari_ini, ws.slug)
                buat_pesan(ke=orang.email, subjek=subjek, html=html, teks=teks, koneksi=koneksi, dari=efrom).send(
                    fail_silently=False
                )
                terkirim += 1
            except Exception as e:  # noqa: BLE001
                gagal += 1
                log_exception(e)
    logger.info("Tenggat 7 hari %s: %s terkirim, %s kosong, %s gagal", hari_ini, terkirim, kosong, gagal)
    return {"terkirim": terkirim, "kosong": kosong, "gagal": gagal}


@shared_task
def kirim_tenggat_7_hari(tanggal: str | None = None):
    """Slot `tenggat-7-hari` di plane/bgtasks/jadwal_kantor.py (jam ringkasan pagi)."""
    return _kirim_tenggat(tanggal)


# ---------------------------------------------------------------- 2. terbuat hari ini


def subjek_terbuat(penerima) -> str:
    nama = nama_penerima(penerima)
    return "Space – Task Terbuat Hari Ini" + (f" – {nama}" if nama else "")


def susun_terbuat(penerima, per_project, nama, hari_ini, slug=""):
    """(subjek, teks, html). `per_project` = [(nama_project, [issue])]; `nama` = {issue_id: [nama PIC]}."""
    subjek = subjek_terbuat(penerima)
    total = sum(len(t) for _, t in per_project)
    pratajuk = f"{total} tugas baru dibuat hari ini di {len(per_project)} project"
    tgl = tanggal(hari_ini, "id")

    def meta(i):
        pembuat = nama_penerima(i.created_by) if i.created_by_id else ""
        pic = ", ".join(nama.get(i.id, [])) or "belum ada penanggung jawab"
        return (f"dibuat {pembuat}" if pembuat else "", f"untuk {pic}")

    bagian = ""
    teks = [_salam(penerima), "", f"Tugas yang dibuat hari ini, {tgl}.", ""]
    for nama_project, tugas in per_project:
        baris = [_baris(i, hari_ini, *meta(i)) for i in tugas[:BATAS_BARIS]]
        lain = f"+{len(tugas) - BATAS_BARIS} lainnya" if len(tugas) > BATAS_BARIS else ""
        bagian += label_daftar(f"{nama_project} ({len(tugas)})", WARNA["teks"], huruf_besar=False) + daftar_tugas(
            baris, lain
        )
        teks.append(f"{nama_project} ({len(tugas)})")
        teks += [f"  {_kode(i)}  {i.name}  [{', '.join(nama.get(i.id, [])) or '-'}]" for i in tugas[:BATAS_BARIS]]
        teks.append("")
    isi = (
        judul_html("Tugas terbuat hari ini")
        + sapaan_html(_salam(penerima), tgl)
        + ubin_angka([("Tugas baru", total, HIJAU, ""), ("Project", len(per_project), GELAP, "")])
        + judul_bagian("Per project")
        + bagian
    )
    html = _kerangka(
        subjek, pratajuk, penerima, slug, isi, "Anda menerima email ini karena Anda mengawasi project ini."
    )
    return subjek, "\n".join(teks), html


def _kirim_terbuat(tanggal_iso=None):
    from plane.db.models import Workspace  # noqa: PLC0415

    hari_ini = date.fromisoformat(tanggal_iso) if tanggal_iso else hari_ini_kantor()
    awal = datetime.combine(hari_ini, time.min, tzinfo=zona_kantor())
    akhir = awal + timedelta(days=1)
    koneksi, efrom = _koneksi()
    terkirim = kosong = gagal = 0
    for ws in Workspace.objects.all():
        penerima = penerima_dan_saklar(ws.id, "daily_digest_sore")
        if not penerima:
            continue
        tugas = list(
            Issue.issue_objects.filter(
                workspace_id=ws.id, project__deleted_at__isnull=True, created_at__gte=awal, created_at__lt=akhir
            )
            .select_related("project", "workspace", "state", "created_by")
            .order_by("project__name", "created_at")
        )
        if not tugas:
            continue
        assignee = defaultdict(set)
        nama = defaultdict(list)
        for ia in IssueAssignee.objects.filter(
            issue_id__in=[i.id for i in tugas], assignee__is_active=True
        ).select_related("assignee"):
            assignee[ia.issue_id].add(ia.assignee_id)
            nama[ia.issue_id].append(ia.assignee.display_name or ia.assignee.first_name or ia.assignee.email)
        for orang, _ in penerima:
            try:
                if not _punya_bagian_tim(tingkat_efektif(orang.id, ws.id)):
                    continue
                pids = divisi_diawasi(orang.id, ws.id)
                bawahan = {}

                def terlihat(i, orang=orang, bawahan=bawahan, ws=ws):
                    # P29: tugas privat hanya kalau salah satu assignee-nya bawahan langsung.
                    if not i.is_private:
                        return True
                    if i.project_id not in bawahan:
                        bawahan[i.project_id] = _bawahan_ids(orang.id, ws.id, i.project_id)
                    return bool(assignee[i.id] & bawahan[i.project_id])

                grup = defaultdict(list)
                for i in tugas:
                    if i.project_id in pids and terlihat(i):
                        grup[i.project.name].append(i)
                if not grup:
                    kosong += 1
                    continue
                per_project = sorted(grup.items(), key=lambda p: (-len(p[1]), p[0]))
                subjek, teks, html = susun_terbuat(orang, per_project, nama, hari_ini, ws.slug)
                buat_pesan(ke=orang.email, subjek=subjek, html=html, teks=teks, koneksi=koneksi, dari=efrom).send(
                    fail_silently=False
                )
                terkirim += 1
            except Exception as e:  # noqa: BLE001
                gagal += 1
                log_exception(e)
    logger.info("Task terbuat hari ini %s: %s terkirim, %s kosong, %s gagal", hari_ini, terkirim, kosong, gagal)
    return {"terkirim": terkirim, "kosong": kosong, "gagal": gagal}


@shared_task
def kirim_task_terbuat_hari_ini(tanggal: str | None = None):
    """Slot `task-terbuat-hari-ini` di plane/bgtasks/jadwal_kantor.py (jam ringkasan sore)."""
    return _kirim_terbuat(tanggal)
