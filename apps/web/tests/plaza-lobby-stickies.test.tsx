/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: blok sticky di meja lobby Plaza
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * `LobbyStickyNotes` (lobby-stickies.tsx) memasang widget stickies Space sendiri:
 * header aksi (cari, Tambah sticky) dan daftar sticky bertahap.
 */

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vite-plus/test";
import { LobbyStickyNotes } from "@/components/plaza/lobby-stickies";

vi.mock("@plane/i18n", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock("@/components/stickies/widget", () => ({ StickiesActions: () => <div data-test="aksi" /> }));
vi.mock("@/components/stickies/layout/stickies-infinite", () => ({
  StickiesInfinite: () => <div data-test="daftar" />,
}));

describe("LobbyStickyNotes", () => {
  it("memasang aksi dan daftar stickies Space di bawah judulnya", () => {
    const html = renderToStaticMarkup(<LobbyStickyNotes onClose={() => {}} />);
    expect(html).toContain("stickies.title");
    expect(html.indexOf('data-test="aksi"')).toBeGreaterThan(html.indexOf("stickies.title"));
    expect(html.indexOf('data-test="daftar"')).toBeGreaterThan(html.indexOf('data-test="aksi"'));
  });
});
