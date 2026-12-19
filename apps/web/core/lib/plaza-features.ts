/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: fitur Plaza yang dimatikan di God Mode
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * Token Plaza membawa klaim `features`: kunci fitur yang NYALA. Klaim yang
 * tidak ada (Space lama) berarti semua nyala, larik kosong berarti semua mati.
 * Daftar kuncinya kontrak dengan Plaza dan `KUNCI_FITUR` di plane/plaza/fitur.py.
 */

import type { TPlazaFeature } from "@plane/types";

export const PLAZA_FEATURES: readonly TPlazaFeature[] = [
  "arena",
  "games",
  "sap-lab",
  "focus",
  "notes",
  "lobby",
  "radio",
  "display",
  "profiles",
];

/**
 * Area sidebar (`plazaNav[].key`) yang berada di bawah sebuah fitur. Area yang
 * tidak tercantum (beranda, acara, pesan bareng) tidak punya sakelar dan selalu tampil.
 */
const NAV_FEATURE: Readonly<Record<string, TPlazaFeature>> = {
  arena: "arena",
  xp: "arena",
  leaderboard: "arena",
  games: "games",
  "sap-lab": "sap-lab",
  focus: "focus",
  notes: "notes",
  lobby: "lobby",
  radio: "radio",
  standby: "display",
  profile: "profiles",
};

/** `features` dari token: hanya kunci yang dikenal, urutan tetap. `undefined` = klaim tak ada. */
export const parsePlazaFeatures = (value: unknown): TPlazaFeature[] | undefined =>
  Array.isArray(value) ? PLAZA_FEATURES.filter((f) => value.includes(f)) : undefined;

export const isPlazaFeatureOn = (features: readonly string[] | undefined, feature: TPlazaFeature) =>
  features === undefined || features.includes(feature);

export const isPlazaNavVisible = (navKey: string, features: readonly string[] | undefined) => {
  const feature = NAV_FEATURE[navKey];
  return feature === undefined || isPlazaFeatureOn(features, feature);
};
