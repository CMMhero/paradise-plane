/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: kartu Plaza di kartu profil anggota
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import useSWR from "swr";
// hooks
import { usePlazaAvailability } from "@/hooks/use-plaza";
// lib
import { isPlazaFeatureOn } from "@/lib/plaza-features";
import { fetchPlazaCard, PLAZA_CARD_TTL_MS, plazaCardKey, type TPlazaCard } from "@/lib/plaza-card";

/**
 * Lencana, streak, dan kelas flange satu orang dari Plaza. Dipanggil dari isi
 * kartu profil, jadi baru meminta saat kartunya dibuka. `card` kosong berarti
 * tidak ada yang ditampilkan: Plaza tidak terbuka bagi pemirsa, orang itu tak
 * dikenal Plaza (404), atau request gagal.
 */
export function usePlazaCard(sub: string | undefined) {
  const { availability, features } = usePlazaAvailability();
  // The card is part of Profiles: with that feature off nothing is requested or shown.
  const profilesOn = isPlazaFeatureOn(features, "profiles");
  const { data, isLoading } = useSWR<TPlazaCard | null>(
    plazaCardKey(profilesOn ? availability : undefined, sub),
    () => fetchPlazaCard(sub!),
    {
      revalidateOnFocus: false,
      revalidateOnReconnect: false,
      shouldRetryOnError: false,
      dedupingInterval: PLAZA_CARD_TTL_MS,
    }
  );
  return { card: data ?? null, isLoading, isAvailable: availability === "available" && profilesOn };
}
