/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: kartu kerja beruntun di obrolan
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

/**
 * Golongan, kalimat, dan bunyi untuk kartu kerja yang datang beruntun dari satu
 * orang ("asked for 12 approvals"). Dipakai obrolan DAN penjaga notifikasi.
 *
 * Aturan golongan dan jedanya cermin `plane/utils/rentetan_kartu.py`; ubah
 * keduanya bersama. Tanpa impor beralias supaya bisa dijalankan tsx.
 */

type TTerjemah = (key: string, params?: Record<string, unknown>) => string;

export type TGolonganKartu = "minta" | "hasil" | "tugas" | "sebut" | "kabar";

/** Ringkasan rentetan di ujung percakapan (`rentetan` di daftar percakapan). */
export type TRingkasRentetan = {
  golongan: TGolonganKartu;
  jumlah: number;
  disetujui: number;
  ditolak: number;
};

/** Jarak paling jauh antar kartu yang masih satu rentetan. */
export const JEDA_RENTETAN_MS = 10 * 60 * 1000;

/** null = bukan kartu kerja (pesan biasa, log panggilan): ia memutus rentetan. */
export const golonganKartu = (jenis: string | undefined, verb: string): TGolonganKartu | null => {
  switch (jenis) {
    case "persetujuan":
      return verb === "approved" || verb === "rejected" ? "hasil" : "minta";
    case "tugas":
      return "tugas";
    case "mention":
      return "sebut";
    case "komentar":
    case "pembaruan":
      return "kabar";
    default:
      return null;
  }
};

/** Kunci terjemahan + parameternya. `awalan` "batch" = kalimat bernama, "preview" = tanpa nama. */
export const kunciKalimat = (awalan: "batch" | "preview", r: TRingkasRentetan): [string, Record<string, unknown>] => {
  const kunci = `chatkartu_ui.${awalan}_`;
  switch (r.golongan) {
    case "minta":
      return [`${kunci}requested`, { count: r.jumlah }];
    case "hasil":
      if (r.disetujui > 0 && r.ditolak > 0) return [`${kunci}decided`, { approved: r.disetujui, rejected: r.ditolak }];
      return r.ditolak > 0
        ? [`${kunci}rejected`, { count: r.ditolak }]
        : [`${kunci}approved`, { count: r.disetujui || r.jumlah }];
    case "tugas":
      return [`${kunci}assigned`, { count: r.jumlah }];
    case "sebut":
      return [`${kunci}mentioned`, { count: r.jumlah }];
    default:
      return [`${kunci}updated`, { count: r.jumlah }];
  }
};

/** "Asked for 12 approvals", atau null kalau cukup memakai isi kartu terakhir. */
export const kalimatRentetan = (r: TRingkasRentetan | null | undefined, t: TTerjemah): string | null => {
  if (!r || r.jumlah < 2) return null;
  const [kunci, isi] = kunciKalimat("preview", r);
  return t(kunci, isi);
};

// --- bunyi ------------------------------------------------------------------

/** Kartu berikutnya dalam rentetan yang sama diam selama jaraknya di bawah ini... */
export const DIAM_ANTAR_KARTU_MS = 3 * 60 * 1000;
/** ...tapi tidak lebih lama dari ini sejak bunyi terakhir. */
export const DIAM_PALING_LAMA_MS = 10 * 60 * 1000;

export type TJalurKabar = "obrolan" | "inbox";
type TJejak = { terakhir: number; bunyi: number; pemilik: TJalurKabar };

/**
 * Kartu PERTAMA berbunyi seketika; sisanya dalam rentetan yang sama hanya
 * memperbarui kartu pemberitahuan yang sudah ada.
 *
 * Satu persetujuan tiba lewat DUA jalur (kartu obrolan dan baris inbox). Yang
 * lebih dulu tiba jadi pemilik rentetannya; jalur satunya tidak memberi tahu
 * hal yang sama untuk kedua kali.
 */
export const buatPenjagaBunyi = () => {
  const jejak = new Map<string, TJejak>();
  return (pelaku: string, golongan: TGolonganKartu, jalur: TJalurKabar, sekarang = Date.now()) => {
    const kunci = `${pelaku}|${golongan}`;
    const lalu = jejak.get(kunci);
    if (!lalu || sekarang - lalu.terakhir > DIAM_ANTAR_KARTU_MS || sekarang - lalu.bunyi > DIAM_PALING_LAMA_MS) {
      jejak.set(kunci, { terakhir: sekarang, bunyi: sekarang, pemilik: jalur });
      return "bunyi" as const;
    }
    if (lalu.pemilik !== jalur) return "abaikan" as const;
    lalu.terakhir = sekarang;
    return "perbarui" as const;
  };
};

/** Satu untuk seluruh tab: halaman Obrolan dan penjaga berbagi jejak yang sama. */
export const penjagaBunyi = buatPenjagaBunyi();
