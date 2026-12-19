# Kustomisasi Paradise Task Tracker: pesan langsung antar-karyawan
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Yang diuji hanya bagian yang bisa diam-diam salah.

Bukan "apakah pesan tersimpan", itu satu baris ORM. Yang diuji: kueri DISTINCT ON
yang meringkas percakapan, dan pemeriksaan penerima di sisi server. Dua-duanya
gagal tanpa suara kalau rusak: yang pertama menampilkan daftar yang tampak wajar
tapi salah orang, yang kedua baru terlihat setelah ada yang mencobanya.
"""

from datetime import timedelta
from uuid import uuid4

from unittest import mock

import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from plane.db.models import Langganan, Ruang, FileAsset, PesanLangsung, ReaksiPesan, User, Workspace, WorkspaceMember


def _ruang_dm(workspace, a, b):
    """Ruang DM antara dua orang, dibuat kalau belum ada.

    Sengaja meniru `_ruang_dm` di views, bukan memanggilnya: kalau nanti keduanya
    berbeda, ujinya harus MERAH, bukan diam-diam ikut berubah bersama kodenya.
    """
    kunci = Ruang.buat_kunci_dm(a.id, b.id)
    ruang, dibuat = Ruang.objects.get_or_create(
        kunci_dm=kunci, defaults={"workspace": workspace, "tipe": Ruang.Tipe.DM}
    )
    if dibuat:
        Langganan.objects.bulk_create(
            [Langganan(ruang=ruang, user=a), Langganan(ruang=ruang, user=b)]
        )
    return ruang


def _pesan(workspace, dari, ke, isi, menit_lalu):
    """Buat pesan dengan waktu yang pasti berbeda.

    `created_at` memakai auto_now_add, jadi tiga pesan yang dibuat dalam satu
    tarikan napas bisa berbagi mikrodetik yang sama dan urutannya jadi undian.
    Ditimpa lewat update supaya urutan yang diuji memang urutan yang dimaksud.
    """
    ruang = _ruang_dm(workspace, dari, ke)
    pesan = PesanLangsung.objects.create(
        workspace=workspace, ruang=ruang, pengirim=dari, penerima=ke, isi=isi
    )
    waktu = timezone.now() - timedelta(minutes=menit_lalu)
    PesanLangsung.objects.filter(pk=pesan.pk).update(created_at=waktu)
    # Ruang ikut digeser, karena daftar percakapan diurutkan dari medan ini dan
    # penanda baca dibandingkan terhadapnya.
    if ruang.pesan_terakhir_pada is None or waktu > ruang.pesan_terakhir_pada:
        Ruang.objects.filter(pk=ruang.pk).update(pesan_terakhir_pada=waktu)
    return pesan


def _orang(nama):
    # `username` unik dan TIDAK boleh dikosongkan: dua User tanpa username
    # menabrak users_username_key, dan galatnya menunjuk ke baris kedua,
    # bukan ke sebabnya.
    return User.objects.create(
        id=uuid4(), username=nama, email=f"{nama}@paradise.test", display_name=nama, is_active=True
    )


@pytest.fixture
def kantor(db):
    """Satu workspace berisi tiga orang.

    Memakai ORM langsung, bukan plane.tests.factories: factory_boy adalah
    dependensi pengembangan dan tidak ada di image runtime, jadi uji ini akan
    gagal impor di container padahal isinya tidak salah apa-apa.
    """
    pemilik = _orang("aku")
    workspace = Workspace.objects.create(id=uuid4(), name="Kantor", slug="kantor-uji", owner=pemilik)
    budi = _orang("budi")
    citra = _orang("citra")
    for satu in (pemilik, budi, citra):
        WorkspaceMember.objects.create(workspace=workspace, member=satu, role=20)
    return workspace, pemilik, budi, citra


@pytest.mark.unit
class TestChat:
    @pytest.mark.django_db
    def test_percakapan_satu_baris_per_lawan_bicara(self, kantor):
        workspace, aku, budi, citra = kantor
        _pesan(workspace, budi, aku, "halo", menit_lalu=10)
        _pesan(workspace, aku, budi, "hai", menit_lalu=5)
        _pesan(workspace, budi, aku, "apa kabar", menit_lalu=1)
        _pesan(workspace, citra, aku, "titip berkas ya", menit_lalu=30)

        client = APIClient()
        client.force_authenticate(user=aku)
        res = client.get(f"/api/workspaces/{workspace.slug}/chat/")

        assert res.status_code == 200
        # Empat pesan, dua lawan bicara. Kalau DISTINCT ON hilang, ini jadi 4.
        # Kanal sistem (Announcements, Changelog) ikut di daftar sejak 0159; yang diuji DM.
        dm = [b for b in res.data if not b["sistem"]]
        assert len(dm) == 2
        # Budi lebih dulu karena pesannya paling baru, meski Citra lebih dulu masuk.
        budi_baris, citra_baris = dm
        assert budi_baris["lawan_bicara"] == str(budi.id)
        assert budi_baris["isi"] == "apa kabar"
        assert budi_baris["dari_saya"] is False
        assert budi_baris["belum_dibaca"] == 2
        assert citra_baris["lawan_bicara"] == str(citra.id)
        assert citra_baris["belum_dibaca"] == 1

    @pytest.mark.django_db
    def test_membuka_percakapan_menandai_terbaca(self, kantor):
        workspace, aku, budi, _ = kantor
        _pesan(workspace, budi, aku, "halo", menit_lalu=2)

        client = APIClient()
        client.force_authenticate(user=aku)
        assert client.get(f"/api/workspaces/{workspace.slug}/chat/{budi.id}/").status_code == 200

        assert PesanLangsung.objects.filter(penerima=aku, dibaca_pada__isnull=True).count() == 0
        # Yang ditandai hanya pesan MASUK. Pesan keluar milik lawan bicara.
        assert PesanLangsung.objects.filter(pengirim=aku, dibaca_pada__isnull=False).count() == 0

    @pytest.mark.django_db
    def test_penanda_baru_dihitung_sebelum_ditandai_terbaca(self, kantor):
        """UI memakai `baru` untuk menarik garis "pesan belum dibaca".

        Kalau penandanya dihitung SESUDAH UPDATE terbaca jalan, semuanya sudah
        terbaca dan garis itu tidak akan pernah muncul untuk siapa pun. Gagalnya
        senyap: responsnya tetap 200 dan pesannya tetap lengkap.
        """
        workspace, aku, budi, _ = kantor
        _pesan(workspace, aku, budi, "punyaku", menit_lalu=3)
        _pesan(workspace, budi, aku, "punya budi", menit_lalu=2)

        client = APIClient()
        client.force_authenticate(user=aku)
        res = client.get(f"/api/workspaces/{workspace.slug}/chat/{budi.id}/")

        assert [p["baru"] for p in res.data] == [False, True]
        # Muatan kedua: sudah terbaca, jadi tidak ada lagi yang ditandai baru.
        res2 = client.get(f"/api/workspaces/{workspace.slug}/chat/{budi.id}/")
        assert [p["baru"] for p in res2.data] == [False, False]

    @pytest.mark.django_db
    def test_jumlah_belum_dibaca_hanya_menghitung_pesan_masuk(self, kantor):
        workspace, aku, budi, citra = kantor
        _pesan(workspace, budi, aku, "satu", menit_lalu=3)
        _pesan(workspace, citra, aku, "dua", menit_lalu=2)
        # Pesan KELUAR tidak boleh ikut terhitung. Kalau filternya salah arah,
        # lencana sidebar akan menghitung pesan yang kita kirim sendiri.
        _pesan(workspace, aku, budi, "tiga", menit_lalu=1)

        client = APIClient()
        client.force_authenticate(user=aku)
        res = client.get(f"/api/workspaces/{workspace.slug}/chat/belum-dibaca/")

        assert res.status_code == 200
        assert res.data["jumlah"] == 2

        # Membuka percakapan dengan Budi menurunkan hitungannya, bukan menolkan.
        client.get(f"/api/workspaces/{workspace.slug}/chat/{budi.id}/")
        assert client.get(f"/api/workspaces/{workspace.slug}/chat/belum-dibaca/").data["jumlah"] == 1

    @pytest.mark.django_db
    def test_tidak_bisa_mengirim_ke_orang_di_luar_workspace(self, kantor):
        workspace, aku, _, _ = kantor
        orang_luar = _orang("dewi")

        client = APIClient()
        client.force_authenticate(user=aku)
        res = client.post(f"/api/workspaces/{workspace.slug}/chat/{orang_luar.id}/", {"isi": "hai"})

        assert res.status_code == 404
        assert PesanLangsung.objects.count() == 0

    @pytest.mark.django_db
    def test_catatan_untuk_diri_sendiri(self, kantor):
        """DM ke diri sendiri: satu ruang, satu langganan, tidak pernah "belum dibaca".

        Yang dijaga: dua langganan untuk orang yang sama menabrak unique_together
        (500, bukan 400), dan pesan yang lahir belum terbaca akan dikirimi email
        pemberitahuan berisi tulisan sendiri.
        """
        workspace, aku, _, _ = kantor
        client = APIClient()
        client.force_authenticate(user=aku)
        url = f"/api/workspaces/{workspace.slug}/chat/{aku.id}/"

        assert client.post(url, {"isi": "ingat beli kopi"}, format="json").status_code == 201
        assert client.post(url, {"isi": "dan gula"}, format="json").status_code == 201

        ruang = Ruang.objects.get(kunci_dm=Ruang.buat_kunci_dm(aku.id, aku.id))
        assert Langganan.objects.filter(ruang=ruang).count() == 1
        assert PesanLangsung.objects.filter(ruang=ruang, dibaca_pada__isnull=True).count() == 0
        assert client.get(f"/api/workspaces/{workspace.slug}/chat/belum-dibaca/").data["jumlah"] == 0

        daftar = [b for b in client.get(f"/api/workspaces/{workspace.slug}/chat/").data if not b["sistem"]]
        assert [(b["lawan_bicara"], b["isi"]) for b in daftar] == [(str(aku.id), "dan gula")]
        assert [p["isi"] for p in client.get(url).data] == ["ingat beli kopi", "dan gula"]

    @pytest.mark.django_db
    def test_lampiran_hanya_boleh_dibuka_pihak_yang_berhak(self, kantor):
        """Penjaga lampiran, diuji lewat fungsinya langsung.

        Fungsi ini dipanggil DUA endpoint: milik Obrolan dan endpoint unduhan
        bawaan yang melayani setiap anggota workspace. Kalau ia salah, id
        lampiran yang bocor sekali bisa dibuka siapa pun yang punya akun.
        """
        from plane.app.views.chat import boleh_lihat_lampiran

        workspace, aku, budi, citra = kantor
        pesan = _pesan(workspace, budi, citra, "ini fotonya", menit_lalu=1)
        aset = FileAsset.objects.create(
            attributes={"name": "foto.jpg", "type": "image/jpeg"},
            asset="x/foto.jpg",
            size=10,
            workspace=workspace,
            created_by=budi,
            entity_type=FileAsset.EntityTypeContext.CHAT_ATTACHMENT,
            entity_identifier=str(pesan.id),
            is_uploaded=True,
        )

        assert boleh_lihat_lampiran(budi, aset, workspace.slug) is True, "pengirim boleh"
        assert boleh_lihat_lampiran(citra, aset, workspace.slug) is True, "penerima boleh"
        # Pemilik workspace TIDAK boleh: kewenangan membaca obrolan orang lain
        # ditarik 13 Agt 2026, dan lampiran adalah isi obrolan juga.
        assert boleh_lihat_lampiran(aku, aset, workspace.slug) is False, "pemilik workspace TIDAK boleh"

        orang_lain = _orang("dewi")
        WorkspaceMember.objects.create(workspace=workspace, member=orang_lain, role=15)
        assert boleh_lihat_lampiran(orang_lain, aset, workspace.slug) is False, (
            "anggota lain TIDAK boleh, walau punya akun dan tahu id-nya"
        )

    @pytest.mark.django_db
    def test_lampiran_kanal_terbuka_untuk_anggota_kanal_saja(self, kantor):
        """Pesan kanal tidak punya penerima. Dulu lampirannya hanya bisa dibuka
        pengirimnya, padahal seluruh anggota kanal bisa membaca pesannya.
        Aturannya sekarang sama dengan isi ruang: anggota (Langganan) saja."""
        from plane.app.views.chat import boleh_lihat_lampiran

        workspace, aku, budi, citra = kantor
        kanal = Ruang.objects.create(workspace=workspace, tipe=Ruang.Tipe.KANAL, nama="Umum")
        Langganan.objects.bulk_create([Langganan(ruang=kanal, user=budi), Langganan(ruang=kanal, user=citra)])
        pesan = PesanLangsung.objects.create(workspace=workspace, ruang=kanal, pengirim=budi, isi="materi rapat")
        aset = FileAsset.objects.create(
            attributes={"name": "rapat.pdf", "type": "application/pdf"},
            asset="x/rapat.pdf",
            size=10,
            workspace=workspace,
            created_by=budi,
            entity_type=FileAsset.EntityTypeContext.CHAT_ATTACHMENT,
            entity_identifier=str(pesan.id),
            is_uploaded=True,
        )

        assert boleh_lihat_lampiran(budi, aset, workspace.slug) is True, "pengirim boleh"
        assert boleh_lihat_lampiran(citra, aset, workspace.slug) is True, "anggota kanal boleh"
        assert boleh_lihat_lampiran(aku, aset, workspace.slug) is False, "pemilik workspace bukan anggota: TIDAK"

    @pytest.mark.django_db
    def test_lampiran_orang_lain_tidak_bisa_ditempel_ke_pesan_sendiri(self, kantor):
        workspace, aku, budi, citra = kantor
        # Berkas milik Citra, belum menempel ke pesan mana pun.
        aset = FileAsset.objects.create(
            attributes={"name": "rahasia.pdf", "type": "application/pdf"},
            asset="x/rahasia.pdf",
            size=10,
            workspace=workspace,
            created_by=citra,
            entity_type=FileAsset.EntityTypeContext.CHAT_ATTACHMENT,
            is_uploaded=True,
        )

        client = APIClient()
        client.force_authenticate(user=budi)
        res = client.post(
            f"/api/workspaces/{workspace.slug}/chat/{aku.id}/",
            {"isi": "lihat ini", "lampiran": [str(aset.id)]},
            format="json",
        )

        # Pesannya tetap terkirim, tapi berkas orang lain TIDAK ikut menempel.
        assert res.status_code == 201
        assert res.data["lampiran"] == []
        aset.refresh_from_db()
        assert aset.entity_identifier is None

    @pytest.mark.django_db
    def test_hanya_pengirim_yang_bisa_menyunting_dan_menghapus(self, kantor):
        """Pemilik workspace pun tidak boleh mengubah tulisan orang.

        Mengawasi itu membaca. Menyunting kalimat orang lain adalah hal yang
        sama sekali berbeda dan tidak pernah diminta, jadi jalannya memang
        tidak disediakan.
        """
        workspace, aku, budi, _ = kantor
        pesan = _pesan(workspace, budi, aku, "aslinya begini", menit_lalu=1)

        client = APIClient()
        client.force_authenticate(user=aku)  # penerima, sekaligus pemilik workspace
        ubah = client.patch(
            f"/api/workspaces/{workspace.slug}/chat/pesan/{pesan.id}/", {"isi": "diubah"}, format="json"
        )
        hapus = client.delete(f"/api/workspaces/{workspace.slug}/chat/pesan/{pesan.id}/")

        assert ubah.status_code == 404
        assert hapus.status_code == 404
        pesan.refresh_from_db()
        assert pesan.isi == "aslinya begini"

        # Pengirimnya sendiri boleh.
        client.force_authenticate(user=budi)
        ubah2 = client.patch(
            f"/api/workspaces/{workspace.slug}/chat/pesan/{pesan.id}/", {"isi": "sudah dibetulkan"}, format="json"
        )
        assert ubah2.status_code == 200
        assert ubah2.data["disunting"] is True
        assert client.delete(f"/api/workspaces/{workspace.slug}/chat/pesan/{pesan.id}/").status_code == 204
        assert PesanLangsung.objects.filter(id=pesan.id).count() == 0, "hilang dari daftar"
        assert PesanLangsung.all_objects.filter(id=pesan.id).count() == 1, "barisnya tetap ada untuk audit"

        # Di percakapan, pesan itu tetap ada sebagai batu nisan tanpa isi.
        client.force_authenticate(user=aku)
        isi = client.get(f"/api/workspaces/{workspace.slug}/chat/{budi.id}/").data
        batu = [m for m in isi if m["id"] == str(pesan.id)]
        assert len(batu) == 1
        assert batu[0]["dihapus"] is True
        assert batu[0]["isi"] == ""
        assert batu[0]["lampiran"] == [] and batu[0]["reaksi"] == []

    @pytest.mark.django_db
    def test_pesan_lewat_batas_jam_tidak_bisa_dihapus(self, kantor, monkeypatch):
        """Bawaan 24 jam: pesan kemarin lusa tetap tinggal, pesan barusan boleh dihapus."""
        monkeypatch.delenv("CHAT_DELETE_WINDOW_HOURS", raising=False)
        workspace, aku, budi, _ = kantor
        lama = _pesan(workspace, budi, aku, "kemarin lusa", menit_lalu=25 * 60)
        baru = _pesan(workspace, budi, aku, "barusan", menit_lalu=5)

        client = APIClient()
        client.force_authenticate(user=budi)
        tolak = client.delete(f"/api/workspaces/{workspace.slug}/chat/pesan/{lama.id}/")

        assert tolak.status_code == 403
        assert PesanLangsung.objects.filter(id=lama.id).exists(), "pesan lama tidak boleh hilang"
        assert client.delete(f"/api/workspaces/{workspace.slug}/chat/pesan/{baru.id}/").status_code == 204

    @pytest.mark.django_db
    def test_batas_hapus_nol_berarti_tanpa_batas(self, kantor, monkeypatch):
        monkeypatch.setenv("CHAT_DELETE_WINDOW_HOURS", "0")
        monkeypatch.setattr("plane.utils.saklar_instance.settings.SKIP_ENV_VAR", False)
        workspace, aku, budi, _ = kantor
        lama = _pesan(workspace, budi, aku, "sebulan lalu", menit_lalu=30 * 24 * 60)

        client = APIClient()
        client.force_authenticate(user=budi)

        assert client.delete(f"/api/workspaces/{workspace.slug}/chat/pesan/{lama.id}/").status_code == 204

    @pytest.mark.django_db
    def test_reaksi_klik_kedua_membatalkan(self, kantor):
        workspace, aku, budi, citra = kantor
        pesan = _pesan(workspace, budi, aku, "halo", menit_lalu=1)

        client = APIClient()
        client.force_authenticate(user=aku)
        url = f"/api/workspaces/{workspace.slug}/chat/pesan/{pesan.id}/reaksi/"

        assert client.post(url, {"emoji": "👍"}, format="json").data["aktif"] is True
        assert ReaksiPesan.objects.count() == 1
        assert client.post(url, {"emoji": "👍"}, format="json").data["aktif"] is False
        assert ReaksiPesan.objects.count() == 0

        # Orang di luar percakapan tidak bisa ikut bereaksi.
        client.force_authenticate(user=citra)
        assert client.post(url, {"emoji": "👍"}, format="json").status_code == 404

    @pytest.mark.django_db
    def test_reaksi_kembar_dihitung_sekali_dan_dibersihkan(self, kantor):
        """Basis data tidak menolak dua baris aktif yang kembar (deleted_at NULL
        di unique_together), jadi balapan lama bisa meninggalkan kembaran.
        Kembaran itu tidak boleh tampil sebagai dua orang, dan satu klik batal
        harus membersihkan semuanya, bukan cuma satu baris."""
        workspace, aku, budi, _ = kantor
        pesan = _pesan(workspace, budi, aku, "halo", menit_lalu=1)
        ReaksiPesan.objects.bulk_create(
            [ReaksiPesan(pesan=pesan, user=aku, emoji="❤️"), ReaksiPesan(pesan=pesan, user=aku, emoji="❤️")]
        )

        client = APIClient()
        client.force_authenticate(user=aku)
        isi = client.get(f"/api/workspaces/{workspace.slug}/chat/{budi.id}/")
        assert isi.data[-1]["reaksi"] == [{"emoji": "❤️", "orang": [str(aku.id)]}]

        url = f"/api/workspaces/{workspace.slug}/chat/pesan/{pesan.id}/reaksi/"
        assert client.post(url, {"emoji": "❤️"}, format="json").data["aktif"] is False
        assert ReaksiPesan.objects.filter(pesan=pesan).count() == 0

    @pytest.mark.django_db
    def test_penggulungan_riwayat_memakai_sebelum(self, kantor):
        workspace, aku, budi, _ = kantor
        for i in range(5):
            _pesan(workspace, budi, aku, f"pesan {i}", menit_lalu=10 - i)

        client = APIClient()
        client.force_authenticate(user=aku)
        semua = client.get(f"/api/workspaces/{workspace.slug}/chat/{budi.id}/")
        assert [p["isi"] for p in semua.data] == ["pesan 0", "pesan 1", "pesan 2", "pesan 3", "pesan 4"]

        batas = semua.data[2]["created_at"].isoformat()
        lama = client.get(f"/api/workspaces/{workspace.slug}/chat/{budi.id}/", {"sebelum": batas})
        assert [p["isi"] for p in lama.data] == ["pesan 0", "pesan 1"], "hanya yang lebih tua dari batas"

        # Nilai ngawur dijawab dengan keterangan, bukan 400 mentah.
        ngawur = client.get(f"/api/workspaces/{workspace.slug}/chat/{budi.id}/", {"sebelum": "kemarin"})
        assert ngawur.status_code == 400
        assert "ISO" in ngawur.data["error"]

    @pytest.mark.django_db
    def test_kutipan_hanya_dari_percakapan_yang_sama(self, kantor):
        workspace, aku, budi, citra = kantor
        # Pesan milik percakapan LAIN (Budi dengan Citra).
        asing = _pesan(workspace, budi, citra, "rahasia mereka", menit_lalu=5)

        client = APIClient()
        client.force_authenticate(user=aku)
        res = client.post(
            f"/api/workspaces/{workspace.slug}/chat/{budi.id}/",
            {"isi": "coba kutip", "balasan_ke": str(asing.id)},
            format="json",
        )

        assert res.status_code == 201
        # Terkirim, tapi kutipannya DIBUANG: cuplikan percakapan orang lain
        # tidak boleh ikut terbawa.
        assert res.data["balasan_ke"] is None

    @pytest.mark.django_db
    def test_pencarian_tidak_menembus_obrolan_orang_lain(self, kantor):
        """Ini penjaga pencarian.

        Kalau saringannya lepas, satu kata kunci cukup untuk membaca cuplikan
        obrolan seluruh kantor, dan tidak ada gejala apa pun di layar.
        """
        workspace, aku, budi, citra = kantor
        _pesan(workspace, budi, aku, "invoice bulan ini sudah dibayar", menit_lalu=5)
        _pesan(workspace, budi, citra, "invoice rahasia mereka berdua", menit_lalu=4)

        client = APIClient()
        client.force_authenticate(user=aku)
        res = client.get(f"/api/workspaces/{workspace.slug}/chat/cari/", {"q": "invoice"})

        assert res.status_code == 200
        assert [h["isi"] for h in res.data] == ["invoice bulan ini sudah dibayar"]
        assert res.data[0]["lawan_bicara"] == str(budi.id)

        # Kata kunci terlalu pendek ditolak dengan keterangan.
        pendek = client.get(f"/api/workspaces/{workspace.slug}/chat/cari/", {"q": "in"})
        assert pendek.status_code == 400

    @pytest.mark.django_db
    def test_pesan_kosong_ditolak(self, kantor):
        workspace, aku, budi, _ = kantor

        client = APIClient()
        client.force_authenticate(user=aku)
        res = client.post(f"/api/workspaces/{workspace.slug}/chat/{budi.id}/", {"isi": "   "})

        assert res.status_code == 400
        assert PesanLangsung.objects.count() == 0


@pytest.mark.unit
class TestBacaSeketika:
    """Membuka percakapan = terbaca saat itu juga, dan pengirim diberi tahu."""

    @pytest.mark.django_db
    def test_membaca_menyiarkan_satu_kejadian_baca_lalu_diam(self, kantor):
        workspace, aku, budi, _ = kantor
        pesan = _pesan(workspace, budi, aku, "halo", menit_lalu=2)
        client = APIClient()
        client.force_authenticate(user=aku)
        url = f"/api/workspaces/{workspace.slug}/chat/{budi.id}/"

        with mock.patch("plane.app.views.chat.siarkan") as siarkan:
            assert client.get(url).status_code == 200
            siarkan.assert_called_once_with(pesan.ruang_id, "baca", aku.id)

        # Tarikan berkala berikutnya tidak menggeser apa pun: tidak ada siaran.
        with mock.patch("plane.app.views.chat.siarkan") as siarkan:
            assert client.get(url).status_code == 200
            siarkan.assert_not_called()

    @pytest.mark.django_db
    def test_pengirim_melihat_tanda_baca_dan_hitungan_turun_ke_nol(self, kantor):
        workspace, aku, budi, _ = kantor
        pesan = _pesan(workspace, budi, aku, "halo", menit_lalu=2)
        saya = APIClient()
        saya.force_authenticate(user=aku)
        dia = APIClient()
        dia.force_authenticate(user=budi)
        dasar = f"/api/workspaces/{workspace.slug}/chat"

        assert saya.get(f"{dasar}/belum-dibaca/").data["jumlah"] == 1
        with mock.patch("plane.app.views.chat.siarkan"):
            saya.get(f"{dasar}/ruang/{pesan.ruang_id}/")
        assert saya.get(f"{dasar}/belum-dibaca/").data["jumlah"] == 0
        baris = [p for p in saya.get(f"{dasar}/").data if p["lawan_bicara"] == str(budi.id)]
        assert baris[0]["belum_dibaca"] == 0
        assert dia.get(f"{dasar}/{aku.id}/").data[-1]["sudah_dibaca"] is True

    @pytest.mark.django_db
    def test_tab_tersembunyi_menarik_isi_tanpa_membaca(self, kantor):
        workspace, aku, budi, _ = kantor
        pesan = _pesan(workspace, budi, aku, "halo", menit_lalu=2)
        client = APIClient()
        client.force_authenticate(user=aku)
        dasar = f"/api/workspaces/{workspace.slug}/chat"

        with mock.patch("plane.app.views.chat.siarkan") as siarkan:
            assert client.get(f"{dasar}/ruang/{pesan.ruang_id}/?tandai=0").status_code == 200
            siarkan.assert_not_called()
        assert client.get(f"{dasar}/belum-dibaca/").data["jumlah"] == 1

        with mock.patch("plane.app.views.chat.siarkan") as siarkan:
            assert client.post(f"{dasar}/ruang/{pesan.ruang_id}/baca/").status_code == 204
            siarkan.assert_called_once_with(pesan.ruang_id, "baca", aku.id)
        assert client.get(f"{dasar}/belum-dibaca/").data["jumlah"] == 0

    @pytest.mark.django_db
    def test_membaca_memberi_sinyal_ke_tab_lain_pembaca(self, kantor):
        workspace, aku, budi, _ = kantor
        pesan = _pesan(workspace, budi, aku, "halo", menit_lalu=2)
        client = APIClient()
        client.force_authenticate(user=aku)
        url = f"/api/workspaces/{workspace.slug}/chat/ruang/{pesan.ruang_id}/"

        with (
            mock.patch("plane.app.views.chat.siarkan"),
            mock.patch("plane.app.views.chat.siarkan_notifikasi") as sinyal,
        ):
            client.get(url)
            sinyal.assert_called_once_with(workspace.id, [aku.id])
            sinyal.reset_mock()
            client.get(url)
            sinyal.assert_not_called()


@pytest.mark.unit
class TestBatasKirimDm:
    """DM dari halaman Obrolan dan dari lobby Plaza memakai endpoint yang sama, jadi satu batas."""

    @pytest.mark.django_db
    def test_kiriman_lewat_batas_ditolak_tanpa_tersimpan(self, kantor, monkeypatch):
        from django.core.cache import cache
        from plane.app.views.chat import KirimDmThrottle

        workspace, aku, budi, _ = kantor
        monkeypatch.setattr(KirimDmThrottle, "rate", "3/minute")
        cache.clear()
        client = APIClient()
        client.force_authenticate(user=aku)
        url = f"/api/workspaces/{workspace.slug}/chat/{budi.id}/"

        kode = [client.post(url, {"isi": f"pesan {i}"}).status_code for i in range(4)]

        assert kode == [201, 201, 201, 429]
        assert PesanLangsung.objects.filter(pengirim=aku).count() == 3

    @pytest.mark.django_db
    def test_membuka_percakapan_tidak_menghabiskan_jatah(self, kantor, monkeypatch):
        from django.core.cache import cache
        from plane.app.views.chat import KirimDmThrottle

        workspace, aku, budi, _ = kantor
        monkeypatch.setattr(KirimDmThrottle, "rate", "2/minute")
        cache.clear()
        client = APIClient()
        client.force_authenticate(user=aku)
        url = f"/api/workspaces/{workspace.slug}/chat/{budi.id}/"

        for _ in range(5):
            assert client.get(url).status_code == 200
        assert client.post(url, {"isi": "hai"}).status_code == 201
