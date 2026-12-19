/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: screensaver Display di dalam Space
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { describe, expect, it, vi } from "vite-plus/test";
import { attachScreensaverDisplay, screensaverAvailable } from "@/lib/plaza-screensaver";

describe("screensaverAvailable", () => {
  it("needs Plaza available and the display feature on", () => {
    expect(screensaverAvailable("available", undefined)).toBe(true);
    expect(screensaverAvailable("available", ["display", "radio"])).toBe(true);
    expect(screensaverAvailable("available", ["radio"])).toBe(false);
    expect(screensaverAvailable("available", [])).toBe(false);
  });

  it("is off while the answer is pending, or Plaza is not set up or not allowed", () => {
    expect(screensaverAvailable(undefined, undefined)).toBe(false);
    expect(screensaverAvailable("not_configured", undefined)).toBe(false);
    expect(screensaverAvailable("no_access", undefined)).toBe(false);
  });
});

const container = {} as HTMLElement;
const props = { basePath: "/paradise/plaza" };

describe("attachScreensaverDisplay", () => {
  it("mounts the Display once the code has loaded, and unmounts it on close", async () => {
    const unmount = vi.fn();
    const mount = vi.fn(() => unmount);
    const detach = attachScreensaverDisplay(container, () => Promise.resolve(mount), props);
    await vi.waitFor(() => expect(mount).toHaveBeenCalledWith(container, props));
    expect(unmount).not.toHaveBeenCalled();
    detach();
    expect(unmount).toHaveBeenCalledTimes(1);
    detach();
    expect(unmount).toHaveBeenCalledTimes(1);
  });

  it("mounts nothing when closed before the code arrived", async () => {
    const mount = vi.fn(() => () => {});
    const { promise, resolve } = Promise.withResolvers<() => () => void>();
    const detach = attachScreensaverDisplay(container, () => promise, props);
    detach();
    resolve(mount);
    await Promise.resolve();
    await Promise.resolve();
    expect(mount).not.toHaveBeenCalled();
  });

  it("stays quiet when the code fails to load", async () => {
    const detach = attachScreensaverDisplay(container, () => Promise.reject(new Error("offline")), props);
    await Promise.resolve();
    expect(() => detach()).not.toThrow();
  });
});
