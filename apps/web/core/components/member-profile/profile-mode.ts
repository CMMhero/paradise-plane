/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: profil Plaza di popup orang Space
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * Apa yang dibuka klik pada seseorang di Space:
 * - `plaza`: profil Plaza lengkap orangnya (sampul, level, statistik, koleksi)
 *   di dialog Space, dengan aksi Space di bawahnya (`MemberProfileSheet`).
 * - `card`: kartu anggota ringkas Space seperti biasa.
 * `plaza` hanya bila Plaza terbuka bagi pemirsa dan fitur Profiles nyala. Selama
 * jawabannya belum datang: `card`, supaya klik tidak pernah menunggu Plaza.
 */

import type { TPlazaFeature } from "@plane/types";
// hooks
import { usePlazaAvailability } from "@/hooks/use-plaza";
// lib
import { isPlazaFeatureOn } from "@/lib/plaza-features";
import type { TPlazaAvailability } from "@/lib/plaza-token";

export type TMemberProfileMode = "plaza" | "card";

export const pickMemberProfileMode = (
  availability: TPlazaAvailability | undefined,
  features: readonly TPlazaFeature[] | undefined
): TMemberProfileMode => (availability === "available" && isPlazaFeatureOn(features, "profiles") ? "plaza" : "card");

export function useMemberProfileMode(): TMemberProfileMode {
  const { availability, features } = usePlazaAvailability();
  return pickMemberProfileMode(availability, features);
}

/**
 * Apa yang dilakukan perubahan popover (alasan dari Base UI: "trigger-press",
 * "outside-press", "escape-key", ...):
 * - `sheet`: Plaza nyala dan orangnya ditekan (mouse, tap, Enter): buka profil
 *   lengkap, dari kartu hover yang sedang terbuka maupun tidak.
 * - `keep`: kartu hover sudah terbuka saat pointer menekan pemicunya; trigger
 *   Base UI akan menutupnya, padahal orangnya baru meraih kartu itu.
 * - `set`: ikuti Base UI.
 */
export const resolvePopoverChange = (
  mode: TMemberProfileMode,
  openOnHover: boolean,
  next: boolean,
  reason: string
): "sheet" | "keep" | "set" => {
  if (reason !== "trigger-press") return "set";
  if (mode === "plaza") return "sheet";
  return !next && openOnHover ? "keep" : "set";
};
