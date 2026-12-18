/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: halaman awal pilihan orangnya (KEP-64)
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * `profile.theme.halaman_awal` menentukan apa yang terbuka saat orangnya
 * MENDARAT di akar workspace (`/<slug>/`): sesudah masuk, membuka tab baru,
 * atau mengetik alamatnya. Mengklik Home di sidebar tetap membuka Home.
 */

import type { TTampilanHalamanAwal } from "@plane/types";

/**
 * Jalur tujuan, atau null kalau Home yang dipilih. `userId` dibutuhkan untuk
 * "Your work" (`/<slug>/profile/<userId>/`), sama seperti tautan sidebar.
 */
export function jalurHalamanAwal(
  halaman: TTampilanHalamanAwal,
  workspaceSlug: string,
  userId: string | undefined
): string | null {
  if (halaman === "inbox") return `/${workspaceSlug}/notifications/`;
  if (halaman === "your_work" && userId) return `/${workspaceSlug}/profile/${userId}/`;
  return null;
}

/**
 * Benar hanya pada entri riwayat PERTAMA tab ini. React Router menyimpan
 * `idx` di `history.state`: 0 untuk halaman yang dibuka langsung, tetap 0
 * sesudah `replace` (mis. pengalihan dari `/` ke workspace), dan naik pada
 * setiap navigasi di dalam aplikasi. Jadi klik Home di sidebar tidak ikut.
 */
export function baruMendarat(state: unknown): boolean {
  if (typeof state !== "object" || state === null) return true;
  const idx = (state as { idx?: unknown }).idx;
  return typeof idx !== "number" || idx === 0;
}
