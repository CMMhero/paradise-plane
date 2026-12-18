/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: Pengaturan > Keamanan, cara masuk tanpa kata sandi
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useState } from "react";
import type { ReactNode } from "react";
import { observer } from "mobx-react";
import { Fingerprint, KeyRound, LifeBuoy, ScanQrCode } from "lucide-react";
import useSWR from "swr";
import { sendSignal } from "@simplewebauthn/browser";
import { useTranslation } from "@plane/i18n";
import { Button } from "@plane/propel/button";
import { TOAST_TYPE, setToast } from "@plane/propel/toast";
import type { TPasskey, TSignInMethods, TSignInMethodsChange } from "@plane/types";
import { AlertModalCore, Input } from "@plane/ui";
import { calculateTimeAgo, renderFormattedDate } from "@plane/utils";
import { DialogKonfirmasi } from "@/components/account/masuk/dialog-konfirmasi";
import { daftarPasskey, useKeadaanPasskey } from "@/components/account/masuk/passkey";
import { PemberitahuanAlamatPasskey } from "@/components/account/masuk/pemberitahuan-alamat";
import { ProfileSettingsHeading } from "@/components/settings/profile/heading";
import { useInstance } from "@/hooks/store/use-instance";
import { useUser } from "@/hooks/store/user";
import { dibatalkan, kunciGalat, namaGalat } from "@/lib/masuk";
import { masukService } from "@/services/masuk.service";
import { DialogAutentikator } from "./dialog-autentikator";
import type { TPemasanganAutentikator } from "./dialog-autentikator";
import { DialogKodePemulihan } from "./dialog-kode-pemulihan";

const KUNCI_SWR = "masuk-metode-saya";

type TKonfirmasiHapus = { jenis: "passkey"; passkey: TPasskey } | { jenis: "autentikator" } | { jenis: "pemulihan" };

const TEKS_KONFIRMASI: Record<TKonfirmasiHapus["jenis"], { judul: string; isi: string; tombol: string }> = {
  passkey: {
    judul: "masuk_ui.settings.passkey_remove_title",
    isi: "masuk_ui.settings.passkey_remove_body",
    tombol: "masuk_ui.settings.remove",
  },
  autentikator: {
    judul: "masuk_ui.settings.authenticator_remove_title",
    isi: "masuk_ui.settings.authenticator_remove_body",
    tombol: "masuk_ui.settings.remove",
  },
  pemulihan: {
    judul: "masuk_ui.settings.recovery_regenerate_title",
    isi: "masuk_ui.settings.recovery_regenerate_body",
    tombol: "masuk_ui.settings.recovery_regenerate",
  },
};

