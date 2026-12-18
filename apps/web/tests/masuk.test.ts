/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: masuk tanpa kata sandi (paradise/MASUK.md)
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { describe, expect, it } from "vite-plus/test";
import type { TParadiseSignIn } from "@plane/types";
import {
  alamatMasukPasskey,
  dibatalkan,
  formatSisaWaktu,
  jalurLanjutAman,
  jalurQr,
  kelompokkanRahasia,
  keadaanPasskey,
  kunciGalat,
} from "@/lib/masuk";

const SPACE = "https://space.paradiseperkasa.com";
const konfig: TParadiseSignIn = {
  passkey_enabled: true,
  totp_enabled: true,
  recovery_enabled: true,
  qr_enabled: true,
  passkey_rp_id: "space.paradiseperkasa.com",
  passkey_origin: SPACE,
  passkey_problem: "",
};

describe("keadaanPasskey", () => {
  it("is ready only on the configured https origin with WebAuthn", () => {
    expect(keadaanPasskey(konfig, SPACE, true, true)).toBe("siap");
  });

  it("points office IP and plain http visitors to the real address", () => {
    expect(keadaanPasskey(konfig, "http://128.159.110.5", false, true)).toBe("alamat_lain");
    expect(keadaanPasskey(konfig, "http://space.paradiseperkasa.com", false, true)).toBe("alamat_lain");
  });

  it("is off when God Mode turns it off, the server has no valid address, or an old server answers", () => {
    expect(keadaanPasskey({ ...konfig, passkey_enabled: false }, SPACE, true, true)).toBe("mati");
    expect(keadaanPasskey({ ...konfig, passkey_origin: "" }, SPACE, true, true)).toBe("mati");
    expect(keadaanPasskey(undefined, SPACE, true, true)).toBe("mati");
  });

  it("tells browsers without WebAuthn apart", () => {
    expect(keadaanPasskey(konfig, SPACE, true, false)).toBe("tidak_didukung");
  });
});

describe("alamatMasukPasskey", () => {
  it("keeps the OIDC return path", () => {
    expect(alamatMasukPasskey(SPACE, "/auth/oidc/lanjut/abc/")).toBe(
      `${SPACE}/?next_path=%2Fauth%2Foidc%2Flanjut%2Fabc%2F`
    );
    expect(alamatMasukPasskey(SPACE, null)).toBe(`${SPACE}/`);
  });
});

describe("kunciGalat", () => {
  it("maps server errors to their message", () => {
    expect(kunciGalat({ error_code: 5206, error_message: "INVALID_SIGN_IN_CODE" })).toBe(
      "masuk_ui.errors.invalid_code"
    );
    expect(kunciGalat({ error_message: "QR_WRONG_NUMBER" })).toBe("masuk_ui.errors.qr_wrong_number");
    expect(kunciGalat({ error_message: "SOMETHING_NEW" })).toBe("masuk_ui.errors.generic");
    expect(kunciGalat(undefined)).toBe("masuk_ui.errors.generic");
  });

  it("treats a dismissed passkey prompt as a cancel, not a failure", () => {
    const tutup = { name: "NotAllowedError" };
    expect(kunciGalat(tutup)).toBe("masuk_ui.errors.passkey_cancelled");
    expect(dibatalkan(tutup)).toBe(true);
    expect(dibatalkan({ code: "ERROR_CEREMONY_ABORTED" })).toBe(true);
    expect(dibatalkan({ error_message: "PASSKEY_FAILED" })).toBe(false);
    expect(kunciGalat({ code: "ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED" })).toBe("masuk_ui.errors.passkey_exists");
  });
});

describe("helpers", () => {
  it("draws one unit square per dark QR module", () => {
    expect(
      jalurQr([
        [true, false],
        [false, true],
      ])
    ).toBe("M0 0h1v1h-1zM1 1h1v1h-1z");
  });

  it("formats the QR countdown", () => {
    expect(formatSisaWaktu(118)).toBe("1:58");
    expect(formatSisaWaktu(0.2)).toBe("0:01");
    expect(formatSisaWaktu(-3)).toBe("0:00");
  });

  it("groups an authenticator key in fours", () => {
    expect(kelompokkanRahasia("JBSWY3DPEHPK3PXP")).toBe("JBSW Y3DP EHPK 3PXP");
    expect(kelompokkanRahasia("ABCDEF")).toBe("ABCD EF");
  });
});

describe("jalurLanjutAman", () => {
  it("menolak garis miring yang disandikan, berapa lapis pun", () => {
    for (const jalur of ["/%2fevil.test", "/%2Fevil.test", "/%252fevil.test", "/%5cevil.test", "//evil.test"]) {
      expect(jalurLanjutAman(jalur)).toBeNull();
    }
  });

  it("menolak alamat lengkap, jalur relatif, dan sandi rusak", () => {
    for (const jalur of ["https://evil.test", "evil.test", "/a/../b", "/\\evil.test", "/%E0%A4%A", "", null]) {
      expect(jalurLanjutAman(jalur)).toBeNull();
    }
  });

  it("membiarkan jalur aplikasi dan kembalian SSO", () => {
    expect(jalurLanjutAman("/auth/oidc/lanjut/abc_DEF-123/")).toBe("/auth/oidc/lanjut/abc_DEF-123/");
    expect(jalurLanjutAman("/paradise/projects?x=1")).toBe("/paradise/projects?x=1");
  });
});
