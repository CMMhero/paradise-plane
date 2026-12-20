/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: preferensi tampilan (KEP-64)
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * Membaca `profile.theme` lewat registri `TAMPILAN` (@plane/types) dan
 * menuliskannya ke <html>. Semua efek visualnya hidup di
 * `packages/tailwind-config/paradise-tampilan.css`.
 *
 * Dipakai web dan God Mode (apps/admin), supaya pilihan tampilan seseorang
 * terlihat sama di keduanya. Dulu tinggal di apps/web/core/lib/tampilan.ts.
 */

import { KUNCI_TAMPILAN, TAMPILAN, TAMPILAN_PABRIK } from "@plane/types";
import type { IUserTheme, TKunciTampilan, TTampilan } from "@plane/types";

/**
 * Lightness aksen kustom per pita hue 30 derajat. Biru-hijau (150-239) paling
 * terang di mata, jadi paling gelap; merah dan magenta boleh paling terang.
 *
 * Nilainya dicari dari token CSS yang sungguhan dipakai (bukan putih murni):
 * teks `--txt-on-color` di tombol utama, dan teks aksen (`--txt-accent-primary`,
 * `--txt-link-primary`) di kanvas, surface-1/2 dan layer-1/2/3 yang bernuansa
 * aksen. Sasarannya 4,55 supaya ada sisa dari 4,5. tests/tampilan.test.ts
 * mengukur ulang tiap hue 0..359, terang dan gelap.
 *
 * Hanya mode terang yang butuh tabel. Di mode gelap tombol utama memakai
 * `--brand-500` (paradise.css), yang tidak bergantung pada lightness ini.
 */
export const TERANG_RONA: readonly number[] = [0.53, 0.52, 0.51, 0.5, 0.5, 0.48, 0.47, 0.48, 0.5, 0.52, 0.53, 0.53];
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
