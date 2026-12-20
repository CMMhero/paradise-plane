/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: preferensi tampilan (KEP-64)
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * Fungsi baca/tulis tampilan pindah ke @plane/utils (theme/tampilan.ts) supaya
 * God Mode memakai yang sama. Diekspor ulang di sini agar impor lama tetap jalan.
 */

export { bacaTampilan, CHROMA_RONA, sidikTampilan, TERANG_RONA, terangRona, terapkanTampilan } from "@plane/utils";

/**
 * Simpan tertunda untuk kontrol yang berubah terus (penggeser hue): hanya nilai
 * terakhir yang disimpan, 400 ms sesudah berhenti. `siram` menyimpan yang
 * tertunda SEKARANG; dipanggil saat kontrolnya hilang dari layar, supaya
 * pratinjau yang sudah terlanjur terpasang di <html> tidak pernah tak tersimpan.
 */
export function buatPenundaSimpan<T>(jeda = 400) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let menunggu: { nilai: T; simpan: (nilai: T) => void } | undefined;
  const siram = () => {
    clearTimeout(timer);
    const tertunda = menunggu;
    menunggu = undefined;
    tertunda?.simpan(tertunda.nilai);
  };
  return {
    jadwalkan(nilai: T, simpan: (nilai: T) => void) {
      clearTimeout(timer);
      menunggu = { nilai, simpan };
      timer = setTimeout(siram, jeda);
    },
    siram,
  };
}
