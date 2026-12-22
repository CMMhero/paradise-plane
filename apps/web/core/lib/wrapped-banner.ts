/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: spanduk Wrapped di beranda Space
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * Jendela Wrapped dihitung di klien dari `wrappedWindow` (kontrak Plaza, jam kantor
 * Asia/Jakarta), tanpa jaringan. Tutup spanduk disimpan per orang dan per tahun di
 * localStorage; penyimpanan yang diblokir dibaca sebagai "belum ditutup".
 */

import { wrappedWindow } from "@plaza/contracts";

/** Tahun Wrapped yang sedang terbuka, atau `null` kalau jendelanya tutup. */
export const openWrappedYear = (now: Date): number | null => {
  const w = wrappedWindow(now);
  return w.open ? w.year : null;
};

const dismissKey = (userId: string, year: number) => `paradise.wrapped-banner.${userId}.${year}`;

const storage = (): Storage | undefined => {
  try {
    return typeof window === "undefined" ? undefined : window.localStorage;
  } catch {
    return undefined;
  }
};

export const isWrappedBannerDismissed = (userId: string, year: number): boolean => {
  try {
    return storage()?.getItem(dismissKey(userId, year)) === "1";
  } catch {
    return false;
  }
};

export const dismissWrappedBanner = (userId: string, year: number): void => {
  try {
    storage()?.setItem(dismissKey(userId, year), "1");
  } catch {
    /* penyimpanan diblokir: spanduk tetap hilang sampai halaman dimuat ulang */
  }
};
