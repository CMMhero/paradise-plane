/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: pembaca token CSS untuk tes kontras
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * Meresolusi token warna dari berkas CSS ASLI (variables.css, paradise.css,
 * paradise-tampilan.css) untuk satu keadaan <html>, dengan urutan kaskade yang
 * dipakai peramban: lapisan `@layer base` kalah dari aturan tanpa lapisan,
 * lalu specificity, lalu urutan sumber, lalu `style` inline di <html>.
 *
 * Hanya bentuk yang dipakai berkas-berkas itu yang dipahami: selektor `:root`
 * dan `[data-*]` (termasuk `:not()`), `var()`, `calc()`, `oklch()`, dan
 * `color-mix(in oklch, ...)`. Selain itu melempar galat, bukan diam-diam salah.
 */

import { readFileSync } from "node:fs";

const ROOT = new URL("../../../../", import.meta.url);
const bacaBerkas = (jalur: string): string => readFileSync(new URL(jalur, ROOT), "utf8");

/** Urutan sumber hasil `@import`: variables.css, lalu tampilan, lalu paradise.css. */
const BERKAS_CSS = [
  "packages/tailwind-config/variables.css",
  "packages/tailwind-config/paradise-tampilan.css",
  "packages/tailwind-config/paradise.css",
];

export type KeadaanAkar = {
  /** nilai `data-theme`, mis. "light" atau "dark" */
  theme: string;
  /** nilai `data-skema`; kosong = atribut tidak ditulis (Bara) */
  skema?: string;
  /** variabel yang ditulis ke `style` inline <html> */
  inline?: Record<string, string>;
};

type Sederhana =
  | { tipe: "root" }
  | { tipe: "atribut"; nama: string; op: "ada" | "=" | "*="; nilai: string }
  | { tipe: "bukan"; dalam: Sederhana[] };

type Aturan = {
  selektor: Sederhana[];
  nama: string;
  nilai: string;
  berlapis: boolean;
  urutan: number;
  spesifisitas: number;
  varian: string[];
};

const VARIAN: Record<string, (theme: string) => boolean> = {
  dark: (t) => t.includes("dark"),
  "dark-high-contrast": (t) => t === "dark-contrast",
  "light-high-contrast": (t) => t === "light-contrast",
};

