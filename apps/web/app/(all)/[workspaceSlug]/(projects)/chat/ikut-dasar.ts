/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: percakapan tetap di pesan terbaru
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useEffect } from "react";
import type { RefObject } from "react";

/** Sedekat ini dengan dasar masih dihitung "sedang di pesan terbaru". */
const DEKAT_DASAR_PX = 40;

/** Selama ini sesudah pembaca sendiri membuka daftar, isi yang bertambah tinggi tidak diikuti. */
const TAHAN_MS = 300;
let tahanSampai = 0;
/** Panggil sebelum membuka isi atas permintaan pembaca ("Show all"): barisnya tetap di bawah kursor. */
export const tahanIkutDasar = () => {
  tahanSampai = performance.now() + TAHAN_MS;
};

/** Apakah pembaca ada di dasar sebelum isi bertambah tinggi `tambah` px. */
export const tadiDiDasar = (
  { scrollHeight, scrollTop, clientHeight }: Pick<HTMLElement, "scrollHeight" | "scrollTop" | "clientHeight">,
  tambah: number
) => scrollHeight - tambah - scrollTop - clientHeight <= DEKAT_DASAR_PX;

/**
 * Gaya gelembung Plaza datang sesaat setelah pesannya tampil dan beberapa
 * bentuk lebih tinggi. Selama pembaca ada di pesan terbaru, percakapan ikut
 * turun; yang sedang membaca riwayat tidak digeser.
 * `akhirRef` = penanda di ujung daftar; daftarnya adalah saudara sebelumnya.
 */
export function useIkutDasar(akhirRef: RefObject<HTMLElement | null>, kunci: unknown) {
  // `kunci` berganti saat daftarnya elemen lain (percakapan lain, atau baru terisi).
  /* oxlint-disable react/exhaustive-effect-dependencies */
  useEffect(() => {
    const daftar = akhirRef.current?.previousElementSibling;
    const gulir = akhirRef.current?.parentElement;
    if (!daftar || !gulir || typeof ResizeObserver !== "function") return;
    const lalu = { tinggi: daftar.getBoundingClientRect().height };
    const pengamat = new ResizeObserver(() => {
      const baru = daftar.getBoundingClientRect().height;
      const tambah = baru - lalu.tinggi;
      lalu.tinggi = baru;
      if (tambah > 0 && performance.now() > tahanSampai && tadiDiDasar(gulir, tambah))
        gulir.scrollTop = gulir.scrollHeight;
    });
    pengamat.observe(daftar);
    return () => pengamat.disconnect();
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- `kunci` hanya pemicu: daftarnya elemen baru
  }, [akhirRef, kunci]);
  /* oxlint-enable react/exhaustive-effect-dependencies */
}
