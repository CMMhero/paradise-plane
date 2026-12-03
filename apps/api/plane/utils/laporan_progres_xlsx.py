# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: laporan progres per orang
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Laporan progres -> .xlsx dengan tata letak lembar contoh dari user. Murni: openpyxl saja.

Tiga lembar: Ringkasan (satu baris per kelompok), Work Items (baris dikelompokkan, dengan
baris judul kelompok), dan Timeline (satu baris per tanggal). Semua angka ditulis
sebagai nilai, bukan rumus seperti di contoh: berkas ini dibaca orang, bukan diisi.
"""

# Python imports
import re
from datetime import date
from io import BytesIO

# Third party imports
from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side

# Module imports
from plane.utils.laporan_progres_susun import STATUS_SELESAI, susun_timeline

# Karakter yang tidak sah di XML. openpyxl menolak sebagian, sisanya merusak berkas.
_KARAKTER_TERLARANG = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\ud800-\udfff￾￿]")
_AWAL_RUMUS = ("=", "+", "-", "@")
_BATAS_SEL = 32767

_TIPIS = Side(style="thin", color="FFBFC9D6")
_GARIS = Border(left=_TIPIS, right=_TIPIS, top=_TIPIS, bottom=_TIPIS)
_HURUF = Font(name="Calibri", size=10, color="FF1A1A1A")
_HURUF_TEBAL = Font(name="Calibri", size=10, color="FF1A1A1A", bold=True)
_HURUF_JUDUL = Font(name="Calibri", size=10, color="FFFFFFFF", bold=True)
_HURUF_GRUP = Font(name="Calibri", size=10.5, color="FFFFFFFF", bold=True)
_ISI_JUDUL = PatternFill("solid", fgColor="FF2E5C9A")
_ISI_GRUP = PatternFill("solid", fgColor="FF16324F")
_ISI_TOTAL = PatternFill("solid", fgColor="FFDCE6F2")
_ISI_BELANG = (PatternFill("solid", fgColor="FFFFFFFF"), PatternFill("solid", fgColor="FFF5F8FC"))

_TEKS = {
    "id": {
        "ringkasan": "Ringkasan",
        "ringkasan_kolom": ("No", "Project / Aplikasi", "Deskripsi", "Periode", "Status", "Item"),
        "total": "Total work item",
        "item_kolom": ("No", "Tanggal", "Work Item", "Detail Pekerjaan", "Referensi"),
        "timeline_kolom": ("Tanggal", "Hari", "Project", "Aktivitas", "Item"),
        "status": {STATUS_SELESAI: "Selesai", "in_progress": "Berjalan"},
        "bulan": ("Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"),
    },
    "en": {
        "ringkasan": "Summary",
        "ringkasan_kolom": ("No", "Project / Application", "Description", "Period", "Status", "Items"),
        "total": "Total work items",
        "item_kolom": ("No", "Date", "Work Item", "Work Detail", "References"),
        "timeline_kolom": ("Date", "Day", "Project", "Activity", "Items"),
        "status": {STATUS_SELESAI: "Done", "in_progress": "In progress"},
        "bulan": ("Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"),
    },
}
_LEMBAR_ITEM = "Work Items"
_LEMBAR_TIMELINE = "Timeline"


def _bersih(teks):
    return _KARAKTER_TERLARANG.sub("", teks)[:_BATAS_SEL]


def _tulis(
    lembar,
    baris,
    kolom,
    nilai,
    huruf=_HURUF,
    isi=None,
    rata="left",
    vertikal="center",
    bungkus=False,
    format_angka=None,
    garis=True,
):
    sel = lembar.cell(row=baris, column=kolom)
    if isinstance(nilai, str):
        teks = _bersih(nilai)
        sel.value = teks
        # Teks dari Claude atau judul tugas tidak boleh dibaca Excel sebagai rumus.
        sel.data_type = "s"
        if teks.startswith(_AWAL_RUMUS):
            sel.quotePrefix = True
    else:
        sel.value = nilai
    if format_angka:
        sel.number_format = format_angka
    sel.font = huruf
    if isi is not None:
        sel.fill = isi
    sel.alignment = Alignment(horizontal=rata, vertical=vertikal, wrap_text=bungkus or None)
    if garis:
        sel.border = _GARIS
    return sel


def _judul(lembar, kolom, lebar):
    for nomor, (nama, lebar_kolom) in enumerate(zip(kolom, lebar), start=1):
        _tulis(lembar, 1, nomor, nama, huruf=_HURUF_JUDUL, isi=_ISI_JUDUL)
        lembar.column_dimensions[lembar.cell(row=1, column=nomor).column_letter].width = lebar_kolom
    lembar.row_dimensions[1].height = 24
    lembar.freeze_panes = "A2"


def _periode(awal: date, akhir: date, bulan) -> str:
    """'14 Okt - 24 Nov', '5 - 13 Nov', atau '23 Nov', seperti kolom Periode di contoh."""
    if awal == akhir:
        return f"{awal.day} {bulan[awal.month - 1]}"
    if (awal.year, awal.month) == (akhir.year, akhir.month):
        return f"{awal.day} - {akhir.day} {bulan[akhir.month - 1]}"
    return f"{awal.day} {bulan[awal.month - 1]} - {akhir.day} {bulan[akhir.month - 1]}"


def _ringkasan(lembar, groups, teks):
    _judul(lembar, teks["ringkasan_kolom"], (5, 30, 74, 19, 13, 9))
    for nomor, grup in enumerate(groups, start=1):
        r = nomor + 1
        isi = _ISI_BELANG[(nomor - 1) % 2]
        periode = _periode(
            date.fromisoformat(grup["period_start"]), date.fromisoformat(grup["period_end"]), teks["bulan"]
        )
        _tulis(lembar, r, 1, nomor, isi=isi, rata="center")
        _tulis(lembar, r, 2, grup["name"], huruf=_HURUF_TEBAL, isi=isi)
        _tulis(lembar, r, 3, grup["description"], isi=isi, bungkus=True)
        _tulis(lembar, r, 4, periode, isi=isi)
        _tulis(lembar, r, 5, teks["status"][grup["status"]], isi=isi)
        _tulis(lembar, r, 6, grup["item_count"], isi=isi, rata="center")
        lembar.row_dimensions[r].height = 34
    r = len(groups) + 2
    for kolom in range(1, 7):
        _tulis(lembar, r, kolom, None, huruf=_HURUF_TEBAL, isi=_ISI_TOTAL)
    _tulis(lembar, r, 2, teks["total"], huruf=_HURUF_TEBAL, isi=_ISI_TOTAL)
    _tulis(lembar, r, 6, sum(g["item_count"] for g in groups), huruf=_HURUF_TEBAL, isi=_ISI_TOTAL, rata="center")


def _work_items(lembar, groups, teks):
    _judul(lembar, teks["item_kolom"], (5, 10, 44, 102, 18))
    r, nomor = 2, 0
    for grup in groups:
        _tulis(lembar, r, 2, grup["name"], huruf=_HURUF_GRUP, isi=_ISI_GRUP, garis=False)
        for kolom in range(3, 6):
            _tulis(lembar, r, kolom, None, huruf=_HURUF_GRUP, isi=_ISI_GRUP, garis=False)
        lembar.merge_cells(start_row=r, start_column=2, end_row=r, end_column=5)
        lembar.row_dimensions[r].height = 22
        r += 1
        for baris in grup["rows"]:
            nomor += 1
            isi = _ISI_BELANG[(nomor - 1) % 2]
            refs = ", ".join(item["ref"] for item in baris["items"])
            _tulis(lembar, r, 1, nomor, isi=isi, rata="center", vertikal="top")
            _tulis(
                lembar,
                r,
                2,
                date.fromisoformat(baris["date"]),
                isi=isi,
                rata="center",
                vertikal="top",
                format_angka="dd/mm",
            )
            _tulis(lembar, r, 3, baris["title"], huruf=_HURUF_TEBAL, isi=isi, vertikal="top", bungkus=True)
            _tulis(lembar, r, 4, baris["detail"], isi=isi, vertikal="top", bungkus=True)
            _tulis(lembar, r, 5, refs, isi=isi, vertikal="top", bungkus=True)
            r += 1


def _timeline(lembar, groups, bahasa, teks):
    _judul(lembar, teks["timeline_kolom"], (11, 10, 26, 96, 7))
    for r, hari in enumerate(susun_timeline(groups, bahasa), start=2):
        _tulis(lembar, r, 1, hari.tanggal, rata="center", vertikal="top", format_angka="dd/mm/yy")
        _tulis(lembar, r, 2, hari.hari, rata="center", vertikal="top")
        _tulis(lembar, r, 3, hari.project, vertikal="top", bungkus=True)
        _tulis(lembar, r, 4, hari.aktivitas, vertikal="top", bungkus=True)
        _tulis(lembar, r, 5, hari.jumlah, rata="center", vertikal="top")


def susun_xlsx(groups: list[dict], bahasa: str) -> bytes:
    """`groups` persis seperti di respons API (`TProgressReport.groups`)."""
    teks = _TEKS[bahasa]
    buku = Workbook()
    ringkasan = buku.active
    ringkasan.title = teks["ringkasan"]
    _ringkasan(ringkasan, groups, teks)
    _work_items(buku.create_sheet(_LEMBAR_ITEM), groups, teks)
    _timeline(buku.create_sheet(_LEMBAR_TIMELINE), groups, bahasa, teks)
    keluaran = BytesIO()
    buku.save(keluaran)
    return keluaran.getvalue()
