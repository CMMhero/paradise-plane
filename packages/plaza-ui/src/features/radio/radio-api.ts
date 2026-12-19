import {
  BanInput,
  QueueResult,
  RadioAuditEntry,
  RadioBan,
  RadioLyrics,
  RadioResolution,
  RadioSettings,
  RadioSnapshot,
  RadioStation,
  ResolveAccepted,
  RoomList,
  SkipResult,
  UpvoteResult,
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

export const queueTracks = (id: string, resolutionId: string, videoIds: string[]) =>
  apiJson(QueueResult, `${station(id)}/queue`, {
    method: "POST",
    body: { resolution_id: resolutionId, video_ids: videoIds },
  });
export const removeTrack = (trackId: number) =>
  apiJson(z.undefined(), `/radio/tracks/${trackId}`, { method: "DELETE" });
export const skipTrack = (id: string, trackId: number) =>
  apiJson(SkipResult, `${station(id)}/skip`, { method: "POST", body: { track_id: trackId } });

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
