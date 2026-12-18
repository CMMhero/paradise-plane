# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: emoji otomatis divisi/departemen
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""`pilih_emoji` murni dan deterministik: nama dulu, kode sebagai cadangan, 🏢 kalau tak cocok."""

import pytest

from plane.utils.emoji_organisasi import EMOJI_BAWAAN, REGISTRI, logo_props_emoji, pilih_emoji


@pytest.mark.unit
class TestPilihEmoji:
    @pytest.mark.parametrize(
        "nama,kode,harapan",
        [
            ("Keuangan", "FIN", "💰"),
            ("Human Resources", "HR", "👥"),
            ("HRGA", "", "👥"),
            ("Quality Control", "QC", "✅"),
            ("Gudang Pusat", "GDG", "📦"),
            ("Pembelian", "PBL", "🛒"),
            ("Sales Retail", "SLS", "💼"),
            ("Teknologi Informasi", "TI", "💻"),
            ("Pajak", "TAX", "🧾"),
            ("Pipa dan Fitting", "PP", "🔩"),
            ("Logistik & Ekspedisi", "LOG", "🚚"),
        ],
    )
    def test_nama_umum_dapat_emoji_yang_pantas(self, nama, kode, harapan):
        assert pilih_emoji(nama, kode) == harapan

    def test_kode_jadi_cadangan_kalau_nama_tak_dikenal(self):
        assert pilih_emoji("Unit Khusus", "QC") == "✅"
        assert pilih_emoji("Unit Khusus", "HRGA") == "👥"

    def test_nama_menang_atas_kode(self):
        assert pilih_emoji("Keuangan", "HR") == "💰"

    def test_kata_utuh_bukan_substring(self):
        assert pilih_emoji("Citra Prima", "XYZ") == EMOJI_BAWAAN

    def test_huruf_besar_kecil_dan_tanda_baca_diabaikan(self):
        assert pilih_emoji("  q.c  inspection ") == "✅"
        assert pilih_emoji("R&D") == "🔬"

    def test_tak_dikenal_atau_kosong_jatuh_ke_bawaan(self):
        assert pilih_emoji("Zzz Qqq", "ZQ") == EMOJI_BAWAAN
        assert pilih_emoji("", "") == EMOJI_BAWAAN

    def test_semua_emoji_satu_titik_kode(self):
        assert all(len(emoji) == 1 for _, emoji in REGISTRI)

    def test_logo_props_memakai_titik_kode_desimal(self):
        assert logo_props_emoji("Keuangan", "FIN") == {"in_use": "emoji", "emoji": {"value": str(ord("💰"))}}
