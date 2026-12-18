/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: masuk dengan kode autentikator atau kode pemulihan
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useState } from "react";
import type { FormEvent } from "react";
import { useTranslation } from "@plane/i18n";
import { Button } from "@plane/propel/button";
import { Input } from "@plane/ui";
import { checkEmailValidity } from "@plane/utils";
import { kunciGalat } from "@/lib/masuk";
import { masukService } from "@/services/masuk.service";

export type TCaraKode = "totp" | "recovery";

type Props = {
  cara: TCaraKode;
  email: string;
  nextPath: string | null;
  /** Cara kode lain yang hidup di instance ini, kalau ada. */
  caraLain: TCaraKode | null;
  onGantiCara: (cara: TCaraKode) => void;
  onKembali: () => void;
};

export function FormulirKode({ cara, email: emailAwal, nextPath, caraLain, onGantiCara, onKembali }: Props) {
  const { t } = useTranslation();
  const [email, setEmail] = useState(emailAwal);
  const [kode, setKode] = useState("");
  const [galat, setGalat] = useState("");
  const [mengirim, setMengirim] = useState(false);
  const totp = cara === "totp";

  const kirim = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setMengirim(true);
    setGalat("");
    try {
      const { redirect } = await masukService.codeSignIn(cara, email.trim(), kode, nextPath);
      window.location.assign(redirect);
    } catch (err) {
      setGalat(kunciGalat(err));
      setMengirim(false);
    }
  };

  return (
    <form onSubmit={kirim} className="space-y-4" noValidate>
      <div className="space-y-1">
        <h2 className="text-14 font-medium text-primary">
          {t(totp ? "masuk_ui.code_form.title_totp" : "masuk_ui.code_form.title_recovery")}
        </h2>
        <p className="text-13 text-tertiary">
          {t(totp ? "masuk_ui.code_form.hint_totp" : "masuk_ui.code_form.hint_recovery")}
        </p>
      </div>
      <div className="space-y-1">
        <label htmlFor="masuk-kode-email" className="text-13 font-medium text-tertiary">
          {t("auth.common.email.label")}
        </label>
        <Input
          id="masuk-kode-email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder={t("auth.common.email.placeholder")}
          className="h-10 w-full border border-strong !bg-surface-1"
          autoComplete="username"
          // oxlint-disable-next-line jsx-a11y/no-autofocus -- first empty field of a one-form sign-in step
          autoFocus={!emailAwal}
        />
      </div>
      <div className="space-y-1">
        <label htmlFor="masuk-kode" className="text-13 font-medium text-tertiary">
          {t(totp ? "masuk_ui.code_form.code_label_totp" : "masuk_ui.code_form.code_label_recovery")}
        </label>
        <Input
          id="masuk-kode"
          value={kode}
          onChange={(e) => setKode(e.target.value)}
          className="tracking-widest h-10 w-full border border-strong !bg-surface-1 font-mono"
          inputMode={totp ? "numeric" : "text"}
          autoComplete="one-time-code"
          maxLength={totp ? 7 : 13}
          // oxlint-disable-next-line jsx-a11y/no-autofocus -- first empty field of a one-form sign-in step
          autoFocus={!!emailAwal}
          aria-invalid={!!galat}
          aria-describedby={galat ? "masuk-kode-galat" : undefined}
        />
        {galat && (
          <p id="masuk-kode-galat" role="alert" className="pt-1 text-12 text-danger-primary">
            {t(galat)}
          </p>
        )}
      </div>
      <Button
        type="submit"
        variant="primary"
        size="xl"
        className="w-full"
        loading={mengirim}
        disabled={!checkEmailValidity(email.trim()) || kode.trim().length < (totp ? 6 : 10)}
      >
        {t("masuk_ui.code_form.submit")}
      </Button>
      <div className="flex flex-col items-center gap-2 text-13">
        {caraLain && (
          <button
            type="button"
            className="font-medium text-accent-primary hover:underline"
            onClick={() => {
              setKode("");
              setGalat("");
              onGantiCara(caraLain);
            }}
          >
            {t(caraLain === "recovery" ? "masuk_ui.code_form.switch_recovery" : "masuk_ui.code_form.switch_totp")}
          </button>
        )}
        <button type="button" className="text-tertiary hover:text-secondary hover:underline" onClick={onKembali}>
          {t("masuk_ui.code_form.back")}
        </button>
      </div>
    </form>
  );
}

/** Tautan ke masuk dengan kode, di bawah formulir email, kata sandi, dan kode email. */
export function TautanKode({
  totp,
  pemulihan,
  onPilih,
}: {
  totp: boolean;
  pemulihan: boolean;
  onPilih: (cara: TCaraKode) => void;
}) {
  const { t } = useTranslation();
  if (!totp && !pemulihan) return null;
  return (
    <p className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-13 text-tertiary">
      <span>{t("masuk_ui.other_ways")}</span>
      {totp && (
        <button
          type="button"
          className="font-medium text-accent-primary hover:underline"
          onClick={() => onPilih("totp")}
        >
          {t("masuk_ui.authenticator_link")}
        </button>
      )}
      {pemulihan && (
        <button
          type="button"
          className="font-medium text-accent-primary hover:underline"
          onClick={() => onPilih("recovery")}
        >
          {t("masuk_ui.recovery_link")}
        </button>
      )}
    </p>
  );
}
