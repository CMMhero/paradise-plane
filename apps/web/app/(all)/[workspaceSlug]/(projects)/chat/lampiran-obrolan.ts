/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: lampiran Obrolan dengan pesan galatnya
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { TOAST_TYPE, setToast } from "@plane/propel/toast";
import { useTranslation } from "@plane/i18n";
import { useUploadFailureText } from "@/hooks/use-upload-error-reporter";
import { useUnggahLampiran } from "./unggah-lampiran";

/** `useUnggahLampiran` dengan toast yang sama di halaman Obrolan dan di lobby Plaza. */
export function useLampiranObrolan(slug: string | undefined) {
  const { t } = useTranslation();
  const describeUploadFailure = useUploadFailureText();
  return useUnggahLampiran({
    slug,
    onTolak: (tolak, maksUkuran, maksJumlah) => {
      const terlaluBesar = tolak.filter((x) => x.jenis === "terlalu-besar");
      setToast({
        type: TOAST_TYPE.ERROR,
        title:
          terlaluBesar.length > 0
            ? t("chatux_kelola_ui.file_too_large", {
                name: terlaluBesar[0].nama,
                size: Math.round(maksUkuran / 1024 / 1024),
              })
            : t("chatux_kelola_ui.too_many_files", { count: maksJumlah }),
      });
    },
    onGagal: (gagal, total, alasan) => {
      const teks = describeUploadFailure(alasan);
      // pembatalan oleh pengguna sendiri tidak perlu toast
      if (teks.isCancelled && gagal === total) return;
      setToast({
        type: TOAST_TYPE.ERROR,
        title: gagal === total ? t("chat_ui.upload_failed_all") : t("chat_ui.upload_failed_some", { count: gagal }),
        message: teks.message || t("chat_ui.upload_failed_hint"),
      });
    },
  });
}
