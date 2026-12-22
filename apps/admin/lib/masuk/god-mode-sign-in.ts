/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: God Mode sign-in with the Space methods
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * Client for /api/instances/admins/sign-in/* (apps/api/plane/license/api/views/masuk_admin.py)
 * plus the pure helpers the sign-in screen uses. Every POST carries X-CSRFToken from
 * /auth/get-csrf-token/, like the Space sign-in (apps/web/core/services/masuk.service.ts).
 */

import type { AuthenticationResponseJSON, PublicKeyCredentialRequestOptionsJSON } from "@simplewebauthn/browser";
import { create } from "axios";
import type { AxiosError } from "axios";
import { API_BASE_URL } from "@plane/constants";

export type TGodModeSignInOptions = {
  passkey: boolean;
  passkey_rp_id: string;
  passkey_origins: string[];
  totp: boolean;
  recovery: boolean;
  email_code: boolean;
  space_session: { email: string; display_name: string } | null;
};

/** Typed-code methods. `password` posts the old form instead (break-glass, see the sign-in screen). */
export type TCodeMethod = "email" | "totp" | "recovery";
export type TSignInMethod = TCodeMethod | "password";

export type TSignInError = { error_code?: number; error_message?: string; credential_id?: string };

const BASIS = "/api/instances/admins/sign-in";
const http = create({ baseURL: API_BASE_URL, withCredentials: true });

async function csrf(): Promise<Record<string, string>> {
  const { data } = await http.get<{ csrf_token: string }>("/auth/get-csrf-token/");
  return { "X-CSRFToken": data.csrf_token };
}

async function kirim<T>(url: string, data: object = {}): Promise<T> {
  try {
    return (await http.post<T>(url, data, { headers: await csrf() })).data;
  } catch (galat) {
    throw (galat as AxiosError).response?.data ?? {};
  }
}

type TArah = { redirect: string };

export const godModeSignIn = {
  options: async () => (await http.get<TGodModeSignInOptions>(`${BASIS}/options/`)).data,
  spaceSession: () => kirim<TArah>(`${BASIS}/space-session/`),
  passkeyBegin: () => kirim<{ options: PublicKeyCredentialRequestOptionsJSON }>(`${BASIS}/passkey/begin/`),
  passkeyFinish: (credential: AuthenticationResponseJSON) => kirim<TArah>(`${BASIS}/passkey/finish/`, { credential }),
  code: (method: TCodeMethod, email: string, code: string) => kirim<TArah>(`${BASIS}/code/`, { method, email, code }),
  /** Same endpoint the Space email-code sign-in uses to send the code. */
  sendEmailCode: async (email: string) => {
    try {
      return (await http.post<{ key: string }>("/auth/magic-generate/", { email }, { headers: await csrf() })).data;
    } catch (galat) {
      throw (galat as AxiosError).response?.data ?? {};
    }
  },
};

/**
 * - `ready`: passkeys work here.
 * - `off`: switched off in Access methods, or the server has no valid https address.
 * - `other_address`: this page is not on an origin the server accepts (office IP, plain http).
 * - `unsupported`: the browser has no WebAuthn.
 */
export type TPasskeyState = "ready" | "off" | "other_address" | "unsupported";

export function passkeyState(
  options: Pick<TGodModeSignInOptions, "passkey" | "passkey_origins"> | undefined,
  pageOrigin: string,
  secureContext: boolean,
  supported: boolean
): TPasskeyState {
  if (!options?.passkey || options.passkey_origins.length === 0) return "off";
  if (!options.passkey_origins.includes(pageOrigin)) return "other_address";
  if (!secureContext || !supported) return "unsupported";
  return "ready";
}

/** God Mode at another origin (where passkeys work), keeping the configured base path. */
export function godModeAddress(origin: string, basePath: string | undefined): string {
  const jalur = `/${(basePath || "/god-mode").replace(/^\/+|\/+$/g, "")}/`;
  return `${origin.replace(/\/+$/, "")}${jalur === "//" ? "/" : jalur}`;
}

/** What the screen opens on under the email field: the password form. The other methods sit under "Other ways". */
export const DEFAULT_SIGN_IN_METHOD: TSignInMethod = "password";

/** Methods offered under the email field, in this order. Password is always last in the list: it is the fallback. */
export function codeMethods(options: TGodModeSignInOptions | undefined): TSignInMethod[] {
  const cara: TSignInMethod[] = [];
  if (options?.email_code) cara.push("email");
  if (options?.totp) cara.push("totp");
  if (options?.recovery) cara.push("recovery");
  cara.push("password");
  return cara;
}

export type TErrorKey =
  | "not_admin"
  | "deactivated"
  | "failed"
  | "passkey_cancelled"
  | "passkey_failed"
  | "passkey_not_recognized"
  | "passkey_disabled"
  | "invalid_code"
  | "code_locked"
  | "code_expired"
  | "code_exhausted"
  | "method_disabled"
  | "email_off"
  | "rate_limit"
  | "verification_required"
  | "generic";

const KUNCI: Record<string, TErrorKey> = {
  ADMIN_NOT_INSTANCE_ADMIN: "not_admin",
  ADMIN_USER_DEACTIVATED: "deactivated",
  ADMIN_AUTHENTICATION_FAILED: "failed",
  PASSKEY_FAILED: "passkey_failed",
  PASSKEY_NOT_RECOGNIZED: "passkey_not_recognized",
  PASSKEY_LOGIN_DISABLED: "passkey_disabled",
  INVALID_SIGN_IN_CODE: "invalid_code",
  INVALID_MAGIC_CODE_SIGN_IN: "invalid_code",
  INVALID_MAGIC_CODE_SIGN_UP: "invalid_code",
  INVALID_EMAIL_MAGIC_SIGN_IN: "invalid_code",
  EXPIRED_MAGIC_CODE_SIGN_IN: "code_expired",
  EXPIRED_MAGIC_CODE_SIGN_UP: "code_expired",
  EMAIL_CODE_ATTEMPT_EXHAUSTED_SIGN_IN: "code_exhausted",
  EMAIL_CODE_ATTEMPT_EXHAUSTED_SIGN_UP: "code_exhausted",
  SIGN_IN_CODE_LOCKED: "code_locked",
  SIGN_IN_METHOD_DISABLED: "method_disabled",
  MAGIC_LINK_LOGIN_DISABLED: "method_disabled",
  SMTP_NOT_CONFIGURED: "email_off",
  RATE_LIMIT_EXCEEDED: "rate_limit",
  VERIFICATION_REQUIRED: "verification_required",
};

/** Message key for a server error (`error_message`) or a browser WebAuthn error. */
export function errorKey(galat: unknown): TErrorKey {
  const isi = (galat ?? {}) as TSignInError & { name?: string; code?: string };
  if (isi.name === "NotAllowedError" || isi.code === "ERROR_CEREMONY_ABORTED") return "passkey_cancelled";
  return (typeof isi.error_message === "string" && KUNCI[isi.error_message]) || "generic";
}
