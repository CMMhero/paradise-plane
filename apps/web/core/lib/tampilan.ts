/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: preferensi tampilan (KEP-64)
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * Membaca `profile.theme` lewat registri `TAMPILAN` (@plane/types) dan
 * menuliskannya ke <html>. Semua efek visualnya hidup di
 * `packages/tailwind-config/paradise-tampilan.css`.
 */

import { KUNCI_TAMPILAN, TAMPILAN, TAMPILAN_PABRIK } from "@plane/types";
import type { IUserTheme, TKunciTampilan, TTampilan } from "@plane/types";

/**
 * Lightness aksen kustom per pita hue 30 derajat, supaya teks putih di atas
 * tombol utama tetap >= 4,5:1 (WCAG AA) pada chroma 0,15. Biru-hijau (150-239)
 * paling terang di mata, jadi paling gelap; merah dan magenta boleh paling
 * terang. Dihitung dari OKLCH ke sRGB (dipotong ke gamut) dengan sasaran 4,6
 * supaya ada sisa; tests/tampilan.test.ts memeriksa ulang tiap hue 0..359.
 */
export const TERANG_RONA: readonly number[] = [0.58, 0.57, 0.56, 0.55, 0.54, 0.52, 0.52, 0.52, 0.55, 0.56, 0.57, 0.58];
export const CHROMA_RONA = 0.15;

export const terangRona = (rona: number): number => TERANG_RONA[Math.floor((((rona % 360) + 360) % 360) / 30)];

const sah = <K extends TKunciTampilan>(kunci: K, nilai: unknown): nilai is TTampilan[K] => {
  const aturan = TAMPILAN[kunci];
  if (aturan.jenis === "rona")
    return typeof nilai === "number" && Number.isInteger(nilai) && nilai >= aturan.min && nilai <= aturan.max;
  return (aturan.nilai as readonly unknown[]).includes(nilai);
};

/** Baca preferensi dari profil; nilai kosong atau tak dikenal jatuh ke pabrik. */
export function bacaTampilan(theme: Partial<IUserTheme> | undefined): TTampilan {
  const hasil = { ...TAMPILAN_PABRIK };
  for (const kunci of KUNCI_TAMPILAN) {
    const nilai = theme?.[kunci];
    if (sah(kunci, nilai)) Object.assign(hasil, { [kunci]: nilai });
  }
  return hasil;
}

/** Tulis atribut `data-*` (dan variabel rona) di <html>. Nilai pabrik = atribut dicabut. */
export function terapkanTampilan(tampilan: TTampilan, root: HTMLElement = document.documentElement): void {
  for (const kunci of KUNCI_TAMPILAN) {
    const aturan = TAMPILAN[kunci];
    const pabrik = tampilan[kunci] === aturan.pabrik;
    if (aturan.jenis === "rona") {
      if (pabrik) {
        root.style.removeProperty("--rona");
        root.style.removeProperty("--rona-l");
      } else {
        root.style.setProperty("--rona", String(tampilan.rona));
        root.style.setProperty("--rona-l", String(terangRona(tampilan.rona)));
      }
    } else if (aturan.atribut) {
      if (pabrik) root.removeAttribute(aturan.atribut);
      else root.setAttribute(aturan.atribut, String(tampilan[kunci]));
    }
  }
}

/** Sidik nilai tampilan untuk dependensi efek: store mengubah objek `theme` di tempat. */
export const sidikTampilan = (theme: Partial<IUserTheme> | undefined): string =>
  KUNCI_TAMPILAN.map((k) => String(theme?.[k] ?? "")).join("|");
