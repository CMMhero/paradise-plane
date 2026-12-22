/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: God Mode sign-in helpers
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { describe, expect, it } from "vite-plus/test";
import {
  codeMethods,
  DEFAULT_SIGN_IN_METHOD,
  errorKey,
  godModeAddress,
  passkeyState,
} from "@/lib/masuk/god-mode-sign-in";
import type { TGodModeSignInOptions } from "@/lib/masuk/god-mode-sign-in";

const OPSI: TGodModeSignInOptions = {
  passkey: true,
  passkey_rp_id: "space.test",
  passkey_origins: ["https://space.test"],
  totp: true,
  recovery: true,
  email_code: true,
  space_session: null,
};

describe("passkeyState", () => {
  it("is ready only on an origin the server accepts, in a secure context", () => {
    expect(passkeyState(OPSI, "https://space.test", true, true)).toBe("ready");
    expect(passkeyState(OPSI, "http://128.159.110.5", false, true)).toBe("other_address");
    expect(passkeyState(OPSI, "https://space.test", true, false)).toBe("unsupported");
  });

  it("accepts God Mode's own origin when the server lists it", () => {
    const opsi = { ...OPSI, passkey_origins: ["http://localhost:3000", "http://localhost:3001"] };
    expect(passkeyState(opsi, "http://localhost:3001", true, true)).toBe("ready");
  });

  it("is off when switched off or the server has no address", () => {
    expect(passkeyState({ ...OPSI, passkey: false }, "https://space.test", true, true)).toBe("off");
    expect(passkeyState({ ...OPSI, passkey_origins: [] }, "https://space.test", true, true)).toBe("off");
    expect(passkeyState(undefined, "https://space.test", true, true)).toBe("off");
  });
});

describe("codeMethods", () => {
  it("the screen opens on the password, which is always one of the methods", () => {
    expect(DEFAULT_SIGN_IN_METHOD).toBe("password");
    expect(codeMethods(OPSI)).toContain(DEFAULT_SIGN_IN_METHOD);
  });

  it("keeps the password last, always", () => {
    expect(codeMethods(OPSI)).toEqual(["email", "totp", "recovery", "password"]);
    expect(codeMethods({ ...OPSI, email_code: false, totp: false, recovery: false })).toEqual(["password"]);
    expect(codeMethods(undefined)).toEqual(["password"]);
  });
});

describe("errorKey", () => {
  it("maps server errors and browser cancellations", () => {
    expect(errorKey({ error_message: "ADMIN_NOT_INSTANCE_ADMIN" })).toBe("not_admin");
    expect(errorKey({ error_message: "INVALID_MAGIC_CODE_SIGN_IN" })).toBe("invalid_code");
    expect(errorKey({ name: "NotAllowedError" })).toBe("passkey_cancelled");
    expect(errorKey({ error_message: "SOMETHING_NEW" })).toBe("generic");
    expect(errorKey(undefined)).toBe("generic");
  });
});

describe("godModeAddress", () => {
  it("keeps the base path with one trailing slash", () => {
    expect(godModeAddress("https://space.test", "/god-mode")).toBe("https://space.test/god-mode/");
    expect(godModeAddress("https://space.test/", "god-mode/")).toBe("https://space.test/god-mode/");
    expect(godModeAddress("https://space.test", "")).toBe("https://space.test/god-mode/");
  });
});
