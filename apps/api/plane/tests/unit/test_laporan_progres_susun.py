# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: laporan progres per orang
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Penyusunan laporan progres dan berkas xlsx-nya. Tanpa database.

Yang dijaga: setiap tugas sumber muncul tepat sekali apa pun yang dijawab Claude,
angka yang bisa dihitung (tanggal, periode, status) dihitung dari sumber, dan xlsx
terbuka dengan tiga lembar berjudul benar.
"""

# Python imports
import json
import random
from collections import Counter
from datetime import date, datetime
from io import BytesIO

# Third party imports
import pytest
from openpyxl import load_workbook

# Module imports
from plane.utils.laporan_progres_susun import (
    BarisAI,
    GrupAI,
    ItemSumber,
    KeluaranTidakSah,
    baca_keluaran,
    susun_laporan,
    susun_timeline,
)
from plane.utils.laporan_progres_xlsx import susun_xlsx

pytestmark = pytest.mark.unit


def _item(ref, hari, selesai=True, nama=None):
    return ItemSumber(
        id=f"id-{ref}",
        project_id="p1",
        ref=ref,
        name=nama or f"Tugas {ref}",
        tanggal=date(2026, 11, hari),
        selesai=selesai,
    )


def _refs_dalam(laporan):
    return [item["ref"] for g in laporan["groups"] for b in g["rows"] for item in b["items"]]


def test_tiap_tugas_muncul_tepat_sekali_walau_claude_mengarang_mengulang_dan_melewatkan():
    items = [_item("PP-1", 2), _item("PP-2", 3), _item("PP-3", 4), _item("PP-4", 5)]
    keluaran = (
        GrupAI("Paradise Plane", "Task tracker.", (BarisAI("Login", "Halaman login.", ("PP-1", "PP-99")),)),
        GrupAI("Support", "Tiket kecil.", (BarisAI("Printer", "Printer lantai 2.", ("PP-1", "PP-2")),)),
    )

    laporan = susun_laporan(items, keluaran, "id")

    assert sorted(_refs_dalam(laporan)) == ["PP-1", "PP-2", "PP-3", "PP-4"]
    assert laporan["item_count"] == 4
    pertama, support, lainnya = laporan["groups"]
    assert [i["ref"] for i in pertama["rows"][0]["items"]] == ["PP-1"]
    assert [i["ref"] for i in support["rows"][0]["items"]] == ["PP-2"]
    assert lainnya["name"] == "Lainnya"
    assert [(b["title"], b["detail"]) for b in lainnya["rows"]] == [("Tugas PP-3", ""), ("Tugas PP-4", "")]


def test_jaminan_cakupan_untuk_jawaban_claude_acak():
    acak = random.Random(20261203)
    for _ in range(300):
        items = [_item(f"PP-{n}", acak.randint(1, 28), acak.random() < 0.5) for n in range(acak.randint(0, 25))]
        semesta = [i.ref for i in items] + [f"X-{n}" for n in range(5)]
        keluaran = tuple(
            GrupAI(
                f"G{g}",
                "",
                tuple(
                    BarisAI(f"B{b}", "", tuple(acak.sample(semesta, acak.randint(0, min(4, len(semesta))))))
                    for b in range(acak.randint(0, 4))
                ),
            )
            for g in range(acak.randint(0, 4))
        )
        laporan = susun_laporan(items, keluaran, acak.choice(["id", "en"]))

        hitung = Counter(_refs_dalam(laporan))
        assert set(hitung) == {i.ref for i in items}, "tugas hilang atau rujukan karangan lolos"
        assert all(n == 1 for n in hitung.values()), "tugas terhitung dua kali"
        assert sum(g["item_count"] for g in laporan["groups"]) == len(items)
        assert all(g["rows"] for g in laporan["groups"]), "kelompok kosong ikut tampil"


def test_tanggal_periode_status_dan_urutan_dihitung_dari_sumber():
    items = [_item("A-1", 10, True), _item("A-2", 3, False), _item("A-3", 7, True), _item("B-1", 4, True)]
    keluaran = (
        GrupAI(
            "Aplikasi A",
            "Satu aplikasi.",
            (BarisAI("Gabungan", "Dua tugas.", ("A-1", "A-2")), BarisAI("Tunggal", "Satu tugas.", ("A-3",))),
        ),
        GrupAI("Aplikasi B", "Lainnya lagi.", (BarisAI("B", "B.", ("B-1",)),)),
    )

    a, b = susun_laporan(items, keluaran, "id")["groups"]

    assert [(r["title"], r["date"]) for r in a["rows"]] == [("Tunggal", "2026-11-07"), ("Gabungan", "2026-11-10")]
    assert (a["period_start"], a["period_end"]) == ("2026-11-07", "2026-11-10")
    assert a["status"] == "in_progress"
    assert a["item_count"] == 3
    assert b["status"] == "done"
    assert a["rows"][1]["items"][0] == {"id": "id-A-1", "project_id": "p1", "ref": "A-1", "name": "Tugas A-1"}


def test_sisa_masuk_ke_kelompok_lainnya_yang_sudah_ada_dan_berbahasa_inggris():
    items = [_item("PP-1", 2), _item("PP-2", 3)]
    sudah_ada = (GrupAI("other", "Misc.", (BarisAI("Misc", "Misc.", ("PP-1",)),)),)

    laporan = susun_laporan(items, sudah_ada, "en")

    assert [g["name"] for g in laporan["groups"]] == ["other"]
    assert _refs_dalam(laporan) == ["PP-1", "PP-2"]
    assert susun_laporan(items, (), "en")["groups"][0]["name"] == "Other"


def test_tanpa_tugas_tanpa_kelompok():
    assert susun_laporan([], (), "id") == {"groups": [], "item_count": 0}


def test_baca_keluaran_mengubah_json_jadi_data_bertipe():
    teks = json.dumps(
        {
            "groups": [
                {
                    "name": " Support ",
                    "description": "Tiket.",
                    "rows": [{"title": "T", "detail": "D", "refs": ["PP-1"]}],
                }
            ]
        }
    )
    assert baca_keluaran(teks) == (GrupAI("Support", "Tiket.", (BarisAI("T", "D", ("PP-1",)),)),)


@pytest.mark.parametrize(
    "teks",
    [
        "bukan json",
        "[]",
        json.dumps({"groups": {}}),
        json.dumps({"groups": [{"name": "G", "description": "", "rows": [{"title": "T", "detail": "D"}]}]}),
        json.dumps(
            {"groups": [{"name": "G", "description": "", "rows": [{"title": "T", "detail": "D", "refs": [1]}]}]}
        ),
        json.dumps({"groups": [{"name": 3, "description": "", "rows": []}]}),
    ],
)
def test_baca_keluaran_menolak_bentuk_yang_salah(teks):
    with pytest.raises(KeluaranTidakSah):
        baca_keluaran(teks)


def _laporan_contoh(bahasa="id"):
    items = [
        _item("CIPL-1", 5, True, "Rekonsiliasi PO"),
        _item("CIPL-2", 5, True),
        _item("PP-7", 6, False, '=HYPERLINK("http://x")'),
    ]
    keluaran = (
        GrupAI(
            "CIPL Generator",
            "Menyusun workbook CIPL.",
            (BarisAI("Rekonsiliasi PO & packing list vendor", "Dicocokkan dengan MTO.", ("CIPL-1", "CIPL-2")),),
        ),
        GrupAI("Paradise Plane", "Task tracker.", (BarisAI("=SUM(A1:A9)", "@cmd", ("PP-7",)),)),
    )
    return susun_laporan(items, keluaran, bahasa)


def test_timeline_satu_baris_per_tanggal():
    laporan = _laporan_contoh()
    laporan["groups"][1]["rows"].append(
        {
            "date": "2026-11-05",
            "title": "Login.",
            "detail": "",
            "items": [{"id": "x", "project_id": "p", "ref": "PP-8", "name": "x"}],
        }
    )

    hari = susun_timeline(laporan["groups"], "id")

    assert [(h.tanggal, h.hari, h.project, h.aktivitas, h.jumlah) for h in hari] == [
        (
            date(2026, 11, 5),
            "Kamis",
            "CIPL Generator, Paradise Plane",
            "Rekonsiliasi PO & packing list vendor. Login.",
            2,
        ),
        (date(2026, 11, 6), "Jumat", "Paradise Plane", "=SUM(A1:A9).", 1),
    ]
    assert susun_timeline(laporan["groups"], "en")[0].hari == "Thursday"


def _buka(isi):
    return load_workbook(BytesIO(isi))


def _baris(lembar):
    return [tuple(sel.value for sel in baris) for baris in lembar.iter_rows()]


def test_xlsx_punya_tiga_lembar_dengan_judul_dan_baris_seperti_contoh():
    buku = _buka(susun_xlsx(_laporan_contoh()["groups"], "id"))

    assert buku.sheetnames == ["Ringkasan", "Work Items", "Timeline"]
    ringkasan, items, timeline = (buku[n] for n in buku.sheetnames)

    assert _baris(ringkasan) == [
        ("No", "Project / Aplikasi", "Deskripsi", "Periode", "Status", "Item"),
        (1, "CIPL Generator", "Menyusun workbook CIPL.", "5 Nov", "Selesai", 2),
        (2, "Paradise Plane", "Task tracker.", "6 Nov", "Berjalan", 1),
        (None, "Total work item", None, None, None, 3),
    ]

    assert _baris(items)[0] == ("No", "Tanggal", "Work Item", "Detail Pekerjaan", "Referensi")
    assert _baris(items)[1][1] == "CIPL Generator"
    assert "B2:E2" in {str(r) for r in items.merged_cells.ranges}
    assert _baris(items)[2] == (
        1,
        datetime(2026, 11, 5),
        "Rekonsiliasi PO & packing list vendor",
        "Dicocokkan dengan MTO.",
        "CIPL-1, CIPL-2",
    )
    assert items["B3"].number_format == "dd/mm"
    assert _baris(items)[3][1] == "Paradise Plane"

    assert _baris(timeline)[0] == ("Tanggal", "Hari", "Project", "Aktivitas", "Item")
    assert _baris(timeline)[1] == (
        datetime(2026, 11, 5),
        "Kamis",
        "CIPL Generator",
        "Rekonsiliasi PO & packing list vendor.",
        1,
    )
    assert timeline["A2"].number_format == "dd/mm/yy"


def test_xlsx_tidak_pernah_menulis_rumus_dari_teks():
    buku = _buka(susun_xlsx(_laporan_contoh()["groups"], "id"))
    items = buku["Work Items"]

    sel = items["C5"]
    assert sel.value == "=SUM(A1:A9)"
    assert sel.data_type == "s"
    assert sel.quotePrefix
    assert items["D5"].data_type == "s"


def test_xlsx_berbahasa_inggris():
    buku = _buka(susun_xlsx(_laporan_contoh("en")["groups"], "en"))

    assert buku.sheetnames == ["Summary", "Work Items", "Timeline"]
    assert _baris(buku["Summary"])[0] == ("No", "Project / Application", "Description", "Period", "Status", "Items")
    assert _baris(buku["Summary"])[1][4] == "Done"
    assert _baris(buku["Work Items"])[0] == ("No", "Date", "Work Item", "Work Detail", "References")
    assert _baris(buku["Timeline"])[0] == ("Date", "Day", "Project", "Activity", "Items")


def test_xlsx_laporan_kosong_tetap_terbuka():
    buku = _buka(susun_xlsx([], "id"))
    assert _baris(buku["Ringkasan"])[-1] == (None, "Total work item", None, None, None, 0)
    assert buku["Work Items"].max_row == 1
