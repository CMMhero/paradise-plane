import {
  RADIO_ROOMS_CHANNEL,
  RadioEvent,
  radioChannel,
  type BanInput,
  type LiveStationInput,
  type LiveStationPatch,
  type LyricsStatus,
  type PresetPatch,
  type RadioResolution,
  type RadioSettingsPatch,
  type RoomCreate,
  type StationPatch,
} from "@plaza/contracts";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { useChannel } from "../../lib/realtime-context";
import {
  addBan,
  clearQueue,
  closeRoom,
  createLiveStation,
  createPreset,
  createRoom,
  deleteLiveStation,
  deletePreset,
  fetchAudit,
  fetchBans,
  fetchLiveStations,
  fetchLyrics,
  fetchPresets,
  fetchResolution,
  fetchRooms,
  fetchSettings,
  fetchSnapshot,
  fetchStations,
  patchLiveStation,
  patchPreset,
  patchSettings,
  patchStation,
  pauseStation,
  queuePreset,
  queueTracks,
  removeBan,
  removeTrack,
  resumeStation,
  setAutoplay,
  setUpvote,
  skipTrack,
  startResolve,
  type QueueInput,
} from "./radio-api";
import { apiErrorCopy } from "./radio-format";
import { radioPlayer } from "./radio-player";

export const radioKey = (station: string) => ["radio", "station", station] as const;
const STATIONS_KEY = ["radio", "stations"] as const;
export const ROOMS_KEY = ["radio", "rooms"] as const;
const SETTINGS_KEY = ["radio", "settings"] as const;
const BANS_KEY = ["radio", "bans"] as const;
const auditKey = (station: string) => ["radio", "audit", station] as const;
const LIVE_STATIONS_KEY = ["radio", "live-stations"] as const;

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
    if (!event.success) return;
    if (event.data.kind === "snapshot") client.setQueryData(radioKey(station), event.data.snapshot);
    if (event.data.kind === "closed") {
      radioPlayer.noteClosed(station);
      void client.invalidateQueries({ queryKey: radioKey(station) });
      void client.invalidateQueries({ queryKey: ROOMS_KEY });
    }
  });
  const off = query.data?.off ?? null;
  useEffect(() => {
    radioPlayer.noteOff(station, off);
  }, [station, off]);
  // A live feed (a live item, the autoplay station, a 24/7 station) has no place to resume in
  // after a pause, so the player rejoins its live edge.
  const loaded = query.data !== undefined;
  const live =
    loaded &&
    (query.data.station.kind === "live" ||
      query.data.now_playing?.live === true ||
      query.data.autoplay?.on_air === true);
  useEffect(() => {
    if (loaded) radioPlayer.noteLive(station, live);
  }, [station, live, loaded]);
  return query;
}

/**
 * The room list. Loaded once, then refetched whenever the `radio:rooms` channel says something
 * changed, so listener counts and now playing stay live while the list is on screen.
 */
export function useRooms() {
  const client = useQueryClient();
  const query = useQuery({ queryKey: ROOMS_KEY, queryFn: fetchRooms, staleTime: 15_000 });
  useChannel(RADIO_ROOMS_CHANNEL, (message) => {
    if (message.type === "event") void client.invalidateQueries({ queryKey: ROOMS_KEY });
  });
  return query;
}

export function useCreateRoom() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: Partial<RoomCreate> & { name: string }) => createRoom(input),
    onSettled: () => client.invalidateQueries({ queryKey: ROOMS_KEY }),
  });
}

export function useCloseRoom() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (station: string) => closeRoom(station),
    onSuccess: (_data, station) => radioPlayer.noteClosed(station),
    onSettled: () => client.invalidateQueries({ queryKey: ROOMS_KEY }),
  });
}

/**
 * Lyrics of the track on air, fetched once its status says they are there (the snapshot's
 * `lyrics` moves from `pending` once the lookup finishes). Lyrics of a track never change.
 */
export function useLyrics(trackId: number | null, status: LyricsStatus | null) {
  return useQuery({
    queryKey: ["radio", "lyrics", trackId] as const,
    queryFn: () => fetchLyrics(trackId!),
    enabled: trackId !== null && (status === "synced" || status === "plain"),
    staleTime: Number.POSITIVE_INFINITY,
  });
}

export function useRadioSettings(enabled: boolean) {
  return useQuery({ queryKey: SETTINGS_KEY, queryFn: fetchSettings, enabled });
}

