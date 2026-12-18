import type { FocusMe } from "@plaza/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { ApiError } from "../common/http";
import {
  answerBlock,
  fetchFocus,
  saveFocusSettings,
  sendHeartbeat,
  startFocus,
  timerAction,
  type TimerAction,
} from "./focus-api";

export const FOCUS_KEY = ["focus"] as const;

/** The server's timer. Refetched when the tab regains focus and every minute, so another device's change shows up. */
export function useFocus() {
  return useQuery({
    queryKey: FOCUS_KEY,
    queryFn: fetchFocus,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
  });
}

/** Every timer request answers with the whole `FocusMe`, which replaces the cache. A refusal refetches, since the timer changed elsewhere. */
function useFocusMutation<V>(run: (variables: V) => Promise<FocusMe>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: run,
    onSuccess: (data) => client.setQueryData(FOCUS_KEY, data),
    onError: (error) => {
      if (error instanceof ApiError) void client.invalidateQueries({ queryKey: FOCUS_KEY });
    },
  });
}

export const useStartFocus = () => useFocusMutation((issueId: string | null) => startFocus(issueId));
export const useTimerAction = () => useFocusMutation((action: TimerAction) => timerAction(action));
export const useAnswerBlock = () =>
  useFocusMutation(({ id, answer }: { id: number; answer: "confirm" | "discard" }) => answerBlock(id, answer));
export const useSaveFocusSettings = () => useFocusMutation(saveFocusSettings);

/**
 * Seconds left on the timer, ticking once a second while it runs. The count is anchored to the
 * server's clock (`server_time` of the response), so a device with a wrong clock still agrees
 * with the others. When it reaches zero the server is asked once, which settles the block.
 */
export function useCountdown(): { seconds: number | null; me: FocusMe | undefined } {
  const query = useFocus();
  const me = query.data;
  const [, setTick] = useState(0);
  const timer = me?.timer ?? null;
  const running = timer?.status === "running";
  const refetch = query.refetch;
  const settledFor = useRef<string | null>(null);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => setTick((tick) => tick + 1), 1000);
    return () => window.clearInterval(id);
  }, [running]);

  if (!me || !timer) return { seconds: null, me };
  if (!running || !timer.ends_at) return { seconds: timer.remaining_s, me };
  const skew = Date.parse(me.server_time) - query.dataUpdatedAt;
  const seconds = Math.max(0, Math.ceil((Date.parse(timer.ends_at) - (Date.now() + skew)) / 1000));
  if (seconds === 0 && settledFor.current !== timer.ends_at) {
    settledFor.current = timer.ends_at;
    window.setTimeout(() => void refetch(), 250);
  }
  return { seconds, me };
}

const BEAT_EVERY_MS = 60_000;
let lastBeat = 0;

/**
 * Tell the server someone is watching the running timer, now and every minute while this tab is
 * visible. A focus block that ran with no heartbeat for more than a few minutes is not logged to
 * Space until the person confirms it. Safe to use from several components at once: beats closer
 * than 20 seconds apart are skipped.
 */
export function useHeartbeat(watching: boolean) {
  useEffect(() => {
    if (!watching) return;
    let interval: number | undefined;
    const beat = () => {
      if (document.visibilityState !== "visible" || Date.now() - lastBeat < 20_000) return;
      lastBeat = Date.now();
      void sendHeartbeat().catch(() => {
        lastBeat = 0;
      });
    };
    const begin = () => {
      window.clearInterval(interval);
      beat();
      interval = window.setInterval(beat, BEAT_EVERY_MS);
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") begin();
      else window.clearInterval(interval);
    };
    begin();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [watching]);
}
