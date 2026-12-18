/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: masuk tanpa kata sandi (paradise/MASUK.md)
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import type {
  AuthenticationResponseJSON,
  PublicKeyCredentialCreationOptionsJSON,
  PublicKeyCredentialRequestOptionsJSON,
  RegistrationResponseJSON,
} from "@simplewebauthn/browser";
import type { AxiosError, AxiosRequestConfig } from "axios";
import { API_BASE_URL } from "@plane/constants";
import type {
  TQrSignInDetail,
  TQrSignInRequest,
  TQrSignInStatus,
  TSignInMethods,
  TSignInMethodsChange,
  TVerifyMethod,
} from "@plane/types";
import { APIService } from "@/services/api.service";

type TOpsiMasuk = { options: PublicKeyCredentialRequestOptionsJSON };
type TArah = { redirect: string };
const AKUN = "/api/users/me/sign-in-methods";

/**
 * Semua endpoint masuk tanpa kata sandi. Setiap permintaan yang mengubah sesuatu
 * membawa X-CSRFToken: endpoint ini memeriksanya, tidak seperti /api/ lain.
 * Galat dilempar sebagai isi respons (`{error_code, error_message}`).
 */
export class MasukService extends APIService {
  constructor() {
    super(API_BASE_URL);
  }

  private async csrf(): Promise<AxiosRequestConfig> {
    const { data } = await this.get("/auth/get-csrf-token/");
    return { headers: { "X-CSRFToken": (data as { csrf_token: string }).csrf_token } };
  }

  private async jalankan<T>(permintaan: Promise<{ data: T }>): Promise<T> {
    try {
      return (await permintaan).data;
    } catch (galat) {
      throw (galat as AxiosError).response?.data ?? {};
    }
  }

  private async kirim<T>(url: string, data: object = {}): Promise<T> {
    return this.jalankan<T>(this.post(url, data, await this.csrf()));
  }

  // ------------------------------------------------------------ layar masuk
  passkeyOptions = () => this.kirim<TOpsiMasuk>("/auth/passkey/begin/");

  passkeyFinish = (credential: AuthenticationResponseJSON, nextPath: string | null) =>
    this.kirim<TArah>("/auth/passkey/finish/", { credential, next_path: nextPath });

  codeSignIn = (method: "totp" | "recovery", email: string, code: string, nextPath: string | null) =>
    this.kirim<TArah>("/auth/code-sign-in/", { method, email, code, next_path: nextPath });

  qrCreate = () => this.kirim<TQrSignInRequest>("/auth/qr/");

  qrStatus = (token: string) => this.jalankan<{ status: TQrSignInStatus }>(this.get(`/auth/qr/${token}/status/`));

  qrRedeem = (token: string, nextPath: string | null) =>
    this.kirim<TArah>(`/auth/qr/${token}/redeem/`, { next_path: nextPath });

  // ------------------------------------------------------------ ponsel yang menyetujui
  qrDetail = (token: string) => this.jalankan<TQrSignInDetail>(this.get(`/auth/qr/${token}/`));

  qrPasskeyOptions = (token: string) => this.kirim<TOpsiMasuk>(`/auth/qr/${token}/passkey/`);

  qrApprove = (token: string, number: number, credential?: AuthenticationResponseJSON) =>
    this.kirim<{ status: TQrSignInStatus }>(`/auth/qr/${token}/approve/`, { number, credential });

  qrDeny = (token: string) => this.kirim<{ status: TQrSignInStatus }>(`/auth/qr/${token}/deny/`);

  // ------------------------------------------------------------ Pengaturan > Keamanan
  methods = () => this.jalankan<TSignInMethods>(this.get(`${AKUN}/`));

  verify = (
    method: TVerifyMethod,
    isi: { password?: string; code?: string; credential?: AuthenticationResponseJSON }
  ) => this.kirim<{ verified_until: number }>(`${AKUN}/verify/`, { method, ...isi });

  sendVerifyEmailCode = () => this.kirim<{ sent: boolean }>(`${AKUN}/verify/email-code/`);

  verifyPasskeyOptions = () => this.kirim<TOpsiMasuk>(`${AKUN}/verify/passkey-options/`);

  passkeyRegisterOptions = () =>
    this.kirim<{ options: PublicKeyCredentialCreationOptionsJSON }>(`${AKUN}/passkeys/options/`);

  passkeyRegister = (credential: RegistrationResponseJSON) =>
    this.kirim<TSignInMethodsChange>(`${AKUN}/passkeys/`, { credential });

  passkeyRename = async (id: string, name: string) =>
    this.jalankan<TSignInMethods>(this.patch(`${AKUN}/passkeys/${id}/`, { name }, await this.csrf()));

  passkeyDelete = async (id: string) =>
    this.jalankan<TSignInMethods & { removed_credential_id?: string }>(
      this.delete(`${AKUN}/passkeys/${id}/`, undefined, await this.csrf())
    );

  authenticatorSetup = () =>
    this.kirim<{ secret: string; uri: string; issuer: string }>(`${AKUN}/authenticator/setup/`);

  authenticatorConfirm = (code: string) => this.kirim<TSignInMethodsChange>(`${AKUN}/authenticator/`, { code });

  authenticatorDelete = async () =>
    this.jalankan<TSignInMethods>(this.delete(`${AKUN}/authenticator/`, undefined, await this.csrf()));

  recoveryCodesRegenerate = () => this.kirim<TSignInMethodsChange>(`${AKUN}/recovery-codes/`);
}

export const masukService = new MasukService();
