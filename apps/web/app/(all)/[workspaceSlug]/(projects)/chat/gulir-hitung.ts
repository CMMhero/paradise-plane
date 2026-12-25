/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: pesan yang datang sesudah satu pesan
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

/** Berapa pesan orang lain sesudah `idLalu`, dan apakah saya sendiri mengirim di antaranya. Murni, diuji. */
export function pesanSesudah(
  pesan: readonly { id: string; pengirim: string | null }[],
  idLalu: string,
  sayaId: string | undefined
): { jumlah: number; milikSaya: boolean } {
  const di = pesan.findIndex((p) => p.id === idLalu);
  // Pesan lama itu dihapus atau sudah keluar dari halaman terbaru: anggap satu yang baru.
  const sesudah = di === -1 ? pesan.slice(-1) : pesan.slice(di + 1);
  const milikSaya = sesudah.some((p) => sayaId !== undefined && p.pengirim === sayaId);
  return { jumlah: sesudah.filter((p) => p.pengirim !== sayaId).length, milikSaya };
}
