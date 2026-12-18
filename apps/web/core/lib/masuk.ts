/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: masuk tanpa kata sandi (paradise/MASUK.md)
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * Fungsi murni untuk layar masuk, ponsel yang menyetujui QR, dan Pengaturan > Keamanan.
 */

import type { TParadiseSignIn, TSignInError } from "@plane/types";

/**
 * Bisa atau tidaknya passkey dipakai di halaman ini.
 * - `siap`: dipakai.
 * - `mati`: dimatikan di God Mode, atau server belum punya alamat https yang sah.
 * - `alamat_lain`: halaman dibuka di alamat lain (IP kantor, http). WebAuthn tidak pernah jalan di sana.
 * - `tidak_didukung`: peramban tanpa WebAuthn.
 */
export type TKeadaanPasskey = "siap" | "mati" | "alamat_lain" | "tidak_didukung";

export function keadaanPasskey(
  config: TParadiseSignIn | undefined,
  asalHalaman: string,
  konteksAman: boolean,
  didukung: boolean
): TKeadaanPasskey {
  if (!config?.passkey_enabled || !config.passkey_origin) return "mati";
  if (asalHalaman !== config.passkey_origin) return "alamat_lain";
  if (!konteksAman || !didukung) return "tidak_didukung";
  return "siap";
}

const GARIS_MIRING_TERSANDI = /%(?:25)*(?:2f|5c)/i;

/**
 * `next_path` yang aman untuk dibuka di aplikasi ini, atau null. Sama dengan
 * `validate_next_path` di server: jalur relatif satu garis miring, tanpa garis
 * miring (terbalik) yang disandikan berapa lapis pun, tanpa `..`, dan sesudah
 * semua lapis sandi diuraikan tetap bukan `//host`. `/%2fevil.test` ditolak
 * karena peramban membacanya sebagai `//evil.test`.
 */
export function jalurLanjutAman(nextPath: string | null | undefined): string | null {
  if (!nextPath || nextPath.length > 500 || GARIS_MIRING_TERSANDI.test(nextPath)) return null;
  let diuraikan = nextPath;
  for (let i = 0; i < 5; i++) {
    let hasil: string;
    try {
      hasil = decodeURIComponent(diuraikan);
    } catch {
      return null;
    }
    if (hasil === diuraikan) break;
    diuraikan = hasil;
  }
  for (const teks of [nextPath, diuraikan]) {
    if (!teks.startsWith("/") || teks.startsWith("//") || teks.includes("\\") || teks.includes("..")) return null;
  }
  return nextPath;
}

/** Layar masuk di alamat passkey yang benar, dengan `next_path` yang sama. */
export function alamatMasukPasskey(origin: string, nextPath: string | null): string {
  return nextPath ? `${origin}/?next_path=${encodeURIComponent(nextPath)}` : `${origin}/`;
}

const PESAN_GALAT: Record<string, string> = {
  PASSKEY_LOGIN_DISABLED: "masuk_ui.errors.passkey_disabled",
  PASSKEY_FAILED: "masuk_ui.errors.passkey_failed",
  PASSKEY_NOT_RECOGNIZED: "masuk_ui.errors.passkey_not_recognized",
  INVALID_SIGN_IN_CODE: "masuk_ui.errors.invalid_code",
  SIGN_IN_CODE_LOCKED: "masuk_ui.errors.code_locked",
  RATE_LIMIT_EXCEEDED: "masuk_ui.errors.rate_limit",
  SIGN_IN_METHOD_DISABLED: "masuk_ui.errors.method_disabled",
  SIGN_IN_METHOD_EXISTS: "masuk_ui.errors.method_exists",
  VERIFICATION_REQUIRED: "masuk_ui.errors.verification_required",
  VERIFICATION_FAILED: "masuk_ui.errors.verification_failed",
  QR_LOGIN_DISABLED: "masuk_ui.errors.method_disabled",
  QR_EXPIRED: "masuk_ui.errors.qr_expired",
  QR_NOT_APPROVED: "masuk_ui.errors.qr_expired",
  QR_WRONG_NUMBER: "masuk_ui.errors.qr_wrong_number",
  QR_ALREADY_DECIDED: "masuk_ui.errors.qr_decided",
  QR_NOT_YOURS: "masuk_ui.errors.qr_not_yours",
  USER_ACCOUNT_DEACTIVATED: "masuk_ui.errors.deactivated",
};

/** Nama galat dari server (`error_message`), atau "" kalau bukan galat masuk. */
export function namaGalat(galat: unknown): string {
  const isi = galat as TSignInError | undefined;
  return typeof isi?.error_message === "string" ? isi.error_message : "";
}

/** Kunci i18n untuk galat dari endpoint masuk atau dari peramban (WebAuthnError). */
export function kunciGalat(galat: unknown): string {
  const nama = (galat as { name?: string; code?: string } | undefined) ?? {};
  if (nama.name === "NotAllowedError" || nama.code === "ERROR_CEREMONY_ABORTED")
    return "masuk_ui.errors.passkey_cancelled";
  if (nama.code === "ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED") return "masuk_ui.errors.passkey_exists";
  return PESAN_GALAT[namaGalat(galat)] ?? "masuk_ui.errors.generic";
}

/** Peramban menolak passkey karena orangnya membatalkan atau waktunya habis, bukan karena rusak. */
export function dibatalkan(galat: unknown): boolean {
  return kunciGalat(galat) === "masuk_ui.errors.passkey_cancelled";
}

/** Path SVG satu warna untuk matriks QR: satu kotak 1x1 per modul gelap. */
export function jalurQr(matriks: boolean[][]): string {
  const bagian: string[] = [];
  matriks.forEach((baris, y) => {
    baris.forEach((gelap, x) => {
      if (gelap) bagian.push(`M${x} ${y}h1v1h-1z`);
    });
  });
  return bagian.join("");
}

/** "1:58" dari detik tersisa. */
export function formatSisaWaktu(detik: number): string {
  const aman = Math.max(0, Math.ceil(detik));
  return `${Math.floor(aman / 60)}:${String(aman % 60).padStart(2, "0")}`;
}

/** Kunci rahasia autentikator dalam kelompok empat huruf supaya mudah diketik. */
export function kelompokkanRahasia(rahasia: string): string {
  return rahasia.replace(/(.{4})(?=.)/g, "$1 ");
}

/** Teks berkas kode pemulihan untuk diunduh. */
export function teksKodePemulihan(kode: string[], email: string, tanggal: string): string {
  return [`Space Paradise Perkasa recovery codes for ${email}`, `Created ${tanggal}`, "", ...kode, ""].join("\n");
}
