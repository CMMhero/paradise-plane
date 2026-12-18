/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: registri tampilan (KEP-64)
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vite-plus/test";
import { KUNCI_TAMPILAN, TAMPILAN, TAMPILAN_PABRIK } from "@plane/types";
import { baruMendarat, jalurHalamanAwal } from "@/lib/halaman-awal";
import { bacaTampilan, CHROMA_RONA, terangRona, terapkanTampilan } from "@/lib/tampilan";

const ROOT = new URL("../../../", import.meta.url);
const baca = (path: string): string => readFileSync(new URL(path, ROOT), "utf8");

/** <html> palsu: cukup atribut dan style yang ditulis `terapkanTampilan`. */
function akarPalsu() {
  const atribut = new Map<string, string>();
  const gaya = new Map<string, string>();
  const akar = {
    setAttribute: (k: string, v: string) => atribut.set(k, v),
    removeAttribute: (k: string) => atribut.delete(k),
    style: {
      setProperty: (k: string, v: string) => gaya.set(k, v),
      removeProperty: (k: string) => gaya.delete(k),
    },
  };
  return { akar: akar as unknown as HTMLElement, atribut, gaya };
}

describe("bacaTampilan", () => {
  it("profil kosong = bawaan pabrik", () => {
    expect(bacaTampilan(undefined)).toEqual(TAMPILAN_PABRIK);
    expect(bacaTampilan({ theme: "dark" })).toEqual(TAMPILAN_PABRIK);
  });

  it("nilai sah dipakai", () => {
    const hasil = bacaTampilan({
      theme: "light",
      skema: "kustom",
      rona: 15,
      kepadatan: "rapat",
      ukuran_teks: "xl",
      sudut: "tajam",
      pola: "cetak_biru",
      halaman_awal: "inbox",
    });
    expect(hasil).toMatchObject({
      skema: "kustom",
      rona: 15,
      kepadatan: "rapat",
      ukuran_teks: "xl",
      sudut: "tajam",
      pola: "cetak_biru",
      halaman_awal: "inbox",
    });
  });

  it("nilai tak dikenal jatuh ke pabrik per kunci, bukan seluruhnya", () => {
    const rusak = { theme: "light", skema: "ungu", kepadatan: "rapat", rona: 360, sudut: 3, pola: null };
    const hasil = bacaTampilan(rusak as never);
    expect(hasil.skema).toBe("bara");
    expect(hasil.rona).toBe(210);
    expect(hasil.sudut).toBe("lembut");
    expect(hasil.pola).toBe("polos");
    expect(hasil.kepadatan).toBe("rapat");
  });

  it("rona harus bilangan bulat 0..359", () => {
    for (const rona of [-1, 360, 12.5, "120", true]) {
      expect(bacaTampilan({ theme: "light", rona } as never).rona).toBe(210);
    }
    expect(bacaTampilan({ theme: "light", rona: 0 }).rona).toBe(0);
    expect(bacaTampilan({ theme: "light", rona: 359 }).rona).toBe(359);
  });
});

describe("terapkanTampilan", () => {
  it("bawaan pabrik tidak menulis atribut atau variabel apa pun", () => {
    const { akar, atribut, gaya } = akarPalsu();
    atribut.set("data-kepadatan", "rapat");
    gaya.set("--rona", "10");
    terapkanTampilan(TAMPILAN_PABRIK, akar);
    expect([...atribut]).toEqual([]);
    expect([...gaya]).toEqual([]);
  });

  it("penyimpangan ditulis sebagai data-* dan rona sebagai variabel", () => {
    const { akar, atribut, gaya } = akarPalsu();
    terapkanTampilan(
      { ...TAMPILAN_PABRIK, skema: "kustom", rona: 100, kepadatan: "lega", ukuran_teks: "s", halaman_awal: "inbox" },
      akar
    );
    expect(Object.fromEntries(atribut)).toEqual({
      "data-skema": "kustom",
      "data-kepadatan": "lega",
      "data-ukuran-teks": "s",
    });
    expect(Object.fromEntries(gaya)).toEqual({ "--rona": "100", "--rona-l": String(terangRona(100)) });
  });
});

/** OKLCH -> sRGB linear (belum dipotong ke gamut). */
function srgbLinear(L: number, C: number, h: number): [number, number, number] {
  const a = C * Math.cos((h * Math.PI) / 180);
  const b = C * Math.sin((h * Math.PI) / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}
const potong = (x: number) => Math.min(1, Math.max(0, x));
const kontrasPutih = (L: number, C: number, h: number): number => {
  const [r, g, b] = srgbLinear(L, C, h).map(potong);
  return 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05);
};
const dalamGamut = (L: number, C: number, h: number): boolean =>
  srgbLinear(L, C, h).every((x) => x >= -1e-4 && x <= 1 + 1e-4);

