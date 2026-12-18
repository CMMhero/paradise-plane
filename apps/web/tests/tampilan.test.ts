/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: registri tampilan (KEP-64)
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { KUNCI_TAMPILAN, TAMPILAN, TAMPILAN_PABRIK } from "@plane/types";
import { baruMendarat, jalurHalamanAwal } from "@/lib/halaman-awal";
import { bacaTampilan, buatPenundaSimpan, CHROMA_RONA, terangRona, terapkanTampilan } from "@/lib/tampilan";
import { buatAkar, kontras } from "./helpers/token-css";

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

  // Berkas yang sama dibaca plane/tests/contract/app/test_tampilan_profil_app.py:
  // web dan API harus sepakat untuk setiap nilai, termasuk 210.0.
  const kasusRona = JSON.parse(baca("apps/api/plane/tests/data/rona_kasus.json")) as {
    sah: number[];
    tak_sah: unknown[];
  };

  it("rona: kasus sah dipakai, kasus tak sah jatuh ke pabrik (kasus bersama dengan API)", () => {
    for (const rona of kasusRona.sah) expect(bacaTampilan({ theme: "light", rona } as never).rona).toBe(rona);
    for (const rona of kasusRona.tak_sah) {
      expect(bacaTampilan({ theme: "light", rona } as never).rona, JSON.stringify(rona)).toBe(TAMPILAN.rona.pabrik);
    }
  });
});

describe("buatPenundaSimpan", () => {
  afterEach(() => vi.useRealTimers());

  it("hanya nilai terakhir yang disimpan, sekali, sesudah jeda", () => {
    vi.useFakeTimers();
    const simpan = vi.fn();
    const penunda = buatPenundaSimpan<number>(400);
    penunda.jadwalkan(10, simpan);
    vi.advanceTimersByTime(300);
    penunda.jadwalkan(20, simpan);
    vi.advanceTimersByTime(399);
    expect(simpan).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(simpan.mock.calls).toEqual([[20]]);
  });

  it("siram menyimpan yang tertunda sekarang dan tidak menyimpan dua kali", () => {
    vi.useFakeTimers();
    const simpan = vi.fn();
    const penunda = buatPenundaSimpan<number>(400);
    penunda.jadwalkan(77, simpan);
    penunda.siram();
    expect(simpan.mock.calls).toEqual([[77]]);
    vi.advanceTimersByTime(1000);
    penunda.siram();
    expect(simpan).toHaveBeenCalledTimes(1);
  });

  it("siram tanpa yang tertunda tidak berbuat apa-apa", () => {
    expect(() => buatPenundaSimpan<number>().siram()).not.toThrow();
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

const AMBANG = 4.5;
const TEMA = ["light", "dark"] as const;
const TOMBOL = ["--bg-accent-primary", "--bg-accent-primary-hover", "--bg-accent-primary-active"];
const TEKS_AKSEN = ["--txt-accent-primary", "--txt-link-primary"];
const PERMUKAAN = ["canvas", "surface-1", "surface-2", "layer-1", "layer-2", "layer-3"].map((n) => `--bg-${n}`);

type Terburuk = { rasio: number; rona: number; pasangan: string };

/** Kontras terendah tiap pemeriksaan; skema kustom disapu di seluruh hue 0..359, lainnya diukur sekali. */
function ukurKontras(theme: string, skema: string | undefined): Record<string, Terburuk> {
  const hasil: Record<string, Terburuk> = {};
  const catat = (kunci: string, rasio: number, rona: number, pasangan: string) => {
    if (!hasil[kunci] || rasio < hasil[kunci].rasio) hasil[kunci] = { rasio, rona, pasangan };
  };
  for (const rona of skema === "kustom" ? [...Array(360).keys()] : [0]) {
    // Variabel inline dari fungsi yang sama dengan yang dipakai aplikasi.
    const { akar: palsu, gaya } = akarPalsu();
    if (skema === "kustom") terapkanTampilan({ ...TAMPILAN_PABRIK, skema: "kustom", rona }, palsu);
    const akar = buatAkar({ theme, skema, inline: Object.fromEntries(gaya) });
    for (const latar of TOMBOL)
      catat(
        "teks di tombol utama",
        kontras(akar.warna("--txt-on-color"), akar.warna(latar)),
        rona,
        `--txt-on-color / ${latar}`
      );
    for (const teks of TEKS_AKSEN)
      for (const latar of PERMUKAAN) {
        const kunci =
          latar === "--bg-canvas"
            ? "teks aksen di kanvas"
            : latar.includes("surface")
              ? "teks aksen di surface"
              : "teks aksen di layer";
        catat(kunci, kontras(akar.warna(teks), akar.warna(latar)), rona, `${teks} / ${latar}`);
      }
  }
  return hasil;
}

describe("pembaca token CSS (dasar tes kontras)", () => {
  it("meresolusi token Bara sesuai kaskade: tombol gelap = brand-500, teks aksen terang = brand-900", () => {
    const terang = buatAkar({ theme: "light" });
    expect(terang.warna("--bg-accent-primary")).toMatchObject({ L: 0.58, C: 0.2335 });
    expect(terang.warna("--txt-accent-primary")).toMatchObject({ L: 0.51 });
    const gelap = buatAkar({ theme: "dark" });
    expect(gelap.warna("--bg-accent-primary")).toMatchObject({ L: 0.4511, C: 0.1608 });
    expect(gelap.warna("--txt-on-color").L).toBeCloseTo(0.9235, 4);
  });

  it("rona inline dan campuran color-mix ikut dihitung", () => {
    const akar = buatAkar({ theme: "light", skema: "kustom", inline: { "--rona": "100", "--rona-l": "0.5" } });
    expect(akar.warna("--brand-default")).toMatchObject({ L: 0.5, C: 0.15, h: 100 });
    const surface = akar.warna("--bg-surface-1");
    expect(surface.h).toBeCloseTo(100, 4);
    expect(surface.L).toBeCloseTo(0.995 * 0.95 + 0.5 * 0.05, 4);
  });
});

describe("aksen kustom", () => {
  for (const theme of TEMA) {
    it(`kontras >= ${AMBANG}:1 untuk setiap hue 0..359, tema ${theme}`, () => {
      for (const [kunci, t] of Object.entries(ukurKontras(theme, "kustom"))) {
        expect(t.rasio, `${kunci}: hue ${t.rona}, ${t.pasangan}`).toBeGreaterThanOrEqual(AMBANG);
      }
    });
  }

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
