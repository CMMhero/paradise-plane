/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: layar masuk milik aplikasi SSO
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useSearchParams } from "next/navigation";
import useSWR from "swr";
import { API_BASE_URL } from "@plane/constants";

export type TAplikasiMasuk = {
  slug: string;
  name: string;
  description: string;
  logo_url: string;
  base_url: string;
};

// Bentuk next_path yang dibuat OtorisasiView saat aplikasi internal meminta masuk.
const POLA_LANJUT = /^\/auth\/oidc\/lanjut\/([\w-]+)\/$/;

async function ambil(token: string): Promise<TAplikasiMasuk | null> {
  const jawab = await fetch(`${API_BASE_URL}/auth/oidc/lanjut/${token}/app/`, { credentials: "omit" });
  if (!jawab.ok) return null;
  const aplikasi = (await jawab.json()) as TAplikasiMasuk;
  // Space serves the logo itself (/auth/oidc/apps/<slug>/logo.svg), so it loads outside the office too.
  return { ...aplikasi, logo_url: `${API_BASE_URL}${aplikasi.logo_url}` };
}

/** Aplikasi internal yang sedang menunggu orang ini masuk, atau null untuk masuk Space biasa. */
export function useAplikasiMasuk(): { aplikasi: TAplikasiMasuk | null; memuat: boolean } {
  const nextPath = useSearchParams().get("next_path") ?? "";
  const token = POLA_LANJUT.exec(nextPath)?.[1];
  const { data, isLoading } = useSWR(token ? ["aplikasi-masuk", token] : null, () => ambil(token!), {
    revalidateOnFocus: false,
    shouldRetryOnError: false,
  });
  return { aplikasi: data ?? null, memuat: isLoading };
}
