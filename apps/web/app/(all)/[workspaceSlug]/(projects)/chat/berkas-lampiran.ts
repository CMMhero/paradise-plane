/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: lampiran Obrolan (aturan murni)
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * Tanpa impor apa pun supaya bisa diperiksa lewat tsx (berkas-lampiran.check.ts).
 * Membaca berkas dari tempel dan seret ada di core/lib/file-intake.
 */

/** Bawaan; batas hidup dibaca dari `paradise_limits.chat_attachments_max` instance. */
export const BATAS_LAMPIRAN = 5;

export type TPenolakan = { jenis: "terlalu-besar" | "terlalu-banyak"; nama: string };

/** Pilah berkas: mana yang boleh naik, mana yang ditolak dan kenapa. Murni, diuji. */
export function pilahBerkas(
  berkas: File[],
  sudahAda: number,
  maksUkuran: number,
  maksJumlah: number = BATAS_LAMPIRAN
): { terima: File[]; tolak: TPenolakan[] } {
  const terima: File[] = [];
  const tolak: TPenolakan[] = [];
  for (const f of berkas) {
    if (f.size > maksUkuran) tolak.push({ jenis: "terlalu-besar", nama: f.name });
    else if (sudahAda + terima.length >= maksJumlah) tolak.push({ jenis: "terlalu-banyak", nama: f.name });
    else terima.push(f);
  }
  return { terima, tolak };
}
