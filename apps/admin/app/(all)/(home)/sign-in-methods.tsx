/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: God Mode sign-in with the Space methods
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useState } from "react";
import { Fingerprint, LogIn } from "lucide-react";
import { sendSignal, startAuthentication } from "@simplewebauthn/browser";
import { ADMIN_BASE_PATH } from "@plane/constants";
import { Button } from "@plane/propel/button";
import { Input } from "@plane/ui";
import { useGodmodeStrings } from "@/app/i18n/godmode";
import { errorKey, godModeAddress, godModeSignIn } from "@/lib/masuk/god-mode-sign-in";
import type {
  TCodeMethod,
  TErrorKey,
  TGodModeSignInOptions,
  TPasskeyState,
  TSignInError,
} from "@/lib/masuk/god-mode-sign-in";

export function ErrorLine({ error }: { error: TErrorKey | "" }) {
  const { s } = useGodmodeStrings();
  if (!error) return null;
  return (
    <p role="alert" className="text-13 text-danger-primary">
      {s.sign_in.errors[error]}
    </p>
  );
}

/** "Continue as" with the Space session already open in this browser. */
export function ContinueAsButton({ session }: { session: NonNullable<TGodModeSignInOptions["space_session"]> }) {
  const { s, fill } = useGodmodeStrings();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<TErrorKey | "">("");

  const go = async () => {
    setError("");
    setBusy(true);
    try {
      const { redirect } = await godModeSignIn.spaceSession();
      window.location.assign(redirect);
    } catch (e) {
      setError(errorKey(e));
      setBusy(false);
    }
  };

  return (
    <div className="space-y-1.5">
      <Button size="xl" className="w-full" loading={busy} prependIcon={<LogIn />} onClick={() => void go()}>
        {fill(s.sign_in.continue_as, { name: session.display_name })}
      </Button>
      <p className="text-center text-13 text-tertiary">{fill(s.sign_in.continue_as_hint, { email: session.email })}</p>
      <ErrorLine error={error} />
    </div>
  );
}

/** Passkey button, or a link to the address where passkeys work. */
export function PasskeyButton({
  options,
  state,
  primary,
}: {
  options: TGodModeSignInOptions;
  state: TPasskeyState;
  primary: boolean;
}) {
  const { s, fill } = useGodmodeStrings();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<TErrorKey | "">("");

  if (state === "off" || state === "unsupported") return null;
  if (state === "other_address") {
    const origin = options.passkey_origins[0];
    return (
      <p className="rounded-card border border-subtle bg-layer-1 p-3 text-13 text-secondary">
        {fill(s.sign_in.passkey_other_address, { origin })}{" "}
        <a
          className="font-medium text-accent-primary underline underline-offset-4"
          href={godModeAddress(origin, ADMIN_BASE_PATH)}
        >
          {s.sign_in.passkey_other_address_link}
        </a>
      </p>
    );
  }

  const go = async () => {
    setError("");
    setBusy(true);
    try {
      const { options: opsi } = await godModeSignIn.passkeyBegin();
      const credential = await startAuthentication({ optionsJSON: opsi });
      try {
        const { redirect } = await godModeSignIn.passkeyFinish(credential);
        window.location.assign(redirect);
      } catch (e) {
        const credentialId = (e as TSignInError).credential_id;
        if (errorKey(e) === "passkey_not_recognized" && credentialId)
          // Removed in Space: ask the device to stop offering it (same as the Space sign-in).
          void sendSignal({
            signalName: "unknownCredential",
            rpID: options.passkey_rp_id,
            credentialID: credentialId,
          }).catch(() => {});
        throw e;
      }
    } catch (e) {
      setError(errorKey(e));
      setBusy(false);
    }
  };

  return (
    <div className="space-y-1.5">
      <Button
        variant={primary ? "primary" : "secondary"}
        size="xl"
        className="w-full"
        loading={busy}
        prependIcon={<Fingerprint />}
        onClick={() => void go()}
      >
        {busy ? s.sign_in.passkey_working : s.sign_in.passkey}
      </Button>
      <ErrorLine error={error} />
    </div>
  );
}

/** Email code, authenticator code, or recovery code for the email typed above. */
export function CodeForm({ method, email }: { method: TCodeMethod; email: string }) {
  const { s, fill } = useGodmodeStrings();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [sending, setSending] = useState(false);
  const [sentTo, setSentTo] = useState("");
  const [error, setError] = useState<TErrorKey | "">("");
  const needsSend = method === "email" && sentTo !== email;

  const send = async () => {
    setError("");
    setSending(true);
    try {
      await godModeSignIn.sendEmailCode(email);
      setSentTo(email);
      setCode("");
    } catch (e) {
      setError(errorKey(e));
    } finally {
      setSending(false);
    }
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (needsSend) return void send();
    setError("");
    setBusy(true);
    try {
      const { redirect } = await godModeSignIn.code(method, email, code);
      window.location.assign(redirect);
    } catch (e) {
      setError(errorKey(e));
      setBusy(false);
    }
  };

  return (
    <form className="space-y-4" onSubmit={(e) => void submit(e)} noValidate>
      {!needsSend && (
        <div className="w-full space-y-1">
          <label className="text-13 font-medium text-tertiary" htmlFor="god-mode-code">
            {s.sign_in.code_label[method]}
          </label>
          <Input
            className="h-10 w-full border border-strong !bg-surface-1"
            id="god-mode-code"
            name="code"
            inputMode={method === "recovery" ? "text" : "numeric"}
            autoComplete="one-time-code"
            placeholder={s.sign_in.code_placeholder[method]}
            value={code}
            onChange={(e) => setCode(e.target.value)}
          />
          {method === "email" && (
            <div className="flex items-center justify-between gap-2 pt-1 text-12 text-tertiary">
              <span>{fill(s.sign_in.code_sent, { email: sentTo })}</span>
              <button
                type="button"
                className="font-medium text-accent-primary hover:underline disabled:opacity-60"
                disabled={sending}
                onClick={() => void send()}
              >
                {sending ? s.sign_in.sending_code : s.sign_in.resend_code}
              </button>
            </div>
          )}
        </div>
      )}
      <ErrorLine error={error} />
      <Button
        type="submit"
        size="xl"
        className="w-full"
        loading={busy || sending}
        disabled={!email || (!needsSend && !code.trim())}
      >
        {needsSend ? (sending ? s.sign_in.sending_code : s.sign_in.send_code) : s.sign_in.submit}
      </Button>
    </form>
  );
}
