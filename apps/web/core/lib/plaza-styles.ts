/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: gaya Collection Plaza di seluruh Space
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * Apa yang dipakai tiap orang dari Collection Plaza (bingkai avatar, gaya nama,
 * bingkai kartu, latar kartu, gelar, gelembung obrolan), lewat `GET /plaza/api/collection/styles?sub=a&sub=b`
 * (paling banyak 100 sub per request, dijaga fitur `arena`). `sub` = id pengguna Space.
 *
 * Avatar tersebar di seluruh halaman dan masing-masing meminta gayanya sendiri,
 * jadi permintaan dikumpulkan sebentar (`createPlazaStylesBatcher`) lalu dikirim
 * sebagai satu request per 100 orang. Murni (tanpa SWR atau store) supaya bisa
 * diuji: tests/plaza-styles.test.ts.
 */

/** Sama dengan `WornStyles` di @plaza/contracts. */
export type TPlazaStyles = {
  border: string;
  name_style: string;
  card_style: string;
  background: string;
  title: string;
  /** Gelembung obrolan yang ia pilih di lobby (Plaza 2.47); server lama tidak mengirimnya. */
  chat_bubble: string;
  /** Warna badan karakternya, bahan gelembung `tint`. */
  chat_color: string | null;
  /** Latarnya juga tampil di belakang aplikasi (Plaza 2.48). Server hanya mengirimnya untuk diri sendiri. */
  app_background?: boolean;
};

/** Sama dengan `COSMETIC_DEFAULTS` Plaza: tampilan biasa, tanpa chunk kosmetik. */
export const PLAZA_DEFAULT_STYLES: Readonly<TPlazaStyles> = Object.freeze({
  border: "none",
  name_style: "plain",
  card_style: "default",
  background: "none",
  title: "none",
  chat_bubble: "classic",
  chat_color: null,
});

/** Batas server (`MAX_STYLE_SUBS`). */
export const PLAZA_STYLES_MAX_BATCH = 100;
/** Jeda pengumpulan: cukup untuk satu render daftar, tak terasa bagi pemakai. */
export const PLAZA_STYLES_BATCH_DELAY_MS = 16;
/** Sama dengan `staleTime` `usePeopleStyles` di Plaza. */
export const PLAZA_STYLES_TTL_MS = 60_000;

export const PLAZA_STYLES_PATH = "/plaza/api/collection/styles";

export const plazaStylesUrl = (subs: readonly string[]) =>
  `${PLAZA_STYLES_PATH}?${subs.map((sub) => `sub=${encodeURIComponent(sub)}`).join("&")}`;

/** Id dari server lain masuk ke nama kelas CSS, jadi hanya huruf kecil, angka, dan `-`. */
const STYLE_ID = /^[a-z0-9][a-z0-9-]{0,47}$/;
const pick = (value: unknown, fallback: string) =>
  typeof value === "string" && STYLE_ID.test(value) ? value : fallback;

const HEX_COLOR = /^#[0-9a-f]{6}$/;

/** Satu orang; bagian yang rusak jatuh ke bawaannya sendiri-sendiri. */
export const parsePlazaStyle = (raw: unknown): TPlazaStyles => {
  const value = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;
  return {
    border: pick(value.border, PLAZA_DEFAULT_STYLES.border),
    name_style: pick(value.name_style, PLAZA_DEFAULT_STYLES.name_style),
    card_style: pick(value.card_style, PLAZA_DEFAULT_STYLES.card_style),
    background: pick(value.background, PLAZA_DEFAULT_STYLES.background),
    title: pick(value.title, PLAZA_DEFAULT_STYLES.title),
    chat_bubble: pick(value.chat_bubble, PLAZA_DEFAULT_STYLES.chat_bubble),
    chat_color: typeof value.chat_color === "string" && HEX_COLOR.test(value.chat_color) ? value.chat_color : null,
    ...(value.app_background === true ? { app_background: true } : {}),
  };
};

/** `{ styles: { [sub]: EquippedStyles } }`; bentuk yang tak dikenal = tidak ada yang dikenal. */
export const parsePlazaStylesResponse = (raw: unknown): Record<string, TPlazaStyles> => {
  const styles = (raw as { styles?: unknown } | null)?.styles;
  if (typeof styles !== "object" || styles === null || Array.isArray(styles)) return {};
  return Object.fromEntries(Object.entries(styles).map(([sub, style]) => [sub, parsePlazaStyle(style)]));
};

