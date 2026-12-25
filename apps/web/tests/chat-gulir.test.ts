/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: gulir percakapan
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { describe, expect, it } from "vite-plus/test";
import { pesanSesudah } from "@/app/(all)/[workspaceSlug]/(projects)/chat/gulir-hitung";

const p = (id: string, pengirim: string | null = "ani") => ({ id, pengirim });

describe("pesanSesudah", () => {
  it("menghitung pesan orang lain sesudah yang terakhir dilihat", () => {
    expect(pesanSesudah([p("1"), p("2"), p("3")], "1", "budi")).toEqual({ jumlah: 2, milikSaya: false });
    expect(pesanSesudah([p("1"), p("2")], "2", "budi")).toEqual({ jumlah: 0, milikSaya: false });
  });

  it("satu halaman yang penuh: jumlahnya tetap, pesan barunya tetap terhitung", () => {
    const halaman = Array.from({ length: 50 }, (_, i) => p(String(i)));
    const berikut = [...halaman.slice(1), p("50")];
    expect(berikut).toHaveLength(halaman.length);
    expect(pesanSesudah(berikut, "49", "budi")).toEqual({ jumlah: 1, milikSaya: false });
  });

  it("kiriman sendiri dikenali, kanal sistem (tanpa pengirim) dihitung", () => {
    expect(pesanSesudah([p("1"), p("2", "budi")], "1", "budi")).toEqual({ jumlah: 0, milikSaya: true });
    expect(pesanSesudah([p("1"), p("2", null)], "1", "budi")).toEqual({ jumlah: 1, milikSaya: false });
  });

  it("pesan terakhir yang dihapus tidak menghitung seluruh halaman", () => {
    expect(pesanSesudah([p("1"), p("2"), p("4")], "3", "budi").jumlah).toBe(1);
  });
});
