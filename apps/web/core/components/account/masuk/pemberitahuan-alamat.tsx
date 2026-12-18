/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: passkey hanya jalan di alamat https Space
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { TriangleAlert } from "lucide-react";
import { useTranslation } from "@plane/i18n";
import { alamatMasukPasskey } from "@/lib/masuk";

type Props = {
  origin: string;
  nextPath: string | null;
};

/**
 * Halaman dibuka lewat IP kantor atau http: WebAuthn menolak di sana dengan galat
 * yang membingungkan, jadi tombol passkey diganti petunjuk ke alamat yang benar.
 */
export function PemberitahuanAlamatPasskey({ origin, nextPath }: Props) {
  const { t } = useTranslation();
  return (
    <div role="note" className="flex gap-3 rounded-lg border border-subtle bg-layer-1 p-3 text-13">
      <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning-primary" aria-hidden />
      <div className="min-w-0 space-y-1.5">
        <p className="font-medium text-primary">{t("masuk_ui.wrong_origin_title", { origin })}</p>
        <p className="text-tertiary">{t("masuk_ui.wrong_origin_body", { current: window.location.origin })}</p>
        <a
          href={alamatMasukPasskey(origin, nextPath)}
          className="inline-block font-medium break-all text-accent-primary hover:underline"
        >
          {t("masuk_ui.wrong_origin_button", { origin })}
        </a>
      </div>
    </div>
  );
}
