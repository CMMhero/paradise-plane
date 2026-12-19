/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { beforeEach, describe, expect, it } from "vite-plus/test";
import { getValueFromLocalStorage } from "@/hooks/use-local-storage";

const KEY = "is_favorite_menu_open";
const store = new Map<string, string>();

beforeEach(() => {
  store.clear();
  (globalThis as { window?: unknown }).window = {
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    },
  };
});

describe("sidebar Favorites open state", () => {
  it("is open for someone who never toggled it", () => {
    expect(getValueFromLocalStorage(KEY, true)).toBe(true);
  });

  it("keeps a stored close (the string 'false' is a choice, not a missing value)", () => {
    store.set(KEY, "false");
    expect(getValueFromLocalStorage(KEY, true)).toBe(false);
  });
});
