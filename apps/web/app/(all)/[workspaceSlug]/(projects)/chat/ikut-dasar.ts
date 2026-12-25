/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: percakapan tetap di pesan terbaru
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import { DEKAT_DASAR_PX, masihDiDasar, pesanSesudah } from "./gulir-hitung";

/** Selama ini sesudah pembaca sendiri membuka daftar, isi yang bertambah tinggi tidak diikuti. */
const TAHAN_MS = 300;
let tahanSampai = 0;
/** Panggil sebelum membuka isi atas permintaan pembaca ("Show all"): barisnya tetap di bawah kursor. */
export const tahanIkutDasar = () => {
  tahanSampai = performance.now() + TAHAN_MS;
};

const jarakDasar = (el: HTMLElement) => el.scrollHeight - el.scrollTop - el.clientHeight;

type TOpsi = {
  /** Wadah yang bergulir; isinya satu elemen atau lebih. */
  daftarRef: RefObject<HTMLElement | null>;
  /** Percakapan yang dibuka. Berganti = mulai dari pesan terbaru. */
  kunci: string | null;
  pesan: readonly { id: string; pengirim: string | null }[] | undefined;
  sayaId: string | undefined;
};

/**
 * Gulir satu percakapan, sama di halaman Obrolan dan di lobby Plaza:
 * - dibuka atau berganti percakapan: di pesan terbaru;
 * - kiriman sendiri: selalu turun;
 * - pesan orang lain: turun hanya kalau pembaca sedang di dasar, selain itu
 *   `baru` menghitungnya untuk tombol "ke pesan terbaru";
 * - gambar yang baru termuat, gaya gelembung yang menyusul, atau papan ketik HP
 *   yang mengecilkan wadah: pembaca di dasar tetap di dasar.
 *
 * Pemicunya id pesan TERAKHIR, bukan jumlah pesan. Server mengirim satu halaman
 * pesan terbaru, jadi di percakapan panjang jumlahnya tetap sama walau ada yang
 * baru, dan dulu percakapan seperti itu tidak pernah ikut turun.
 */
export function useGulirObrolan({ daftarRef, kunci, pesan, sayaId }: TOpsi) {
  const diDasarRef = useRef(true);
  const posisiRef = useRef(0);
  const laluRef = useRef<{ kunci: string | null; id: string | null }>({ kunci: null, id: null });
  const [jauh, setJauh] = useState(false);
  const [baru, setBaru] = useState(0);

  const catatPosisi = useCallback(() => {
    const el = daftarRef.current;
    if (!el) return;
    // Pembaca membuka daftar sendiri (`tahanIkutDasar`): hanya jaraknya yang dihitung, dan isinya tidak digeser.
    const diDasar = masihDiDasar(el, posisiRef.current, diDasarRef.current && performance.now() > tahanSampai);
    diDasarRef.current = diDasar;
    // Dasarnya yang bergeser, bukan pembacanya: ikut turun.
    if (diDasar && jarakDasar(el) > DEKAT_DASAR_PX) el.scrollTop = el.scrollHeight;
    posisiRef.current = el.scrollTop;
    setJauh(!diDasar);
    if (diDasar) setBaru(0);
  }, [daftarRef]);

  const turun = useCallback(() => {
    const el = daftarRef.current;
    diDasarRef.current = true;
    if (el) {
      el.scrollTop = el.scrollHeight;
      posisiRef.current = el.scrollTop;
    }
    setJauh(false);
    setBaru(0);
  }, [daftarRef]);

  const idTerakhir = pesan?.[pesan.length - 1]?.id ?? null;
  /* oxlint-disable react/set-state-in-effect, react/exhaustive-effect-dependencies, react-hooks/exhaustive-deps */
  useLayoutEffect(() => {
    const lalu = laluRef.current;
    laluRef.current = { kunci, id: idTerakhir };
    if (lalu.kunci !== kunci || lalu.id === null) return turun();
    if (lalu.id === idTerakhir) return;
    const { jumlah, milikSaya } = pesanSesudah(pesan ?? [], lalu.id, sayaId);
    if (milikSaya || diDasarRef.current) turun();
    else if (jumlah > 0) setBaru((n) => n + jumlah);
    // `pesan` berganti identitas tiap penarikan; hanya pesan terakhir yang berarti.
  }, [kunci, idTerakhir]);
  /* oxlint-enable react/set-state-in-effect, react/exhaustive-effect-dependencies, react-hooks/exhaustive-deps */

  const berisi = !!pesan?.length;
  useEffect(() => {
    const el = daftarRef.current;
    if (!el || typeof ResizeObserver !== "function") return;
    const pengamat = new ResizeObserver(() => {
      if (performance.now() <= tahanSampai) return catatPosisi();
      if (diDasarRef.current) el.scrollTop = el.scrollHeight;
    });
    // Wadahnya (papan ketik HP, panel yang diubah ukurannya) dan isinya.
    pengamat.observe(el);
    for (const isi of el.children) pengamat.observe(isi);
    return () => pengamat.disconnect();
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- `kunci` dan `berisi` hanya pemicu: isinya elemen baru
  }, [daftarRef, catatPosisi, kunci, berisi]);

  return { saatGulir: catatPosisi, jauh, baru, keTerbaru: turun };
}
