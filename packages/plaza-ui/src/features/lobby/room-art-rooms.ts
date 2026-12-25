import type { LobbyRoomDef, LobbyRoomId, MeetingRoomId } from "@plaza/contracts";
import { paintGarage, paintLobby } from "./room-art-ground";
import type { Paint, Palette } from "./room-art-kit";
import { paintMeeting } from "./room-art-meeting";
import { paintGym } from "./room-art-upstairs";

/**
 * The tables room-art.ts spreads in for the rooms added in v2.35 (garage, gym, meeting rooms), so
 * the shared tables there only grow by one line each. The lobby's own painter is re-exported here.
 */

export type NewRoomId = Extract<LobbyRoomId, "garage" | "gym" | MeetingRoomId>;

export { paintLobby };

export const GROUND_PALETTES: Record<NewRoomId, Palette> = {
  garage: { floorA: "#a9aaa3", floorB: "#9fa09a", wall: "#8592a0", wallTrim: "#5b6671", window: "#cfe0ea" },
  // Mid-grey rubber the dark machines read against; a fresh mint wall.
  gym: { floorA: "#8d949b", floorB: "#858c93", wall: "#7fc4b2", wallTrim: "#4f9282", window: "#dff3ee" },
  // Grey carpet tiles, a pale grey wall.
  meeting: { floorA: "#83868a", floorB: "#7a7d82", wall: "#c3c8cb", wallTrim: "#6b7278", window: "#dcecf7" },
  "meeting-valve": { floorA: "#7f858c", floorB: "#767c83", wall: "#bfc6cb", wallTrim: "#677078", window: "#dcecf7" },
  "meeting-pipe": { floorA: "#868684", floorB: "#7d7d7b", wall: "#c6c8c6", wallTrim: "#70736f", window: "#dcecf7" },
};

export const GROUND_GRADE: Partial<Record<NewRoomId, [string, number]>> = {
  garage: ["#bcd3e4", 0.05],
  gym: ["#cfeee6", 0.04],
  meeting: ["#fff2dc", 0.03],
  "meeting-valve": ["#fff2dc", 0.03],
  "meeting-pipe": ["#fff2dc", 0.03],
};

/** Wall kept free of windows: the garage's roller doors and pegboard, the gym's mirror wall, the meeting rooms' glass. */
export const GROUND_WALL_FEATURES: Partial<Record<NewRoomId, [number, number][]>> = {
  garage: [[500, 1570]],
  gym: [[250, 940]],
  meeting: [[0, 896]],
  "meeting-valve": [[0, 704]],
  "meeting-pipe": [[0, 704]],
};

export const GROUND_DECOR: Record<NewRoomId, (p: Paint, room: LobbyRoomDef, palette: Palette) => void> = {
  garage: (p, room, palette) => paintGarage(p, room, palette),
  gym: (p, room) => paintGym(p, room),
  meeting: (p, room) => paintMeeting(p, room),
  "meeting-valve": (p, room) => paintMeeting(p, room),
  "meeting-pipe": (p, room) => paintMeeting(p, room),
};
