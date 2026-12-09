# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Dua email pengingat harian tambahan (ITDEV-1): render murni, tanpa database."""

from datetime import date, timedelta
from types import SimpleNamespace

import pytest

from plane.bgtasks.daily_digest_email import Kelompok, kelompokkan
from plane.bgtasks.pengingat_tugas_task import susun_tenggat, susun_terbuat

HARI_INI = date(2026, 12, 9)


def _tugas(selisih, nomor=1, prioritas="high"):
    return SimpleNamespace(
        target_date=HARI_INI + timedelta(days=selisih),
        name=f"Tugas {nomor}",
        sequence_id=nomor,
        id=f"id-{nomor}",
        priority=prioritas,
        project_id="p",
        project=SimpleNamespace(identifier="ITDEV", name="IT Dev"),
        workspace=SimpleNamespace(slug="ws"),
        created_by_id="u",
        created_by=SimpleNamespace(display_name="Marvel", first_name="Marvel"),
    )


def _orang():
    return SimpleNamespace(display_name="Fran", first_name="Fran", email="fran@x.id")


@pytest.mark.unit
class TestTenggat7Hari:
    def test_subjek_memuat_nama(self):
        k = kelompokkan([_tugas(-2, 1), _tugas(0, 2), _tugas(5, 3), _tugas(9, 4)], HARI_INI)
        subjek, teks, html = susun_tenggat(_orang(), k, HARI_INI, "ws")
        assert subjek == "Space – Task Harus Selesai 7 Hari Kedepan – Fran"
        assert "TERLAMBAT (1)" in teks and "AKAN JATUH TEMPO (1)" in teks
        assert "ITDEV-3" in html and "ITDEV-4" not in html  # hari ke-9 di luar jendela
        assert "Prioritas Tinggi" in html

    def test_tanpa_nama_subjek_tetap_rapi(self):
        subjek, _, _ = susun_tenggat(
            SimpleNamespace(display_name="", first_name=""), Kelompok(hari=[_tugas(0)]), HARI_INI
        )
        assert subjek == "Space – Task Harus Selesai 7 Hari Kedepan"


@pytest.mark.unit
class TestTerbuatHariIni:
    def test_dikelompokkan_per_project_dengan_pembuat_dan_pic(self):
        a, b = _tugas(3, 1, "urgent"), _tugas(4, 2, "none")
        subjek, teks, html = susun_terbuat(_orang(), [("IT Dev", [a, b])], {a.id: ["Rina", "Joko"]}, HARI_INI, "ws")
        assert subjek == "Space – Task Terbuat Hari Ini – Fran"
        assert "IT Dev (2)" in teks and "Rina, Joko" in teks
        assert "dibuat Marvel" in html and "belum ada penanggung jawab" in html
        assert "Prioritas Mendesak" in html and "Prioritas None" not in html
