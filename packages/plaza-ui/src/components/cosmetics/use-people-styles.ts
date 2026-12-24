import { DEFAULT_STYLES, type WornStyles } from "@plaza/contracts";
import { useQueries } from "@tanstack/react-query";
import { useMemo } from "react";
import { fetchStyles, stylesKey } from "../../lib/collection-api";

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
 * request fails, are simply absent: use `stylesOf` for them. Never throws.
 */
export function usePeopleStyles(subs: readonly string[]): Record<string, WornStyles> {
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

/** The usual look, for people nobody has asked about yet. */
const PLAIN: WornStyles = { ...DEFAULT_STYLES, chat_bubble: "classic", chat_color: null };

/** `styles[sub]` or the defaults. */
export const stylesOf = (styles: Record<string, WornStyles>, sub: string | null | undefined): WornStyles =>
  (sub ? styles[sub] : undefined) ?? PLAIN;

/** The viewer's own styles. */
export function useOwnStyles(sub: string | null | undefined): WornStyles {
  return stylesOf(usePeopleStyles(sub ? [sub] : []), sub);
}
