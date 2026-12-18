/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: konfirmasi ulang sebelum mengubah cara masuk
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useState } from "react";
import type { FormEvent } from "react";
import { observer } from "mobx-react";
import { useTranslation } from "@plane/i18n";
import { Button } from "@plane/propel/button";
import type { TSignInMethods, TVerifyMethod } from "@plane/types";
import { EModalPosition, EModalWidth, Input, ModalCore } from "@plane/ui";
import { useInstance } from "@/hooks/store/use-instance";
import { useUser } from "@/hooks/store/user";
import { dibatalkan, kunciGalat } from "@/lib/masuk";
import { masukService } from "@/services/masuk.service";
import { buktiPasskeyKonfirmasi, useKeadaanPasskey } from "./passkey";

type Props = {
  isOpen: boolean;
  metode: TSignInMethods | undefined;
  onClose: () => void;
  onTerverifikasi: () => void;
};

const LABEL: Record<TVerifyMethod, string> = {
  passkey: "masuk_ui.verify.with_passkey",
  totp: "masuk_ui.verify.with_totp",
  password: "masuk_ui.verify.with_password",
  email_code: "masuk_ui.verify.with_email",
};

/**
 * "Pastikan ini Anda": passkey, kode autentikator, kata sandi, atau kode email,
 * hanya cara yang benar-benar dimiliki orang ini. Membuka pengaturan cara masuk
 * (dan persetujuan QR tanpa passkey) selama 10 menit.
 */
export const DialogKonfirmasi = observer(function DialogKonfirmasi({
  isOpen,
  metode,
  onClose,
  onTerverifikasi,
}: Props) {
  const { t } = useTranslation();
  const { config } = useInstance();
  const { data: user, signOut } = useUser();
  const keadaanPasskey = useKeadaanPasskey();
  const tersedia: TVerifyMethod[] = [
    ...(keadaanPasskey === "siap" && (metode?.passkeys.length ?? 0) > 0 ? (["passkey"] as const) : []),
    ...(metode?.authenticator ? (["totp"] as const) : []),
    ...(metode?.password_set ? (["password"] as const) : []),
    ...(config?.is_magic_login_enabled && config?.is_smtp_configured ? (["email_code"] as const) : []),
  ];
  const [pilihan, setPilihan] = useState<TVerifyMethod | null>(null);
  const cara = pilihan && tersedia.includes(pilihan) ? pilihan : (tersedia[0] ?? null);
  const [isian, setIsian] = useState("");
  const [galat, setGalat] = useState("");
  const [sibuk, setSibuk] = useState(false);
  const [emailTerkirim, setEmailTerkirim] = useState(false);

  const pilih = (baru: TVerifyMethod) => {
    setPilihan(baru);
    setIsian("");
    setGalat("");
  };

  const jalankan = async (kerja: () => Promise<unknown>) => {
    setSibuk(true);
    setGalat("");
    try {
      await kerja();
      setIsian("");
      onTerverifikasi();
    } catch (e) {
      if (!dibatalkan(e)) setGalat(kunciGalat(e));
    } finally {
      setSibuk(false);
    }
  };

  const kirim = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!cara) return;
    if (cara === "passkey")
      void jalankan(async () => masukService.verify("passkey", { credential: await buktiPasskeyKonfirmasi() }));
    else if (cara === "password") void jalankan(() => masukService.verify("password", { password: isian }));
    else void jalankan(() => masukService.verify(cara, { code: isian }));
  };

  const kirimKodeEmail = async () => {
    setSibuk(true);
    setGalat("");
    try {
      await masukService.sendVerifyEmailCode();
      setEmailTerkirim(true);
    } catch (e) {
      setGalat(kunciGalat(e));
    } finally {
      setSibuk(false);
    }
  };

  return (
    <ModalCore isOpen={isOpen} handleClose={onClose} position={EModalPosition.CENTER} width={EModalWidth.MD}>
      <form onSubmit={kirim} className="space-y-4 p-5">
        <div className="space-y-1">
          <h3 className="text-16 font-medium text-primary">{t("masuk_ui.verify.title")}</h3>
          <p className="text-13 text-tertiary">{t("masuk_ui.verify.body")}</p>
        </div>
        {tersedia.length > 1 && (
          <fieldset className="flex flex-wrap gap-2">
            <legend className="sr-only">{t("masuk_ui.verify.title")}</legend>
            {tersedia.map((c) => (
              <label
                key={c}
                className={`cursor-pointer rounded-md border px-2.5 py-1 text-12 font-medium has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent-strong ${
                  c === cara
                    ? "border-accent-strong bg-accent-primary/10 text-accent-primary"
                    : "border-subtle text-secondary hover:bg-layer-transparent-hover"
                }`}
              >
                <input
                  type="radio"
                  name="cara-konfirmasi"
                  value={c}
                  checked={c === cara}
                  onChange={() => pilih(c)}
                  className="sr-only"
                />
                {t(LABEL[c])}
              </label>
            ))}
          </fieldset>
        )}
        {cara === null && <p className="text-13 text-secondary">{t("masuk_ui.verify.none")}</p>}
        {cara === "email_code" && !emailTerkirim && (
          <Button variant="secondary" loading={sibuk} onClick={() => void kirimKodeEmail()}>
            {t("masuk_ui.verify.send_email", { email: user?.email ?? "" })}
          </Button>
        )}
        {cara === "email_code" && emailTerkirim && (
          <p className="text-13 text-secondary">{t("masuk_ui.verify.sent", { email: user?.email ?? "" })}</p>
        )}
        {(cara === "totp" || cara === "password" || (cara === "email_code" && emailTerkirim)) && (
          <Input
            aria-label={t(LABEL[cara])}
            type={cara === "password" ? "password" : "text"}
            value={isian}
            onChange={(e) => setIsian(e.target.value)}
            placeholder={t(
              cara === "password" ? "masuk_ui.verify.password_placeholder" : "masuk_ui.verify.code_placeholder"
            )}
            inputMode={cara === "password" ? undefined : "numeric"}
            autoComplete={cara === "password" ? "current-password" : "one-time-code"}
            className="h-10 w-full"
            // oxlint-disable-next-line jsx-a11y/no-autofocus -- focus moves into the dialog that just opened
            autoFocus
          />
        )}
        {galat && (
          <p role="alert" className="text-12 text-danger-primary">
            {t(galat)}
          </p>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <button
            type="button"
            className="text-12 text-tertiary hover:text-secondary hover:underline"
            onClick={() => void signOut()}
          >
            {t("masuk_ui.verify.sign_in_again")}
          </button>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={onClose}>
              {t("masuk_ui.settings.cancel")}
            </Button>
            {cara && (cara !== "email_code" || emailTerkirim) && (
              <Button
                type="submit"
                variant="primary"
                loading={sibuk}
                disabled={cara !== "passkey" && isian.trim() === ""}
              >
                {cara === "passkey" ? t("masuk_ui.verify.with_passkey") : t("masuk_ui.verify.confirm")}
              </Button>
            )}
          </div>
        </div>
      </form>
    </ModalCore>
  );
});
