/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: cara masuk tanpa kata sandi di layar masuk
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useEffect, useState } from "react";
import { observer } from "mobx-react";
import { Fingerprint, ScanQrCode } from "lucide-react";
import { platformAuthenticatorIsAvailable } from "@simplewebauthn/browser";
import { useTranslation } from "@plane/i18n";
import { Button } from "@plane/propel/button";
import { useInstance } from "@/hooks/store/use-instance";
import { dibatalkan, kunciGalat } from "@/lib/masuk";
import { PanelQr } from "./panel-qr";
import { useIsianPasskey, useKeadaanPasskey, useMasukPasskey } from "./passkey";
import { PemberitahuanAlamatPasskey } from "./pemberitahuan-alamat";

type Props = {
  nextPath: string | null;
  /** Kolom email tampil di bawah: passkey ikut muncul sebagai saran isiannya. */
  adaKolomEmail: boolean;
};

const layarSentuh = () => typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;
/** Cookie QR selalu `Secure`: di http biasa (akses lewat IP) peramban membuangnya, jadi QR tidak bisa selesai. */
const konteksAman = () => typeof window !== "undefined" && window.isSecureContext;

/**
 * Passkey dan QR di atas kolom email. Urutannya mengikuti perangkat: passkey dulu
 * di ponsel dan di komputer yang punya Windows Hello / Touch ID; QR dulu di
 * komputer tanpa pengenal bawaan. QR tidak ditawarkan di ponsel, dan tidak di http
 * biasa (kata sandi dan kode email tetap jalan di sana).
 */
export const PilihanMasuk = observer(function PilihanMasuk({ nextPath, adaKolomEmail }: Props) {
  const { t } = useTranslation();
  const { config } = useInstance();
  const masuk = config?.paradise_sign_in;
  const keadaan = useKeadaanPasskey();
  const masukPasskey = useMasukPasskey(nextPath);
  const [galat, setGalat] = useState("");
  const [sibuk, setSibuk] = useState(false);
  const [panelQr, setPanelQr] = useState(false);
  const [adaPengenalBawaan, setAdaPengenalBawaan] = useState<boolean | null>(null);
  const ponsel = layarSentuh();

  useEffect(() => {
    if (keadaan !== "siap") return;
    platformAuthenticatorIsAvailable()
      .then(setAdaPengenalBawaan)
      .catch(() => setAdaPengenalBawaan(false));
  }, [keadaan]);

  useIsianPasskey(nextPath, keadaan === "siap" && adaKolomEmail && !panelQr, (e) => setGalat(kunciGalat(e)));

  const tampilPasskey = keadaan === "siap";
  const tampilQr = !!masuk?.qr_enabled && !ponsel && konteksAman();
  if (!tampilPasskey && !tampilQr && keadaan !== "alamat_lain") return null;
  if (panelQr) return <PanelQr nextPath={nextPath} onTutup={() => setPanelQr(false)} />;

  const pakaiPasskey = async () => {
    setGalat("");
    setSibuk(true);
    try {
      await masukPasskey();
    } catch (e) {
      if (!dibatalkan(e)) setGalat(kunciGalat(e));
      setSibuk(false);
    }
  };

  const tombolPasskey = tampilPasskey && (
    <div key="passkey" className="space-y-1.5">
      <Button
        variant={adaPengenalBawaan === false && tampilQr ? "secondary" : "primary"}
        size="xl"
        className="w-full"
        loading={sibuk}
        prependIcon={<Fingerprint />}
        onClick={() => void pakaiPasskey()}
      >
        {sibuk ? t("masuk_ui.passkey_working") : t("masuk_ui.passkey_button")}
      </Button>
      <p className="text-center text-12 text-tertiary">{t("masuk_ui.passkey_hint")}</p>
    </div>
  );
  const tombolQr = tampilQr && (
    <div key="qr" className="space-y-1.5">
      <Button
        variant={adaPengenalBawaan === false || !tampilPasskey ? "primary" : "secondary"}
        size="xl"
        className="w-full"
        prependIcon={<ScanQrCode />}
        onClick={() => setPanelQr(true)}
      >
        {t("masuk_ui.qr_button")}
      </Button>
      <p className="text-center text-12 text-tertiary">{t("masuk_ui.qr_hint")}</p>
    </div>
  );
  const qrDulu = adaPengenalBawaan === false || !tampilPasskey;

  return (
    <div className="space-y-4">
      {keadaan === "alamat_lain" && masuk?.passkey_origin && (
        <PemberitahuanAlamatPasskey origin={masuk.passkey_origin} nextPath={nextPath} />
      )}
      {qrDulu ? [tombolQr, tombolPasskey] : [tombolPasskey, tombolQr]}
      {galat && (
        <p role="alert" className="text-center text-13 text-danger-primary">
          {t(galat)}
        </p>
      )}
      {(tampilPasskey || tampilQr) && adaKolomEmail && (
        <div className="flex items-center" aria-hidden>
          <hr className="w-full border-strong" />
          <p className="mx-3 flex-shrink-0 text-center text-13 text-placeholder">{t("masuk_ui.or")}</p>
          <hr className="w-full border-strong" />
        </div>
      )}
    </div>
  );
});
