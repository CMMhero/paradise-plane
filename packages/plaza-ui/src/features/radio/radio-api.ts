import {
  BanInput,
  LiveHeartbeatResult,
  LiveStation,
  PauseResult,
  QueueResult,
  RadioAuditEntry,
  RadioBan,
  RadioLyrics,
  RadioPreset,
  RadioResolution,
  RadioSettings,
  RadioSnapshot,
  RadioStation,
  ResolveAccepted,
  RoomList,
  SkipResult,
  UpvoteResult,
  type LiveStationInput,
  type LiveStationPatch,
  type PresetInput,
  type PresetPatch,
  type RadioSettingsPatch,
  type RoomCreate,
  type StationPatch,
} from "@plaza/contracts";
import { z } from "zod";
import { apiJson } from "../common/http";

const station = (id: string) => `/radio/stations/${encodeURIComponent(id)}`;

export const fetchStations = () => apiJson(z.array(RadioStation), "/radio/stations");
export const fetchSnapshot = (id: string) => apiJson(RadioSnapshot, station(id));

export const fetchRooms = () => apiJson(RoomList, "/radio/rooms");
export const createRoom = (input: z.input<typeof RoomCreate>) =>
  apiJson(RadioStation, "/radio/rooms", { method: "POST", body: input });
export const closeRoom = (id: string) =>
  apiJson(z.undefined(), `/radio/rooms/${encodeURIComponent(id)}`, { method: "DELETE" });

export const setUpvote = (trackId: number, on: boolean) =>
  apiJson(UpvoteResult, `/radio/tracks/${trackId}/upvote`, { method: on ? "PUT" : "DELETE" });
export const fetchLyrics = (trackId: number) => apiJson(RadioLyrics, `/radio/tracks/${trackId}/lyrics`);

export const fetchSettings = () => apiJson(RadioSettings, "/radio/settings");
export const patchSettings = (patch: RadioSettingsPatch) =>
  apiJson(RadioSettings, "/radio/settings", { method: "PATCH", body: patch });

export const startResolve = (id: string, input: string) =>
  apiJson(ResolveAccepted, `${station(id)}/resolve`, { method: "POST", body: { input } });
export const fetchResolution = (resolutionId: string) =>
  apiJson(RadioResolution, `/radio/resolutions/${encodeURIComponent(resolutionId)}`);

export type QueueInput = { resolutionId: string; videoIds: string[]; stream?: boolean; untilSkipped?: boolean };
export const queueTracks = (id: string, input: QueueInput) =>
  apiJson(QueueResult, `${station(id)}/queue`, {
    method: "POST",
    body: {
      resolution_id: input.resolutionId,
      video_ids: input.videoIds,
      ...(input.stream ? { stream: true } : {}),
      ...(input.untilSkipped ? { until_skipped: true } : {}),
    },
  });

export const fetchPresets = () => apiJson(z.array(RadioPreset), "/radio/presets");
export const createPreset = (input: z.input<typeof PresetInput>) =>
  apiJson(RadioPreset, "/radio/presets", { method: "POST", body: input });
export const patchPreset = (id: number, patch: PresetPatch) =>
  apiJson(RadioPreset, `/radio/presets/${id}`, { method: "PATCH", body: patch });
export const deletePreset = (id: number) => apiJson(z.undefined(), `/radio/presets/${id}`, { method: "DELETE" });
export const queuePreset = (id: string, presetId: number, options: { playNow: boolean; untilSkipped: boolean }) =>
  apiJson(QueueResult, `${station(id)}/presets/${presetId}/queue`, {
    method: "POST",
    body: { play_now: options.playNow, until_skipped: options.untilSkipped },
  });
export const setAutoplay = (id: string, presetId: number | null) =>
  apiJson(RadioStation, `${station(id)}/autoplay`, { method: "PUT", body: { preset_id: presetId } });
export const removeTrack = (trackId: number) =>
  apiJson(z.undefined(), `/radio/tracks/${trackId}`, { method: "DELETE" });
export const skipTrack = (id: string, trackId: number) =>
  apiJson(SkipResult, `${station(id)}/skip`, { method: "POST", body: { track_id: trackId } });

/** Pause or resume the track for everyone in the room: the room's owner or an admin. Both are idempotent. */
export const pauseStation = (id: string) => apiJson(PauseResult, `${station(id)}/pause`, { method: "POST" });
export const resumeStation = (id: string) => apiJson(PauseResult, `${station(id)}/resume`, { method: "POST" });

export const patchStation = (id: string, patch: StationPatch) =>
  apiJson(RadioStation, station(id), { method: "PATCH", body: patch });
export const clearQueue = (id: string) =>
  apiJson(z.object({ removed: z.number() }), `${station(id)}/clear`, { method: "POST" });

export const fetchBans = () => apiJson(z.array(RadioBan), "/radio/bans");
export const addBan = (input: z.input<typeof BanInput>) =>
  apiJson(RadioBan, "/radio/bans", { method: "POST", body: input });
export const removeBan = (id: number) => apiJson(z.undefined(), `/radio/bans/${id}`, { method: "DELETE" });

export const fetchAudit = (id: string, before?: number) =>
  apiJson(
    z.array(RadioAuditEntry),
    `/radio/audit?station=${encodeURIComponent(id)}${before === undefined ? "" : `&before=${before}`}`,
  );

/** The 24/7 stations' catalog: every one for admins, the switched-on ones for everyone else. */
export const fetchLiveStations = () => apiJson(z.array(LiveStation), "/radio/live-stations");
export const createLiveStation = (input: z.input<typeof LiveStationInput>) =>
  apiJson(LiveStation, "/radio/live-stations", { method: "POST", body: input });
export const patchLiveStation = (id: number, patch: LiveStationPatch) =>
  apiJson(LiveStation, `/radio/live-stations/${id}`, { method: "PATCH", body: patch });
export const deleteLiveStation = (id: number) =>
  apiJson(z.undefined(), `/radio/live-stations/${id}`, { method: "DELETE" });
/** "Still listening" to a 24/7 station (`on`), or "stopped" (`!on`). */
export const sendLiveHeartbeat = (key: string, on: boolean) =>
  apiJson(LiveHeartbeatResult, `${station(key)}/heartbeat`, { method: on ? "POST" : "DELETE" });
