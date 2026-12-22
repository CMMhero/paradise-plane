/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import useSWR from "swr";
import { browserSupportsWebAuthn } from "@simplewebauthn/browser";
import { Eye, EyeOff, XCircle } from "lucide-react";
// plane internal packages
import type { EAdminAuthErrorCodes, TAdminAuthErrorInfo } from "@plane/constants";
import { API_BASE_URL } from "@plane/constants";
import { Button } from "@plane/propel/button";
import { AuthService } from "@plane/services";
import { Input, Spinner } from "@plane/ui";
// components
import { Banner } from "@/components/common/banner";
import { useGodmodeStrings } from "@/app/i18n/godmode";
import { codeMethods, DEFAULT_SIGN_IN_METHOD, godModeSignIn, passkeyState } from "@/lib/masuk/god-mode-sign-in";
import type { TSignInMethod } from "@/lib/masuk/god-mode-sign-in";
// local components
import { AuthBanner } from "./auth-banner";
import { AuthHeader } from "./auth-header";
import { authErrorHandler } from "./auth-helpers";
import { CodeForm, ContinueAsButton, PasskeyButton } from "./sign-in-methods";

// service initialization
const authService = new AuthService();

// error codes the password form gets back in the URL
enum EErrorCodes {
  INSTANCE_NOT_CONFIGURED = "INSTANCE_NOT_CONFIGURED",
  REQUIRED_EMAIL_PASSWORD = "REQUIRED_EMAIL_PASSWORD",
  INVALID_EMAIL = "INVALID_EMAIL",
  USER_DOES_NOT_EXIST = "USER_DOES_NOT_EXIST",
  AUTHENTICATION_FAILED = "AUTHENTICATION_FAILED",
}

/**
 * Paradise: God Mode signs in like Space (paradise/MASUK.md, "God Mode sign-in"):
 * "Continue as" with the Space session already open, a passkey, an email code, an
 * authenticator or recovery code. The server only makes an admin session for a Super
 * Admin. The email field opens on the password, the usual way in; the code methods sit
 * under "Other ways", and the password is also the way back in when email, passkeys and
 * the authenticator are all unavailable.
 */
export function InstanceSignInForm() {
  const { s } = useGodmodeStrings();
  // search params (the password form returns here with its error in the URL)
  const searchParams = useSearchParams();
  const emailParam = searchParams.get("email") || undefined;
  const errorCode = searchParams.get("error_code") || undefined;
  const errorMessage = searchParams.get("error_message") || undefined;
  // sign-in options
  const { data: options, isLoading } = useSWR("GOD_MODE_SIGN_IN_OPTIONS", () => godModeSignIn.options(), {
    revalidateOnFocus: false,
    shouldRetryOnError: false,
  });
  const methods = useMemo(() => codeMethods(options), [options]);
  // state
  const [email, setEmail] = useState("");
  const [chosen, setChosen] = useState<TSignInMethod | undefined>(undefined);
  const [errorInfo, setErrorInfo] = useState<TAdminAuthErrorInfo | undefined>(undefined);
  // The form opens on the password; a person picks another way under "Other ways". A password error in the URL
  // opens the password again too, even after another method was picked before the page reloaded.
  const method: TSignInMethod = chosen ?? DEFAULT_SIGN_IN_METHOD;

  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- one-shot sync of URL/query param into form state
    if (emailParam) setEmail(emailParam);
  }, [emailParam]);

  useEffect(() => {
    if (!errorCode) return;
    const errorDetail = authErrorHandler(errorCode.toString() as EAdminAuthErrorCodes);
    // oxlint-disable-next-line react/set-state-in-effect -- derive banner from error code in URL
    if (errorDetail) setErrorInfo(errorDetail);
  }, [errorCode]);

  const urlError = useMemo(() => {
    if (!errorCode || !errorMessage) return undefined;
    return (Object.values(EErrorCodes) as string[]).includes(errorCode) ? errorMessage : undefined;
  }, [errorCode, errorMessage]);

  if (isLoading) {
    return (
      <div className="flex w-full flex-grow items-center justify-center">
        <Spinner />
      </div>
    );
  }

  const passkey =
    typeof window === "undefined"
      ? "off"
      : passkeyState(options, window.location.origin, window.isSecureContext, browserSupportsWebAuthn());
  const showTop = !!options?.space_session || passkey === "ready" || passkey === "other_address";

  return (
    <>
      <AuthHeader />
      <div className="mt-10 flex w-full flex-grow flex-col items-center justify-center py-6">
        <div className="relative flex w-full max-w-[22.5rem] flex-col gap-6">
          <h1 className="text-32 leading-tight font-semibold tracking-tight text-primary max-sm:text-28">
            {s.sign_in.heading}
          </h1>

          {urlError ? (
            <Banner type="error" message={urlError} />
          ) : (
            errorInfo && <AuthBanner bannerData={errorInfo} handleBannerData={setErrorInfo} />
          )}

          {showTop && options && (
            <div className="space-y-4">
              {options.space_session && <ContinueAsButton session={options.space_session} />}
              <PasskeyButton options={options} state={passkey} primary={!options.space_session} />
              <div className="flex items-center" aria-hidden>
                <hr className="w-full border-strong" />
                <p className="mx-3 flex-shrink-0 text-center text-13 text-placeholder">{s.sign_in.or}</p>
                <hr className="w-full border-strong" />
              </div>
            </div>
          )}

          <div className="space-y-4">
            <EmailField email={email} onChange={setEmail} focusFirst={!showTop} />

            {method === "password" ? (
              <PasswordForm email={email} />
            ) : (
              <CodeForm key={method} method={method} email={email} />
            )}
          </div>

          {methods.length > 1 && (
            <p className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-13 text-tertiary">
              <span>{s.sign_in.other_ways}</span>
              {methods
                .filter((m) => m !== method)
                .map((m) => (
                  <button
                    key={m}
                    type="button"
                    className="font-medium text-accent-primary hover:underline"
                    onClick={() => setChosen(m)}
                  >
                    {s.sign_in.method[m]}
                  </button>
                ))}
            </p>
          )}
        </div>
      </div>
      <p className="text-center text-13 text-tertiary">{s.sign_in.footer}</p>
    </>
  );
}

