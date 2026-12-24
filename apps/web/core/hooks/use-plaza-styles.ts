/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: gaya Collection Plaza di seluruh Space
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import useSWR, { mutate } from "swr";
// hooks
import { plazaTokens, usePlazaAvailability } from "@/hooks/use-plaza";
// lib
import { isPlazaFeatureOn } from "@/lib/plaza-features";
import {
  createPlazaStylesBatcher,
  fetchPlazaStyles,
  PLAZA_DEFAULT_STYLES,
  PLAZA_STYLES_KEY,
  PLAZA_STYLES_TTL_MS,
  plazaStylesKey,
  type TPlazaStyles,
} from "@/lib/plaza-styles";

/** Satu pengumpul untuk seluruh tab: semua avatar di halaman berbagi request-nya. */
const batcher = createPlazaStylesBatcher({
  fetchBatch: (subs) => fetchPlazaStyles(subs, plazaTokens.getToken),
});

/** Plaza mengabarkan gaya baru lewat event ini (`STYLES_CHANGED_EVENT` di Plaza): header dan sidebar ikut saat itu juga. */
export const refreshPlazaStyles = () =>
  void mutate((key) => Array.isArray(key) && key[0] === PLAZA_STYLES_KEY);
if (typeof window !== "undefined") window.addEventListener("plaza:styles-changed", refreshPlazaStyles);

/**
 * Apa yang dipakai `sub` dari Collection Plaza. Selalu mengembalikan gaya:
 * bawaan selama memuat, saat Plaza tidak terbuka bagi pemirsa, fitur Arena
 * (pemilik Collection) dimatikan, atau request gagal. Satu kunci SWR per orang,
 * tetapi request-nya dikumpulkan (lihat `createPlazaStylesBatcher`), jadi
 * daftar 50 baris tetap satu request.
 */
export function usePlazaStyles(sub: string | null | undefined): TPlazaStyles {
  const { availability, features } = usePlazaAvailability();
  const enabled = availability === "available" && isPlazaFeatureOn(features, "arena");
  const { data } = useSWR<TPlazaStyles>(plazaStylesKey(enabled, sub), () => batcher.load(sub!), {
    revalidateOnFocus: false,
    revalidateOnReconnect: false,
    shouldRetryOnError: false,
    dedupingInterval: PLAZA_STYLES_TTL_MS,
  });
  return data ?? PLAZA_DEFAULT_STYLES;
}
