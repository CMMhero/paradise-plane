import { PutShowcase, ShowcaseCandidates, ShowcaseMe, ShowcaseOf, type ShowcaseRef } from "@plaza/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiJson } from "../common/http";

/** The player showcase: up to `SHOWCASE_MAX` (six) things pinned beside the figure (contracts: lobby-gameplay.ts). */

export const fetchShowcase = () => apiJson(ShowcaseMe, "/lobby/showcase");
export const fetchShowcaseCandidates = () => apiJson(ShowcaseCandidates, "/lobby/showcase/candidates");
export const putShowcase = (items: readonly ShowcaseRef[]) =>
  apiJson(ShowcaseMe, "/lobby/showcase", { method: "PUT", body: PutShowcase.parse({ items }) });
export const fetchShowcaseOf = (sub: string) => apiJson(ShowcaseOf, `/lobby/showcase/${encodeURIComponent(sub)}`);

export const SHOWCASE_KEY = ["lobby", "showcase"] as const;
export const SHOWCASE_CANDIDATES_KEY = ["lobby", "showcase", "candidates"] as const;
export const showcaseOfKey = (sub: string) => ["lobby", "showcase", "of", sub] as const;

export function useShowcase() {
  return useQuery({ queryKey: SHOWCASE_KEY, queryFn: fetchShowcase, staleTime: 30_000 });
}

/** Everything the viewer could pin; only fetched while the chooser is open. */
export function useShowcaseCandidates(enabled: boolean) {
  return useQuery({
    queryKey: SHOWCASE_CANDIDATES_KEY,
    queryFn: fetchShowcaseCandidates,
    enabled,
    staleTime: 60_000,
  });
}

export function useSaveShowcase() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (items: readonly ShowcaseRef[]) => putShowcase(items),
    onSuccess: (me) => client.setQueryData(SHOWCASE_KEY, me),
  });
}

/** Someone else's pins, for the inspect popover. Always fresh on open (they change them any time). */
export function useShowcaseOf(sub: string | null) {
  return useQuery({
    queryKey: showcaseOfKey(sub ?? ""),
    queryFn: () => fetchShowcaseOf(sub!),
    enabled: sub !== null,
    staleTime: 0,
    retry: false,
  });
}
