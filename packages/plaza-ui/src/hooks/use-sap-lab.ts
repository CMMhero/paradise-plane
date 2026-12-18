import type { SapAnswer, SapDailyCard, SapTrack } from "@plaza/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  fetchSapDaily,
  fetchSapPractice,
  fetchSapProgress,
  postDailyAnswer,
  postPracticeAnswer,
  SAP_DAILY_KEY,
  SAP_PROGRESS_KEY,
  SapLabRequestError,
  sapPracticeKey,
} from "../lib/sap-lab-api";
import { ACHIEVEMENTS_KEY } from "../lib/streaks-api";

export const useSapDaily = () => useQuery({ queryKey: SAP_DAILY_KEY, queryFn: fetchSapDaily });
export const useSapProgress = () => useQuery({ queryKey: SAP_PROGRESS_KEY, queryFn: fetchSapProgress });

/** Sends one Daily answer and puts the returned card in the cache. A finished day may have earned a badge. */
export function useDailyAnswer() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ card, itemId, answer }: { card: SapDailyCard; itemId: string; answer: SapAnswer }) =>
      postDailyAnswer(card.date, itemId, answer),
    onSuccess: (card) => {
      client.setQueryData(SAP_DAILY_KEY, card);
      void client.invalidateQueries({ queryKey: SAP_PROGRESS_KEY });
      if (card.status === "done") void client.invalidateQueries({ queryKey: ACHIEVEMENTS_KEY });
    },
    onError: (error) => {
      if (error instanceof SapLabRequestError && (error.code === "day_changed" || error.code === "already_answered")) {
        void client.invalidateQueries({ queryKey: SAP_DAILY_KEY });
      }
    },
  });
}

/** The next item for a track. `extra` also serves items that are not due, as optional practice. */
export function useSapPractice(track: SapTrack, extra: boolean) {
  return useQuery({
    queryKey: sapPracticeKey(track, extra),
    queryFn: () => fetchSapPractice(track, extra),
    // A served item stays put until it is answered and the page asks for the next one.
    staleTime: Infinity,
    gcTime: 0,
  });
}

export function usePracticeAnswer(track: SapTrack) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ itemId, answer }: { itemId: string; answer: SapAnswer }) => postPracticeAnswer(itemId, answer),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: SAP_PROGRESS_KEY });
      void client.invalidateQueries({ queryKey: SAP_DAILY_KEY });
      void client.invalidateQueries({ queryKey: ACHIEVEMENTS_KEY });
      client.removeQueries({ queryKey: ["sap-lab", "practice", track], exact: false, type: "inactive" });
    },
  });
}
