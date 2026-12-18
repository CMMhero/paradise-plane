/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: kode pemulihan, ditampilkan sekali
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useState } from "react";
import { Check, Copy, Download } from "lucide-react";
import { useTranslation } from "@plane/i18n";
import { Button } from "@plane/propel/button";
import { EModalPosition, EModalWidth, ModalCore } from "@plane/ui";
import { teksKodePemulihan } from "@/lib/masuk";

type Props = {
  kode: string[];
  buka: boolean;
  email: string;
  onClose: () => void;
};

export function DialogKodePemulihan({ kode, buka, email, onClose }: Props) {
  const { t } = useTranslation();
  const [tersalin, setTersalin] = useState(false);
  const teks = () => teksKodePemulihan(kode, email, new Date().toISOString().slice(0, 10));

  const salin = async () => {
    await navigator.clipboard.writeText(teks());
    setTersalin(true);
  };

  const unduh = () => {
    const url = URL.createObjectURL(new Blob([teks()], { type: "text/plain" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "space-recovery-codes.txt";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    // Tidak tertutup oleh klik di luar atau Escape: kodenya tidak bisa dilihat lagi sesudah ini.
    <ModalCore isOpen={buka} position={EModalPosition.CENTER} width={EModalWidth.MD}>
      <div className="space-y-4 p-5">
        <div className="space-y-1">
          <h3 className="text-16 font-medium text-primary">{t("masuk_ui.settings.codes_title")}</h3>
          <p className="text-13 text-tertiary">{t("masuk_ui.settings.codes_body")}</p>
        </div>
        <ul className="grid grid-cols-2 gap-x-6 gap-y-1.5 rounded-lg bg-layer-1 p-4 font-mono text-14 text-primary tabular-nums">
          {kode.map((k) => (
            <li key={k}>{k}</li>
          ))}
        </ul>
        <div className="flex flex-wrap justify-between gap-2">
          <div className="flex gap-2">
            <Button variant="secondary" prependIcon={tersalin ? <Check /> : <Copy />} onClick={() => void salin()}>
              {tersalin ? t("masuk_ui.settings.codes_copied") : t("masuk_ui.settings.codes_copy")}
            </Button>
            <Button variant="secondary" prependIcon={<Download />} onClick={unduh}>
              {t("masuk_ui.settings.codes_download")}
            </Button>
          </div>
          <Button variant="primary" onClick={onClose}>
            {t("masuk_ui.settings.codes_done")}
          </Button>
        </div>
      </div>
    </ModalCore>
  );
}
