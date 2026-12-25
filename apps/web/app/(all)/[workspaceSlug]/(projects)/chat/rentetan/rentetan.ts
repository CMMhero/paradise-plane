/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: kartu kerja beruntun jadi satu blok
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import type { TPesan } from "@/services/chat.service";
import type { TGolonganKartu, TRingkasRentetan } from "../../../../../../core/lib/rentetan-kartu";
import { JEDA_RENTETAN_MS, golonganKartu } from "../../../../../../core/lib/rentetan-kartu";
import type { TBaris } from "../baris";
import type { TPemutus } from "../kartu/muatan";

/**
 * Penggabungan terjadi saat MENGGAMBAR: tiap kartu tetap satu pesan di server,
 * jadi riwayat lama ikut rapi, status tiap work item tetap milik barisnya, dan
 * balasan, reaksi, sematan, serta lompatan tetap menunjuk satu pesan.
 *
 * Satu rentetan = pengirim dan golongan yang sama, paling jauh 10 menit dari
 * kartu sebelumnya, tanpa pesan biasa atau panggilan di antaranya, dalam satu
 * hari. Kartu kerja lain di antaranya tidak memutus: menandai selesai
 * menghasilkan permintaan persetujuan dan kartu "updated" berselang-seling.
 */

export type TBarisRentetan = {
  jenis: "rentetan";
  /** Tetap sama walau rentetannya bertambah di atas atau di bawah (lihat `kunciRentetan`). */
  kunci: string;
  golongan: TGolonganKartu;
  pesan: TPesan[];
  dariSaya: boolean;
  /** Keputusan yang diketahui dari kartu hasil di percakapan ini, per id persetujuan. */
  putusan: ReadonlyMap<string, TPemutus>;
  /** Blok hasil yang permintaannya tepat bersebelahan: yang disetujui tidak dijabarkan ulang. */
  ringkas: boolean;
};

type TBarisPesan = Extract<TBaris, { jenis: "pesan" }>;
/** Kartu permintaan tunggal ikut membawa keputusannya kalau kartu hasilnya ada di percakapan ini. */
type TBarisPesanTampil = TBarisPesan & { pemutus?: TPemutus | undefined };
export type TBarisTampil = Exclude<TBaris, TBarisPesan> | TBarisPesanTampil | TBarisRentetan;

const medan = (v: unknown, kunci: string): unknown =>
  v && typeof v === "object" ? (v as Record<string, unknown>)[kunci] : undefined;
const teks = (v: unknown): string => (typeof v === "string" ? v : "");

const verbPesan = (p: TPesan): string => teks(medan(medan(p.muatan, "detail"), "verb"));
export const idPersetujuan = (p: TPesan): string => teks(medan(medan(p.muatan, "persetujuan"), "id"));
export const golonganPesan = (p: TPesan): TGolonganKartu | null =>
  p.dihapus ? null : golonganKartu(p.jenis, verbPesan(p));

export const ringkasRentetan = (golongan: TGolonganKartu, pesan: readonly TPesan[]): TRingkasRentetan => {
  const verb = pesan.map(verbPesan);
  return {
    golongan,
    jumlah: pesan.length,
    disetujui: verb.filter((v) => v === "approved").length,
    ditolak: verb.filter((v) => v === "rejected").length,
  };
};

/** Pemberi kunci blok yang mengingat anggota: memuat riwayat lama (tumbuh ke
 * atas) atau kartu baru (tumbuh ke bawah) tidak mengganti kunci, jadi React
 * tidak memasang ulang bloknya dan alasan tolak yang sedang diketik selamat. */
export const buatKunciRentetan = () => {
  const milik = new Map<string, string>();
  return (daftar: readonly TPesan[][]): string[] => {
    const terpakai = new Set<string>();
    return daftar.map((pesan) => {
      const lama = pesan.map((p) => milik.get(p.id)).find((k) => k !== undefined && !terpakai.has(k));
      const kunci = lama ?? `rentetan-${pesan[0].id}`;
      terpakai.add(kunci);
      pesan.forEach((p) => milik.set(p.id, kunci));
      return kunci;
    });
  };
};

type TKelompok = { golongan: TGolonganKartu; baris: TBarisPesan[] };
type TButir = TBaris | TKelompok;
const adalahKelompok = (b: TButir): b is TKelompok => "golongan" in b;
const oleh = (b: TButir): string | null | undefined =>
  adalahKelompok(b) ? b.baris[0].pesan.pengirim : b.jenis === "pesan" ? b.pesan.pengirim : undefined;
const waktu = (p: TPesan): number => new Date(p.created_at).getTime();

