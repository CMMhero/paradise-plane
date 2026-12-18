/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: masuk tanpa kata sandi
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * Cermin respons apps/api/plane/authentication/masuk (snake_case apa adanya). Panduan: paradise/MASUK.md.
 */

/** `config.paradise_sign_in` dari GET /api/instances/: cara masuk yang hidup dan pihak passkey. */
export type TParadiseSignIn = {
  passkey_enabled: boolean;
  totp_enabled: boolean;
  recovery_enabled: boolean;
  qr_enabled: boolean;
  /** Nama domain tempat passkey berlaku, mis. space.paradiseperkasa.com. Kosong = passkey tidak bisa dipakai. */
  passkey_rp_id: string;
  /** Satu-satunya alamat tempat passkey bekerja, mis. https://space.paradiseperkasa.com. */
  passkey_origin: string;
  /** Kenapa passkey menyala di God Mode tapi tidak bisa dipakai (bahasa Inggris). Kosong = tidak ada masalah. */
  passkey_problem: string;
};

export type TPasskey = {
  id: string;
  name: string;
  created_at: string;
  last_used_at: string | null;
  /** Tersalin ke iCloud Keychain / Google Password Manager: bisa dipakai di perangkat lain. */
  synced: boolean;
};

/** Cara masuk milik satu orang. Sama untuk Pengaturan > Keamanan dan God Mode. */
export type TSignInMethodsInventory = {
  passkeys: TPasskey[];
  authenticator: { created_at: string; last_used_at: string | null } | null;
  recovery_codes: { remaining: number; created_at: string } | null;
};

export type TSignInMethodKey = "passkey" | "totp" | "recovery" | "qr";

/** GET /api/users/me/sign-in-methods/ */
export type TSignInMethods = TSignInMethodsInventory & {
  enabled: Record<TSignInMethodKey, boolean>;
  password_set: boolean;
  /** Detik epoch; sebelum itu pengaturan cara masuk terbuka tanpa konfirmasi ulang. 0 = belum pernah. */
  verified_until: number;
};

/** Jawaban sesudah menambah cara masuk kuat yang pertama: sepuluh kode, hanya sekali ini. */
export type TSignInMethodsChange = TSignInMethods & { new_recovery_codes?: string[] | null };

export type TVerifyMethod = "password" | "email_code" | "passkey" | "totp";

/** Status permintaan masuk QR, dari sisi komputer maupun ponsel. */
export type TQrSignInStatus = "pending" | "approved" | "denied" | "used" | "expired";

/** POST /auth/qr/ */
export type TQrSignInRequest = { token: string; url: string; number: number; expires_in: number };

/** GET /auth/qr/<token>/ (ponsel yang sudah masuk). */
export type TQrSignInDetail = {
  status: TQrSignInStatus;
  browser?: string;
  os?: string;
  /** Alamat komputer seperti yang dilihat proxy Space (Caddy), bukan yang diakui peramban. */
  ip?: string;
  created_at?: string;
  expires_at?: string;
  choices?: number[];
  /** Ponsel ini bisa menyetujui dengan passkey (punya passkey dan passkey menyala). */
  passkey_available?: boolean;
  /** Sesi ponsel ini belum membuktikan pemiliknya dalam 10 menit terakhir. */
  needs_verification?: boolean;
};

/** Galat dari endpoint masuk: kode angka dan namanya (`error_message`). */
export type TSignInError = { error_code?: number; error_message?: string; credential_id?: string; error?: string };
