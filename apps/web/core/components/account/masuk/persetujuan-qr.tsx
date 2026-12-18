/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: ponsel menyetujui komputer masuk
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useState } from "react";
import { CircleCheck, Monitor, ShieldAlert } from "lucide-react";
import useSWR from "swr";
import { useTranslation } from "@plane/i18n";
import { Button } from "@plane/propel/button";
import type { TQrSignInDetail } from "@plane/types";
import { Spinner } from "@plane/ui";
import { dibatalkan, kunciGalat, namaGalat } from "@/lib/masuk";
import { masukService } from "@/services/masuk.service";
import { DialogKonfirmasi } from "./dialog-konfirmasi";
import { buktiPasskeyQr, useKeadaanPasskey } from "./passkey";

type TAkhir = "approved" | "denied" | "wrong" | "expired";

const AKHIR: Record<TAkhir, { judul: string; isi: string; baik: boolean }> = {
  approved: { judul: "masuk_ui.approve.approved_title", isi: "masuk_ui.approve.approved_body", baik: true },
  denied: { judul: "masuk_ui.approve.denied_title", isi: "masuk_ui.approve.denied_body", baik: true },
  wrong: { judul: "masuk_ui.approve.wrong_title", isi: "masuk_ui.approve.wrong_body", baik: false },
  expired: { judul: "masuk_ui.approve.expired_title", isi: "masuk_ui.approve.expired_body", baik: false },
};

/** Keadaan akhir dari status server untuk permintaan yang sudah tidak menunggu. */
function akhirDari(rincian: TQrSignInDetail): TAkhir | null {
  if (rincian.status === "pending") return null;
  if (rincian.status === "approved" || rincian.status === "used") return "approved";
  if (rincian.status === "denied") return "denied";
  return "expired";
}