export const satukanRentetan = (
  baris: readonly TBaris[],
  kunciUntuk: (daftar: readonly TPesan[][]) => string[] = buatKunciRentetan()
): TBarisTampil[] => {
  const hasil: TButir[] = [];
  const terbuka = new Map<string, TKelompok>();
  const putusan = new Map<string, TPemutus>();
  let batas: TBaris | null = null;

  for (const b of baris) {
    if (b.jenis === "belum-dibaca") {
      batas = b;
      continue;
    }
    if (b.jenis === "tanggal") {
      terbuka.clear();
      hasil.push(b);
      continue;
    }
    const golongan = golonganPesan(b.pesan);
    const kunci = `${golongan}|${b.pesan.pengirim}`;
    const ada = golongan ? terbuka.get(kunci) : undefined;
    let tempat: TButir = b;
    if (golongan && ada && waktu(b.pesan) - waktu(ada.baris[ada.baris.length - 1].pesan) <= JEDA_RENTETAN_MS) {
      ada.baris.push(b);
      tempat = ada;
      // Orang lain sudah menyela di bawah bloknya: blok yang bertambah turun ke
      // bawah, supaya permintaan baru tidak muncul di atas layar. Kartu lain dari
      // orang yang SAMA tidak menggesernya, kalau tidak dua blok saling melompat.
      const letak = hasil.indexOf(ada);
      if (hasil.slice(letak + 1).some((x) => oleh(x) !== b.pesan.pengirim)) {
        hasil.splice(letak, 1);
        hasil.push(ada);
      }
    } else {
      // Batu nisan tidak memutus: tidak ada apa pun yang terbaca di sana.
      if (!golongan && !b.pesan.dihapus) terbuka.clear();
      if (golongan) {
        const baru: TKelompok = { golongan, baris: [b] };
        terbuka.set(kunci, baru);
        tempat = baru;
      }
      hasil.push(tempat);
    }
    // Garis "belum dibaca" tidak membelah blok: ia naik ke atas blok yang memuat
    // pesan baru pertama. Garisnya hilang pada tarikan berikutnya, dan blok yang
    // terbelah akan menyatu lagi di depan mata.
    if (batas) {
      hasil.splice(hasil.indexOf(tempat), 0, batas);
      batas = null;
    }
    if (golongan === "hasil" && idPersetujuan(b.pesan))
      putusan.set(idPersetujuan(b.pesan), {
        status: verbPesan(b.pesan) === "rejected" ? "ditolak" : "disetujui",
        oleh: b.pesan.pengirim ?? "",
        pada: b.pesan.created_at,
      });
  }

  const kelompok = hasil.filter((b): b is TKelompok => adalahKelompok(b) && b.baris.length > 1);
  const kunci = kunciUntuk(kelompok.map((k) => k.baris.map((x) => x.pesan)));

  const adaPermintaan = (tetangga: TButir | undefined, k: TKelompok): boolean => {
    if (!tetangga || !adalahKelompok(tetangga) || tetangga.golongan !== "minta" || tetangga.baris.length < 2)
      return false;
    const diminta = new Set(tetangga.baris.map((x) => idPersetujuan(x.pesan)));
    return k.baris.every((x) => diminta.has(idPersetujuan(x.pesan)));
  };

  const tampil = hasil.map((b, i): TBarisTampil => {
    if (!adalahKelompok(b)) return b;
    if (b.baris.length === 1) {
      const [satu] = b.baris;
      const pemutus = b.golongan === "minta" ? putusan.get(idPersetujuan(satu.pesan)) : undefined;
      return pemutus ? Object.assign({}, satu, { pemutus }) : satu;
    }
    return {
      jenis: "rentetan",
      kunci: kunci[kelompok.indexOf(b)],
      golongan: b.golongan,
      pesan: b.baris.map((x) => x.pesan),
      dariSaya: b.baris[0].dariSaya,
      putusan,
      ringkas: b.golongan === "hasil" && (adaPermintaan(hasil[i - 1], b) || adaPermintaan(hasil[i + 1], b)),
    };
  });

  // Kelompok gelembung dihitung `susunBaris` sebelum kartunya pindah tempat. Blok
  // berdiri sendiri (avatar dan jamnya sendiri), jadi tetangganya membuka atau
  // menutup kelompoknya sendiri.
  return tampil.map((b, i) => {
    if (b.jenis !== "pesan") return b;
    const awalKelompok = b.awalKelompok || tampil[i - 1]?.jenis === "rentetan";
    const akhirKelompok = b.akhirKelompok || tampil[i + 1]?.jenis === "rentetan";
    return awalKelompok === b.awalKelompok && akhirKelompok === b.akhirKelompok
      ? b
      : Object.assign({}, b, { awalKelompok, akhirKelompok });
  });
};

/** Blok yang memuat pesan ini, kalau ada. Dipakai lompatan dari kutipan, sematan, dan pencarian. */
export const rentetanBerisi = (baris: readonly TBarisTampil[], pesanId: string): TBarisRentetan | undefined =>
  baris.find((b): b is TBarisRentetan => b.jenis === "rentetan" && b.pesan.some((p) => p.id === pesanId));