export const CaraMasukSettings = observer(function CaraMasukSettings() {
  const { t } = useTranslation();
  const { config } = useInstance();
  const { data: user } = useUser();
  const keadaanPasskey = useKeadaanPasskey();
  const { data: metode, mutate } = useSWR(KUNCI_SWR, () => masukService.methods(), { revalidateOnFocus: false });
  // Aksi yang menunggu konfirmasi ulang. "passkey": peramban (terutama Safari) hanya membuat
  // passkey dari klik yang baru, jadi sesudah konfirmasi orangnya menekan tombolnya lagi.
  const [tertunda, setTertunda] = useState<(() => Promise<void>) | "passkey" | null>(null);
  // Kode tetap tersimpan sesudah dialog ditutup supaya isinya tidak kosong selama animasi tutup.
  const [kodeBaru, setKodeBaru] = useState<{ kode: string[]; buka: boolean }>({ kode: [], buka: false });
  const [pemasangan, setPemasangan] = useState<TPemasanganAutentikator | null>(null);
  const [konfirmasi, setKonfirmasi] = useState<TKonfirmasiHapus | null>(null);
  const [sibuk, setSibuk] = useState<string | null>(null);

  if (!metode) return null;

  const galat = (e: unknown) => {
    if (dibatalkan(e)) return;
    setToast({ type: TOAST_TYPE.ERROR, title: t("masuk_ui.errors.title"), message: t(kunciGalat(e)) });
  };

  const terima = (hasil: TSignInMethods | TSignInMethodsChange) => {
    void mutate(hasil, false);
    if ("new_recovery_codes" in hasil && hasil.new_recovery_codes)
      setKodeBaru({ kode: hasil.new_recovery_codes, buka: true });
  };

  /** Jalankan aksi; kalau server minta konfirmasi ulang, buka dialognya lalu ulangi aksi yang sama. */
  const jalankan = async (kunci: string, aksi: () => Promise<void>) => {
    setSibuk(kunci);
    try {
      await aksi();
    } catch (e) {
      if (namaGalat(e) === "VERIFICATION_REQUIRED") setTertunda(() => aksi);
      else galat(e);
    } finally {
      setSibuk(null);
    }
  };

  const tambahPasskey = () => {
    if (Date.now() / 1000 > metode.verified_until) {
      setTertunda("passkey");
      return;
    }
    return jalankan("passkey", async () => {
      terima(await daftarPasskey());
      setToast({ type: TOAST_TYPE.SUCCESS, title: t("masuk_ui.settings.passkey_added") });
    });
  };

  const pasangAutentikator = () =>
    jalankan("autentikator", async () => {
      const { secret, uri } = await masukService.authenticatorSetup();
      setPemasangan({ secret, uri });
    });

  const hapus = async (sasaran: TKonfirmasiHapus) => {
    if (sasaran.jenis === "passkey") {
      const hasil = await masukService.passkeyDelete(sasaran.passkey.id);
      terima(hasil);
      const rpID = config?.paradise_sign_in?.passkey_rp_id;
      if (rpID && hasil.removed_credential_id)
        // Minta perangkat ini berhenti menawarkan passkey yang sudah dihapus.
        void sendSignal({ signalName: "unknownCredential", rpID, credentialID: hasil.removed_credential_id }).catch(
          () => {}
        );
    } else if (sasaran.jenis === "autentikator") {
      terima(await masukService.authenticatorDelete());
    } else {
      terima(await masukService.recoveryCodesRegenerate());
    }
  };

  const dimatikan = <span className="text-12 text-tertiary">{t("masuk_ui.settings.disabled_by_admin")}</span>;
  const teksKonfirmasi = TEKS_KONFIRMASI[konfirmasi?.jenis ?? "passkey"];

  return (
    <section className="space-y-6">
      <ProfileSettingsHeading title={t("masuk_ui.settings.title")} description={t("masuk_ui.settings.description")} />

      <Kartu
        ikon={<Fingerprint className="size-5" />}
        judul={t("masuk_ui.settings.passkeys_title")}
        uraian={t("masuk_ui.settings.passkeys_description")}
        aksi={
          !metode.enabled.passkey ? (
            dimatikan
          ) : (
            <Button
              variant="secondary"
              loading={sibuk === "passkey"}
              disabled={keadaanPasskey !== "siap"}
              onClick={() => void tambahPasskey()}
            >
              {t("masuk_ui.settings.passkey_add")}
            </Button>
          )
        }
      >
        {metode.enabled.passkey && keadaanPasskey === "alamat_lain" && config?.paradise_sign_in?.passkey_origin && (
          <PemberitahuanAlamatPasskey
            origin={config.paradise_sign_in.passkey_origin}
            nextPath="/settings/profile/security"
          />
        )}
        {metode.enabled.passkey && keadaanPasskey === "tidak_didukung" && (
          <p className="text-12 text-tertiary">{t("masuk_ui.unsupported")}</p>
        )}
        {metode.passkeys.length === 0 ? (
          <p className="text-13 text-tertiary">{t("masuk_ui.settings.passkey_none")}</p>
        ) : (
          <ul className="divide-y divide-subtle rounded-lg border border-subtle">
            {metode.passkeys.map((p) => (
              <BarisPasskey
                key={p.id}
                passkey={p}
                onGantiNama={(nama) =>
                  jalankan(`nama-${p.id}`, async () => terima(await masukService.passkeyRename(p.id, nama)))
                }
                onHapus={() => setKonfirmasi({ jenis: "passkey", passkey: p })}
              />
            ))}
          </ul>
        )}
      </Kartu>

      <Kartu
        ikon={<KeyRound className="size-5" />}
        judul={t("masuk_ui.settings.authenticator_title")}
        uraian={t("masuk_ui.settings.authenticator_description")}
        aksi={
          metode.authenticator ? (
            <Button variant="secondary" onClick={() => setKonfirmasi({ jenis: "autentikator" })}>
              {t("masuk_ui.settings.remove")}
            </Button>
          ) : !metode.enabled.totp ? (
            dimatikan
          ) : (
            <Button variant="secondary" loading={sibuk === "autentikator"} onClick={() => void pasangAutentikator()}>
              {t("masuk_ui.settings.authenticator_setup")}
            </Button>
          )
        }
      >
        {metode.authenticator && (
          <p className="text-13 text-secondary">
            {t("masuk_ui.settings.authenticator_on", { date: renderFormattedDate(metode.authenticator.created_at) })}
            {" · "}
            {metode.authenticator.last_used_at
              ? t("masuk_ui.settings.last_used", { date: calculateTimeAgo(metode.authenticator.last_used_at) })
              : t("masuk_ui.settings.never_used")}
          </p>
        )}
      </Kartu>

      <Kartu
        ikon={<LifeBuoy className="size-5" />}
        judul={t("masuk_ui.settings.recovery_title")}
        uraian={t("masuk_ui.settings.recovery_description")}
        aksi={
          metode.recovery_codes && (
            <Button variant="secondary" onClick={() => setKonfirmasi({ jenis: "pemulihan" })}>
              {t("masuk_ui.settings.recovery_regenerate")}
            </Button>
          )
        }
      >
        <p className="text-13 text-secondary">
          {metode.recovery_codes
            ? t("masuk_ui.settings.recovery_left", { count: metode.recovery_codes.remaining })
            : t("masuk_ui.settings.recovery_none")}
        </p>
      </Kartu>

      {metode.enabled.qr && (
        <Kartu
          ikon={<ScanQrCode className="size-5" />}
          judul={t("masuk_ui.settings.qr_title")}
          uraian={t("masuk_ui.settings.qr_description")}
        />
      )}

      <p className="rounded-lg bg-layer-1 p-3 text-12 text-tertiary">{t("masuk_ui.settings.pin_note")}</p>

      <DialogKonfirmasi
        isOpen={!!tertunda}
        metode={metode}
        onClose={() => setTertunda(null)}
        onTerverifikasi={() => {
          const aksi = tertunda;
          setTertunda(null);
          void mutate();
          if (aksi === "passkey") setToast({ type: TOAST_TYPE.SUCCESS, title: t("masuk_ui.settings.verified") });
          else if (aksi) void jalankan("ulang", aksi);
        }}
      />
      <DialogAutentikator
        pemasangan={pemasangan}
        onClose={() => setPemasangan(null)}
        onAktif={(hasil) => {
          setPemasangan(null);
          terima(hasil);
        }}
      />
      <DialogKodePemulihan
        key={kodeBaru.kode[0] ?? "kosong"}
        kode={kodeBaru.kode}
        buka={kodeBaru.buka}
        email={user?.email ?? ""}
        onClose={() => setKodeBaru((k) => ({ ...k, buka: false }))}
      />
      <AlertModalCore
        isOpen={!!konfirmasi}
        variant={konfirmasi?.jenis === "pemulihan" ? "primary" : "danger"}
        title={t(teksKonfirmasi.judul)}
        content={t(teksKonfirmasi.isi, { name: konfirmasi?.jenis === "passkey" ? konfirmasi.passkey.name : "" })}
        primaryButtonText={{ default: t(teksKonfirmasi.tombol), loading: t(teksKonfirmasi.tombol) }}
        secondaryButtonText={t("masuk_ui.settings.cancel")}
        isSubmitting={false}
        handleClose={() => setKonfirmasi(null)}
        handleSubmit={() => {
          const sasaran = konfirmasi;
          setKonfirmasi(null);
          if (sasaran) void jalankan("hapus", () => hapus(sasaran));
        }}
      />
    </section>
  );
});