export function usePatchSettings() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (patch: RadioSettingsPatch) => patchSettings(patch),
    onSuccess: (settings) => client.setQueryData(SETTINGS_KEY, settings),
  });
}

/** Invalidate rather than wait for the channel, so the person's own action shows at once. */
function useRefreshStation(station: string) {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: radioKey(station) });
}

export function useQueueTracks(station: string) {
  const refresh = useRefreshStation(station);
  return useMutation({
    mutationFn: (input: QueueInput) => queueTracks(station, input),
    onSettled: refresh,
  });
}

const PRESETS_KEY = ["radio", "presets"] as const;

/** The admins' stations. Admins also get the disabled ones, so `enabled` can be switched back on. */
export function usePresets(enabled = true) {
  return useQuery({ queryKey: PRESETS_KEY, queryFn: fetchPresets, staleTime: 60_000, enabled });
}

/** The emoji of a preset, for a live item that has no cover. Null until the list loads or when it has none. */
export function usePresetEmoji(): (presetId: number | null) => string | null {
  const presets = usePresets();
  return (presetId) =>
    presetId === null ? null : (presets.data?.find((preset) => preset.id === presetId)?.emoji ?? null);
}

export function useQueuePreset(station: string) {
  const refresh = useRefreshStation(station);
  return useMutation({
    mutationFn: (input: { presetId: number; playNow: boolean; untilSkipped: boolean }) =>
      queuePreset(station, input.presetId, input),
    onSettled: refresh,
  });
}

export function useSetAutoplay(station: string) {
  const client = useQueryClient();
  const refresh = useRefreshStation(station);
  return useMutation({
    mutationFn: (presetId: number | null) => setAutoplay(station, presetId),
    onSuccess: () => client.invalidateQueries({ queryKey: STATIONS_KEY }),
    onSettled: refresh,
  });
}

export function useCreatePreset() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: Parameters<typeof createPreset>[0]) => createPreset(input),
    onSuccess: () => client.invalidateQueries({ queryKey: PRESETS_KEY }),
  });
}

export function usePatchPreset() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: { id: number; patch: PresetPatch }) => patchPreset(input.id, input.patch),
    onSuccess: () => client.invalidateQueries({ queryKey: PRESETS_KEY }),
  });
}

export function useDeletePreset() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => deletePreset(id),
    onSuccess: () => client.invalidateQueries({ queryKey: PRESETS_KEY }),
  });
}

export function useRemoveTrack(station: string) {
  const refresh = useRefreshStation(station);
  return useMutation({ mutationFn: (trackId: number) => removeTrack(trackId), onSettled: refresh });
}

export function useUpvote(station: string) {
  const refresh = useRefreshStation(station);
  return useMutation({
    mutationFn: (input: { trackId: number; on: boolean }) => setUpvote(input.trackId, input.on),
    onSettled: refresh,
  });
}

export function useSkip(station: string) {
  const refresh = useRefreshStation(station);
  return useMutation({ mutationFn: (trackId: number) => skipTrack(station, trackId), onSettled: refresh });
}

/** Pause or resume the track for everyone: the room's owner or an admin. The snapshot channel brings the new state. */
export function useStationPause(station: string) {
  const refresh = useRefreshStation(station);
  return useMutation({
    mutationFn: (paused: boolean) => (paused ? pauseStation(station) : resumeStation(station)),
    onSettled: refresh,
  });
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

/** The 24/7 stations' catalog, for the admins' editor. */
export function useLiveStations(enabled = true) {
  return useQuery({ queryKey: LIVE_STATIONS_KEY, queryFn: fetchLiveStations, enabled, staleTime: 30_000 });
}

function useLiveStationMutation<T>(run: (input: T) => Promise<unknown>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: run,
    onSettled: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: LIVE_STATIONS_KEY }),
        client.invalidateQueries({ queryKey: ROOMS_KEY }),
      ]),
  });
}

export const useCreateLiveStation = () =>
  useLiveStationMutation((input: Partial<LiveStationInput> & Pick<LiveStationInput, "slug" | "name" | "stream_url">) =>
    createLiveStation(input),
  );
export const usePatchLiveStation = () =>
  useLiveStationMutation(({ id, patch }: { id: number; patch: LiveStationPatch }) => patchLiveStation(id, patch));
export const useDeleteLiveStation = () => useLiveStationMutation((id: number) => deleteLiveStation(id));