describe("aksen kustom", () => {
  it("teks putih di atas tombol utama >= 4,5:1 untuk setiap hue", () => {
    for (let h = 0; h < 360; h++) {
      const L = terangRona(h);
      // Peramban memetakan warna di luar gamut dengan memotong kanal ATAU
      // mengecilkan chroma; keduanya harus lolos.
      expect(kontrasPutih(L, CHROMA_RONA, h), `hue ${h} dipotong`).toBeGreaterThanOrEqual(4.5);
      let C = CHROMA_RONA;
      while (C > 0 && !dalamGamut(L, C, h)) C -= 0.005;
      expect(kontrasPutih(L, Math.max(C, 0), h), `hue ${h} chroma dikecilkan`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("fallback CSS sama dengan hue pabrik dan pitanya", () => {
    const css = baca("packages/tailwind-config/paradise-tampilan.css");
    expect(css).toContain(`--aksen-h: var(--rona, ${TAMPILAN.rona.pabrik});`);
    expect(css).toContain(`--aksen-l: var(--rona-l, ${terangRona(TAMPILAN.rona.pabrik)});`);
    expect(css).toContain(`--aksen-c: ${CHROMA_RONA};`);
  });
});

describe("CSS menangani setiap penyimpangan", () => {
  const css = baca("packages/tailwind-config/paradise-tampilan.css");
  for (const kunci of KUNCI_TAMPILAN) {
    const aturan = TAMPILAN[kunci];
    if (aturan.jenis !== "pilihan" || !aturan.atribut) continue;
    for (const nilai of aturan.nilai) {
      if (nilai === aturan.pabrik) continue;
      it(`${aturan.atribut}="${nilai}"`, () => {
        expect(css).toContain(`[${aturan.atribut}="${nilai}"]`);
      });
    }
  }
});

describe("cermin API (plane/utils/bawaan_member.py)", () => {
  const sumber = baca("apps/api/plane/utils/bawaan_member.py");
  const blok = (pembuka: string) => {
    const awal = sumber.indexOf(pembuka);
    if (awal < 0) throw new Error(`${pembuka} tidak ditemukan`);
    const isi = sumber.slice(awal + pembuka.length);
    return isi.slice(0, isi.search(/\n\}/));
  };

  it("GAYA_SAH punya kunci dan nilai yang sama", () => {
    const isi = blok("GAYA_SAH = {");
    const api: Record<string, unknown> = {};
    for (const m of isi.matchAll(/^ {4}"([a-z_]+)": (range\((\d+)\)|\(([\s\S]*?)\)),?$/gm)) {
      api[m[1]] = m[3] ? { min: 0, max: Number(m[3]) - 1 } : [...m[4].matchAll(/"([a-z_]+)"/g)].map((x) => x[1]);
    }
    const web = Object.fromEntries(
      KUNCI_TAMPILAN.map((k) => {
        const aturan = TAMPILAN[k];
        return [k, aturan.jenis === "rona" ? { min: aturan.min, max: aturan.max } : [...aturan.nilai]];
      })
    );
    expect(api).toEqual(web);
  });

  it("GAYA_PABRIK sama dengan TAMPILAN_PABRIK", () => {
    const isi = blok("GAYA_PABRIK = {");
    const api = Object.fromEntries(
      [...isi.matchAll(/"([a-z_]+)": ("([a-z_]+)"|(\d+))/g)].map((m) => [m[1], m[3] ?? Number(m[4])])
    );
    expect(api).toEqual(TAMPILAN_PABRIK);
  });
});

describe("halaman awal", () => {
  it("Home tidak mengalihkan; Your work butuh id orangnya", () => {
    expect(jalurHalamanAwal("home", "ws", "u1")).toBeNull();
    expect(jalurHalamanAwal("inbox", "ws", "u1")).toBe("/ws/notifications/");
    expect(jalurHalamanAwal("your_work", "ws", "u1")).toBe("/ws/profile/u1/");
    expect(jalurHalamanAwal("your_work", "ws", undefined)).toBeNull();
  });

  it("hanya entri riwayat pertama yang dihitung mendarat", () => {
    expect(baruMendarat(null)).toBe(true);
    expect(baruMendarat({ idx: 0, key: "default" })).toBe(true);
    expect(baruMendarat({ idx: 3, key: "x" })).toBe(false);
  });
});
