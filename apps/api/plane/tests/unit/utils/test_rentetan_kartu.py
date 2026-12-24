# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: kartu kerja beruntun dihitung sebagai satu blok
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Rentetan kartu di ujung percakapan: pratinjau daftar, pop-up, dan email.

Aturannya cermin `apps/web/.../chat/rentetan/rentetan.ts`; ubah keduanya bersama.
"""

from datetime import datetime, timedelta, timezone as tz
from types import SimpleNamespace
from unittest.mock import patch
from uuid import uuid4

import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from plane.bgtasks.chat_notification_task import kirim_pemberitahuan_pesan
from plane.bgtasks.email_antrean import susun_ringkasan
from plane.db.models import (
    JenisPesan,
    Langganan,
    PesanLangsung,
    Profile,
    Ruang,
    User,
    Workspace,
    WorkspaceMember,
)
from plane.utils.rentetan_kartu import HASIL, KABAR, MINTA, kalimat_rentetan, ringkas_ekor

ANI, BUDI = "ani", "budi"
AWAL = datetime(2026, 12, 24, 9, 0, tzinfo=tz.utc)
P = JenisPesan.PERSETUJUAN


def _baris(*urut_waktu):
    """[(oleh, jenis, verb, menit)] urut waktu -> urut terbaru dulu, seperti dari database."""
    return [(o, j, v, AWAL + timedelta(minutes=m)) for o, j, v, m in reversed(urut_waktu)]


@pytest.mark.unit
class TestRingkasEkor:
    def test_dua_belas_permintaan_jadi_satu(self):
        hasil = ringkas_ekor(_baris(*[(ANI, P, "submitted", i) for i in range(12)]))
        assert hasil == {"golongan": MINTA, "jumlah": 12, "disetujui": 0, "ditolak": 0}
        assert kalimat_rentetan(hasil) == "Asked for 12 approvals"
        assert kalimat_rentetan(hasil, "id") == "Meminta 12 persetujuan"

    def test_hasil_campuran(self):
        verb = ["approved"] * 9 + ["rejected"] * 2
        hasil = ringkas_ekor(_baris(*[(BUDI, P, v, i) for i, v in enumerate(verb)]))
        assert (hasil["golongan"], hasil["disetujui"], hasil["ditolak"]) == (HASIL, 9, 2)
        assert kalimat_rentetan(hasil) == "Approved 9, rejected 2"

    def test_satu_kartu_memakai_isinya_sendiri(self):
        hasil = ringkas_ekor(_baris((ANI, P, "submitted", 0)))
        assert hasil["jumlah"] == 1
        assert kalimat_rentetan(hasil) == ""

    def test_pesan_biasa_di_ujung_bukan_rentetan(self):
        assert ringkas_ekor(_baris((ANI, P, "submitted", 0), (ANI, JenisPesan.TEKS, "", 1))) is None
        assert ringkas_ekor([]) is None

    def test_pesan_biasa_di_tengah_memutus(self):
        baris = _baris(
            (ANI, P, "submitted", 0),
            (BUDI, JenisPesan.TEKS, "", 1),
            (ANI, P, "submitted", 2),
            (ANI, P, "submitted", 3),
        )
        assert ringkas_ekor(baris)["jumlah"] == 2

    def test_jeda_lebih_dari_sepuluh_menit_memutus(self):
        assert ringkas_ekor(_baris((ANI, P, "submitted", 0), (ANI, P, "submitted", 11)))["jumlah"] == 1
        assert ringkas_ekor(_baris((ANI, P, "submitted", 0), (ANI, P, "submitted", 10)))["jumlah"] == 2

    def test_kartu_lain_yang_berselang_tidak_memutus_dan_permintaan_didahulukan(self):
        baris = []
        for i in range(6):
            baris += [(ANI, P, "submitted", i), (ANI, JenisPesan.PEMBARUAN, "", i), (BUDI, P, "approved", i)]
        hasil = ringkas_ekor(_baris(*baris[:-1]))
        assert (hasil["golongan"], hasil["jumlah"]) == (MINTA, 6)

    def test_kabar_menggabungkan_komentar_dan_pembaruan(self):
        hasil = ringkas_ekor(_baris((ANI, JenisPesan.KOMENTAR, "", 0), (ANI, JenisPesan.PEMBARUAN, "", 1)))
        assert (hasil["golongan"], hasil["jumlah"]) == (KABAR, 2)


@pytest.mark.unit
class TestSubjekEmailAntrean:
    def _subjek(self, *pemicu):
        aksi = [
            SimpleNamespace(
                triggered_by_id=nama,
                triggered_by=SimpleNamespace(display_name=nama, email=""),
                entity_identifier=str(i),
                data={},
                created_at=AWAL,
            )
            for i, nama in enumerate(pemicu)
        ]
        penerima = SimpleNamespace(user_timezone="UTC", email="budi@paradise.test")
        return susun_ringkasan(penerima, aksi, {}, {}, "en")[0]

    def test_menyebut_pemohon_kalau_hanya_satu_orang(self):
        assert self._subjek(*["Ani"] * 12) == "Ani asked for 12 approvals"

    def test_banyak_pemohon_memakai_subjek_umum(self):
        assert self._subjek("Ani", "Citra") == "Needs your approval: 2 work items"


@pytest.fixture
def kantor(db):
    def orang(nama):
        return User.objects.create(
            id=uuid4(), username=nama, email=f"{nama}@paradise.test", display_name=nama, is_active=True
        )

    ani, budi = orang(ANI), orang(BUDI)
    Profile.objects.update_or_create(user=budi, defaults={"language": "en"})
    workspace = Workspace.objects.create(id=uuid4(), name="Kantor", slug="kantor-rentetan", owner=budi)
    for satu in (ani, budi):
        WorkspaceMember.objects.create(workspace=workspace, member=satu, role=20)
    ruang = Ruang.objects.create(
        workspace=workspace, tipe=Ruang.Tipe.DM, kunci_dm=Ruang.buat_kunci_dm(ani.id, budi.id)
    )
    Langganan.objects.bulk_create([Langganan(ruang=ruang, user=ani), Langganan(ruang=ruang, user=budi)])
    return workspace, ani, budi, ruang


def _minta(kantor, jumlah, menit_lalu):
    workspace, ani, budi, ruang = kantor
    for i in range(jumlah):
        pesan = PesanLangsung.objects.create(
            workspace=workspace,
            ruang=ruang,
            pengirim=ani,
            penerima=budi,
            isi=f"Approval: OPS-{i}",
            jenis=P,
            muatan={"detail": {"verb": "submitted"}},
        )
        PesanLangsung.objects.filter(pk=pesan.pk).update(
            created_at=timezone.now() - timedelta(minutes=menit_lalu, seconds=-i)
        )


@pytest.mark.unit
@pytest.mark.django_db
class TestDaftarDanEmail:
    def test_daftar_percakapan_membawa_ringkasan_dan_hitungan_tetap(self, kantor):
        workspace, _, budi, ruang = kantor
        _minta(kantor, 12, menit_lalu=5)
        klien = APIClient()
        klien.force_authenticate(user=budi)
        baris = next(
            b for b in klien.get(f"/api/workspaces/{workspace.slug}/chat/").json() if b["id"] == str(ruang.id)
        )
        assert baris["rentetan"] == {"golongan": MINTA, "jumlah": 12, "disetujui": 0, "ditolak": 0}
        assert baris["belum_dibaca"] == 12

    @patch.dict("os.environ", {"ENABLE_CHAT_EMAIL": "1"})
    @patch("plane.bgtasks.chat_notification_task.kirim_email_pesan")
    def test_satu_email_untuk_satu_rentetan_dan_tidak_diulang(self, kirim, kantor):
        _, ani, _, _ = kantor
        _minta(kantor, 12, menit_lalu=60)
        kirim_pemberitahuan_pesan()
        kirim_pemberitahuan_pesan()
        assert kirim.call_count == 1
        assert kirim.call_args.args[2] == [(ani, 12, "Asked for 12 approvals")]
