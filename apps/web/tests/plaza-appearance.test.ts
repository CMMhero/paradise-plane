/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: Display Plaza mengikuti tampilan orangnya
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * Layar yang dipasangkan dan halaman publik tidak punya sesi Space, jadi Plaza
 * menyimpan salinan tampilan pemiliknya. Daftar nilai salinan itu disalin ke
 * kontrak Plaza; tes ini gagal bila registri `TAMPILAN` berubah tanpa
 * kontraknya (atau tabel lightness rona) ikut berubah.
 */

import { describe, expect, it } from "vite-plus/test";
import { KUNCI_PILIHAN, TAMPILAN } from "@plane/types";
import { TERANG_RONA } from "@/lib/tampilan";

// Dinamis lewat variabel: berkas ini milik paket lain, dan memasukkannya ke program TypeScript
// apps/web memicu TS6307 (proyek komposit). Tipenya cukup ditulis di sini.
type KontrakAppearance = {
  Appearance: { shape: Record<string, unknown>; safeParse: (v: unknown) => { data?: { rona?: number } } };
  APPEARANCE_VALUES: Record<string, readonly string[]>;
  TERANG_RONA: readonly number[];
};
const jalur = new URL("../../../packages/plaza-contracts/src/appearance.ts", import.meta.url).href;
const {
  Appearance,
  APPEARANCE_VALUES,
  TERANG_RONA: TERANG_PLAZA,
} = (await import(/* @vite-ignore */ jalur)) as KontrakAppearance;

describe("kontrak appearance Plaza sama dengan registri TAMPILAN", () => {
  const pilihan: string[] = KUNCI_PILIHAN.filter((k) => TAMPILAN[k].atribut !== null);

  it.each(pilihan)("nilai %s", (kunci) => {
    expect([...APPEARANCE_VALUES[kunci]!]).toEqual([
      ...(TAMPILAN as unknown as Record<string, { nilai: readonly string[] }>)[kunci]!.nilai,
    ]);
  });

  it("kunci yang dibawa = kunci berattribut + rona + tema", () => {
    expect(new Set(Object.keys(Appearance.shape))).toEqual(new Set([...pilihan, "rona", "tema"]));
  });

  it("batas rona", () => {
    expect(Appearance.safeParse({ rona: TAMPILAN.rona.max }).data?.rona).toBe(TAMPILAN.rona.max);
    expect(Appearance.safeParse({ rona: TAMPILAN.rona.max + 1 }).data?.rona).toBeUndefined();
  });

  it("tabel lightness rona sama", () => {
    expect([...TERANG_PLAZA]).toEqual([...TERANG_RONA]);
  });
});
