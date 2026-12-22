# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: API internal Paradise Plaza (Wrapped)
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""`GET users/<sub>/work-year/?year=` (paradise/PLAZA.md, "Work year"): angka kerja setahun untuk Wrapped."""

from datetime import date, datetime, timezone as dt_timezone
from uuid import uuid4

import pytest
from django.db import connection
from django.test.utils import CaptureQueriesContext

from plane.db.models import (
    Issue,
    IssueAssignee,
    IssueComment,
    IssueWorkLog,
    PersetujuanPenugasan,
    STATUS_PERSETUJUAN_DISETUJUI,
    STATUS_PERSETUJUAN_DITOLAK,
    STATUS_PERSETUJUAN_MENUNGGU,
    State,
)
from plane.plaza.wrapped import batas_tahun, deret_terpanjang
from plane.tests.contract.app.test_plaza_internal_app import (  # noqa: F401 (fixture pytest)
    BASE,
    _assign,
    _issue,
    _kirim,
    _setel,
    _user,
    org,
    plaza,
)

BATAS_KUERI = 40


def _utc(*bagian):
    return datetime(*bagian, tzinfo=dt_timezone.utc)


def _atur(issue, **kolom):
    """Tulis kolom langsung (lewati save() yang menimpa created_at/completed_at)."""
    Issue.objects.filter(pk=issue.pk).update(**kolom)


def _selesai(issue, org, saat, **kolom):
    _atur(issue, state_id=org.done.id, completed_at=saat, **kolom)


def _tahun(org, user, tahun=2026, **kw):
    return _kirim("GET", f"{BASE}/users/{user.id}/work-year/?year={tahun}", **kw)


class TestFungsiMurni:
    def test_batas_tahun_jakarta(self):
        awal, akhir = batas_tahun(2026)
        assert awal.astimezone(dt_timezone.utc) == _utc(2025, 12, 31, 17)
        assert akhir.astimezone(dt_timezone.utc) == _utc(2026, 12, 31, 17)

    def test_deret_terpanjang(self):
        assert deret_terpanjang([]) == 0
        # Senin-Rabu lalu Jumat: dua hari kosong memutus (Kamis hilang).
        assert deret_terpanjang([date(2026, 3, 2), date(2026, 3, 3), date(2026, 3, 4), date(2026, 3, 6)]) == 3
        # Jumat lalu Senin: akhir pekan tidak memutus.
        assert deret_terpanjang([date(2026, 3, 6), date(2026, 3, 9)]) == 2
        # Aktivitas di akhir pekan ikut Senin berikutnya, tanpa menambah deret.
        assert deret_terpanjang([date(2026, 3, 6), date(2026, 3, 7), date(2026, 3, 9)]) == 2
        assert deret_terpanjang([date(2026, 3, 2), date(2026, 3, 9)]) == 1


@pytest.mark.django_db
class TestWorkYear:
    def test_tanpa_tanda_tangan_401_dan_mati_404(self, plaza, org):
        from rest_framework.test import APIClient

        assert APIClient().get(f"{BASE}/users/{org.staf.id}/work-year/?year=2026").status_code == 401
        _setel(PLAZA_ENABLED="0")
        assert _tahun(org, org.staf).status_code == 404

    def test_orang_tak_dikenal_404_dan_tahun_rusak_400(self, plaza, org):
        assert _kirim("GET", f"{BASE}/users/{uuid4()}/work-year/?year=2026").status_code == 404
        for buruk in ("", "abc", "1999", "3000"):
            r = _kirim("GET", f"{BASE}/users/{org.staf.id}/work-year/?year={buruk}")
            assert r.status_code == 400, buruk

    def test_orang_tanpa_kerja_jawabannya_nol_bukan_error(self, plaza, org):
        body = _tahun(org, org.staf).json()
        assert body["items"]["created"] == 0
        assert body["items"]["assigned"] == 0
        assert body["items"]["by_state_group"] == {
            "backlog": 0,
            "unstarted": 0,
            "started": 0,
            "completed": 0,
            "cancelled": 0,
        }
        assert body["items"]["first_created"] is None
        assert body["items"]["fastest"] is None
        assert body["items"]["on_time"] == {"rated": 0, "on_time": 0, "rate": None}
        assert body["rhythm"]["active_days"] == 0
        assert body["rhythm"]["busiest_weekday"] is None
        assert body["rhythm"]["by_month"] == [0] * 12
        assert body["comments"] == 0
        assert body["organization"]["division"]["nama"] == "Operations"

    def _seed(self, org):
        batal = State.objects.create(
            name="Cancelled", group="cancelled", color="#000", project=org.project, workspace=org.ws
        )
        # Dua tugas milik staf yang selesai 2026: satu tepat waktu, satu terlambat.
        cepat = _issue(org, name="Cepat")
        lambat = _issue(org, name="Lambat")
        batalkan = _issue(org, name="Batal")
        terbuka = _issue(org, name="Terbuka")
        lama = _issue(org, name="Tahun lalu")
        for i in (cepat, lambat, batalkan, terbuka, lama):
            _assign(i, org.staf)
        # Dibuat Senin 5 Jan 03:00 WIB, selesai Selasa 6 Jan 10:00 WIB (03:00Z), target 6 Jan: tepat waktu, 31 jam.
        _atur(cepat, created_by_id=org.staf.id, created_at=_utc(2026, 1, 4, 20))
        _selesai(cepat, org, _utc(2026, 1, 6, 3), target_date=date(2026, 1, 6))
        # Dibuat 5 Jan, selesai Sabtu 14 Mar 10:00 WIB, target 10 Mar: terlambat.
        _atur(lambat, created_by_id=org.staf.id, created_at=_utc(2026, 1, 4, 20, 1))
        _selesai(lambat, org, _utc(2026, 3, 14, 3), target_date=date(2026, 3, 10))
        _atur(batalkan, created_by_id=org.staf.id, created_at=_utc(2026, 5, 1, 3), state_id=batal.id)
        _atur(terbuka, created_at=_utc(2026, 6, 1, 3))
        _atur(lama, created_at=_utc(2025, 2, 1, 3))
        _selesai(lama, org, _utc(2025, 3, 1, 3))
        IssueAssignee.objects.filter(issue=lama).update(created_at=_utc(2025, 2, 1, 3))
        for i, saat in (
            (cepat, _utc(2026, 1, 4, 20)),
            (lambat, _utc(2026, 1, 4, 20, 1)),
            (batalkan, _utc(2026, 5, 1, 3)),
            (terbuka, _utc(2026, 6, 1, 3)),
        ):
            IssueAssignee.objects.filter(issue=i).update(created_at=saat)
        return cepat, lambat, batalkan, terbuka, lama

    def test_hitungan_tugas_status_dan_tepat_waktu(self, plaza, org):
        self._seed(org)
        body = _tahun(org, org.staf).json()
        items = body["items"]
        assert items["created"] == 3  # tiga yang dibuat staf tahun 2026 (satu dibuat manager, satu 2025)
        assert items["assigned"] == 4  # lima ditugaskan, satu ditugaskan tahun 2025
        assert items["completed"] == 2
        assert items["by_state_group"] == {
            "backlog": 0,
            "unstarted": 1,
            "started": 0,
            "completed": 2,
            "cancelled": 1,
        }
        assert items["on_time"] == {"rated": 2, "on_time": 1, "rate": 0.5}
        assert items["first_created"]["name"] == "Cepat"
        assert items["last_created"]["name"] == "Batal"
        assert items["fastest"]["name"] == "Cepat"
        assert items["fastest"]["seconds"] == 31 * 3600  # 4 Jan 20:00Z sampai 6 Jan 03:00Z
        assert items["longest"]["name"] == "Lambat"
        assert items["longest"]["seconds"] > items["fastest"]["seconds"]
        assert items["projects"] == {"count": 1, "top": [{"id": str(org.project.id), "name": "Pump Board", "items": 4}]}

    def test_batas_tahun_memakai_zona_jakarta(self, plaza, org):
        """31 Des 2025 18:00 UTC sudah 1 Jan 2026 01:00 WIB: masuk 2026. 31 Des 2026 17:30 UTC masuk 2027."""
        tahun_baru = _issue(org, name="Tahun baru")
        _atur(tahun_baru, created_by_id=org.staf.id, created_at=_utc(2025, 12, 31, 18))
        malam = _issue(org, name="Malam")
        _atur(malam, created_by_id=org.staf.id, created_at=_utc(2026, 12, 31, 17, 30))
        assert _tahun(org, org.staf, 2026).json()["items"]["created"] == 1
        assert _tahun(org, org.staf, 2027).json()["items"]["created"] == 1
        assert _tahun(org, org.staf, 2025).json()["items"]["created"] == 0

    def test_persetujuan_diajukan_dan_diputuskan(self, plaza, org):
        cepat, lambat, batalkan, terbuka, _ = self._seed(org)

        def baris(issue, st, oleh, saat, jam=0):
            p = PersetujuanPenugasan.objects.create(
                workspace=org.ws,
                project=org.project,
                issue=issue,
                pemohon=org.staf,
                penerima=org.staf,
                status=st,
                diputuskan_oleh=oleh,
                diputuskan_pada=None if st == STATUS_PERSETUJUAN_MENUNGGU else saat,
            )
            PersetujuanPenugasan.objects.filter(pk=p.pk).update(created_at=saat)
            return p

        baris(cepat, STATUS_PERSETUJUAN_DISETUJUI, org.manager, _utc(2026, 1, 6, 3))
        PersetujuanPenugasan.objects.filter(issue=cepat).update(diputuskan_pada=_utc(2026, 1, 6, 5))
        baris(lambat, STATUS_PERSETUJUAN_DITOLAK, org.manager, _utc(2026, 3, 1, 3))
        baris(terbuka, STATUS_PERSETUJUAN_MENUNGGU, None, _utc(2026, 6, 2, 3))
        staf = _tahun(org, org.staf).json()["approvals"]
        assert staf["requested"] == {"total": 3, "approved": 1, "rejected": 1, "pending": 1}
        assert staf["decided"] == {"total": 0, "approved": 0, "rejected": 0, "avg_hours": None}
        manager = _tahun(org, org.manager).json()["approvals"]
        assert manager["requested"]["total"] == 0
        decided = manager["decided"]
        assert (decided["total"], decided["approved"], decided["rejected"]) == (2, 1, 1)
        assert manager["decided"]["avg_hours"] == 1.0  # 2 jam dan 0 jam

    def test_komentar_catatan_waktu_dan_irama(self, plaza, org):
        cepat, *_ = self._seed(org)
        for n in range(3):
            c = IssueComment.objects.create(
                issue=cepat, project=org.project, workspace=org.ws, actor=org.staf, comment_stripped=f"c{n}"
            )
            IssueComment.objects.filter(pk=c.pk).update(created_at=_utc(2026, 1, 7, 3))  # Rabu 7 Jan
        lama = IssueComment.objects.create(
            issue=cepat, project=org.project, workspace=org.ws, actor=org.staf, comment_stripped="lama"
        )
        IssueComment.objects.filter(pk=lama.pk).update(created_at=_utc(2025, 1, 7, 3))
        log = IssueWorkLog.objects.create(
            issue=cepat, project=org.project, workspace=org.ws, logged_by=org.staf, duration=40
        )
        IssueWorkLog.objects.filter(pk=log.pk).update(logged_at=_utc(2026, 1, 7, 3))
        body = _tahun(org, org.staf).json()
        assert body["comments"] == 3
        assert body["worklog"] == {"entries": 1, "minutes": 40}
        rhythm = body["rhythm"]
        # Hari ada kejadian: 5 Jan (dibuat), 6 Jan (selesai), 7 Jan (komentar), 14 Mar, 1 Mei, 1 Jun (selesai/dibuat).
        assert rhythm["active_days"] >= 4
        assert rhythm["longest_streak"] == 3  # Senin 5, Selasa 6, Rabu 7 Jan
        assert rhythm["busiest_month"] == 1
        assert rhythm["busiest_weekday"] == 3  # Rabu, 3 komentar
        assert len(rhythm["by_month"]) == 12 and len(rhythm["by_weekday"]) == 7

    def test_peringkat_departemen_dan_divisi_tanpa_nama_orang_lain(self, plaza, org):
        rekan = _user("rekan", org.ws)
        for n, penerima in enumerate((org.staf, rekan, rekan, rekan)):
            i = _issue(org, name=f"Selesai {n}")
            _assign(i, penerima)
            _selesai(i, org, _utc(2026, 2, 2 + n, 3))
        # Selesai tapi tanpa penerima: ikut total, bukan peringkat.
        _selesai(_issue(org, name="Tanpa penerima"), org, _utc(2026, 2, 20, 3))
        # Selesai tahun lalu: di luar.
        _selesai(_issue(org, name="Lama"), org, _utc(2025, 2, 20, 3))
        r = _tahun(org, org.staf)
        organisasi = r.json()["organization"]
        assert organisasi["level"] == "staff"
        dep = organisasi["departments"][0]
        assert (dep["nama"], dep["project_id"]) == ("Maintenance", str(org.project.id))
        assert (dep["completed_items"], dep["my_completed"], dep["rank"], dep["of"]) == (5, 1, 2, 2)
        assert dep["share"] == 0.2
        div = organisasi["division"]
        assert (div["nama"], div["emoji"]) == ("Operations", "🛠️")
        assert (div["completed_items"], div["my_completed"], div["rank"], div["of"]) == (5, 1, 2, 2)
        # Tidak ada id orang lain di jawaban.
        assert str(rekan.id) not in r.content.decode()
        assert str(org.manager.id) not in r.content.decode()

    def test_departemen_tanpa_tugas_selesai_tanpa_peringkat(self, plaza, org):
        dep = _tahun(org, org.staf).json()["organization"]["departments"][0]
        got = (dep["completed_items"], dep["my_completed"], dep["share"], dep["rank"], dep["of"])
        assert got == (0, 0, None, None, 0)

    def test_draf_dan_triage_tidak_dihitung(self, plaza, org):
        triage = State.objects.create(
            name="Triage", group="triage", color="#000", project=org.project, workspace=org.ws
        )
        t = _issue(org, name="Triage")
        _atur(t, created_by_id=org.staf.id, created_at=_utc(2026, 3, 3, 3), state_id=triage.id)
        d = _issue(org, name="Draf")
        _atur(d, created_by_id=org.staf.id, created_at=_utc(2026, 3, 3, 3), is_draft=True)
        assert _tahun(org, org.staf).json()["items"]["created"] == 0

    def test_biaya_kueri_tetap_walau_banyak_tugas_dan_departemen(self, plaza, org):
        cepat, lambat, *_ = self._seed(org)
        for n in range(30):
            i = _issue(org, name=f"Banyak {n}")
            _assign(i, org.staf)
            _selesai(i, org, _utc(2026, 4, 1 + n % 28, 3), target_date=date(2026, 4, 28))
        with CaptureQueriesContext(connection) as ctx:
            r = _tahun(org, org.staf)
        assert r.status_code == 200
        assert r.json()["items"]["completed"] == 32
        # Termasuk ~5 kueri tanda tangan/konfigurasi dan transaksi; yang dijaga: bukan fungsi jumlah tugas.
        assert len(ctx) <= BATAS_KUERI, f"{len(ctx)} kueri"
