/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vite-plus/test";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const R = "app/(all)/[workspaceSlug]/(projects)";
const WRAP = "[overflow-wrap:anywhere]";

describe("paradise pages: wide tables scroll inside their own wrapper", () => {
  it.each([
    ["core/components/dashboard-divisi/tampilan-rinci.tsx", "min-w-[640px]"],
    [`${R}/tugas-lintas-divisi/page.tsx`, "min-w-[720px]"],
    ["core/components/kinerja/tabel-metrik.tsx", "min-w-max"],
  ])("%s keeps %s under an overflow-x-auto wrapper", (file, minW) => {
    const src = read(file);
    expect(src).toContain(minW);
    expect(src).toContain('<div className="overflow-x-auto');
  });

  it("laporan-progres tables scroll via the propel Table wrapper and the frame cannot widen the page", () => {
    const src = read("core/components/laporan-progres/tabel.tsx");
    expect(src).toContain('const frame = "max-w-full min-w-0 overflow-hidden');
    expect(src).toContain("min-w-[44rem]");
    expect(read("../../packages/propel/src/table/core.tsx")).toContain("overflow-auto");
  });
});

describe("paradise pages: long names wrap instead of overflowing", () => {
  it("wraps names in the division table and cross-division table", () => {
    expect(read("core/components/dashboard-divisi/tampilan-rinci.tsx")).toContain(WRAP);
    const t = read(`${R}/tugas-lintas-divisi/page.tsx`);
    expect(t).toContain(`max-w-[20rem] px-3 py-2 ${WRAP}`);
    expect(t).toContain(WRAP);
  });

  it("wraps laporan-progres cell text", () => {
    const src = read("core/components/laporan-progres/tabel.tsx");
    expect(src.match(/overflow-wrap:anywhere/g)?.length).toBeGreaterThanOrEqual(5);
  });

  it("wraps wiki titles, descriptions and chips", () => {
    expect(read(`${R}/wiki/folder.tsx`)).toContain(`mt-1 max-w-3xl text-13 ${WRAP} text-tertiary`);
    expect(read(`${R}/wiki/materi.tsx`)).toContain("flex max-w-full flex-wrap items-center gap-2");
    expect(read(`${R}/wiki/materi-departemen.tsx`)).toContain(WRAP);
    expect(read(`${R}/wiki/trash.tsx`)).toContain(WRAP);
  });
});

describe("paradise pages: stat tiles and rows stay inside phones", () => {
  it("kinerja tiles collapse to one column below 26rem and wrap big numbers", () => {
    const src = read("core/components/kinerja/ubin-metrik.tsx");
    expect(src).toContain("grid-cols-1");
    expect(src).toContain("min-[26rem]:grid-cols-2");
    expect(src).toContain("tabular-nums");
    expect(src).toContain(WRAP);
  });

  it("kinerja workload bars never let the track or count column force overflow", () => {
    expect(read("core/components/kinerja/beban-kerja.tsx")).toContain(
      "grid-cols-[minmax(0,6.5rem)_minmax(0,1fr)_minmax(2.5rem,auto)]"
    );
  });

  it("pengumuman post header wraps and the sender name truncates", () => {
    const src = read(`${R}/pengumuman/page.tsx`);
    expect(src).toContain("flex flex-wrap items-center gap-x-2 gap-y-1");
    expect(src).toContain("min-w-0 flex-1 basis-28 truncate");
  });

  it("pengumuman editor footers wrap", () => {
    const src = read(`${R}/pengumuman/penyunting.tsx`);
    expect(src).toContain("flex flex-wrap items-center justify-between gap-2");
    expect(src).toContain("flex flex-wrap items-center justify-end gap-2");
  });
});
