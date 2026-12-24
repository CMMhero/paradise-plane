/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: DM dari lobby Plaza
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * DM yang baru masuk, untuk permukaan lain yang ingin menampilkannya sendiri
 * (lobby Plaza menampilkannya sebagai gelembung dari avatar pengirim). Selama
 * ada pendengar, PenjagaNotifikasi tidak memasang kartunya sendiri untuk DM,
 * supaya satu pesan tidak tampil dua kali. Bunyinya tetap dari penjaga.
 */

import type { TPercakapan } from "@/services/chat.service";

/** Satu DM yang baru masuk. `dari` = id pengirim. */
export type TDmMasuk = {
  dari: string;
  ruang: string;
  isi: string;
  pada: string | null;
  rentetan?: TPercakapan["rentetan"];
};

const pendengar = new Set<(dm: TDmMasuk) => void>();
/** Penanda pesan yang sudah disiarkan: dua pemakai hook yang sama tidak menyiarkannya dua kali. */
const sudah = new Set<string>();

export const dengarDmMasuk = (fn: (dm: TDmMasuk) => void): (() => void) => {
  pendengar.add(fn);
  return () => {
    pendengar.delete(fn);
  };
};

export const adaPendengarDm = (): boolean => pendengar.size > 0;

/** Siarkan sekali per pesan, berapa kali pun dipanggil. */
export const siarkanDmMasuk = (dm: TDmMasuk): void => {
  const penanda = `${dm.ruang}|${dm.pada ?? ""}`;
  if (sudah.has(penanda)) return;
  sudah.add(penanda);
  pendengar.forEach((fn) => fn(dm));
};

/** Jejak per ruang DM: waktu pesan terakhirnya. */
export type TJejakDm = Map<string, string | null>;

export const jejakDm = (baris: readonly TPercakapan[]): TJejakDm =>
  new Map(baris.filter((b) => b.lawan_bicara).map((b) => [b.id, b.pesan_terakhir_pada]));

/**
 * DM yang masuk di antara dua tarikan daftar percakapan: ruang DM yang pesan
 * terakhirnya berganti (atau baru muncul), bukan kiriman saya, dan masih belum
 * dibaca. Tarikan pertama (`sebelum` kosong) tidak menghasilkan apa pun, sama
 * seperti penjaga: membuka aplikasi dengan tumpukan lama bukan kejadian baru.
 */
export const dmBaru = (sebelum: TJejakDm | null, baris: readonly TPercakapan[], sayaId?: string): TDmMasuk[] => {
  if (!sebelum) return [];
  return baris
    .filter(
      (b): b is TPercakapan & { lawan_bicara: string } =>
        !!b.lawan_bicara &&
        b.lawan_bicara !== sayaId &&
        !b.dari_saya &&
        b.belum_dibaca > 0 &&
        sebelum.get(b.id) !== b.pesan_terakhir_pada
    )
    .map((b) => ({ dari: b.lawan_bicara, ruang: b.id, isi: b.isi, pada: b.pesan_terakhir_pada, rentetan: b.rentetan }));
};
