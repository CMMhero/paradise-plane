/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: registri preferensi tampilan (KEP-64)
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * Satu baris per pilihan tampilan: nilai sah, bawaan pabrik, dan atribut di
 * <html> yang membawanya ke CSS (`packages/tailwind-config/paradise-tampilan.css`).
 * Menambah pilihan = menambah satu baris di sini, satu blok CSS, dan cerminnya
 * di `GAYA_SAH`/`GAYA_PABRIK` (apps/api/plane/utils/bawaan_member.py). Tes
 * apps/web/tests/tampilan.test.ts menjaga keduanya tetap sama.
 *
 * Semua disimpan di `profile.theme` (JSONField, tanpa migrasi). Nilai pabrik
 * TIDAK ditulis sebagai atribut, jadi CSS cukup menangani penyimpangan.
 */

type TAturanPilihan<V extends string> = {
  jenis: "pilihan";
  nilai: readonly V[];
  pabrik: V;
  /** Atribut di <html>; null = dibaca kode (mis. halaman awal), bukan CSS. */
  atribut: `data-${string}` | null;
};

/** Hue aksen kustom 0..359, ditulis sebagai variabel CSS `--rona` dan `--rona-l`. */
type TAturanRona = { jenis: "rona"; min: number; max: number; pabrik: number };

const pilihan = <const V extends string>(
  nilai: readonly V[],
  pabrik: NoInfer<V>,
  atribut: `data-${string}` | null
): TAturanPilihan<V> => ({ jenis: "pilihan", nilai, pabrik, atribut });

export const TAMPILAN = {
  skema: pilihan(["bara", "senja", "sumi", "hutan", "netral", "kustom"], "bara", "data-skema"),
  rona: { jenis: "rona", min: 0, max: 359, pabrik: 210 } satisfies TAturanRona,
  font: pilihan(
    [
      "jakarta",
      "inter",
      "geist",
      "figtree",
      "bricolage",
      "archivo",
      "sora",
      "shantell",
      "jetbrains",
      "serif",
      "sistem",
    ],
    "jakarta",
    "data-font"
  ),
  gerak: pilihan(["halus", "kurangi"], "halus", "data-gerak"),
  kepadatan: pilihan(["lega", "bawaan", "rapat"], "bawaan", "data-kepadatan"),
  ukuran_teks: pilihan(["s", "m", "l", "xl"], "m", "data-ukuran-teks"),
  sudut: pilihan(["tajam", "lembut", "bulat"], "lembut", "data-sudut"),
  pola: pilihan(["polos", "titik", "cetak_biru"], "polos", "data-pola"),
  halaman_awal: pilihan(["home", "your_work", "inbox"], "home", null),
};

type TRegistri = typeof TAMPILAN;
export type TKunciTampilan = keyof TRegistri;
export type TTampilan = {
  [K in TKunciTampilan]: TRegistri[K] extends TAturanPilihan<infer V> ? V : number;
};
export type TKunciPilihan = {
  [K in TKunciTampilan]: TRegistri[K] extends TAturanPilihan<string> ? K : never;
}[TKunciTampilan];

export type TTampilanSkema = TTampilan["skema"];
export type TTampilanFont = TTampilan["font"];
export type TTampilanGerak = TTampilan["gerak"];
export type TTampilanHalamanAwal = TTampilan["halaman_awal"];

export const KUNCI_TAMPILAN = Object.keys(TAMPILAN) as TKunciTampilan[];

export const TAMPILAN_PABRIK = Object.fromEntries(KUNCI_TAMPILAN.map((k) => [k, TAMPILAN[k].pabrik])) as TTampilan;

export const KUNCI_PILIHAN = KUNCI_TAMPILAN.filter((k): k is TKunciPilihan => TAMPILAN[k].jenis === "pilihan");
