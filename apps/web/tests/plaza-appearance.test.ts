/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: Display Plaza mengikuti tampilan orangnya
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * Layar yang dipasangkan tidak punya sesi Space, jadi Plaza menyimpan salinan
 * tampilan pemiliknya (`appearance` di papan). Daftar nilai salinan itu
 * disalin ke kontrak Plaza; tes ini gagal bila registri `TAMPILAN` berubah
 * tanpa kontraknya (atau tabel lightness rona) ikut berubah.
 */

import { describe, expect, it } from "vite-plus/test";
import { KUNCI_PILIHAN, TAMPILAN } from "@plane/types";
import { TERANG_RONA } from "@/lib/tampilan";
import {
  Appearance,
  APPEARANCE_VALUES,
  TERANG_RONA as TERANG_PLAZA,
} from "../../../packages/plaza-contracts/src/appearance";

describe("kontrak appearance Plaza sama dengan registri TAMPILAN", () => {
  const pilihan = KUNCI_PILIHAN.filter((k) => TAMPILAN[k].atribut !== null);

  it.each(pilihan)("nilai %s", (kunci) => {
    expect([...APPEARANCE_VALUES[kunci as keyof typeof APPEARANCE_VALUES]]).toEqual([...TAMPILAN[kunci].nilai]);
  });

  it("kunci yang dibawa = kunci berat atribut + tema", () => {
    expect(Object.keys(Appearance.shape).toSorted()).toEqual([...pilihan, "rona", "tema"].toSorted());
  });

  it("batas rona", () => {
    expect(Appearance.safeParse({ rona: TAMPILAN.rona.max }).data?.rona).toBe(TAMPILAN.rona.max);
    expect(Appearance.safeParse({ rona: TAMPILAN.rona.max + 1 }).data?.rona).toBeUndefined();
  });

  it("tabel lightness rona sama", () => {
    expect([...TERANG_PLAZA]).toEqual([...TERANG_RONA]);
  });
});
