import { LobbySeason, SeasonSettings, type SeasonMode } from "@plaza/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { apiJson } from "../common/http";
import { LOBBY_ME_KEY, useLobbyMe } from "./use-lobby";

export const SEASON_KEY = ["seasons", "current"] as const;
export const SEASON_SETTINGS_KEY = ["seasons", "settings"] as const;

const Current = z.object({ season: LobbySeason.nullable() });

/** The lobby's season, from `/api/lobby/me` (no extra request). Null on an ordinary day. */
export function useLobbySeason(): LobbySeason | null {
  return useLobbyMe().data?.season ?? null;
}

/** The season for pages outside the lobby (the Display accent). */
export function useCurrentSeason() {
  return useQuery({
    queryKey: SEASON_KEY,
    queryFn: async () => (await apiJson(Current, "/seasons/current")).season,
    staleTime: 10 * 60_000,
  });
}

/** Admin only: the mode and what it gives today. */
export function useSeasonSettings(enabled: boolean) {
  return useQuery({
    queryKey: SEASON_SETTINGS_KEY,
    queryFn: () => apiJson(SeasonSettings, "/seasons/settings"),
    enabled,
  });
}

export function useSaveSeasonMode() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (mode: SeasonMode) => apiJson(SeasonSettings, "/seasons/settings", { method: "PUT", body: { mode } }),
    onSuccess: (settings) => {
      client.setQueryData(SEASON_SETTINGS_KEY, settings);
      void client.invalidateQueries({ queryKey: LOBBY_ME_KEY });
      void client.invalidateQueries({ queryKey: SEASON_KEY });
    },
  });
}
