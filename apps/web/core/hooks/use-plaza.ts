/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: Plaza di dalam Space
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import useSWR from "swr";
// lib
import type { TPlazaFeature } from "@plane/types";
import { classifyPlazaError, createPlazaTokenSource, type TPlazaAvailability } from "@/lib/plaza-token";
// services
import { PlazaService } from "@/services/plaza.service";

const plazaService = new PlazaService();

/** Satu sumber token untuk seluruh tab: sidebar dan halaman Plaza berbagi cache-nya. */
export const plazaTokens = createPlazaTokenSource({ fetchToken: () => plazaService.getToken() });

type TPlazaAccess = { availability: TPlazaAvailability; features: TPlazaFeature[] | undefined };

export const PLAZA_AVAILABILITY_KEY = "PLAZA_AVAILABILITY";

/**
 * Apakah Plaza terbuka bagi orang ini. Pertanyaannya sekaligus mengambil token
 * pertama, jadi halaman Plaza bisa langsung memakainya. `undefined` selama
 * jawabannya belum datang: menu disembunyikan dulu supaya tidak berkedip.
 * `features` = fitur yang nyala menurut token (God Mode > Integrations > Plaza);
 * `undefined` = semua nyala (klaim tak ada, atau token belum ada).
 */
export const usePlazaAvailability = () => {
  const { data, isLoading, mutate } = useSWR<TPlazaAccess>(
    PLAZA_AVAILABILITY_KEY,
    () =>
      plazaTokens.token().then(
        (): TPlazaAccess => ({ availability: "available", features: plazaTokens.features() }),
        (error: unknown): TPlazaAccess => ({ availability: classifyPlazaError(error), features: undefined })
      ),
    { revalidateIfStale: false, revalidateOnFocus: false, revalidateOnReconnect: false, shouldRetryOnError: false }
  );
  return { availability: data?.availability, features: data?.features, isLoading, retry: () => mutate() };
};
