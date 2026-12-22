/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vite-plus/test";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const CHAT = "app/(all)/[workspaceSlug]/(projects)/chat/";

describe("chat overflow on narrow screens", () => {
  it("keeps the header call buttons from being squeezed out by long names", () => {
    const page = read(`${CHAT}page.tsx`);
    expect(page).toContain('"ml-auto flex shrink-0 items-center gap-1"');
  });

  it("keeps the composer controls fixed and caps the textarea by dvh", () => {
    const kotak = read(`${CHAT}kotak-tulis.tsx`);
    expect(kotak).toContain("max-h-[35dvh]");
    expect(kotak).toContain('className="shrink-0"');
    expect(kotak).toContain("size-9 shrink-0");
  });

  it("caps mention and reference pickers to the viewport height", () => {
    expect(read(`${CHAT}pemilih-sebut.tsx`)).toContain("max-h-[min(16rem,40dvh)]");
    expect(read(`${CHAT}pemilih-rujukan.tsx`)).toContain("max-h-[min(16rem,40dvh)]");
  });

  it("wraps long words in cards and reply quotes", () => {
    expect(read(`${CHAT}kartu/kartu-tugas.tsx`)).toContain("[overflow-wrap:anywhere]");
    expect(read(`${CHAT}kartu/kartu-pesan.tsx`)).toContain("[overflow-wrap:anywhere]");
    expect(read(`${CHAT}kutipan-balasan.tsx`)).toContain("[overflow-wrap:anywhere]");
  });

  it("keeps bubbles inside the column", () => {
    const g = read(`${CHAT}gelembung.tsx`);
    expect(g).toContain("max-w-[85%] min-w-0");
  });
});
