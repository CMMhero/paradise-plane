/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: bilah bawah yang bisa diatur + menu favorit
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useCallback, useSyncExternalStore } from "react";
import type { TNavConfig } from "@/lib/nav-config";
import { DEFAULT_NAV_CONFIG, NAV_CONFIG_STORAGE_KEY, loadNavConfig, saveNavConfig } from "@/lib/nav-config";

// One copy per tab, shared by the bar, the More menu, the sidebar stars and the editor.
let current: TNavConfig | undefined;
const listeners = new Set<() => void>();

const read = () => {
  current ??= loadNavConfig();
  return current;
};

const emit = () => {
  for (const listener of listeners) listener();
};

const onStorage = (event: StorageEvent) => {
  if (event.key !== NAV_CONFIG_STORAGE_KEY && event.key !== null) return;
  current = loadNavConfig();
  emit();
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  if (listeners.size === 1 && typeof window !== "undefined") window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && typeof window !== "undefined") window.removeEventListener("storage", onStorage);
  };
};

/** The person's navigation choices (per device) and a setter that persists them. */
export const useNavConfig = () => {
  const config = useSyncExternalStore(subscribe, read, () => DEFAULT_NAV_CONFIG);
  const update = useCallback((change: (previous: TNavConfig) => TNavConfig) => {
    current = change(read());
    saveNavConfig(current);
    emit();
  }, []);
  return { config, update };
};
