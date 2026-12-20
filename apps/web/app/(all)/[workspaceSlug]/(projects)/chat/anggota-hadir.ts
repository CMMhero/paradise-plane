/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: Obrolan
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

/**
 * Aturan murni bagian "Aktif sekarang" di atas daftar percakapan. Tanpa impor
 * supaya bisa diperiksa lewat tsx (anggota-hadir.check.ts).
 *
 * Isinya orang yang online atau away menurut peta kehadiran soket tab ini.
 * Offline tidak masuk; mereka tetap di tempat biasanya di daftar. Diri sendiri
 * tidak masuk. Online di atas away, lalu menurut nama.
 */

export type TAnggotaHadir = { id: string; nama: string; status: "online" | "away" };

export function pilihAnggotaHadir(
  ids: readonly string[],
  peta: ReadonlyMap<string, "online" | "away">,
  meId: string | null | undefined,
  namaDari: (id: string) => string
): TAnggotaHadir[] {
  const hasil: TAnggotaHadir[] = [];
  const terlihat = new Set<string>();
  for (const id of ids) {
    if (id === meId || terlihat.has(id)) continue;
    const status = peta.get(id);
    if (!status) continue;
    terlihat.add(id);
    hasil.push({ id, nama: namaDari(id), status });
  }
  // oxlint-disable-next-line unicorn/no-array-sort -- larik baru; lib TS proyek belum punya toSorted
  return hasil.sort(
    (a, b) =>
      Number(a.status === "away") - Number(b.status === "away") ||
      a.nama.localeCompare(b.nama) ||
      a.id.localeCompare(b.id)
  );
}
