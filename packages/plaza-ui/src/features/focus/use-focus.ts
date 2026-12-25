import type { FocusMe } from "@plaza/contracts";
import { QueryClient, useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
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

/**
 * The one cache for the timer in this tab. The host mounts Plaza in several roots (the page, the
 * navbar's `FocusNavButton`, the screensaver), each with its own `QueryClient`; the timer lives
 * here instead, so a pause in the navbar shows on the Focus page at once and there is one fetch,
 * one refetch interval and one settle request however many of them are open.
 */
export const focusQueries = new QueryClient();

/** Keeps the shared cache refetching on window focus and reconnect while anything shows the timer. */
function useFocusQueries(): QueryClient {
  useEffect(() => {
    focusQueries.mount();
    return () => focusQueries.unmount();
  }, []);
  return focusQueries;
}

/** The server's timer. Refetched when the tab regains focus and every minute, so another device's change shows up. */
export function useFocus() {
  const client = useFocusQueries();
  return useQuery(
    {
      queryKey: FOCUS_KEY,
      queryFn: fetchFocus,
      refetchInterval: 60_000,
      refetchOnWindowFocus: true,
    },
    client,
  );
}

/** Every timer request answers with the whole `FocusMe`, which replaces the cache. A refusal refetches, since the timer changed elsewhere. */
function useFocusMutation<V>(run: (variables: V) => Promise<FocusMe>) {
  const client = useFocusQueries();
  return useMutation(
    {
      mutationFn: run,
      onSuccess: (data) => client.setQueryData(FOCUS_KEY, data),
      onError: (error) => {
        if (error instanceof ApiError) void client.invalidateQueries({ queryKey: FOCUS_KEY });
      },
    },
    client,
  );
}

export const useStartFocus = () => useFocusMutation((issueId: string | null) => startFocus(issueId));

/**
 * What Pause and Resume will make of the timer, shown while the server is asked, so the button answers at once. The
 * server's own answer replaces it. Everything else ends or logs a block and waits. `now` is on the server's clock.
 */
export function afterAction(me: FocusMe, action: TimerAction, now: number): FocusMe {
  const { timer } = me;
  if (action === "pause" && timer?.status === "running" && timer.ends_at) {
    const left = Math.max(0, Math.ceil((Date.parse(timer.ends_at) - now) / 1000));
    return { ...me, timer: { ...timer, status: "paused", ends_at: null, remaining_s: left } };
  }
  if (action === "resume" && timer?.status === "paused") {
    const ends = new Date(now + timer.remaining_s * 1000).toISOString();
    return { ...me, timer: { ...timer, status: "running", ends_at: ends } };
  }
  return me;
}

export function useTimerAction() {
  const client = useFocusQueries();
  return useMutation(
    {
      mutationFn: (action: TimerAction) => timerAction(action),
      onMutate: async (action) => {
        await client.cancelQueries({ queryKey: FOCUS_KEY });
        const state = client.getQueryState<FocusMe>(FOCUS_KEY);
        const before = state?.data;
        if (before) {
          const skew = Date.parse(before.server_time) - state.dataUpdatedAt;
          // The same age as before: the clock's skew is read from it.
          client.setQueryData(FOCUS_KEY, afterAction(before, action, Date.now() + skew), {
            updatedAt: state.dataUpdatedAt,
          });
        }
        return before;
      },
      onSuccess: (data) => client.setQueryData(FOCUS_KEY, data),
      onError: (error, _action, before) => {
        if (before) client.setQueryData(FOCUS_KEY, before);
        if (error instanceof ApiError) void client.invalidateQueries({ queryKey: FOCUS_KEY });
      },
    },
    client,
  );
}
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

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => setTick((tick) => tick + 1), 1000);
    return () => window.clearInterval(id);
  }, [running]);

  if (!me || !timer) return { seconds: null, me };
  if (!running || !timer.ends_at) return { seconds: timer.remaining_s, me };
  const skew = Date.parse(me.server_time) - query.dataUpdatedAt;
  const seconds = Math.max(0, Math.ceil((Date.parse(timer.ends_at) - (Date.now() + skew)) / 1000));
  if (seconds === 0 && settledFor !== timer.ends_at) {
    settledFor = timer.ends_at;
    window.setTimeout(() => void refetch(), 250);
  }
  return { seconds, me };
}

/** The `ends_at` already asked about, shared so several countdowns on one page ask the server once. */
let settledFor: string | null = null;

const BEAT_EVERY_MS = 60_000;
/** How many mounted components want the running block watched; the one loop runs while this is above 0. */
let watchers = 0;
let beatLoop: number | undefined;
let lastBeat = 0;

function beat() {
  if (document.visibilityState !== "visible" || Date.now() - lastBeat < 20_000) return;
  lastBeat = Date.now();
  void sendHeartbeat().catch(() => {
    lastBeat = 0;
  });
}

function startBeating() {
  window.clearInterval(beatLoop);
  beat();
  beatLoop = window.setInterval(beat, BEAT_EVERY_MS);
}

function onVisibility() {
  if (document.visibilityState === "visible") startBeating();
  else window.clearInterval(beatLoop);
}

/**
 * Tell the server someone is watching the running timer, now and every minute while this tab is
 * visible. A focus block that ran with no heartbeat for more than a few minutes is not logged to
 * Space until the person confirms it. Any number of components may ask at once (the Focus page,
 * the chip, the navbar button): they share one loop, so the tab sends one heartbeat a minute.
 */
export function useHeartbeat(watching: boolean) {
  useEffect(() => {
    if (!watching) return;
    watchers += 1;
    if (watchers === 1) {
      startBeating();
      document.addEventListener("visibilitychange", onVisibility);
    }
    return () => {
      watchers -= 1;
      if (watchers === 0) {
        window.clearInterval(beatLoop);
        document.removeEventListener("visibilitychange", onVisibility);
      }
    };
  }, [watching]);
}

/** The number of components that want the heartbeat; for tests. */
export const heartbeatWatchers = () => watchers;
