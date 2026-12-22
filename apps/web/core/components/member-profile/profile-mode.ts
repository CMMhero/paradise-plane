/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: profil Plaza di popup orang Space
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * Apa yang dibuka klik pada seseorang di Space:
 * - `plaza`: popup kecil berisi kepala profil Plaza orangnya (`PlazaCompactCard`);
 *   "View profile" di dalamnya membuka profil lengkap di dialog Space
 *   (`MemberProfileSheet`).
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
 * "outside-press", "escape-key", ...). Popup kecil sama di kedua mode (Plaza:
 * kepala profil Plaza; biasa: kartu ringkas Space), jadi tekan pemicu tidak
 * pernah melompat ke profil lengkap; itu aksi "View profile" di dalam popup.
 * - `keep`: kartu hover sudah terbuka saat pointer menekan pemicunya; trigger
 *   Base UI akan menutupnya, padahal orangnya baru meraih kartu itu.
 * - `set`: ikuti Base UI.
 */
export const resolvePopoverChange = (openOnHover: boolean, next: boolean, reason: string): "keep" | "set" =>
  reason === "trigger-press" && !next && openOnHover ? "keep" : "set";
