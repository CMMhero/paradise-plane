/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: blok kartu beruntun yang sedang terbuka
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useCallback, useMemo, useState } from "react";
import type { TBaris } from "../baris";
import { tahanIkutDasar } from "../ikut-dasar";
import { buatKunciRentetan, rentetanBerisi, satukanRentetan } from "./rentetan";

/** Baris siap gambar dengan kartu beruntun disatukan, dan blok mana yang sedang dibuka penuh. */
export const useRentetan = (baris: TBaris[]) => {
  const [kunciUntuk] = useState(buatKunciRentetan);
  const [terbuka, setTerbuka] = useState<ReadonlySet<string>>(new Set());
  const barisTampil = useMemo(() => satukanRentetan(baris, kunciUntuk), [baris, kunciUntuk]);

  const alihBlok = useCallback((kunci: string) => {
    tahanIkutDasar();
    setTerbuka((lama) => {
      const baru = new Set(lama);
      if (!baru.delete(kunci)) baru.add(kunci);
      return baru;
    });
  }, []);

  /** Buka blok yang menyembunyikan pesan ini. true = ada yang dibuka, elemennya menyusul. */
  const bukaBlokBerisi = (pesanId: string): boolean => {
    const blok = rentetanBerisi(barisTampil, pesanId);
    if (!blok || terbuka.has(blok.kunci)) return false;
    alihBlok(blok.kunci);
    return true;
  };

  return { barisTampil, terbuka, alihBlok, bukaBlokBerisi };
};
