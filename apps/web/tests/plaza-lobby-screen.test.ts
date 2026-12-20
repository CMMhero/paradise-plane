/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: Screen dan file share NAS di lobby Plaza
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * Bagian murni adaptor Screen (lobby-screen-map.ts): daftar tujuan, allowlist alamat,
 * dan pemetaan API NAS SAP Export.
 */

import { describe, expect, it } from "vite-plus/test";
import {
  aplikasiLayar,
  folderNas,
  halamanLayar,
  kodeGalatNas,
  terimaAlamat,
  urlNas,
} from "@/components/plaza/lobby-screen-map";
import type { TAplikasiSaya } from "@/services/aplikasi-saya.service";

const ASAL = "https://space.contoh.test";

const app = (slug: string, base_url: string): TAplikasiSaya => ({
  slug,
  name: slug.toUpperCase(),
  description: "",
  base_url,
  logo_url: `/auth/oidc/apps/${slug}/logo.svg`,
  role: "member",
  role_label: "Member",
});

const aplikasi = [
  app("inquiry", "https://inquiry.contoh.test"),
  app("plaza", "https://space.contoh.test/plaza"),
  app("rusak", "javascript:alert(1)"),
];

describe("aplikasiLayar", () => {
  it("membingkai aplikasi di asal lain, melewati Plaza (asal Space) dan URL yang tidak sah", () => {
    expect(aplikasiLayar(aplikasi, { apiBase: "https://api.contoh.test", asal: ASAL })).toEqual([
      {
        id: "app:inquiry",
        title: "INQUIRY",
        url: "https://inquiry.contoh.test",
        group: "app",
        frame: "try",
        description: null,
        icon: "https://api.contoh.test/auth/oidc/apps/inquiry/logo.svg",
      },
    ]);
  });
});

describe("halamanLayar", () => {
  it("halaman Space tidak pernah dibingkai (X-Frame-Options: DENY)", () => {
    expect(halamanLayar([{ kunci: "wiki", judul: "Wiki", path: "/acme/wiki" }])).toEqual([
      { id: "space:wiki", title: "Wiki", url: "/acme/wiki", group: "space", frame: "never" },
    ]);
  });
});

describe("terimaAlamat", () => {
  const daftar = [
    ...aplikasiLayar(aplikasi, { apiBase: "", asal: ASAL }),
    ...halamanLayar([{ kunci: "wiki", judul: "Wiki", path: "/acme/wiki" }]),
  ];
  const terima = (masukan: string) => terimaAlamat(masukan, { slug: "acme", asal: ASAL, daftar });

  it("tujuan di daftar dan rute Space di bawah workspace ini", () => {
    expect(terima("/acme/wiki")?.id).toBe("space:wiki");
    expect(terima("/acme/browse/WH-12/")).toMatchObject({ url: "/acme/browse/WH-12/", frame: "never" });
    expect(terima(`${ASAL}/acme/chat?x=1`)).toMatchObject({ url: "/acme/chat?x=1", group: "space" });
  });

  it("tautan dalam ke aplikasi internal milik orangnya tetap berbingkai", () => {
    expect(terima("https://inquiry.contoh.test/stock?q=flange")).toMatchObject({
      id: "app:inquiry",
      url: "https://inquiry.contoh.test/stock?q=flange",
      frame: "try",
    });
  });

  it("menolak situs luar, workspace lain, skema lain dan trik protokol-relatif", () => {
    for (const masukan of [
      "https://evil.test/login",
      "https://inquiry.contoh.test.evil.test/",
      "/lain/wiki",
      `${ASAL}/admin`,
      "//evil.test",
      "/\\evil.test",
      "javascript:alert(1)",
      "data:text/html,hi",
      "/acme/\twiki",
      "",
    ])
      expect(terima(masukan), masukan).toBeNull();
  });
});

describe("NAS SAP Export", () => {
  it("URL API: tanpa path = folder awal share", () => {
    expect(urlNas("https://sap-export.contoh.test", "list", null)).toBe("https://sap-export.contoh.test/api/nas/list");
    expect(urlNas("https://sap-export.contoh.test/", "file", "Ekspor/stok des.xlsx")).toBe(
      "https://sap-export.contoh.test/api/nas/file?path=Ekspor%2Fstok+des.xlsx"
    );
  });

  it("kode galat dari status", () => {
    expect(kodeGalatNas(401)).toBe("signin");
    expect(kodeGalatNas(403)).toBe("denied");
    expect(kodeGalatNas(502)).toBe("failed");
  });

  it("memetakan jawaban list: path per entri, ukuran folder null, nama aneh dibuang", () => {
    const folder = folderNas({
      share: "//nas/data",
      path: "Ekspor/2026/",
      entries: [
        { name: "Des", dir: true, size: 0, modified: "2026-12-01T08:00:00" },
        { name: "stok.xlsx", dir: false, size: 2048, modified: null },
        { name: "..", dir: true, size: 0, modified: null },
        { name: "a/b", dir: false, size: 1, modified: null },
        { nama: "salah" },
      ],
    });
    expect(folder).toEqual({
      path: "Ekspor/2026",
      entries: [
        { name: "Des", path: "Ekspor/2026/Des", dir: true, size: null, modifiedAt: "2026-12-01T08:00:00" },
        { name: "stok.xlsx", path: "Ekspor/2026/stok.xlsx", dir: false, size: 2048, modifiedAt: null },
      ],
    });
    expect(
      folderNas({ path: "", entries: [{ name: "a.txt", dir: false, size: 3, modified: null }] }).entries[0]?.path
    ).toBe("a.txt");
    expect(() => folderNas({ error: "Sign in first." })).toThrow();
  });
});
