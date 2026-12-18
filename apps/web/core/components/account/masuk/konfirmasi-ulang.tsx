/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: "Pastikan ini Anda" untuk aksi di luar Pengaturan > Keamanan
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useState } from "react";
import useSWR from "swr";
import { namaGalat } from "@/lib/masuk";
import { masukService } from "@/services/masuk.service";
import { DialogKonfirmasi } from "./dialog-konfirmasi";

/**
 * Untuk aksi yang server tolak dengan VERIFICATION_REQUIRED (ganti email, kata sandi
 * pertama, token API, menonaktifkan akun): buka dialog konfirmasi, lalu ulangi aksinya.
 *
 * `tanganiGalat(galat, ulangi)` mengembalikan true kalau galatnya memang itu; pemanggil
 * lalu berhenti tanpa menampilkan galat. Taruh `dialog` di dalam modal pemanggil.
 */
export function useKonfirmasiUlang() {
  const [ulangi, setUlangi] = useState<(() => Promise<unknown>) | null>(null);
  const { data: metode } = useSWR(ulangi ? "masuk-metode-saya" : null, () => masukService.methods(), {
    revalidateOnFocus: false,
  });

  const tanganiGalat = (galat: unknown, aksi: () => Promise<unknown>): boolean => {
    if (namaGalat(galat) !== "VERIFICATION_REQUIRED") return false;
    setUlangi(() => aksi);
    return true;
  };

  const dialog = (
    <DialogKonfirmasi
      isOpen={!!ulangi && !!metode}
      metode={metode}
      onClose={() => setUlangi(null)}
      onTerverifikasi={() => {
        const aksi = ulangi;
        setUlangi(null);
        if (aksi) void aksi();
      }}
    />
  );

  return { tanganiGalat, dialog };
}
