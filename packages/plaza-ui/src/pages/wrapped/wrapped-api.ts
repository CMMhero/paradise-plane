import { WrappedMe, WrappedStats, WrappedStatus } from "@plaza/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "../../lib/api-client";

/** The Wrapped API (`apps/server/src/modules/wrapped`). */

export const WRAPPED_STATUS_KEY = ["wrapped", "status"] as const;
/** Watching or saving a Wrapped puts its role on the profile (`features/profiles/profiles-api.ts`). */
const PROFILE_VIEWS_KEY = ["profiles", "view"] as const;
const meKey = (year: number | undefined, as: string | undefined) => ["wrapped", "me", year ?? "current", as ?? "self"];

async function getJson<T>(path: string, parse: (body: unknown) => T): Promise<T> {
  const response = await apiFetch(path, { headers: { Accept: "application/json" } });
  if (!response.ok) throw new Error(`GET ${path} returned ${response.status}`);
  return parse(await response.json());
}

async function postJson(path: string, body: unknown): Promise<Response> {
  return apiFetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(body),
  });
}

export const fetchWrappedStatus = () => getJson("/wrapped/status", (b) => WrappedStatus.parse(b));

export function fetchWrapped(year?: number, as?: string): Promise<WrappedMe> {
  const query = new URLSearchParams();
  if (year !== undefined) query.set("year", String(year));
  if (as) query.set("as", as);
  const qs = query.toString();
  return getJson(`/wrapped/me${qs ? `?${qs}` : ""}`, (b) => WrappedMe.parse(b));
}

/**
 * Whether Wrapped is open, which years the viewer saved and whether they watched this one. Cheap;
 * the home overlay, the banner and the entry card share it. Fails quietly (no retries): Wrapped is
 * a bonus, never a reason for Home to show an error.
 */
export function useWrappedStatus(options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: WRAPPED_STATUS_KEY,
    queryFn: fetchWrappedStatus,
    retry: false,
    staleTime: 5 * 60_000,
    enabled: options.enabled ?? true,
  });
}

export function useWrapped(year?: number, as?: string) {
  return useQuery({
    queryKey: meKey(year, as),
    queryFn: () => fetchWrapped(year, as),
    retry: 1,
    staleTime: 5 * 60_000,
  });
}

export function useSaveWrapped() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (year: number) => {
      const response = await postJson("/wrapped/me/save", { year });
      if (!response.ok)
        throw new Error(
          response.status === 409
            ? "closed"
            : response.status === 503
              ? "space_unavailable"
              : `save returned ${response.status}`,
        );
      const body = (await response.json()) as { saved_at: string; stats: unknown };
      return { saved_at: body.saved_at, stats: WrappedStats.parse(body.stats) };
    },
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["wrapped"] });
      void client.invalidateQueries({ queryKey: PROFILE_VIEWS_KEY });
    },
  });
}

/** Tells the server the viewer reached the last slide. Fire and forget. */
export function useMarkWatched() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (year: number) => {
      const response = await postJson("/wrapped/me/watched", { year });
      if (!response.ok && response.status !== 409) throw new Error(`watched returned ${response.status}`);
    },
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: WRAPPED_STATUS_KEY });
      void client.invalidateQueries({ queryKey: PROFILE_VIEWS_KEY });
    },
  });
}
