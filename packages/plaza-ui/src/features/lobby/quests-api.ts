import { LobbyQuests, type GuideAnswer } from "@plaza/contracts";
import { useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { z } from "zod";
import { COLLECTION_ME_KEY } from "../../lib/collection-api";
import { apiJson } from "../common/http";
import { LOBBY_ME_KEY } from "./use-lobby";

export const QUESTS_KEY = ["quests"] as const;
const fetchQuests = () => apiJson(LobbyQuests, "/quests");

/** Your tour, quests and secrets. They move while you walk about, so the lobby asks again now and then. */
export const useQuests = (every: number | false = false) =>
  useQuery({ queryKey: QUESTS_KEY, queryFn: fetchQuests, staleTime: 5_000, refetchInterval: every });

const patch = (client: QueryClient, change: (now: LobbyQuests) => LobbyQuests) =>
  client.setQueryData<LobbyQuests>(QUESTS_KEY, (now) => now && change(now));

/** Yes or no to the tour. Gone at once here; the server remembers it for every browser. */
export function useAnswerOffer() {
  const client = useQueryClient();
  return useCallback(
    (answer: GuideAnswer["answer"]) => {
      patch(client, (now) => ({ ...now, offer: false }));
      // Not kept: he asks once more on the next visit.
      void apiJson(z.undefined(), "/quests/offer", { method: "POST", body: { answer } }).catch(() => {});
    },
    [client],
  );
}

/** The pet's welcome is on: never again. What it opened is fetched anew. */
export function useWelcomed() {
  const client = useQueryClient();
  return useCallback(
    (pet: string) => {
      patch(client, (now) => ({ ...now, welcome: now.welcome.filter((one) => one !== pet) }));
      void client.invalidateQueries({ queryKey: LOBBY_ME_KEY });
      void client.invalidateQueries({ queryKey: COLLECTION_ME_KEY });
      void apiJson(z.undefined(), "/quests/welcomed", { method: "POST", body: { pet } }).catch(() => {});
    },
    [client],
  );
}

const OPEN = "plaza:lobby-open-quests";
/** From a panel of the lobby (the look editor's locked pets) to the quests. */
export const openQuests = () => window.dispatchEvent(new Event(OPEN));
export function onOpenQuests(open: () => void): () => void {
  window.addEventListener(OPEN, open);
  return () => window.removeEventListener(OPEN, open);
}
