/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: Plaza di dalam Space
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import useSWR from "swr";
// lib
import { classifyPlazaError, createPlazaTokenSource, type TPlazaAvailability } from "@/lib/plaza-token";
// services
import { PlazaService } from "@/services/plaza.service";

const plazaService = new PlazaService();

/** Satu sumber token untuk seluruh tab: sidebar dan halaman Plaza berbagi cache-nya. */
export const plazaTokens = createPlazaTokenSource({ fetchToken: () => plazaService.getToken() });

export const PLAZA_AVAILABILITY_KEY = "PLAZA_AVAILABILITY";

/**
 * Apakah Plaza terbuka bagi orang ini. Pertanyaannya sekaligus mengambil token
 * pertama, jadi halaman Plaza bisa langsung memakainya. `undefined` selama
 * jawabannya belum datang: menu disembunyikan dulu supaya tidak berkedip.
 */
export const usePlazaAvailability = () => {
  const { data, isLoading, mutate } = useSWR<TPlazaAvailability>(
    PLAZA_AVAILABILITY_KEY,
    () =>
      plazaTokens.token().then(
        (): TPlazaAvailability => "available",
        (error: unknown) => classifyPlazaError(error)
      ),
    { revalidateIfStale: false, revalidateOnFocus: false, revalidateOnReconnect: false, shouldRetryOnError: false }
  );
  return { availability: data, isLoading, retry: () => mutate() };
};