export const isDefaultPlazaStyles = (styles: TPlazaStyles) =>
  styles.border === PLAZA_DEFAULT_STYLES.border &&
  styles.name_style === PLAZA_DEFAULT_STYLES.name_style &&
  styles.card_style === PLAZA_DEFAULT_STYLES.card_style &&
  styles.background === PLAZA_DEFAULT_STYLES.background &&
  styles.title === PLAZA_DEFAULT_STYLES.title &&
  styles.chat_bubble === PLAZA_DEFAULT_STYLES.chat_bubble;

/** Lobby dan layar Display menggambar dunianya sendiri: tanpa latar di belakangnya. */
const NO_BACKDROP = /\/plaza\/(lobby|standby)(\/|$)/;

/**
 * Latar yang dipakai orangnya sendiri di belakang aplikasi, atau null: sakelar "Also show it behind the app" di
 * Customize mati (bawaan), tidak memakai latar, atau halaman ini tidak memakainya.
 */
export const plazaAppBackground = (styles: TPlazaStyles, pathname: string): string | null =>
  styles.app_background === true && styles.background !== PLAZA_DEFAULT_STYLES.background && !NO_BACKDROP.test(pathname)
    ? styles.background
    : null;

/** Halaman Plaza menggambar panelnya sendiri, jadi permukaan Space di sana dibuka. */
export const isPlazaPage = (pathname: string) => /^\/[^/]+\/plaza(\/|$)/.test(pathname);

type TGetToken = (options?: { forceRefresh?: boolean }) => Promise<string | null>;

/**
 * Gaya untuk `subs` (paling banyak 100). Melempar bila Plaza tak menjawab 200;
 * 401 dicoba sekali lagi dengan token baru, seperti klien API Plaza.
 */
export async function fetchPlazaStyles(
  subs: readonly string[],
  getToken: TGetToken,
  fetchImpl: typeof fetch = fetch
): Promise<Record<string, TPlazaStyles>> {
  const send = async (forceRefresh: boolean) => {
    const token = await getToken(forceRefresh ? { forceRefresh } : undefined);
    if (!token) throw new Error("Plaza token unavailable");
    return fetchImpl(plazaStylesUrl(subs), {
      headers: { Accept: "application/json", Authorization: `Bearer ${token}` },
    });
  };
  let response = await send(false);
  if (response.status === 401) response = await send(true);
  if (!response.ok) throw new Error(`Plaza styles request failed (${response.status})`);
  return parsePlazaStylesResponse(await response.json());
}

export type TPlazaStylesBatcher = {
  /** Gaya satu orang. Tidak pernah melempar: kegagalan apa pun = tampilan bawaan. */
  load: (sub: string) => Promise<TPlazaStyles>;
};

/**
 * Mengumpulkan `load(sub)` yang datang dalam `delayMs` jadi satu request per
 * `maxBatch` orang. Sub yang sama dalam satu kumpulan hanya diminta sekali.
 */
export function createPlazaStylesBatcher({
  fetchBatch,
  delayMs = PLAZA_STYLES_BATCH_DELAY_MS,
  maxBatch = PLAZA_STYLES_MAX_BATCH,
  schedule = (run, ms) => setTimeout(run, ms),
}: {
  fetchBatch: (subs: string[]) => Promise<Record<string, TPlazaStyles>>;
  delayMs?: number;
  maxBatch?: number;
  schedule?: (run: () => void, ms: number) => unknown;
}): TPlazaStylesBatcher {
  let pending = new Map<string, Array<(styles: TPlazaStyles) => void>>();
  let scheduled = false;

  const flush = () => {
    scheduled = false;
    const batch = pending;
    pending = new Map();
    const subs = [...batch.keys()];
    for (let i = 0; i < subs.length; i += maxBatch) {
      const chunk = subs.slice(i, i + maxBatch);
      const settle = (found: Record<string, TPlazaStyles>) => {
        for (const sub of chunk) {
          const styles = found[sub] ?? PLAZA_DEFAULT_STYLES;
          for (const resolve of batch.get(sub) ?? []) resolve(styles);
        }
      };
      fetchBatch(chunk).then(settle, () => settle({}));
    }
  };

  return {
    load: (sub) =>
      new Promise<TPlazaStyles>((resolve) => {
        const waiting = pending.get(sub);
        if (waiting) waiting.push(resolve);
        else pending.set(sub, [resolve]);
        if (!scheduled) {
          scheduled = true;
          schedule(flush, delayMs);
        }
      }),
  };
}

export const PLAZA_STYLES_KEY = "PLAZA_STYLES";

/** Kunci SWR; `null` (tidak meminta) kecuali Plaza terbuka, fitur `arena` nyala, dan ada sub-nya. */
export const plazaStylesKey = (enabled: boolean, sub: string | null | undefined): readonly [string, string] | null =>
  enabled && sub ? [PLAZA_STYLES_KEY, sub] : null;