/** The upstream form POST to /api/instances/admins/sign-in/ (redirects back here on error). */
function PasswordForm({ email }: { email: string }) {
  const { s } = useGodmodeStrings();
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [csrfToken, setCsrfToken] = useState<string | undefined>(undefined);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (csrfToken === undefined)
      void authService.requestCSRFToken().then((data) => data?.csrf_token && setCsrfToken(data.csrf_token));
  }, [csrfToken]);

  return (
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- form submit/error state tracking, not a click target
    <form
      className="space-y-4"
      method="POST"
      action={`${API_BASE_URL}/api/instances/admins/sign-in/`}
      onSubmit={() => setIsSubmitting(true)}
      onError={() => setIsSubmitting(false)}
    >
      <input type="hidden" name="csrfmiddlewaretoken" value={csrfToken} />
      <input type="hidden" name="email" value={email} />
      <div className="w-full space-y-1">
        <label className="text-13 font-medium text-tertiary" htmlFor="password">
          {s.sign_in.password}
        </label>
        <div className="relative flex items-center rounded-md bg-surface-1">
          <Input
            className="h-10 w-full border border-strong !bg-surface-1 pr-12 disable-autofill-style placeholder:text-placeholder"
            id="password"
            name="password"
            type={showPassword ? "text" : "password"}
            placeholder={s.sign_in.password_placeholder}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
          />
          <button
            type="button"
            aria-label={showPassword ? s.sign_in.hide_password : s.sign_in.show_password}
            aria-pressed={showPassword}
            className="absolute right-3 grid size-5 place-items-center"
            onClick={() => setShowPassword(!showPassword)}
          >
            {showPassword ? (
              <EyeOff className="size-5 stroke-placeholder" />
            ) : (
              <Eye className="size-5 stroke-placeholder" />
            )}
          </button>
        </div>
        <p className="pt-1 text-12 text-tertiary">{s.sign_in.password_hint}</p>
      </div>
      <Button type="submit" size="xl" className="w-full" disabled={isSubmitting || !email || !password}>
        {isSubmitting ? <Spinner height="20px" width="20px" /> : s.sign_in.submit}
      </Button>
    </form>
  );
}

/** The email field, built like the Space sign-in one: bordered wrapper, clear button. */
function EmailField({
  email,
  onChange,
  focusFirst,
}: {
  email: string;
  onChange: (value: string) => void;
  focusFirst: boolean;
}) {
  const { s } = useGodmodeStrings();
  const inputRef = useRef<HTMLInputElement>(null);
  return (
    <div className="space-y-1">
      <label htmlFor="email" className="text-13 font-medium text-tertiary">
        {s.sign_in.email}
      </label>
      <div className="relative flex items-center rounded-md border border-strong bg-surface-1">
        <Input
          id="email"
          name="email"
          type="email"
          value={email}
          onChange={(e) => onChange(e.target.value.trim())}
          placeholder={s.sign_in.email_placeholder}
          className="h-10 w-full border-0 disable-autofill-style placeholder:text-placeholder focus:bg-none active:bg-transparent"
          autoComplete="username webauthn"
          // oxlint-disable-next-line jsx-a11y/no-autofocus -- first field of the sign-in screen
          autoFocus={focusFirst}
          ref={inputRef}
        />
        {email.length > 0 && (
          <button
            type="button"
            onClick={() => {
              onChange("");
              inputRef.current?.focus();
            }}
            className="absolute right-3 grid size-5 place-items-center"
            aria-label={s.sign_in.clear_email}
            tabIndex={-1}
          >
            <XCircle className="size-5 stroke-placeholder" />
          </button>
        )}
      </div>
    </div>
  );
}
