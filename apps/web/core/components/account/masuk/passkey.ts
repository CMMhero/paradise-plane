/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: upacara WebAuthn di peramban
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useEffect, useRef } from "react";
import {
  browserSupportsWebAuthn,
  browserSupportsWebAuthnAutofill,
  sendSignal,
  startAuthentication,
  startRegistration,
  WebAuthnAbortService,
} from "@simplewebauthn/browser";
import type { TSignInError, TSignInMethodsChange } from "@plane/types";
import { useInstance } from "@/hooks/store/use-instance";
import { dibatalkan, keadaanPasskey, namaGalat } from "@/lib/masuk";
import type { TKeadaanPasskey } from "@/lib/masuk";
import { masukService } from "@/services/masuk.service";

/** Keadaan passkey untuk halaman ini, dari konfigurasi instance dan alamat yang sedang dibuka. */
export function useKeadaanPasskey(): TKeadaanPasskey {
  const { config } = useInstance();
  if (typeof window === "undefined") return "mati";
  return keadaanPasskey(
    config?.paradise_sign_in,
    window.location.origin,
    window.isSecureContext,
    browserSupportsWebAuthn()
  );
}

/** Masuk dengan passkey lalu pindah ke tujuan. `isiOtomatis` = lewat saran isian kolom email. */
async function masukDenganPasskey(nextPath: string | null, isiOtomatis: boolean, rpId: string): Promise<void> {
  const { options } = await masukService.passkeyOptions();
  const credential = await startAuthentication({ optionsJSON: options, useBrowserAutofill: isiOtomatis });
  try {
    const { redirect } = await masukService.passkeyFinish(credential, nextPath);
    window.location.assign(redirect);
  } catch (galat) {
    const credentialId = (galat as TSignInError).credential_id;
    if (namaGalat(galat) === "PASSKEY_NOT_RECOGNIZED" && credentialId)
      // Passkey yang sudah dihapus di Space: minta perangkatnya berhenti menawarkannya.
      void sendSignal({ signalName: "unknownCredential", rpID: rpId, credentialID: credentialId }).catch(() => {});
    throw galat;
  }
}

export function useMasukPasskey(nextPath: string | null) {
  const { config } = useInstance();
  const rpId = config?.paradise_sign_in?.passkey_rp_id ?? "";
  return () => masukDenganPasskey(nextPath, false, rpId);
}

/** Tantangan di server hidup 5 menit; saran isian diperbarui sebelum itu. */
const PERBARUI_ISIAN_MS = 4 * 60 * 1000;

/**
 * Passkey muncul sebagai saran di kolom email (conditional mediation). Hanya
 * berjalan selama `aktif`, dan berhenti saat komponen hilang atau tombol passkey
 * dipakai (WebAuthnAbortService membatalkan permintaan yang lama).
 */
export function useIsianPasskey(nextPath: string | null, aktif: boolean, onGalat: (galat: unknown) => void) {
  const { config } = useInstance();
  const rpId = config?.paradise_sign_in?.passkey_rp_id ?? "";
  const galatRef = useRef(onGalat);
  useEffect(() => {
    galatRef.current = onGalat;
  });

  useEffect(() => {
    if (!aktif) return;
    const selesai = new AbortController();
    const mulai = async () => {
      if (!(await browserSupportsWebAuthnAutofill()) || selesai.signal.aborted) return;
      try {
        await masukDenganPasskey(nextPath, true, rpId);
      } catch (galat) {
        if (!selesai.signal.aborted && !dibatalkan(galat)) galatRef.current(galat);
      }
    };
    void mulai();
    const pengatur = window.setInterval(() => void mulai(), PERBARUI_ISIAN_MS);
    return () => {
      selesai.abort();
      window.clearInterval(pengatur);
      WebAuthnAbortService.cancelCeremony();
    };
  }, [aktif, nextPath, rpId]);
}

/** Buat passkey baru untuk akun yang sedang masuk. */
export async function daftarPasskey(): Promise<TSignInMethodsChange> {
  const { options } = await masukService.passkeyRegisterOptions();
  const credential = await startRegistration({ optionsJSON: options });
  return masukService.passkeyRegister(credential);
}

/** Assertion passkey untuk konfirmasi ulang di pengaturan. */
export async function buktiPasskeyKonfirmasi() {
  const { options } = await masukService.verifyPasskeyOptions();
  return startAuthentication({ optionsJSON: options });
}

/** Assertion passkey untuk menyetujui satu permintaan QR. */
export async function buktiPasskeyQr(token: string) {
  const { options } = await masukService.qrPasskeyOptions(token);
  return startAuthentication({ optionsJSON: options });
}
