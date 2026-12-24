/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: perintah Power K untuk Plaza (bagian murni)
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import type { PlazaAction, PlazaDestination, PlazaIconName } from "@plaza/ui/nav";
import { plazaActionsFor, plazaDestinationsFor, plazaNav } from "@plaza/ui/nav";

/**
 * Bagian murni perintah Plaza di Power K: daftar perintah diturunkan dari daftar
 * Plaza sendiri (`plazaDestinations`, `plazaActions`), jadi halaman, tab, atau
 * aksi baru dari `pnpm plaza:sync` otomatis ikut. Tidak ada React di sini supaya
 * bisa dites (tests/plaza-power-k.test.ts). Hook-nya di plaza-commands.ts.
 */

export type TPlazaCommandSpec = {
  /** Id perintah Power K, mis. `plaza_arena_leaderboard`. */
  id: string;
  kind: "destination" | "action";
  /** Kunci Plaza (`arena.leaderboard`, `claim-daily-pack`). */
  key: string;
  /** Area sidebar tempat ia berada, untuk ikon. */
  area: string | null;
  icon: PlazaIconName | null;
  /** Tujuan di bawah `/<slug>/plaza`, boleh dengan query. */
  path: string;
  /** Nama Inggris bawaan Plaza, dipakai bila belum ada terjemahan. */
  label: string;
  /** Kunci terjemahan nama, mis. `plaza.destinations.arena_leaderboard`. */
  labelKey: string;
  /** Aksi yang dijalankan lewat API Plaza, bukan dengan membuka halaman. */
  run: PlazaAction["run"] | null;
  keywords: string[];
};

/** `arena.leaderboard` / `claim-daily-pack` -> `arena_leaderboard` / `claim_daily_pack`. */
export const plazaKeySlug = (key: string) => key.replace(/[.-]/g, "_");

const KATA_UMUM = ["plaza"];

/**
 * Perintah Plaza untuk orang yang tokennya membawa `features`. Aturan yang sama
 * dengan sidebar: halaman yang fiturnya mati tidak muncul.
 */
export function plazaCommandSpecs(features: readonly string[] | undefined): TPlazaCommandSpec[] {
  const areaIcon = new Map(plazaNav.map((item) => [item.key, item.icon] as const));
  const halaman = plazaDestinationsFor(features).map((item: PlazaDestination): TPlazaCommandSpec => ({
    id: `plaza_${plazaKeySlug(item.key)}`,
    kind: "destination",
    key: item.key,
    area: item.area,
    icon: areaIcon.get(item.area) ?? null,
    path: item.path,
    label: item.label,
    labelKey: item.key === item.area ? `plaza.nav.${item.area}` : `plaza.destinations.${plazaKeySlug(item.key)}`,
    run: null,
    keywords: [...KATA_UMUM, ...item.keywords],
  }));
  const aksi = plazaActionsFor(features).map((item: PlazaAction): TPlazaCommandSpec => ({
    id: `plaza_do_${plazaKeySlug(item.key)}`,
    kind: "action",
    key: item.key,
    area: null,
    icon: null,
    path: item.path,
    label: item.label,
    labelKey: `power_k.plaza_actions.${plazaKeySlug(item.key)}`,
    run: item.run ?? null,
    keywords: [...KATA_UMUM, ...item.keywords],
  }));
  return [...halaman, ...aksi];
}

/** Alamat penuh sebuah tujuan Plaza di Space. */
export const plazaHref = (slug: string, path: string) => `/${slug}/plaza${path}`;

/**
 * Judul sebuah halaman: "Arena: Leaderboard". Area itu sendiri hanya namanya. Nama sub-halaman
 * yang sudah memuat nama areanya ("Profile" di Collection, "Edit profile" di Profile) tidak
 * diberi awalan lagi.
 */
export function plazaDestinationName(areaName: string, itemName: string, isArea: boolean): string {
  if (isArea) return areaName;
  const sama = itemName.toLowerCase().startsWith(areaName.toLowerCase());
  return sama ? itemName : `${areaName}: ${itemName}`;
}
