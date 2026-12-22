/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: jendela dan tutup spanduk Wrapped di beranda
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { dismissWrappedBanner, isWrappedBannerDismissed, openWrappedYear } from "@/lib/wrapped-banner";

const memoryStorage = () => {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
  };
};

const at = (iso: string) => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(iso));
  return openWrappedYear(new Date());
};

describe("openWrappedYear", () => {
  afterEach(() => vi.useRealTimers());

  it("is closed before 18 December 00:00 Jakarta", () => {
    expect(at("2026-12-17T16:59:59Z")).toBeNull();
  });
  it("opens at 18 December 00:00 Jakarta", () => {
    expect(at("2026-12-17T17:00:00Z")).toBe(2026);
  });
  it("stays on the year that just ended after New Year", () => {
    expect(at("2027-01-01T05:00:00Z")).toBe(2026);
    expect(at("2027-01-14T16:59:59Z")).toBe(2026);
  });
  it("shuts at 15 January 00:00 Jakarta and stays shut until 18 December", () => {
    expect(at("2027-01-14T17:00:00Z")).toBeNull();
    expect(at("2027-06-01T00:00:00Z")).toBeNull();
    expect(at("2027-12-18T00:00:00Z")).toBe(2027);
  });
});

describe("dismissal", () => {
  beforeEach(() => {
    vi.stubGlobal("window", { localStorage: memoryStorage() });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("persists per user and year", () => {
    expect(isWrappedBannerDismissed("u1", 2026)).toBe(false);
    dismissWrappedBanner("u1", 2026);
    expect(isWrappedBannerDismissed("u1", 2026)).toBe(true);
    expect(isWrappedBannerDismissed("u2", 2026)).toBe(false);
    expect(isWrappedBannerDismissed("u1", 2027)).toBe(false);
  });

  it("survives blocked storage without throwing", () => {
    vi.stubGlobal("window", {
      get localStorage(): Storage {
        throw new Error("blocked");
      },
    });
    expect(isWrappedBannerDismissed("u1", 2026)).toBe(false);
    expect(() => dismissWrappedBanner("u1", 2026)).not.toThrow();
  });
});