function Kartu({
  ikon,
  judul,
  uraian,
  aksi,
  children,
}: {
  ikon: ReactNode;
  judul: string;
  uraian: string;
  aksi?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="space-y-3 rounded-lg border border-subtle p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 gap-3">
          <span className="mt-0.5 shrink-0 text-secondary" aria-hidden>
            {ikon}
          </span>
          <div className="min-w-0 space-y-0.5">
            <h3 className="text-14 font-medium text-primary">{judul}</h3>
            <p className="text-12 text-tertiary">{uraian}</p>
          </div>
        </div>
        {aksi && <div className="shrink-0">{aksi}</div>}
      </div>
      {children}
    </div>
  );
}

function BarisPasskey({
  passkey,
  onGantiNama,
  onHapus,
}: {
  passkey: TPasskey;
  onGantiNama: (nama: string) => Promise<void>;
  onHapus: () => void;
}) {
  const { t } = useTranslation();
  const [nama, setNama] = useState<string | null>(null);

  if (nama !== null)
    return (
      <li className="flex flex-wrap items-center gap-2 p-3">
        <Input
          aria-label={t("masuk_ui.settings.rename")}
          value={nama}
          onChange={(e) => setNama(e.target.value)}
          maxLength={64}
          className="h-8 min-w-0 flex-1"
          // oxlint-disable-next-line jsx-a11y/no-autofocus -- the rename field the person just opened
          autoFocus
        />
        <Button
          variant="primary"
          size="sm"
          disabled={!nama.trim()}
          onClick={() => void onGantiNama(nama.trim()).then(() => setNama(null))}
        >
          {t("masuk_ui.settings.save")}
        </Button>
        <Button variant="ghost" size="sm" onClick={() => setNama(null)}>
          {t("masuk_ui.settings.cancel")}
        </Button>
      </li>
    );

  return (
    <li className="flex flex-wrap items-center justify-between gap-2 p-3">
      <div className="min-w-0">
        <p className="truncate text-13 font-medium text-primary">{passkey.name}</p>
        <p className="text-12 text-tertiary">
          {passkey.synced ? t("masuk_ui.settings.passkey_synced") : t("masuk_ui.settings.passkey_device")}
          {" · "}
          {t("masuk_ui.settings.passkey_created", { date: renderFormattedDate(passkey.created_at) })}
          {" · "}
          {passkey.last_used_at
            ? t("masuk_ui.settings.last_used", { date: calculateTimeAgo(passkey.last_used_at) })
            : t("masuk_ui.settings.never_used")}
        </p>
      </div>
      <div className="flex gap-1">
        <Button variant="ghost" size="sm" onClick={() => setNama(passkey.name)}>
          {t("masuk_ui.settings.rename")}
        </Button>
        <Button variant="ghost" size="sm" onClick={onHapus}>
          {t("masuk_ui.settings.remove")}
        </Button>
      </div>
    </li>
  );
}
