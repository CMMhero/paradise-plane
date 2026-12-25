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

/** Sedekat ini dengan dasar masih dihitung "sedang di pesan terbaru". */
export const DEKAT_DASAR_PX = 80;

type TKotak = Pick<HTMLElement, "scrollHeight" | "scrollTop" | "clientHeight">;

/**
 * Sesudah kejadian gulir: masih di pesan terbaru? Hanya menggulir NAIK yang
 * meninggalkannya. Papan ketik HP yang terbuka dan gambar yang baru termuat juga
 * menjauhkan dasarnya, dan kejadian gulirnya bisa datang sebelum ukurannya dilaporkan.
 */
export const masihDiDasar = (el: TKotak, posisiLalu: number, tadi: boolean) =>
  el.scrollHeight - el.scrollTop - el.clientHeight <= DEKAT_DASAR_PX || (tadi && el.scrollTop >= posisiLalu);
