/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import useSWR from "swr";
import { browserSupportsWebAuthn } from "@simplewebauthn/browser";
import { Eye, EyeOff } from "lucide-react";
// plane internal packages
import type { EAdminAuthErrorCodes, TAdminAuthErrorInfo } from "@plane/constants";
import { API_BASE_URL } from "@plane/constants";
import { Button } from "@plane/propel/button";
import { AuthService } from "@plane/services";
import { Input, Spinner } from "@plane/ui";
import { cn } from "@plane/utils";
// components
import { Banner } from "@/components/common/banner";
import { FormHeader } from "@/components/instance/form-header";
import { useGodmodeStrings } from "@/app/i18n/godmode";
import { codeMethods, godModeSignIn, passkeyState } from "@/lib/masuk/god-mode-sign-in";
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
 * Admin. The password stays as the last method: Space still accepts passwords, and it
 * is the way back in when email, passkeys and the authenticator are all unavailable.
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
  // A password error in the URL opens the password method again.
  const method: TSignInMethod = chosen ?? (errorCode ? "password" : methods[0]);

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
          <FormHeader eyebrow={s.sign_in.eyebrow} heading={s.sign_in.heading} subHeading={s.sign_in.sub_heading} />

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
            <div className="w-full space-y-1">
              <label className="text-13 font-medium text-secondary" htmlFor="email">
                {s.sign_in.email}
              </label>
              <Input
                className="w-full"
                id="email"
                type="email"
                inputSize="md"
                placeholder={s.sign_in.email_placeholder}
                value={email}
                onChange={(e) => setEmail(e.target.value.trim())}
                autoComplete="username webauthn"
                // eslint-disable-next-line jsx-a11y/no-autofocus -- kolom pertama layar login; halaman ini tidak punya konten lain yang bisa terlewat
                autoFocus={!showTop}
              />
            </div>

            {methods.length > 1 && (
              <fieldset className="space-y-1.5">
                <legend className="text-13 font-medium text-secondary">{s.sign_in.method_label}</legend>
                <div className="flex flex-wrap gap-1.5">
                  {methods.map((m) => (
                    <button
                      key={m}
                      type="button"
                      aria-pressed={m === method}
                      onClick={() => setChosen(m)}
                      className={cn(
                        "rounded-button border px-2.5 py-1 text-12 font-medium transition-colors focus-visible:ring-2 focus-visible:ring-accent-strong focus-visible:outline-none",
                        m === method
                          ? "border-accent-strong bg-accent-primary/10 text-accent-primary"
                          : "border-subtle text-secondary hover:bg-layer-1-hover"
                      )}
                    >
                      {s.sign_in.method[m]}
                    </button>
                  ))}
                </div>
              </fieldset>
            )}

            {method === "password" ? (
              <PasswordForm email={email} />
            ) : (
              <CodeForm key={method} method={method} email={email} />
            )}
          </div>
        </div>
      </div>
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
        <label className="text-13 font-medium text-secondary" htmlFor="password">
          {s.sign_in.password}
        </label>
        <div className="relative">
          <Input
            className="w-full pr-10"
            id="password"
            name="password"
            type={showPassword ? "text" : "password"}
            inputSize="md"
            placeholder={s.sign_in.password_placeholder}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
          />
          <button
            type="button"
            aria-label={showPassword ? s.sign_in.hide_password : s.sign_in.show_password}
            aria-pressed={showPassword}
            className="absolute top-1/2 right-2 flex size-7 -translate-y-1/2 items-center justify-center rounded-button text-tertiary hover:text-primary focus-visible:ring-2 focus-visible:ring-accent-strong focus-visible:outline-none"
            onClick={() => setShowPassword(!showPassword)}
          >
            {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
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
