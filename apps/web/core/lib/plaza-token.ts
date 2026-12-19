/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: cache token Plaza di peramban
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * Plaza (paradise/PLAZA.md, Contract 4) memanggil `getToken` sebelum setiap
 * request ke `/plaza/api/*`. Token Space berumur 10 menit, jadi satu token
 * dipakai ulang sampai sekitar 60 detik sebelum habis. Murni (tanpa store dan
 * axios) supaya bisa diuji: lihat tests/plaza-token.test.ts.
 */

import type { TPlazaFeature } from "@plane/types";
import { parsePlazaFeatures } from "@/lib/plaza-features";

export type TPlazaTokenResponse = {
  token: string;
  expires_at: string;
  /** Enabled Plaza feature keys. Missing (older Space) = all on, empty = all off. */
  features?: string[];
};

/** A non-200 answer from `GET /api/plaza/token/`. `status` is undefined when the request never got an answer. */
export class PlazaTokenError extends Error {
  constructor(
    readonly status: number | undefined,
    readonly code: string | undefined
  ) {
    super(`Plaza token request failed (${status ?? "network"}${code ? `, ${code}` : ""})`);
    this.name = "PlazaTokenError";
  }
}

/** Status Plaza untuk orang ini, dari jawaban pertama endpoint token. */
export type TPlazaAvailability =
  /** Token terbit: menu dan halaman Plaza tampil. */
  | "available"
  /** 404: Plaza tidak dipasang di God Mode > Integrations. */
  | "not_configured"
  /** 403 `no_access` / `inactive_member`: Plaza dimatikan untuk akun ini. */
  | "no_access"
  /** Lainnya (503, 429, jaringan): sementara, halaman menawarkan coba lagi. */
  | "error";

export type TPlazaTokenSource = {
  /** Token yang masih segar, atau token baru. Melempar galat endpoint apa adanya. */
  token: (options?: { forceRefresh?: boolean }) => Promise<string>;
  /** Bentuk `GetToken` Plaza: null bila token tak bisa didapat (Plaza lalu menjawab 401 sendiri). */
  getToken: (options?: { forceRefresh?: boolean }) => Promise<string | null>;
  /** `features` dari token terakhir yang diterima, atau undefined bila belum ada atau klaimnya tak ada. */
  features: () => TPlazaFeature[] | undefined;
  /** Lupakan token tersimpan, mis. sesudah keluar. */
  clear: () => void;
};

const REFRESH_MARGIN_MS = 60_000;
/** Bila umur token tak terbaca sama sekali, simpan selama ini saja. */
const FALLBACK_LIFETIME_MS = 2 * REFRESH_MARGIN_MS;

/** `iat`/`exp` dari muatan JWT tanpa memverifikasi (itu urusan Plaza). */
const readClaims = (token: string): { iat?: number; exp?: number } => {
  try {
    const payload = token.split(".")[1];
    if (!payload) return {};
    const json = atob(payload.replaceAll("-", "+").replaceAll("_", "/"));
    const claims = JSON.parse(json) as { iat?: unknown; exp?: unknown };
    return {
      iat: typeof claims.iat === "number" ? claims.iat : undefined,
      exp: typeof claims.exp === "number" ? claims.exp : undefined,
    };
  } catch {
    return {};
  }
};

/**
 * Umur token dalam ms. Diambil dari `exp - iat` (keduanya jam server), jadi jam
 * peramban yang meleset tidak membuat setiap request meminta token baru dan
 * menabrak throttle 30/menit. `expires_at` dipakai hanya bila klaimnya tak ada.
 */
export const tokenLifetimeMs = (response: TPlazaTokenResponse, now: number): number => {
  const { iat, exp } = readClaims(response.token);
  if (iat !== undefined && exp !== undefined && exp > iat) return (exp - iat) * 1000;
  const expiresAt = Date.parse(response.expires_at);
  return Number.isFinite(expiresAt) && expiresAt > now ? expiresAt - now : FALLBACK_LIFETIME_MS;
};

export const classifyPlazaError = (error: unknown): TPlazaAvailability => {
  const { status, code } = (error ?? {}) as { status?: number; code?: string };
  if (status === 404) return "not_configured";
  if (status === 403 && (code === "no_access" || code === "inactive_member")) return "no_access";
  return "error";
};

export function createPlazaTokenSource({
  fetchToken,
  now = Date.now,
}: {
  fetchToken: () => Promise<TPlazaTokenResponse>;
  now?: () => number;
}): TPlazaTokenSource {
  let cached: { token: string; refreshAt: number } | null = null;
  let features: TPlazaFeature[] | undefined;
  // Satu request sekaligus: halaman Plaza memanggil getToken untuk tiap query
  // yang berangkat bersamaan, dan semuanya menunggu token yang sama.
  let inflight: Promise<string> | null = null;

  const load = () => {
    inflight ??= (async () => {
      try {
        const fetchedAt = now();
        const response = await fetchToken();
        const lifetime = tokenLifetimeMs(response, fetchedAt);
        // Token yang umurnya di bawah dua kali margin tetap dipakai separuh umurnya.
        const keep = Math.max(lifetime - REFRESH_MARGIN_MS, lifetime / 2);
        cached = { token: response.token, refreshAt: fetchedAt + keep };
        features = parsePlazaFeatures(response.features);
        return response.token;
      } finally {
        inflight = null;
      }
    })();
    return inflight;
  };

  const token: TPlazaTokenSource["token"] = async (options) => {
    if (options?.forceRefresh) cached = null;
    else if (cached && now() < cached.refreshAt) return cached.token;
    // Request yang sedang jalan dimulai sesudah token yang ditolak, jadi
    // forceRefresh pun cukup menunggunya.
    return load();
  };

  return {
    token,
    getToken: async (options) => {
      try {
        return await token(options);
      } catch {
        return null;
      }
    },
    features: () => features,
    clear: () => {
      cached = null;
      features = undefined;
    },
  };
}
