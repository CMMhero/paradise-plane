import { DEFAULT_STYLES, type EquippedStyles } from "@plaza/contracts";
import { useQueries } from "@tanstack/react-query";
import { useMemo } from "react";
import { fetchStyles, stylesKey } from "../../lib/collection-api";
import { useCollectionSim } from "../../lib/collection-sim";

const CHUNK = 100;
const STALE_MS = 60_000;

const chunked = (subs: readonly string[]) => {
  const unique = [...new Set(subs.filter(Boolean))].sort();
  const chunks: string[][] = [];
  for (let i = 0; i < unique.length; i += CHUNK) chunks.push(unique.slice(i, i + CHUNK));
  return chunks;
};

/**
 * What each of `subs` wears, in one request per 100 people. People not loaded yet, or when the
 * request fails, are simply absent: use `stylesOf` (or `DEFAULT_STYLES`) for them. Never throws.
 */
export function usePeopleStyles(subs: readonly string[]): Record<string, EquippedStyles> {
  const key = [...new Set(subs.filter(Boolean))].sort().join(",");
  const chunks = useMemo(() => chunked(key ? key.split(",") : []), [key]);
  const results = useQueries({
    queries: chunks.map((chunk) => ({
      queryKey: stylesKey(chunk),
      queryFn: () => fetchStyles(chunk),
      staleTime: STALE_MS,
      retry: false,
    })),
  });
  const loaded = results.map((result) => result.dataUpdatedAt).join(",");
  // Re-merge only when a chunk (re)loaded, so callers get a stable object between renders.
  // oxlint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => Object.assign({}, ...results.map((result) => result.data ?? {})), [loaded]);
}

/** `styles[sub]` or the defaults. */
export const stylesOf = (styles: Record<string, EquippedStyles>, sub: string | null | undefined): EquippedStyles =>
  (sub ? styles[sub] : undefined) ?? DEFAULT_STYLES;

/** The viewer's own styles: the server's, with the admin simulation's picks over them while it is on. */
export function useOwnStyles(sub: string | null | undefined): EquippedStyles {
  const styles = usePeopleStyles(sub ? [sub] : []);
  const sim = useCollectionSim();
  return sim.wearing(stylesOf(styles, sub));
}
