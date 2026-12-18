import type { LobbyAvatar, ModerationInput } from "@plaza/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createModeration, fetchLobbyMe, fetchModeration, liftModeration, saveAvatar } from "./lobby-api";

export const LOBBY_ME_KEY = ["lobby", "me"] as const;
export const MODERATION_KEY = ["lobby", "moderation"] as const;

export function useLobbyMe() {
  return useQuery({ queryKey: LOBBY_ME_KEY, queryFn: fetchLobbyMe, staleTime: 30_000 });
}

export function useSaveAvatar() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (avatar: LobbyAvatar) => saveAvatar(avatar),
    onSuccess: () => client.invalidateQueries({ queryKey: LOBBY_ME_KEY }),
  });
}

/** Mutes and kicks still running. Only admins may ask. */
export function useModeration(enabled: boolean) {
  return useQuery({ queryKey: MODERATION_KEY, queryFn: fetchModeration, enabled, refetchInterval: 30_000 });
}

export function useModerate() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: ModerationInput) => createModeration(input),
    onSuccess: () => client.invalidateQueries({ queryKey: MODERATION_KEY }),
  });
}

export function useLiftModeration() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => liftModeration(id),
    onSuccess: () => client.invalidateQueries({ queryKey: MODERATION_KEY }),
  });
}
