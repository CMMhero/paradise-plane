/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: latar Plaza di belakang aplikasi
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { usePathname } from "next/navigation";
// hooks
import { usePlazaStyles } from "@/hooks/use-plaza-styles";
import { useUser } from "@/hooks/store/user";
// lib
import { plazaAppBackground } from "@/lib/plaza-styles";

/** Latar yang dipakai orang yang sedang masuk di belakang aplikasi pada halaman ini, atau null. */
export function usePlazaAppBackground(): string | null {
  const { data: currentUser } = useUser();
  return plazaAppBackground(usePlazaStyles(currentUser?.id), usePathname());
}
