/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: kartu profil tidak meluap di layar sempit
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vite-plus/test";

const source = readFileSync(new URL("./member-profile-card.tsx", import.meta.url), "utf8");

describe("MemberProfileCard di layar sempit", () => {
  it("panel dibatasi lebar viewport dan bisa digulir", () => {
    expect(source).toContain("w-72 max-w-[calc(100vw-1rem)]");
    expect(source).toContain("overflow-x-hidden overflow-y-auto");
    expect(source).not.toMatch(/FRAMED_PANEL_CLASS =\s*"[^"]*overflow-hidden/);
  });

  it("nama, email, dan unit boleh patah di mana saja", () => {
    expect(source.match(/\[overflow-wrap:anywhere\]/g)?.length).toBeGreaterThanOrEqual(3);
  });

  it("avatar tidak menyusut dan teks header bisa menyusut", () => {
    expect(source).toContain('<div className="shrink-0">{avatar}</div>');
    expect(source).toContain('className="min-w-0 flex-1"');
  });
});
