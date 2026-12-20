/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: God Mode sign-in copy matches the Space layout
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { describe, expect, it } from "vite-plus/test";
import { godmodeStrings } from "@/app/i18n/godmode";

const signIn = godmodeStrings.sign_in;

describe("God Mode sign-in copy", () => {
  it("uses the plain Space heading, with no eyebrow or sub heading", () => {
    expect(signIn.heading).toBe("Sign in");
    expect(signIn).not.toHaveProperty("eyebrow");
    expect(signIn).not.toHaveProperty("sub_heading");
  });

  it("labels every method for the 'Other ways' link row", () => {
    expect(signIn.other_ways).toBe("Other ways:");
    for (const m of ["email", "totp", "recovery", "password"] as const) expect(signIn.method[m]).toBeTruthy();
  });

  it("keeps the Super Admin notice as a footer line", () => {
    expect(signIn.footer).toMatch(/Super Admins/);
  });
});
