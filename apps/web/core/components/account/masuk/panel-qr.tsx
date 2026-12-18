/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: komputer menampilkan QR, ponsel menyetujui
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "@plane/i18n";
import { Button } from "@plane/propel/button";
import type { TQrSignInRequest, TQrSignInStatus } from "@plane/types";
import { Spinner } from "@plane/ui";
import { formatSisaWaktu, kunciGalat, namaGalat } from "@/lib/masuk";
import { masukService } from "@/services/masuk.service";
import { KodeQr } from "./kode-qr";

const JEDA_PERIKSA_MS = 2000;
/** QR yang habis diganti sendiri beberapa kali; sesudahnya menunggu klik, supaya layar yang ditinggal tidak terus membuat permintaan. */
const GANTI_OTOMATIS = 3;

type Props = {
  nextPath: string | null;
  onTutup: () => void;
};

type TKeadaan =
  | { jenis: "memuat" }
  | { jenis: "tampil"; permintaan: TQrSignInRequest; habisPada: number; status: TQrSignInStatus }
  | { jenis: "galat"; pesan: string };

export function PanelQr({ nextPath, onTutup }: Props) {
  const { t } = useTranslation();
  const [keadaan, setKeadaan] = useState<TKeadaan>({ jenis: "memuat" });
  const [sekarang, setSekarang] = useState(() => Date.now());
  const gantiRef = useRef(0);

  /** Minta QR baru. State hanya berubah sesudah server menjawab. */
  const muat = useCallback(
    () =>
      masukService.qrCreate().then(
        (permintaan) =>
          setKeadaan({
            jenis: "tampil",
            permintaan,
            habisPada: Date.now() + permintaan.expires_in * 1000,
            status: "pending",
          }),
        (galat) => setKeadaan({ jenis: "galat", pesan: kunciGalat(galat) })
      ),
    []
  );

  useEffect(() => {
    void muat();
  }, [muat]);

  const token = keadaan.jenis === "tampil" ? keadaan.permintaan.token : null;
  const status = keadaan.jenis === "tampil" ? keadaan.status : null;

  // Periksa status selama QR masih menunggu dan tab terlihat.
  useEffect(() => {
    if (!token || status !== "pending") return;
    const pengatur = window.setInterval(async () => {
      setSekarang(Date.now());
      if (document.visibilityState !== "visible") return;
      try {
        const { status: baru } = await masukService.qrStatus(token);
        setKeadaan((lama) =>
          lama.jenis === "tampil" && lama.permintaan.token === token ? { ...lama, status: baru } : lama
        );
      } catch (galat) {
        // Gangguan jaringan sesaat (tanpa jawaban server): coba lagi di putaran berikutnya.
        // Jawaban server (mis. 403 karena cookie QR tidak tersimpan di http biasa)
        // tidak akan berubah, jadi tampilkan, jangan menunggu diam-diam.
        if (!namaGalat(galat)) return;
        setKeadaan((lama) =>
          lama.jenis === "tampil" && lama.permintaan.token === token
            ? { jenis: "galat", pesan: kunciGalat(galat) }
            : lama
        );
      }
    }, JEDA_PERIKSA_MS);
    return () => window.clearInterval(pengatur);
  }, [token, status]);

  // Disetujui: tukar menjadi sesi. Habis: ganti QR beberapa kali.
  useEffect(() => {
    if (!token) return;
    if (status === "approved") {
      masukService
        .qrRedeem(token, nextPath)
        .then(({ redirect }) => window.location.assign(redirect))
        .catch((galat) => setKeadaan({ jenis: "galat", pesan: kunciGalat(galat) }));
    }
    if (status === "expired" && gantiRef.current < GANTI_OTOMATIS) {
      gantiRef.current += 1;
      void muat();
    }
  }, [token, status, nextPath, muat]);

  const gantiManual = () => {
    gantiRef.current = 0;
    setKeadaan({ jenis: "memuat" });
    void muat();
  };

  return (
    <section aria-labelledby="judul-panel-qr" className="space-y-4 rounded-lg border border-subtle bg-layer-1 p-4">
      <h2 id="judul-panel-qr" className="text-14 font-medium text-primary">
        {t("masuk_ui.qr_panel.title")}
      </h2>
      {keadaan.jenis === "memuat" && (
        <div className="grid h-48 place-items-center">
          <Spinner />
        </div>
      )}
      {keadaan.jenis === "galat" && (
        <div className="space-y-3">
          <p role="alert" className="text-13 text-danger-primary">
            {t(keadaan.pesan)}
          </p>
          <Button variant="secondary" onClick={gantiManual}>
            {t("masuk_ui.qr_panel.new_code")}
          </Button>
        </div>
      )}
      {keadaan.jenis === "tampil" && (
        <TampilanQr
          permintaan={keadaan.permintaan}
          status={keadaan.status}
          sisaDetik={(keadaan.habisPada - sekarang) / 1000}
          onGanti={gantiManual}
        />
      )}
      <Button variant="ghost" className="w-full" onClick={onTutup}>
        {t("masuk_ui.qr_panel.close")}
      </Button>
    </section>
  );
}

function TampilanQr({
  permintaan,
  status,
  sisaDetik,
  onGanti,
}: {
  permintaan: TQrSignInRequest;
  status: TQrSignInStatus;
  sisaDetik: number;
  onGanti: () => void;
}) {
  const { t } = useTranslation();
  if (status === "denied" || status === "expired" || status === "used") {
    return (
      <div className="space-y-3">
        <output className="block text-13 text-secondary">
          {t(status === "denied" ? "masuk_ui.qr_panel.denied" : "masuk_ui.qr_panel.expired")}
        </output>
        <Button variant="secondary" onClick={onGanti}>
          {t("masuk_ui.qr_panel.new_code")}
        </Button>
      </div>
    );
  }
  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
      <KodeQr
        value={permintaan.url}
        label={t("masuk_ui.qr_panel.qr_label")}
        className="size-44 shrink-0 rounded-md border border-subtle"
      />
      <ol className="min-w-0 space-y-3 text-13 text-secondary">
        <li>{t("masuk_ui.qr_panel.step_scan")}</li>
        <li className="space-y-1">
          <span>{t("masuk_ui.qr_panel.step_number")}</span>
          <span
            aria-live="polite"
            className="tracking-widest block font-mono text-32 leading-none font-semibold text-primary tabular-nums"
          >
            {permintaan.number}
          </span>
        </li>
        <li className="text-12 text-tertiary">
          <output>
            {status === "approved"
              ? t("masuk_ui.qr_panel.approved")
              : `${t("masuk_ui.qr_panel.waiting")} ${t("masuk_ui.qr_panel.expires_in", {
                  time: formatSisaWaktu(sisaDetik),
                })}`}
          </output>
        </li>
      </ol>
    </div>
  );
}
