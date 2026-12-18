import { RadioEvent, radioChannel, type BanInput, type RadioResolution, type StationPatch } from "@plaza/contracts";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { useChannel } from "../../lib/realtime-context";
import {
  addBan,
  clearQueue,
  fetchAudit,
  fetchBans,
  fetchResolution,
  fetchSnapshot,
  fetchStations,
  patchStation,
  queueTracks,
  removeBan,
  removeTrack,
  skipTrack,
  startResolve,
} from "./radio-api";
import { apiErrorCopy } from "./radio-format";
import { radioPlayer } from "./radio-player";

export const radioKey = (station: string) => ["radio", "station", station] as const;
const STATIONS_KEY = ["radio", "stations"] as const;
const BANS_KEY = ["radio", "bans"] as const;
const auditKey = (station: string) => ["radio", "audit", station] as const;

export function useStations() {
  return useQuery({ queryKey: STATIONS_KEY, queryFn: fetchStations, staleTime: 60_000 });
}

/**
 * A station's snapshot: loaded once, then replaced by every snapshot the channel sends. The
 * query's `dataUpdatedAt` is when it arrived, which is what the clock offset is measured from.
 * Also tells the player when the station goes off, so it stops at once.
 */
export function useRadioSnapshot(station: string) {
  const client = useQueryClient();
  const query = useQuery({
    queryKey: radioKey(station),
    queryFn: () => fetchSnapshot(station),
    staleTime: 60_000,
    refetchOnWindowFocus: true,
  });
  useChannel(radioChannel(station), (message) => {
    if (message.type !== "event") return;
    const event = RadioEvent.safeParse(message.data);
    if (event.success) client.setQueryData(radioKey(station), event.data.snapshot);
  });
  const off = query.data?.off ?? null;
  useEffect(() => {
    radioPlayer.noteOff(station, off);
  }, [station, off]);
  return query;
}

/** Invalidate rather than wait for the channel, so the person's own action shows at once. */
function useRefreshStation(station: string) {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: radioKey(station) });
}

export function useQueueTracks(station: string) {
  const refresh = useRefreshStation(station);
  return useMutation({
    mutationFn: (input: { resolutionId: string; videoIds: string[] }) =>
      queueTracks(station, input.resolutionId, input.videoIds),
    onSettled: refresh,
  });
}

export function useRemoveTrack(station: string) {
  const refresh = useRefreshStation(station);
  return useMutation({ mutationFn: (trackId: number) => removeTrack(trackId), onSettled: refresh });
}

export function useSkip(station: string) {
  const refresh = useRefreshStation(station);
  return useMutation({ mutationFn: (trackId: number) => skipTrack(station, trackId), onSettled: refresh });
}

export const RESOLVE_POLL_MS = 1_000;
export const RESOLVE_GIVE_UP_MS = 120_000;

export type ResolveFlow =
  | { phase: "idle" }
  | { phase: "working" }
  | { phase: "ready"; resolution: RadioResolution }
  | { phase: "failed"; message: string };

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Submit what the person typed, then poll the resolution about every second until it finishes or two minutes pass. */
export function useResolve(station: string) {
  const [flow, setFlow] = useState<ResolveFlow>({ phase: "idle" });
  const run = useRef(0);
  useEffect(
    () => () => {
      run.current++;
    },
    [],
  );

  const start = async (input: string) => {
    const mine = ++run.current;
    const current = () => mine === run.current;
    setFlow({ phase: "working" });
    try {
      const { id } = await startResolve(station, input);
      const deadline = Date.now() + RESOLVE_GIVE_UP_MS;
      for (;;) {
        const resolution = await fetchResolution(id);
        if (!current()) return;
        if (resolution.status === "done") return setFlow({ phase: "ready", resolution });
        if (resolution.status === "failed")
          return setFlow({ phase: "failed", message: "Could not find that. Try another search or link." });
        if (Date.now() > deadline) return setFlow({ phase: "failed", message: "That took too long. Try again." });
        await sleep(RESOLVE_POLL_MS);
        if (!current()) return;
      }
    } catch (error) {
      if (current()) setFlow({ phase: "failed", message: apiErrorCopy(error) });
    }
  };
  const reset = () => {
    run.current++;
    setFlow({ phase: "idle" });
  };
  return { flow, start, reset };
}

export function usePatchStation(station: string) {
  const client = useQueryClient();
  const refresh = useRefreshStation(station);
  return useMutation({
    mutationFn: (patch: StationPatch) => patchStation(station, patch),
    onSuccess: () => client.invalidateQueries({ queryKey: STATIONS_KEY }),
    onSettled: refresh,
  });
}

export function useClearQueue(station: string) {
  const refresh = useRefreshStation(station);
  return useMutation({ mutationFn: () => clearQueue(station), onSettled: refresh });
}

export function useBans(enabled: boolean) {
  return useQuery({ queryKey: BANS_KEY, queryFn: fetchBans, enabled });
}

export function useAddBan() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: Pick<BanInput, "kind" | "pattern" | "reason">) => addBan(input),
    onSuccess: () => client.invalidateQueries({ queryKey: BANS_KEY }),
  });
}

export function useRemoveBan() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => removeBan(id),
    onSuccess: () => client.invalidateQueries({ queryKey: BANS_KEY }),
  });
}

export const AUDIT_PAGE = 50;

/** Newest first; "Load older" asks for entries before the last id seen. */
export function useAudit(station: string, enabled: boolean) {
  return useInfiniteQuery({
    queryKey: auditKey(station),
    queryFn: ({ pageParam }) => fetchAudit(station, pageParam),
    initialPageParam: undefined as number | undefined,
    getNextPageParam: (last) => (last.length < AUDIT_PAGE ? undefined : last.at(-1)?.id),
    enabled,
  });
}
