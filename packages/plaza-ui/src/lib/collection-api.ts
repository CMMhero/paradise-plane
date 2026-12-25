import {
  CollectionMe,
  CosmeticPreset,
  EquippedStyles,
  PeopleStyles,
  PresetList,
  type PatchPreset,
  type PostPreset,
  type PresetLook,
  type PutEquip,
} from "@plaza/contracts";
import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "./api-client";

/*
 * The Collection API (`apps/server/src/modules/collection`). Schemas come from `@plaza/contracts`.
 */

export const COLLECTION_ME_KEY = ["collection", "me"] as const;
export const PRESETS_KEY = ["collection", "presets"] as const;
export const stylesKey = (subs: readonly string[]) => ["collection", "styles", [...subs].sort().join(",")] as const;

const json = { Accept: "application/json", "Content-Type": "application/json" };

/** An API error with the server's `error` code (`locked`, `full`, `name_taken`, ...). */
export class CollectionApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly body: unknown;
  constructor(status: number, code: string, body: unknown) {
    super(code);
    this.status = status;
    this.code = code;
    this.body = body;
  }
}

async function call<T>(path: string, init: RequestInit, parse?: (body: unknown) => T): Promise<T> {
  const response = await apiFetch(path, { ...init, headers: json });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    const code = (body as { error?: string } | null)?.error ?? `http_${response.status}`;
    throw new CollectionApiError(response.status, code, body);
  }
  if (response.status === 204 || !parse) return undefined as T;
  return parse(await response.json());
}

export const fetchCollectionMe = () => call("/collection/me", { method: "GET" }, (b) => CollectionMe.parse(b));

/**
 * A large answer (about 1,700 items), so it is kept this long. What changes it asks again by itself: a pack, the
 * shop, a new style, and new XP through the lobby's `use-live-progress`.
 */
export const COLLECTION_FRESH_MS = 5 * 60_000;

export function useCollectionMe() {
  return useQuery({
    queryKey: COLLECTION_ME_KEY,
    queryFn: fetchCollectionMe,
    staleTime: COLLECTION_FRESH_MS,
    refetchOnWindowFocus: true,
  });
}

/** Fired on `window` once you wear something else: Space keeps its own copy of the styles and reads them again. */
export const STYLES_CHANGED_EVENT = "plaza:styles-changed";

export const putEquip = async (body: PutEquip) => {
  const worn = await call("/collection/equip", { method: "PUT", body: JSON.stringify(body) }, (b) =>
    EquippedStyles.parse(b),
  );
  if (typeof window !== "undefined") window.dispatchEvent(new Event(STYLES_CHANGED_EVENT));
  return worn;
};

/** What each person wears. Empty `subs` never fetches. */
export const fetchStyles = (subs: readonly string[]) =>
  call(
    `/collection/styles?${subs.map((sub) => `sub=${encodeURIComponent(sub)}`).join("&")}&looks=1`,
    { method: "GET" },
    (b) => PeopleStyles.parse(b).styles,
  );

export const fetchPresets = () => call("/collection/presets", { method: "GET" }, (b) => PresetList.parse(b));

export function usePresets(enabled = true) {
  return useQuery({ queryKey: PRESETS_KEY, queryFn: fetchPresets, enabled });
}

export const createPreset = (body: PostPreset) =>
  call("/collection/presets", { method: "POST", body: JSON.stringify(body) }, (b) => CosmeticPreset.parse(b));

export const updatePreset = (id: string, body: PatchPreset) =>
  call(`/collection/presets/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(body) }, (b) =>
    CosmeticPreset.parse(b),
  );

export const deletePreset = (id: string) =>
  call<void>(`/collection/presets/${encodeURIComponent(id)}`, { method: "DELETE" });

export const putAutosave = (body: PresetLook) =>
  call<void>("/collection/presets/autosave", { method: "PUT", body: JSON.stringify(body) });
