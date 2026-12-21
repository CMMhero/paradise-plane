import type { LobbyRoomDef, LobbyRoomId, RoomObject } from "@plaza/contracts";
import { compactorBase, paintArchive } from "./room-art-archive";
import type { Paint, Palette } from "./room-art-kit";
import { paintServerRoom, serverRack } from "./room-art-server";

/**
 * The tables room-art.ts spreads in for the server room and the archive (v2.35), so the shared
 * tables there grow by one line each, and the still art of their objects by `bind`, which
 * room-art-props.ts spreads into its painters.
 */

export type AnnexRoomId = Extract<LobbyRoomId, "server" | "archive">;

export const ANNEX_PALETTES: Record<AnnexRoomId, Palette> = {
  // Pale grey raised-floor tiles and a dark slate wall; the racks bring the light.
  server: { floorA: "#9ca8b2", floorB: "#94a0aa", wall: "#3d4651", wallTrim: "#2a313a", window: "#cfe0ea" },
  // Grey vinyl and a pale wall, as in the archive's camera.
  archive: { floorA: "#a3a7aa", floorB: "#9b9fa2", wall: "#d8dbd6", wallTrim: "#a8ada7", window: "#dfe9ee" },
};

export const ANNEX_FLOORS: Record<AnnexRoomId, "tiles" | "carpetTiles"> = {
  server: "tiles",
  archive: "carpetTiles",
};

export const ANNEX_GRADE: Partial<Record<AnnexRoomId, [string, number]>> = {
  server: ["#5aa8ff", 0.08],
  archive: ["#fff4dc", 0.04],
};

/** Neither room has windows: the server room's back wall has the cable ladder, the archive's its notices. */
export const ANNEX_WALL_FEATURES: Partial<Record<AnnexRoomId, [number, number][]>> = {
  server: [[0, 1088]],
  archive: [[0, 1152]],
};

export const ANNEX_DECOR: Record<AnnexRoomId, (p: Paint, room: LobbyRoomDef, palette: Palette) => void> = {
  server: (p, room) => paintServerRoom(p, room),
  archive: (p, room) => paintArchive(p, room),
};

export const ANNEX_THINGS: Record<string, (p: Paint, object: RoomObject) => void> = {
  "server-rack": serverRack,
  compactor: compactorBase,
};
