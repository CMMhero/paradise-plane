/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: kartu Plaza di kartu profil anggota
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * Contract 3 (paradise/PLAZA.md): `GET /plaza/api/public/users/<sub>/card`.
 * Publik, tanpa auth, di-cache 60 detik. `sub` = id pengguna Space. Murni
 * (tanpa store, SWR, atau axios) supaya bisa diuji: tests/plaza-card.test.ts.
 */

import type { TPlazaAvailability } from "@/lib/plaza-token";

export type TPlazaPinnedBadge = { code: string; tier: number; emoji: string; name: string };

/** Sampul profil dari Plaza (sumber kebenarannya). `background` sudah disaring `parsePlazaBackground`. */
export type TPlazaBanner = { background: string; space_cover: boolean };

export type TPlazaCard = {
  pinned_badges: TPlazaPinnedBadge[];
  streak: number;
  flange_class: number;
  profile_url: string | null;
  public_url: string | null;
  handle: string | null;
  banner: TPlazaBanner | null;
};

/** Plaza menjawab dengan `max-age=60`; SWR memakai angka yang sama supaya kedua cache sejalan. */
export const PLAZA_CARD_TTL_MS = 60_000;
/** Yang tampil di kartu; sisanya tersedia di profil Plaza. */
export const PLAZA_CARD_MAX_BADGES = 3;

export const plazaCardUrl = (sub: string) => `/plaza/api/public/users/${encodeURIComponent(sub)}/card`;

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;
const orNull = (value: unknown): string | null => (typeof value === "string" && value ? value : null);

const parseBadge = (raw: unknown): TPlazaPinnedBadge | null => {
  if (!isRecord(raw)) return null;
  const { code, tier, emoji, name } = raw;
  if (typeof code !== "string" || typeof emoji !== "string" || typeof name !== "string") return null;
  if (typeof tier !== "number" || !Number.isFinite(tier)) return null;
  return { code, tier, emoji, name };
};

const BACKGROUND_MAX_LENGTH = 300;
const BACKGROUND_ALLOWED = /^[a-zA-Z0-9#(),.%\s-]+$/;
const BACKGROUND_FORBIDDEN = ["url", "expression", "var(", ";", "{", "}", "/*", "\\"];

/**
 * Nilai CSS dari server lain masuk ke `style` inline, jadi daftar putih ketat:
 * hanya huruf, angka, dan `#(),.%-`. Apa pun yang bisa memuat sumber luar atau
 * menyuntik properti lain ditolak.
 */
export const parsePlazaBackground = (raw: unknown): string | null => {
  if (typeof raw !== "string") return null;
  const value = raw.trim();
  if (!value || value.length > BACKGROUND_MAX_LENGTH || !BACKGROUND_ALLOWED.test(value)) return null;
  const lower = value.toLowerCase();
  return BACKGROUND_FORBIDDEN.some((bad) => lower.includes(bad)) ? null : value;
};

/** Banner yang rusak jadi `null`; kartunya tetap dipakai. */
const parseBanner = (raw: unknown): TPlazaBanner | null => {
  if (!isRecord(raw) || typeof raw.space_cover !== "boolean") return null;
  const background = parsePlazaBackground(raw.background);
  return background ? { background, space_cover: raw.space_cover } : null;
};

/**
 * Gaya pengganti foto sampul Space, atau `null` = pakai foto sampul seperti biasa.
 * `space_cover` menang bila orangnya punya foto; tanpa foto, latar Plaza dipakai.
 */
export const plazaBannerStyle = (
  banner: TPlazaBanner | null | undefined,
  hasSpaceCover: boolean
): { background: string } | null => {
  if (!banner) return null;
  if (banner.space_cover && hasSpaceCover) return null;
  return { background: banner.background };
};

/** Jawaban yang bentuknya tak dikenal dianggap tidak ada: kartu disembunyikan, bukan dirender setengah. */
export const parsePlazaCard = (raw: unknown): TPlazaCard | null => {
  if (!isRecord(raw)) return null;
  const { pinned_badges: badges, streak, flange_class: flangeClass } = raw;
  if (!Array.isArray(badges)) return null;
  if (typeof streak !== "number" || !Number.isFinite(streak) || streak < 0) return null;
  if (typeof flangeClass !== "number" || !Number.isFinite(flangeClass)) return null;
  return {
    pinned_badges: badges.map(parseBadge).filter((badge): badge is TPlazaPinnedBadge => badge !== null),
    streak: Math.floor(streak),
    flange_class: flangeClass,
    profile_url: orNull(raw.profile_url),
    public_url: orNull(raw.public_url),
    handle: orNull(raw.handle),
    banner: parseBanner(raw.banner),
  };
};

/**
 * Kartu satu orang, atau `null` untuk 404 (akun tak aktif/tak dikenal Plaza),
 * galat server, jaringan putus, dan bentuk jawaban yang salah. Tidak pernah
 * melempar: SWR tidak perlu mengulang, dan UI cukup menyembunyikan bagiannya.
 */
export async function fetchPlazaCard(sub: string, fetchImpl: typeof fetch = fetch): Promise<TPlazaCard | null> {
  try {
    // Endpoint publik: tanpa cookie, proxy pun membuangnya.
    const response = await fetchImpl(plazaCardUrl(sub), {
      credentials: "omit",
      headers: { Accept: "application/json" },
    });
    if (!response.ok) return null;
    return parsePlazaCard(await response.json());
  } catch {
    return null;
  }
}

export const PLAZA_CARD_KEY = "PLAZA_CARD";

/** Kunci SWR. `null` (tidak meminta apa pun) kecuali Plaza terbuka bagi pemirsa dan ada sub-nya. */
export const plazaCardKey = (
  availability: TPlazaAvailability | undefined,
  sub: string | undefined
): readonly [string, string] | null => (availability === "available" && sub ? [PLAZA_CARD_KEY, sub] : null);

/** Tautan internal ke profil Plaza: handle bila halamannya terbit, kalau tidak sub (sama dengan `profile_url` Plaza). */
export const plazaProfilePath = (workspaceSlug: string, card: Pick<TPlazaCard, "handle">, sub: string) =>
  `/${workspaceSlug}/plaza/profile/${encodeURIComponent(card.handle ?? sub)}`;

/** Halaman publik hanya bila URL-nya http(s): nilai dari server lain tidak boleh jadi `javascript:`. */
export const plazaPublicUrl = (card: Pick<TPlazaCard, "public_url">): string | null => {
  if (!card.public_url) return null;
  try {
    const { protocol } = new URL(card.public_url);
    return protocol === "https:" || protocol === "http:" ? card.public_url : null;
  } catch {
    return null;
  }
};