const hapusKomentar = (css: string): string => css.replace(/\/\*[\s\S]*?\*\//g, "");

function cariTutup(teks: string, buka: number): number {
  let dalam = 0;
  for (let i = buka; i < teks.length; i++) {
    if (teks[i] === "{") dalam++;
    else if (teks[i] === "}" && --dalam === 0) return i;
  }
  throw new Error("kurung kurawal tidak seimbang");
}

function pecahTingkatAtas(teks: string, pemisah: string): string[] {
  const bagian: string[] = [];
  let dalam = 0;
  let awal = 0;
  for (let i = 0; i < teks.length; i++) {
    const c = teks[i];
    if (c === "(" || c === "[") dalam++;
    else if (c === ")" || c === "]") dalam--;
    else if (c === pemisah && dalam === 0) {
      bagian.push(teks.slice(awal, i));
      awal = i + 1;
    }
  }
  bagian.push(teks.slice(awal));
  return bagian.map((b) => b.trim()).filter(Boolean);
}

/** null = selektor yang tidak kita pahami (kelas, elemen, ...): aturannya dilewati. */
function bacaSelektor(teks: string): Sederhana[] | null {
  const hasil: Sederhana[] = [];
  let i = 0;
  while (i < teks.length) {
    if (teks.startsWith(":root", i)) {
      hasil.push({ tipe: "root" });
      i += 5;
    } else if (teks.startsWith(":not(", i)) {
      let dalam = 0;
      let j = i + 4;
      for (; j < teks.length; j++) {
        if (teks[j] === "(") dalam++;
        else if (teks[j] === ")" && --dalam === 0) break;
      }
      const sub = bacaSelektor(teks.slice(i + 5, j));
      if (!sub) return null;
      hasil.push({ tipe: "bukan", dalam: sub });
      i = j + 1;
    } else if (teks[i] === "[") {
      const m = /^\[([a-z-]+)(?:(\*?=)"([^"]*)")?\]/.exec(teks.slice(i));
      if (!m) return null;
      hasil.push({ tipe: "atribut", nama: m[1], op: (m[2] as "=" | "*=" | undefined) ?? "ada", nilai: m[3] ?? "" });
      i += m[0].length;
    } else return null;
  }
  return hasil;
}

const spesifisitas = (s: Sederhana[]): number =>
  s.reduce((n, x) => n + (x.tipe === "bukan" ? spesifisitas(x.dalam) : 1), 0);

function cocok(s: Sederhana[], atribut: Record<string, string>): boolean {
  return s.every((x) => {
    if (x.tipe === "root") return true;
    if (x.tipe === "bukan") return !cocok(x.dalam, atribut);
    const nilai = atribut[x.nama];
    if (x.op === "ada") return nilai !== undefined;
    if (nilai === undefined) return false;
    return x.op === "=" ? nilai === x.nilai : nilai.includes(x.nilai);
  });
}

type Pemuat = { aturan: Aturan[]; urutan: number };

function bacaGaya(selektorTeks: string, isi: string, berlapis: boolean, varian: string[], pemuat: Pemuat): void {
  const selektor = pecahTingkatAtas(selektorTeks, ",").map(bacaSelektor);
  const deklarasi: [string, string][] = [];
  const bersarang: { awal: string; isi: string }[] = [];
  let sisa = isi;
  while (sisa.trim()) {
    const titik = sisa.indexOf(";");
    const kurung = sisa.indexOf("{");
    if (kurung >= 0 && (titik < 0 || kurung < titik)) {
      const tutup = cariTutup(sisa, kurung);
      bersarang.push({ awal: sisa.slice(0, kurung).trim(), isi: sisa.slice(kurung + 1, tutup) });
      sisa = sisa.slice(tutup + 1);
    } else {
      const butir = titik < 0 ? sisa : sisa.slice(0, titik);
      sisa = titik < 0 ? "" : sisa.slice(titik + 1);
      const m = /^\s*(--[\w-]+)\s*:\s*([\s\S]+?)\s*$/.exec(butir);
      if (m) deklarasi.push([m[1], m[2]]);
    }
  }
  const urutanAwal = pemuat.urutan++;
  for (const sel of selektor) {
    if (!sel) continue;
    for (const [nama, nilai] of deklarasi) {
      pemuat.aturan.push({
        selektor: sel,
        nama,
        nilai,
        berlapis,
        urutan: urutanAwal,
        spesifisitas: spesifisitas(sel),
        varian,
      });
    }
  }
  for (const b of bersarang) {
    const m = /^@variant\s+([\w-]+)$/.exec(b.awal);
    if (!m || !VARIAN[m[1]]) throw new Error(`blok bersarang tak dikenal: ${b.awal}`);
    bacaGaya(selektorTeks, b.isi, berlapis, [...varian, m[1]], pemuat);
  }
}

function bacaBlok(css: string, berlapis: boolean, pemuat: Pemuat): void {
  let sisa = css;
  while (sisa.trim()) {
    const kurung = sisa.indexOf("{");
    const titik = sisa.indexOf(";");
    if (kurung < 0) break;
    if (titik >= 0 && titik < kurung) {
      sisa = sisa.slice(titik + 1);
      continue;
    }
    const tutup = cariTutup(sisa, kurung);
    const awal = sisa.slice(0, kurung).trim();
    const isi = sisa.slice(kurung + 1, tutup);
    sisa = sisa.slice(tutup + 1);
    if (awal.startsWith("@")) {
      if (/^@layer\s+base$/.test(awal)) bacaBlok(isi, true, pemuat);
      continue;
    }
    bacaGaya(awal, isi, berlapis, [], pemuat);
  }
}

/** Kaskade: tanpa lapisan mengalahkan `@layer`, lalu specificity, lalu yang lebih akhir. */
const menangDari = (a: Aturan, b: Aturan): boolean =>
  (Number(!a.berlapis) - Number(!b.berlapis) || a.spesifisitas - b.spesifisitas || a.urutan - b.urutan) > 0;

let cache: Aturan[] | undefined;
function semuaAturan(): Aturan[] {
  if (cache) return cache;
  const pemuat: Pemuat = { aturan: [], urutan: 0 };
  for (const berkas of BERKAS_CSS) bacaBlok(hapusKomentar(bacaBerkas(berkas)), false, pemuat);
  cache = pemuat.aturan;
  return cache;
}

/** ---------- Warna ---------- */

export type Warna = { L: number; C: number; h: number; alfa: number };

const rad = (derajat: number) => (derajat * Math.PI) / 180;

function kalkulasi(teks: string): number {
  const token = teks.match(/\d*\.?\d+(?:e[-+]?\d+)?|[-+*/()]/gi);
  if (!token || token.join("") !== teks.replace(/\s+/g, "")) throw new Error(`ekspresi tak dikenal: ${teks}`);
  let pos = 0;
  const faktor = (): number => {
    const t = token[pos++];
    if (t === "(") {
      const v = jumlah();
      pos++;
      return v;
    }
    if (t === "-") return -faktor();
    if (t === "+") return faktor();
    return Number(t);
  };
  const suku = (): number => {
    let v = faktor();
    while (token[pos] === "*" || token[pos] === "/") v = token[pos++] === "*" ? v * faktor() : v / faktor();
    return v;
  };
  const jumlah = (): number => {
    let v = suku();
    while (token[pos] === "+" || token[pos] === "-") v = token[pos++] === "+" ? v + suku() : v - suku();
    return v;
  };
  return jumlah();
}

const angka = (teks: string): number => {
  const t = teks.trim();
  if (t.endsWith("%")) return kalkulasi(t.slice(0, -1)) / 100;
  return kalkulasi(t.replace(/calc\(/g, "("));
};

function ambilFungsi(teks: string, nama: string): string | null {
  const t = teks.trim();
  if (!t.startsWith(`${nama}(`) || !t.endsWith(")")) return null;
  return t.slice(nama.length + 1, -1);
}

function campur(a: Warna, pa: number | null, b: Warna, pb: number | null): Warna {
  let wa = pa ?? (pb === null ? 0.5 : 1 - pb);
  let wb = pb ?? 1 - wa;
  const total = wa + wb;
  wa /= total;
  wb /= total;
  // Hue tanpa chroma tidak punya arah: ikut lawannya, seperti peramban.
  const ha = a.C === 0 ? b.h : a.h;
  const hb = b.C === 0 ? a.h : b.h;
  let selisih = hb - ha;
  if (selisih > 180) selisih -= 360;
  if (selisih < -180) selisih += 360;
  return {
    L: a.L * wa + b.L * wb,
    C: a.C * wa + b.C * wb,
    h: (((ha + selisih * wb) % 360) + 360) % 360,
    alfa: a.alfa * wa + b.alfa * wb,
  };
}

function bacaWarna(teks: string): Warna {
  const oklch = ambilFungsi(teks, "oklch");
  if (oklch !== null) {
    const [kiri, alfa] = pecahTingkatAtas(oklch, "/");
    const bagian: string[] = [];
    let dalam = 0;
    let awal = 0;
    for (let i = 0; i <= kiri.length; i++) {
      const c = kiri[i];
      if (c === "(") dalam++;
      else if (c === ")") dalam--;
      else if ((c === " " || i === kiri.length) && dalam === 0) {
        if (i > awal) bagian.push(kiri.slice(awal, i));
        awal = i + 1;
      }
    }
    if (bagian.length !== 3) throw new Error(`oklch tak dikenal: ${teks}`);
    return { L: angka(bagian[0]), C: angka(bagian[1]), h: angka(bagian[2]), alfa: alfa ? angka(alfa) : 1 };
  }
  const mix = ambilFungsi(teks, "color-mix");
  if (mix !== null) {
    const [ruang, ...warna] = pecahTingkatAtas(mix, ",");
    if (ruang !== "in oklch" || warna.length !== 2) throw new Error(`color-mix tak dikenal: ${teks}`);
    const [ca, pa] = pisahPersen(warna[0]);
    const [cb, pb] = pisahPersen(warna[1]);
    return campur(bacaWarna(ca), pa, bacaWarna(cb), pb);
  }
  throw new Error(`warna tak dikenal: ${teks}`);
}

function pisahPersen(teks: string): [string, number | null] {
  const m = /^([\s\S]*?)\s+([\d.]+%)$/.exec(teks.trim());
  return m ? [m[1], angka(m[2])] : [teks.trim(), null];
}

/** ---------- Akar ---------- */

export type Akar = {
  /** Nilai teks token setelah semua `var()` diganti. */
  teks(nama: string): string;
  warna(nama: string): Warna;
};

export function buatAkar(keadaan: KeadaanAkar): Akar {
  const atribut: Record<string, string> = { "data-theme": keadaan.theme };
  if (keadaan.skema) atribut["data-skema"] = keadaan.skema;
  const inline = keadaan.inline ?? {};

  const menang = new Map<string, Aturan>();
  for (const a of semuaAturan()) {
    if (!a.varian.every((v) => VARIAN[v](keadaan.theme))) continue;
    if (!cocok(a.selektor, atribut)) continue;
    const lama = menang.get(a.nama);
    if (!lama || menangDari(a, lama)) menang.set(a.nama, a);
  }

  const cacheTeks = new Map<string, string>();
  const selesaikan = (nama: string, tumpukan: string[]): string => {
    if (nama in inline) return inline[nama];
    const hit = cacheTeks.get(nama);
    if (hit !== undefined) return hit;
    const aturan = menang.get(nama);
    if (!aturan) throw new Error(`token ${nama} tidak punya nilai`);
    if (tumpukan.includes(nama)) throw new Error(`siklus var(): ${[...tumpukan, nama].join(" -> ")}`);
    const hasil = gantiVar(aturan.nilai, [...tumpukan, nama]);
    cacheTeks.set(nama, hasil);
    return hasil;
  };
  const gantiVar = (teks: string, tumpukan: string[]): string => {
    let hasil = teks;
    for (;;) {
      const awal = hasil.indexOf("var(");
      if (awal < 0) return hasil;
      let dalam = 0;
      let akhir = awal + 3;
      for (; akhir < hasil.length; akhir++) {
        if (hasil[akhir] === "(") dalam++;
        else if (hasil[akhir] === ")" && --dalam === 0) break;
      }
      const [nama, ...cadangan] = pecahTingkatAtas(hasil.slice(awal + 4, akhir), ",");
      let isi: string;
      if (nama in inline || menang.has(nama)) isi = selesaikan(nama, tumpukan);
      else if (cadangan.length) isi = gantiVar(cadangan.join(","), tumpukan);
      else throw new Error(`var(${nama}) tidak terdefinisi`);
      hasil = hasil.slice(0, awal) + isi + hasil.slice(akhir + 1);
    }
  };

  return {
    teks: (nama) => selesaikan(nama, []),
    warna: (nama) => bacaWarna(selesaikan(nama, [])),
  };
}

/** ---------- Kontras WCAG ---------- */

function linier(L: number, C: number, h: number): [number, number, number] {
  const a = C * Math.cos(rad(h));
  const b = C * Math.sin(rad(h));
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
const dalamGamut = (rgb: number[]) => rgb.every((x) => x >= -1e-4 && x <= 1 + 1e-4);

function luminans(w: Warna, cara: "potong" | "kecilkan"): number {
  let C = w.C;
  let rgb = linier(w.L, C, w.h);
  if (cara === "kecilkan") {
    while (C > 0 && !dalamGamut(rgb)) {
      C = Math.max(0, C - 0.002);
      rgb = linier(w.L, C, w.h);
    }
  }
  const [r, g, b] = rgb.map(potong);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * Rasio kontras WCAG. Peramban memetakan warna di luar gamut sRGB dengan
 * memotong kanal atau mengecilkan chroma; yang terburuk dari keduanya dipakai.
 */
export function kontras(depan: Warna, latar: Warna): number {
  const hitung = (cara: "potong" | "kecilkan") => {
    const a = luminans(depan, cara);
    const b = luminans(latar, cara);
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  };
  return Math.min(hitung("potong"), hitung("kecilkan"));
}
