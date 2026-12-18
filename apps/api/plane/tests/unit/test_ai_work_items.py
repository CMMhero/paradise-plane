# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: AI membuat banyak work item sekaligus
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Normalisasi usulan AI untuk work item. Tanpa database, tanpa Claude.

Yang dijaga: id yang tidak ada di pilihan project dibuang, tanggal tidak pernah
terbalik atau liar, deskripsi tidak pernah membawa HTML mentah, dan jumlah item dibatasi.
"""

# Python imports
import json
from datetime import date

# Third party imports
import pytest

# Module imports
from plane.utils.ai_work_items import (
    BATAS_ITEM,
    Induk,
    KeluaranTidakSah,
    OpsiProject,
    Pilihan,
    baca_dan_normalisasi,
    deskripsi_ke_html,
    permintaan_isi,
    saring_formulir,
    susun_pesan_user,
)

HARI_INI = date(2026, 12, 7)
OPSI = OpsiProject(
    states=(Pilihan("s1", "Todo"), Pilihan("s2", "Doing")),
    labels=(Pilihan("l1", "Bug"), Pilihan("l2", "Gudang")),
    modules=(Pilihan("m1", "Rilis 3"),),
    members=(Pilihan("u1", "Rina"),),
    parents=(Induk("p1", "GUD-7", "Audit stok"),),
    estimate_points=(Pilihan("e1", "3"),),
)


def _item(**ubah):
    dasar = {
        "title": "Hitung stok",
        "description": "",
        "priority": "none",
        "state_id": None,
        "label_ids": [],
        "assignee_ids": [],
        "module_ids": [],
        "parent_id": None,
        "estimate_point_id": None,
        "start_date": None,
        "target_date": None,
    }
    return {**dasar, **ubah}


def _baca(*items):
    return baca_dan_normalisasi(json.dumps({"items": list(items)}), OPSI, HARI_INI)


@pytest.mark.unit
class TestIdDariPilihan:
    def test_id_yang_ada_dipertahankan(self):
        (item,), _ = _baca(
            _item(
                state_id="s2",
                label_ids=["l1", "l2"],
                assignee_ids=["u1"],
                module_ids=["m1"],
                parent_id="p1",
                estimate_point_id="e1",
            )
        )
        assert item["state_id"] == "s2"
        assert item["label_ids"] == ["l1", "l2"]
        assert item["assignee_ids"] == ["u1"]
        assert item["module_ids"] == ["m1"]
        assert item["parent_id"] == "p1"
        assert item["estimate_point"] == "e1"

    def test_id_karangan_dibuang(self):
        (item,), _ = _baca(
            _item(
                state_id="nyasar",
                label_ids=["l1", "nyasar", "l1"],
                assignee_ids=["bos-besar"],
                module_ids=["x"],
                parent_id="y",
                estimate_point_id="z",
            )
        )
        assert item["state_id"] is None
        assert item["label_ids"] == ["l1"]
        assert item["assignee_ids"] == []
        assert item["module_ids"] == []
        assert item["parent_id"] is None
        assert item["estimate_point"] is None

    def test_penerima_di_luar_daftar_boleh_ditugaskan_dibuang(self):
        # Daftar `members` adalah isi bisa-ditugaskan; yang bukan di sana tidak lolos.
        (item,), _ = _baca(_item(assignee_ids=["u1", "u2"]))
        assert item["assignee_ids"] == ["u1"]

    def test_prioritas_tak_dikenal_jadi_none(self):
        (item,), _ = _baca(_item(priority="kritis"))
        assert item["priority"] == "none"


@pytest.mark.unit
class TestTanggal:
    def test_tanggal_sah_dipertahankan(self):
        (item,), _ = _baca(_item(start_date="2026-12-08", target_date="2026-12-11"))
        assert (item["start_date"], item["target_date"]) == ("2026-12-08", "2026-12-11")

    def test_mulai_setelah_tenggat_ditukar(self):
        (item,), _ = _baca(_item(start_date="2026-12-20", target_date="2026-12-10"))
        assert (item["start_date"], item["target_date"]) == ("2026-12-10", "2026-12-20")

    def test_tanggal_rusak_atau_liar_dibuang(self):
        (item,), _ = _baca(_item(start_date="besok", target_date="2999-01-01"))
        assert item["start_date"] is None
        assert item["target_date"] is None


@pytest.mark.unit
class TestDeskripsi:
    def test_html_mentah_di_escape(self):
        assert deskripsi_ke_html("<script>alert(1)</script>") == "<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>"

    def test_paragraf_dan_baris_baru(self):
        assert deskripsi_ke_html("a\nb\n\nc") == "<p>a<br />b</p><p>c</p>"

    def test_kosong_jadi_paragraf_kosong(self):
        assert deskripsi_ke_html("  ") == "<p></p>"


@pytest.mark.unit
class TestBentukDanBatas:
    def test_item_tanpa_judul_dibuang(self):
        items, _ = _baca(_item(title="  "), _item(title="Ada"))
        assert [i["name"] for i in items] == ["Ada"]

    def test_dipotong_di_batas_item(self):
        items, terpotong = _baca(*[_item(title=f"T{i}") for i in range(BATAS_ITEM + 3)])
        assert len(items) == BATAS_ITEM
        assert terpotong is True

    def test_bukan_json_ditolak(self):
        with pytest.raises(KeluaranTidakSah):
            baca_dan_normalisasi("bukan json", OPSI, HARI_INI)

    def test_items_bukan_daftar_ditolak(self):
        with pytest.raises(KeluaranTidakSah):
            baca_dan_normalisasi(json.dumps({"items": "x"}), OPSI, HARI_INI)


@pytest.mark.unit
class TestPesanUser:
    def test_memuat_tanggal_acuan_pilihan_dan_permintaan(self):
        pesan = susun_pesan_user("buat tiga tugas", OPSI, HARI_INI)
        assert "Today: 2026-12-07" in pesan
        assert '"id":"u1"' in pesan
        assert "GUD-7" in pesan
        assert pesan.endswith("buat tiga tugas")

    def test_formulir_disaring_ke_kunci_dikenal(self):
        saring = saring_formulir({"name": "Judul", "description_html": "<p>isi <b>penting</b></p>", "rahasia": "x"})
        assert saring == {"name": "Judul", "description": "isi penting"}
        assert saring_formulir("bukan dict") == {}


@pytest.mark.unit
class TestPermintaanIsi:
    def test_judul_saja(self):
        assert permintaan_isi(saring_formulir({"name": "Hitung stok gudang"})) == "Title: Hitung stok gudang"

    def test_judul_dan_deskripsi_tanpa_html(self):
        saat_ini = saring_formulir({"name": "Hitung stok", "description_html": "<p>rak <b>A</b> dan B</p>"})
        pesan = susun_pesan_user(permintaan_isi(saat_ini), OPSI, HARI_INI, saat_ini)
        assert pesan.endswith("Request:\nTitle: Hitung stok\nDescription: rak A dan B")
        assert "<b>" not in pesan
