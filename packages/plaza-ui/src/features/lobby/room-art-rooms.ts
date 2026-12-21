import type { LobbyRoomDef, LobbyRoomId } from "@plaza/contracts";
import { paintGarage, paintLobby } from "./room-art-ground";
import type { Paint, Palette } from "./room-art-kit";
import { paintGym, paintMeeting } from "./room-art-upstairs";

/**
 * The tables room-art.ts spreads in for the rooms added in v2.35 (garage, gym, meeting room), so
 * the shared tables there only grow by one line each. The lobby's own painter is re-exported here.
 */

export type NewRoomId = Extract<LobbyRoomId, "garage" | "gym" | "meeting">;

export { paintLobby };

export const GROUND_PALETTES: Record<NewRoomId, Palette> = {
  garage: { floorA: "#a9aaa3", floorB: "#9fa09a", wall: "#8592a0", wallTrim: "#5b6671", window: "#cfe0ea" },
  // Rubber mats: near black with a blue cast; a fresh mint wall.
  gym: { floorA: "#33373e", floorB: "#2e3238", wall: "#7fc4b2", wallTrim: "#4f9282", window: "#dff3ee" },
  // Speckled grey carpet and a white wall behind the glass.
  meeting: { floorA: "#8e9298", floorB: "#868a90", wall: "#e9e7e2", wallTrim: "#b9b4aa", window: "#dcecf7" },
};

export const GROUND_FLOORS: Record<NewRoomId, "concrete" | "carpetTiles" | "carpet"> = {
  garage: "concrete",
  gym: "carpetTiles",
  meeting: "carpet",
};

export const GROUND_GRADE: Partial<Record<NewRoomId, [string, number]>> = {
  garage: ["#bcd3e4", 0.05],
  gym: ["#cfeee6", 0.04],
  meeting: ["#fff2dc", 0.03],
};

/** Wall kept free of windows: the garage's roller doors and pegboard, the gym's mirror wall, the meeting room's glass. */
export const GROUND_WALL_FEATURES: Partial<Record<NewRoomId, [number, number][]>> = {
  garage: [[500, 1570]],
  gym: [[250, 940]],
  meeting: [[0, 1120]],
};

export const GROUND_DECOR: Record<NewRoomId, (p: Paint, room: LobbyRoomDef, palette: Palette) => void> = {
  garage: paintGarage,
  gym: (p, room) => paintGym(p, room),
  meeting: (p, room) => paintMeeting(p, room),
};
