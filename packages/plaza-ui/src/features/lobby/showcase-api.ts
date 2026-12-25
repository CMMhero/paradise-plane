import { PersonShowcase, ShowcaseMe } from "@plaza/contracts";
import { useQuery } from "@tanstack/react-query";
import { apiJson } from "../common/http";

/**
 * The player showcase: a person's rarest things (up to `SHOWCASE_MAX`, six), picked by the server and
 * shown beside their figure (contracts: lobby-gameplay.ts). Nobody picks them, so this only reads.
 */

export const fetchShowcase = () => apiJson(ShowcaseMe, "/lobby/showcase");
export const fetchShowcaseOf = (sub: string) => apiJson(PersonShowcase, `/lobby/showcase/${encodeURIComponent(sub)}`);

export const SHOWCASE_KEY = ["lobby", "showcase"] as const;
export const showcaseOfKey = (sub: string) => ["lobby", "showcase", "of", sub] as const;

/** The viewer's own showcase. Gaining something (a pack, the shop) invalidates it through `use-live-progress`. */
export function useShowcase() {
  return useQuery({ queryKey: SHOWCASE_KEY, queryFn: fetchShowcase, staleTime: 30_000 });
}

/** Someone's showcase, for the inspect popover. Always fresh on open (their rarest things change as they collect). */
export function useShowcaseOf(sub: string | null) {
  return useQuery({
    queryKey: showcaseOfKey(sub ?? ""),
    queryFn: () => fetchShowcaseOf(sub!),
    enabled: sub !== null,
    staleTime: 0,
    retry: false,
  });
}

/** The one line that tells a person where their showcase comes from. */
export const SHOWCASE_NOTE = "Your rarest finds, picked automatically.";
