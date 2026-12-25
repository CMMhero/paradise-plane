import type { SapAnswer, SapArea, SapDailyCard, SapPracticeNext, SapRunRequest, SapTrack } from "@plaza/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  fetchSapDaily,
  fetchSapPractice,
  fetchSapProgress,
  postDailyAnswer,
  postPracticeAnswer,
  postRunStep,
  putSapArea,
  SAP_DAILY_KEY,
  SAP_PROGRESS_KEY,
  SapLabRequestError,
  sapPracticeKey,
} from "../lib/sap-lab-api";
import { ACHIEVEMENTS_KEY } from "../lib/streaks-api";

export const useSapDaily = (enabled = true) => useQuery({ queryKey: SAP_DAILY_KEY, queryFn: fetchSapDaily, enabled });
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

/** One decision of a process run. The returned run goes into the card or the practice item it belongs to. */
export function useRunStep(track?: SapTrack) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (step: SapRunRequest) => postRunStep(step),
    onSuccess: (run, { mode }) => {
      if (mode === "daily") {
        client.setQueryData<SapDailyCard>(
          SAP_DAILY_KEY,
          (card) =>
            card && {
              ...card,
              items: card.items.map((entry) => (entry.view.id === run.item_id ? { ...entry, run } : entry)),
            },
        );
      } else {
        client.setQueriesData<SapPracticeNext>({ queryKey: ["sap-lab", "practice", track] }, (next) =>
          next?.item?.id === run.item_id ? { ...next, run } : next,
        );
      }
    },
    onError: (error, { mode }) => {
      if (mode === "daily" && error instanceof SapLabRequestError)
        void client.invalidateQueries({ queryKey: SAP_DAILY_KEY });
    },
  });
}

export function useSapArea() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (area: SapArea) => putSapArea(area),
    onSuccess: (card) => client.setQueryData(SAP_DAILY_KEY, card),
  });
}
