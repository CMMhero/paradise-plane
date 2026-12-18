/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: memasang aplikasi autentikator
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useState } from "react";
import type { FormEvent } from "react";
import { useTranslation } from "@plane/i18n";
import { Button } from "@plane/propel/button";
import type { TSignInMethodsChange } from "@plane/types";
import { EModalPosition, EModalWidth, Input, ModalCore } from "@plane/ui";
import { KodeQr } from "@/components/account/masuk";
import { kelompokkanRahasia, kunciGalat } from "@/lib/masuk";
import { masukService } from "@/services/masuk.service";

export type TPemasanganAutentikator = { secret: string; uri: string };

type Props = {
  pemasangan: TPemasanganAutentikator | null;
  onClose: () => void;
  onAktif: (hasil: TSignInMethodsChange) => void;
};

/** Langkah kedua sesudah server membuat rahasia: pindai, lalu ketik satu kode untuk menyalakannya. */
export function DialogAutentikator({ pemasangan, onClose, onAktif }: Props) {
  const { t } = useTranslation();
  const [kode, setKode] = useState("");
  const [galat, setGalat] = useState("");
  const [sibuk, setSibuk] = useState(false);

  const tutup = () => {
    setKode("");
    setGalat("");
    onClose();
  };

  const kirim = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSibuk(true);
    setGalat("");
    try {
      const hasil = await masukService.authenticatorConfirm(kode);
      setKode("");
      onAktif(hasil);
    } catch (err) {
      setGalat(kunciGalat(err));
    } finally {
      setSibuk(false);
    }
  };

  return (
    <ModalCore isOpen={!!pemasangan} handleClose={tutup} position={EModalPosition.CENTER} width={EModalWidth.MD}>
      {pemasangan && (
        <form onSubmit={kirim} className="space-y-4 p-5">
          <h3 className="text-16 font-medium text-primary">{t("masuk_ui.settings.setup_title")}</h3>
          <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
            <KodeQr
              value={pemasangan.uri}
              label={t("masuk_ui.settings.setup_scan")}
              className="size-40 shrink-0 rounded-md border border-subtle"
            />
            <div className="min-w-0 space-y-2 text-13 text-secondary">
              <p>{t("masuk_ui.settings.setup_scan")}</p>
              <p>{t("masuk_ui.settings.setup_manual")}</p>
              <code className="block rounded-md bg-layer-1 px-2 py-1.5 font-mono text-12 break-all text-primary select-all">
                {kelompokkanRahasia(pemasangan.secret)}
              </code>
            </div>
          </div>
          <div className="space-y-1">
            <label htmlFor="kode-autentikator-baru" className="text-13 font-medium text-tertiary">
              {t("masuk_ui.settings.setup_code")}
            </label>
            <Input
              id="kode-autentikator-baru"
              value={kode}
              onChange={(e) => setKode(e.target.value)}
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={7}
              className="tracking-widest h-10 w-full font-mono"
              aria-invalid={!!galat}
            />
            {galat && (
              <p role="alert" className="pt-1 text-12 text-danger-primary">
                {t(galat)}
              </p>
            )}
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={tutup}>
              {t("masuk_ui.settings.cancel")}
            </Button>
            <Button type="submit" variant="primary" loading={sibuk} disabled={kode.replace(/\s/g, "").length !== 6}>
              {t("masuk_ui.settings.setup_confirm")}
            </Button>
          </div>
        </form>
      )}
    </ModalCore>
  );
}
