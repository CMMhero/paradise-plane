# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: kartu kerja beruntun dihitung sebagai satu blok
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Kartu kerja beruntun dari satu orang = satu kabar, bukan satu kabar per kartu.

Dua belas permintaan persetujuan dalam beberapa menit tetap dua belas baris
`PesanLangsung` (tiap kartu punya status, balasan, dan reaksinya sendiri).
Penggabungannya terjadi saat DITAMPILKAN: blok di percakapan
(`apps/web/.../chat/rentetan/rentetan.ts`), sedangkan modul ini menghitung hal
yang sama untuk yang hanya melihat pesan terakhir: pratinjau daftar percakapan,
kartu pemberitahuan, dan email obrolan.

Aturannya HARUS sama dengan peramban:

- satu rentetan = pengirim dan golongan yang sama, jaraknya paling jauh
  `JEDA_RENTETAN` dari kartu sebelumnya;
- pesan biasa atau log panggilan di antaranya memutus rentetan;
- kartu kerja lain di antaranya TIDAK memutus: menandai selesai menghasilkan
  permintaan persetujuan dan kartu "updated" berselang-seling.
"""

from datetime import timedelta

from django.db.models import Q
from django.db.models.fields.json import KT

from plane.db.models import JenisPesan, PesanLangsung

JEDA_RENTETAN = timedelta(minutes=10)
# Seberapa jauh ke belakang pratinjau menghitung. Rentetan lebih panjang dari ini
# hanya terhitung sebagian di pratinjau; bloknya di percakapan tetap utuh.
JENDELA_HITUNG = timedelta(hours=6)

MINTA = "minta"
HASIL = "hasil"
TUGAS = "tugas"
SEBUT = "sebut"
KABAR = "kabar"

VERB_DISETUJUI = "approved"
VERB_DITOLAK = "rejected"

_GOLONGAN = {
    JenisPesan.TUGAS: TUGAS,
    JenisPesan.MENTION: SEBUT,
    JenisPesan.KOMENTAR: KABAR,
    JenisPesan.PEMBARUAN: KABAR,
}
# Permintaan persetujuan lebih penting daripada kartu "updated" yang menyertainya.
_PRIORITAS = (MINTA, HASIL, SEBUT, TUGAS, KABAR)


def golongan_kartu(jenis, verb="") -> str:
    """Golongan rentetan satu pesan. '' = bukan kartu kerja (memutus rentetan)."""
    if jenis == JenisPesan.PERSETUJUAN:
        return HASIL if verb in (VERB_DISETUJUI, VERB_DITOLAK) else MINTA
    return _GOLONGAN.get(jenis, "")


def verb_kartu(muatan) -> str:
    detail = (muatan or {}).get("detail")
    return str((detail or {}).get("verb") or "") if isinstance(detail, dict) else ""


def ringkas_ekor(baris) -> dict | None:
    """Rentetan di ujung percakapan. None = pesan terakhirnya bukan kartu kerja.

    `baris` = [(pengirim_id, jenis, verb, created_at)] urut TERBARU dulu. Murni.
    """
    if not baris or not golongan_kartu(baris[0][1], baris[0][2]):
        return None
    pengirim, *_, terakhir = baris[0]
    kelompok = {}
    for oleh, jenis, verb, kapan in baris:
        golongan = golongan_kartu(jenis, verb)
        if not golongan:
            break
        if oleh != pengirim:
            continue
        ada = kelompok.setdefault(
            golongan, {"golongan": golongan, "jumlah": 0, "disetujui": 0, "ditolak": 0, "_akhir": terakhir}
        )
        if ada["_akhir"] - kapan > JEDA_RENTETAN:
            continue
        ada["_akhir"] = kapan
        ada["jumlah"] += 1
        ada["disetujui"] += verb == VERB_DISETUJUI
        ada["ditolak"] += verb == VERB_DITOLAK
    for golongan in _PRIORITAS:
        ada = kelompok.get(golongan)
        if ada and ada["jumlah"]:
            return {k: v for k, v in ada.items() if not k.startswith("_")}
    return None


def peta_rentetan(terakhir) -> dict:
    """{ruang_id: ringkasan} untuk ruang yang pesan terakhirnya kartu kerja.

    `terakhir` = {ruang_id: PesanLangsung}. Satu kueri untuk semua ruang, dan
    tidak ada kueri sama sekali kalau tidak ada kartu di ujung percakapan.
    """
    syarat = Q()
    for ruang_id, pesan in terakhir.items():
        if golongan_kartu(pesan.jenis):
            syarat |= Q(ruang_id=ruang_id, created_at__gte=pesan.created_at - JENDELA_HITUNG)
    if not syarat:
        return {}
    per_ruang = {}
    for ruang_id, *isi in (
        PesanLangsung.objects.filter(syarat)
        .annotate(verb=KT("muatan__detail__verb"))
        .order_by("-created_at")
        .values_list("ruang_id", "pengirim_id", "jenis", "verb", "created_at")
    ):
        per_ruang.setdefault(ruang_id, []).append((isi[0], isi[1], isi[2] or "", isi[3]))
    hasil = {ruang_id: ringkas_ekor(baris) for ruang_id, baris in per_ruang.items()}
    return {ruang_id: r for ruang_id, r in hasil.items() if r}


TEKS = {
    "id": {
        MINTA: "Meminta {n} persetujuan",
        TUGAS: "Memberi {n} tugas",
        SEBUT: "{n} sebutan",
        KABAR: "{n} pembaruan tugas",
        "disetujui": "Menyetujui {a} tugas",
        "ditolak": "Menolak {r} tugas",
        "keduanya": "Menyetujui {a}, menolak {r}",
    },
    "en": {
        MINTA: "Asked for {n} approvals",
        TUGAS: "Assigned {n} work items",
        SEBUT: "{n} mentions",
        KABAR: "{n} work item updates",
        "disetujui": "Approved {a} work items",
        "ditolak": "Rejected {r} work items",
        "keduanya": "Approved {a}, rejected {r}",
    },
}


def kalimat_rentetan(ringkasan, bahasa="en") -> str:
    """Kalimat pengganti isi kartu terakhir untuk email. '' = satu kartu saja, pakai isinya."""
    if not ringkasan or ringkasan["jumlah"] < 2:
        return ""
    s = TEKS.get(bahasa, TEKS["en"])
    a, r = ringkasan["disetujui"], ringkasan["ditolak"]
    if ringkasan["golongan"] == HASIL:
        return s["keduanya" if a and r else "disetujui" if a else "ditolak"].format(a=a, r=r)
    return s[ringkasan["golongan"]].format(n=ringkasan["jumlah"])
