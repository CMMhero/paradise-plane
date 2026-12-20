/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: Screen dan file share NAS di lobby Plaza
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * Bagian murni adaptor Screen (lobby-screen.ts): daftar tujuan internal untuk tab
 * Screen (halaman Space + aplikasi internal milik orangnya), penyaring alamat yang
 * diketik (allowlist), dan pemetaan API NAS milik SAP Export ke kontrak Plaza.
 * Tanpa store, tanpa jaringan (tests/plaza-lobby-screen.test.ts).
 */

import type { HostNasEntry, HostNasErrorCode, HostNasFolder, HostScreenApp } from "@plaza/ui";
import type { TAplikasiSaya } from "@/services/aplikasi-saya.service";

/** Aplikasi internal yang menyajikan file share NAS (GET /api/nas/list dan /api/nas/file). */
export const SLUG_NAS = "sap-export";

export type THalamanSpace = { kunci: string; judul: string; path: string };

/**
 * Halaman Space untuk halaman awal Screen. Semua halaman Space dikirim dengan
 * `X-Frame-Options: DENY` (apps/web/nginx/nginx.conf), jadi `frame: "never"`:
 * Plaza menampilkan kartu "Open in a new tab", bukan bingkai yang pasti ditolak.
 */
export const halamanLayar = (halaman: readonly THalamanSpace[]): HostScreenApp[] =>
  halaman.map((h) => ({ id: `space:${h.kunci}`, title: h.judul, url: h.path, group: "space", frame: "never" }));

const asalDari = (url: string): string | null => {
  try {
    const u = new URL(url);
    return u.protocol === "https:" || u.protocol === "http:" ? u.origin : null;
  } catch {
    return null;
  }
};

/**
 * Aplikasi internal sebagai tab Screen. Aplikasi yang tinggal di asal Space sendiri
 * (Plaza di /plaza) dilewati: Plaza tidak pernah membingkai asalnya sendiri, dan lobby
 * memang sudah Plaza. Logo disajikan Space sendiri, jadi ikut termuat di luar kantor.
 */
export function aplikasiLayar(
  aplikasi: readonly TAplikasiSaya[],
  opsi: { apiBase: string; asal: string }
): HostScreenApp[] {
  return aplikasi.flatMap((a) => {
    const asal = asalDari(a.base_url);
    if (!asal || asal === opsi.asal) return [];
    return [
      {
        id: `app:${a.slug}`,
        title: a.name,
        url: a.base_url,
        group: "app",
        frame: "try",
        description: a.description || null,
        icon: a.logo_url ? `${opsi.apiBase}${a.logo_url}` : null,
      },
    ];
  });
}

/**
 * Alamat yang diketik di Screen, sebagai tujuan internal, atau null. Yang diterima:
 * tujuan yang sudah ada di daftar; rute Space di bawah workspace ini (`/acme/...` atau
 * URL penuh Space), sebagai kartu tab baru; dan tautan dalam ke aplikasi internal milik
 * orangnya (asal yang sama dengan salah satu `base_url`-nya), sebagai tab berbingkai.
 * Selain itu null: Plaza menawarkannya sebagai tab baru di luar lobby, tidak pernah dibingkai.
 */
export function terimaAlamat(
  masukan: string,
  opsi: { slug: string; asal: string; daftar: readonly HostScreenApp[] }
): HostScreenApp | null {
  const teks = masukan.trim();
  if (!teks || /\p{Cc}/u.test(teks) || /^\/[/\\]/.test(teks)) return null;
  const dikenal = opsi.daftar.find((d) => d.url === teks);
  if (dikenal) return dikenal;
  let url: URL;
  try {
    url = new URL(teks, `${opsi.asal}/`);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  if (url.origin === opsi.asal) {
    const akar = `/${opsi.slug}`;
    if (url.pathname !== akar && !url.pathname.startsWith(`${akar}/`)) return null;
    const path = `${url.pathname}${url.search}${url.hash}`;
    return { id: `space:${path}`, title: path, url: path, group: "space", frame: "never" };
  }
  const aplikasi = opsi.daftar.find((d) => d.group === "app" && asalDari(d.url) === url.origin);
  return aplikasi ? { ...aplikasi, url: url.href } : null;
}

/** URL API NAS SAP Export. `path: null` = folder awal share (tanpa parameter). */
export function urlNas(base: string, rute: "list" | "file", path: string | null): string {
  const url = new URL(`/api/nas/${rute}`, base);
  if (path !== null) url.searchParams.set("path", path);
  return url.toString();
}

/** Status HTTP API NAS sebagai kode galat Plaza. */
export const kodeGalatNas = (status: number): HostNasErrorCode =>
  status === 401 ? "signin" : status === 403 ? "denied" : "failed";

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;

/**
 * Jawaban `GET /api/nas/list` SAP Export (`{ share, path, entries: [{ name, dir, size,
 * modified }] }`, src/web/api.ts + src/smb.ts) ke `HostNasFolder`. Entri tidak membawa
 * path, jadi path = folder + "/" + nama. Nama yang tidak wajar dibuang.
 */
export function folderNas(body: unknown): HostNasFolder {
  if (!isRecord(body) || typeof body.path !== "string" || !Array.isArray(body.entries))
    throw new Error("The file share answered in a shape the lobby does not know.");
  const folder = body.path.split("/").filter(Boolean).join("/");
  const entries: HostNasEntry[] = body.entries.flatMap((e): HostNasEntry[] => {
    if (!isRecord(e) || typeof e.name !== "string") return [];
    const name = e.name;
    if (!name || name === "." || name === ".." || /[/\\]/.test(name)) return [];
    const dir = e.dir === true;
    return [
      {
        name,
        path: folder ? `${folder}/${name}` : name,
        dir,
        size: dir || typeof e.size !== "number" ? null : e.size,
        modifiedAt: typeof e.modified === "string" ? e.modified : null,
      },
    ];
  });
  return { path: folder, entries };
}
