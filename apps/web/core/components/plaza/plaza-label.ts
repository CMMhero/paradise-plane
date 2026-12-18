/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: label menu Plaza
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import type { PlazaNavItem } from "@plaza/ui";

/**
 * Label area Plaza dalam bahasa orangnya (`plaza.nav.<key>` di paradise.json).
 * Area baru dari `pnpm plaza:sync` yang belum diterjemahkan memakai label
 * Inggris bawaan Plaza, bukan nama kuncinya.
 */
export const plazaLabel = (t: (key: string) => string, item: Pick<PlazaNavItem, "label" | "labelKey">) => {
  const translated = t(item.labelKey);
  return translated && translated !== item.labelKey ? translated : item.label;
};
