/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: riwayat work item yang rinci
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

// Fungsi murni untuk baris riwayat: tanpa DOM, tanpa store, supaya bisa dites.

/** Penanda baris deskripsi yang `new_value`-nya isi terakhir (`KOMENTAR_DESKRIPSI_AKHIR` di API). */
export const KOMENTAR_DESKRIPSI_AKHIR = "edited the description";

const ENTITAS: Record<string, string> = {
  "&nbsp;": " ",
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
  "&#x27;": "'",
};

/**
 * Membuang tag sampai tidak ada yang tersisa. Satu kali `replace` bisa menyisakan tag baru
 * dari potongan yang bersambung ("<scr<b>ipt>"), jadi diulang sampai stabil. Sisa "<" yang
 * langsung diikuti huruf atau "/" (tag yang tidak ditutup) ikut dibuang. Hasilnya teks polos
 * untuk React (selalu di-escape), bukan HTML.
 */
const buangTag = (teks: string): string => {
  let sebelumnya: string;
  let hasil = teks;
  do {
    sebelumnya = hasil;
    hasil = hasil.replace(/<[^<>]*>/g, "");
  } while (hasil !== sebelumnya);
  return hasil.replace(/<(?=[a-z/!?])/gi, "");
};

/** Teks polos dari HTML editor: tag dibuang, blok jadi spasi, entitas umum diurai. */
export const teksDariHtml = (html: string | null | undefined): string => {
  if (!html) return "";
  const tanpaTag = html
    .replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, " ")
    .replace(/<mention-component[^>]*entity_name="([^"]*)"[^>]*>(?:<\/mention-component>)?/gi, " @$1 ")
    .replace(/<(image-component|img)[^>]*>(?:<\/image-component>)?/gi, " [image] ")
    .replace(/<\/?(p|div|li|ul|ol|h[1-6]|br|blockquote|pre|tr|td|th)[^>]*>/gi, " ");
  return buangTag(buangTag(tanpaTag).replace(/&[#a-z0-9]+;/gi, (entitas) => ENTITAS[entitas.toLowerCase()] ?? entitas))
    .replace(/\s+/g, " ")
    .trim();
};

export type TRingkasanTeks =
  | { jenis: "sama" }
  | { jenis: "diisi"; ditambah: string }
  | { jenis: "dikosongkan"; dihapus: string }
  | { jenis: "diubah"; dihapus: string; ditambah: string };

const potong = (teks: string, batas: number, dari: "awal" | "akhir") => {
  if (teks.length <= batas) return teks;
  return dari === "awal" ? `${teks.slice(0, batas).trimEnd()}…` : `…${teks.slice(-batas).trimStart()}`;
};

/** Posisi `i` ada di batas kata: awal/akhir teks, atau bersebelahan dengan spasi. */
const batasKata = (teks: string, i: number) => i <= 0 || i >= teks.length || teks[i - 1] === " " || teks[i] === " ";

/**
 * Ringkasan sebelum/sesudah dua teks: hanya bagian yang berbeda (awalan dan akhiran
 * yang sama dibuang), dipotong ke `batas` karakter. Batas potong digeser ke spasi
 * terdekat supaya tidak memenggal kata.
 */
export const ringkasPerubahanTeks = (sebelum: string, sesudah: string, batas = 120): TRingkasanTeks => {
  if (sebelum === sesudah) return { jenis: "sama" };
  if (!sebelum) return { jenis: "diisi", ditambah: potong(sesudah, batas, "awal") };
  if (!sesudah) return { jenis: "dikosongkan", dihapus: potong(sebelum, batas, "awal") };

  let awal = 0;
  const maksAwal = Math.min(sebelum.length, sesudah.length);
  while (awal < maksAwal && sebelum[awal] === sesudah[awal]) awal++;
  let akhir = 0;
  while (akhir < maksAwal - awal && sebelum[sebelum.length - 1 - akhir] === sesudah[sesudah.length - 1 - akhir])
    akhir++;
  // Mundur ke batas kata (di KEDUA teks) supaya potongan terbaca utuh.
  while (awal > 0 && !(batasKata(sebelum, awal) && batasKata(sesudah, awal))) awal--;
  while (akhir > 0 && !(batasKata(sebelum, sebelum.length - akhir) && batasKata(sesudah, sesudah.length - akhir)))
    akhir--;

  const dihapus = sebelum.slice(awal, sebelum.length - akhir).trim();
  const ditambah = sesudah.slice(awal, sesudah.length - akhir).trim();
  if (!dihapus && !ditambah) return { jenis: "sama" };
  return { jenis: "diubah", dihapus: potong(dihapus, batas, "awal"), ditambah: potong(ditambah, batas, "awal") };
};

/**
 * Nama berkas dari nilai baris lampiran. Baris baru menyimpan namanya; baris lama
 * menyimpan alamat penyimpanan (`<workspace>/<32 hex>-<nama>`, kadang URL penuh).
 */
export const namaLampiranDariNilai = (nilai: string | null | undefined): string => {
  if (!nilai) return "";
  const tanpaKueri = nilai.split(/[?#]/)[0] ?? "";
  const segmen = tanpaKueri.replace(/\/+$/, "").split("/").pop() ?? "";
  let nama = segmen;
  try {
    nama = decodeURIComponent(segmen);
  } catch {
    // biarkan apa adanya
  }
  return nama.replace(/^[0-9a-f]{32}-/i, "");
};

/** Label tipe berkas yang pendek: ekstensi nama, atau bagian akhir tipe MIME. */
export const labelTipeBerkas = (nama: string, tipe?: string | null): string => {
  const ekstensi = nama.includes(".") ? nama.split(".").pop() : undefined;
  if (ekstensi && ekstensi.length <= 5) return ekstensi.toUpperCase();
  const bagian = tipe?.split("/").pop();
  return bagian ? bagian.toUpperCase() : "";
};

/** Ukuran berkas yang terbaca: B, KB, MB, GB dengan satu desimal di atas 1 MB. */
export const ukuranBerkas = (byte: number | null | undefined): string => {
  if (byte === null || byte === undefined || !Number.isFinite(byte) || byte < 0) return "";
  if (byte < 1024) return `${byte} B`;
  if (byte < 1024 * 1024) return `${Math.round(byte / 1024)} KB`;
  if (byte < 1024 * 1024 * 1024) return `${(byte / (1024 * 1024)).toFixed(1).replace(/\.0$/, "")} MB`;
  return `${(byte / (1024 * 1024 * 1024)).toFixed(1).replace(/\.0$/, "")} GB`;
};

/** Alamat yang aman dijadikan `href`: hanya http(s) dan mailto. Selain itu ditampilkan sebagai teks. */
export const hrefAman = (url: string | null | undefined): string | undefined => {
  if (!url) return undefined;
  const bersih = url.trim();
  return /^(https?:\/\/|mailto:)/i.test(bersih) ? bersih : undefined;
};