export function PersetujuanQr({ token }: { token: string }) {
  const { t } = useTranslation();
  const keadaanPasskey = useKeadaanPasskey();
  const { data: rincian, error } = useSWR(["masuk-qr", token], () => masukService.qrDetail(token), {
    revalidateOnFocus: false,
    shouldRetryOnError: false,
  });
  const { data: metode } = useSWR("masuk-metode-saya", () => masukService.methods(), { revalidateOnFocus: false });
  const [akhir, setAkhir] = useState<TAkhir | null>(null);
  const [galat, setGalat] = useState("");
  const [sibuk, setSibuk] = useState<number | "tolak" | null>(null);
  const [angkaTertunda, setAngkaTertunda] = useState<number | null>(null);

  if (error) return <Pesan judul="masuk_ui.approve.expired_title" isi="masuk_ui.approve.expired_body" baik={false} />;
  if (!rincian) return <Spinner />;
  const selesai = akhir ?? akhirDari(rincian);
  if (selesai) return <Pesan {...AKHIR[selesai]} />;

  // Setiap penyetuju membuktikan dirinya: passkey kalau ada di ponsel ini, kalau tidak
  // konfirmasi ulang (autentikator, kata sandi, kode email) lalu setujui angka yang sama.
  const setujui = async (angka: number, sudahDikonfirmasi = false) => {
    setGalat("");
    const pakaiPasskey = !sudahDikonfirmasi && rincian.passkey_available && keadaanPasskey === "siap";
    if (!sudahDikonfirmasi && !pakaiPasskey && rincian.needs_verification) {
      setAngkaTertunda(angka);
      return;
    }
    setSibuk(angka);
    try {
      const credential = pakaiPasskey ? await buktiPasskeyQr(token) : undefined;
      await masukService.qrApprove(token, angka, credential);
      setAkhir("approved");
    } catch (e) {
      const nama = namaGalat(e);
      if (nama === "QR_WRONG_NUMBER") setAkhir("wrong");
      else if (nama === "QR_EXPIRED" || nama === "QR_ALREADY_DECIDED") setAkhir("expired");
      else if (nama === "VERIFICATION_REQUIRED" || nama === "PASSKEY_FAILED" || dibatalkan(e)) {
        if (pakaiPasskey) setGalat("masuk_ui.approve.passkey_failed");
        setAngkaTertunda(angka);
      } else setGalat(kunciGalat(e));
    } finally {
      setSibuk(null);
    }
  };

  const tolak = async () => {
    setSibuk("tolak");
    try {
      await masukService.qrDeny(token);
      setAkhir("denied");
    } catch (e) {
      setGalat(kunciGalat(e));
    } finally {
      setSibuk(null);
    }
  };

  const perangkat = [rincian.browser, rincian.os].filter(Boolean).join(" · ") || t("masuk_ui.approve.device_unknown");
  const waktu = rincian.created_at
    ? new Date(rincian.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    : "";

  return (
    <div className="w-full max-w-sm space-y-5">
      <div className="space-y-2">
        <h1 className="text-20 font-semibold text-primary">{t("masuk_ui.approve.title")}</h1>
        <p className="text-13 text-secondary">{t("masuk_ui.approve.lead")}</p>
      </div>
      <div className="flex gap-3 rounded-lg border border-subtle bg-layer-1 p-3">
        <Monitor className="mt-0.5 size-5 shrink-0 text-secondary" aria-hidden />
        <dl className="min-w-0 space-y-0.5 text-13">
          <dt className="sr-only">{t("masuk_ui.approve.device")}</dt>
          <dd className="font-medium text-primary">{perangkat}</dd>
          {rincian.ip && <dd className="text-tertiary">{t("masuk_ui.approve.ip", { ip: rincian.ip })}</dd>}
          {waktu && <dd className="text-tertiary">{t("masuk_ui.approve.time", { time: waktu })}</dd>}
        </dl>
      </div>
      <p className="flex gap-2 text-12 text-warning-primary">
        <ShieldAlert className="size-4 shrink-0" aria-hidden />
        {t("masuk_ui.approve.warning")}
      </p>
      <fieldset className="space-y-2">
        <legend className="mb-2 text-13 font-medium text-primary">{t("masuk_ui.approve.pick")}</legend>
        <div className="grid grid-cols-3 gap-3">
          {(rincian.choices ?? []).map((angka) => (
            <Button
              key={angka}
              variant="secondary"
              size="xl"
              className="h-16 font-mono text-24 tabular-nums"
              loading={sibuk === angka}
              disabled={sibuk !== null}
              onClick={() => void setujui(angka)}
            >
              {angka}
            </Button>
          ))}
        </div>
      </fieldset>
      {galat && (
        <p role="alert" className="text-13 text-danger-primary">
          {t(galat)}
        </p>
      )}
      <Button
        variant="ghost"
        className="w-full"
        loading={sibuk === "tolak"}
        disabled={sibuk !== null}
        onClick={() => void tolak()}
      >
        {t("masuk_ui.approve.deny")}
      </Button>
      <DialogKonfirmasi
        isOpen={angkaTertunda !== null}
        metode={metode}
        onClose={() => setAngkaTertunda(null)}
        onTerverifikasi={() => {
          const angka = angkaTertunda;
          setAngkaTertunda(null);
          if (angka !== null) void setujui(angka, true);
        }}
      />
    </div>
  );
}

function Pesan({ judul, isi, baik }: { judul: string; isi: string; baik: boolean }) {
  const { t } = useTranslation();
  const Ikon = baik ? CircleCheck : ShieldAlert;
  return (
    <output className="block w-full max-w-sm space-y-3 text-center">
      <Ikon className={`mx-auto size-10 ${baik ? "text-success-primary" : "text-warning-primary"}`} aria-hidden />
      <h1 className="text-18 font-semibold text-primary">{t(judul)}</h1>
      <p className="text-13 text-secondary">{t(isi)}</p>
    </output>
  );
}
