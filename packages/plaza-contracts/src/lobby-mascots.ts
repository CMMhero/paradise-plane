import type { LobbyRoomId } from "./lobby.ts";
import type { RoomObject } from "./lobby-objects.ts";

/**
 * The company's mascots, the Pipe-Bots Pipo, Flo and Flavo (v2.48). All three are pets (`LOBBY_PETS`), drawn
 * with one art (plaza-ui `mascot-art.ts`) and earned through quests only (`lobby-quests.ts`). Pipo also lives in
 * the main lobby as its guide: a local `prop` object that turns to whoever comes near, waves, and opens the
 * guide when used (plaza-ui `mascots.ts` and `guide-panel.tsx`).
 *
 * His place is kept here, apart from the room tables: a room only spreads `mascotObjects(id)`. Tests check that it is on free floor, away from doors, seats and other stands.
 */

export const MASCOT_IDS = ["pipo", "flo", "flavo"] as const;
export type MascotId = (typeof MASCOT_IDS)[number];

export type Mascot = {
  id: MascotId;
  name: string;
  room: LobbyRoomId;
  /** Its feet, room units. */
  x: number;
  y: number;
  /** Which side of it you stand on to talk: 1 its right on screen, -1 its left. */
  side: 1 | -1;
  /** What it says, one line a time. Plain words, true facts, no prices or promises. */
  lines: readonly string[];
};

/** Who stands in a room. */
export const MASCOTS: Readonly<Partial<Record<MascotId, Mascot>> & { pipo: Mascot }> = {
  pipo: {
    id: "pipo",
    name: "Pipo",
    room: "hallway",
    x: 846,
    y: 474,
    side: 1,
    lines: [
      "Hi, I'm Pipo! I look after things here for Paradise Perkasa.",
      "This is the lobby. Reception is up on the left, the lift is straight ahead.",
      "Looking for pipes? The warehouse door is at the top left. Every rack there is real stock.",
      "Seamless pipe starts as a solid bar. It is heated, pierced and rolled, so there is no seam.",
      "Butt weld ends come with a 37.5 degree bevel, ready to weld.",
      "Tighten flange bolts in a cross pattern, in three passes. No shortcuts!",
      "Commitment: we do what we said we would do.",
      "Honesty: if something went wrong, say it early. It is easier to fix.",
      "Teamwork: a line only holds when every joint does its part.",
      "Improvement: put it back a little better than you found it.",
      "Excellence: check the heat number once more, even when you are sure.",
      "A ball valve goes from fully open to fully shut in a quarter turn.",
      "Good to see you. Have you had some water today?",
      "My head is a pipe tee. That makes me a very good listener, on both sides.",
      "Take the lift if you like. I'll mind the door.",
    ],
  },
};

export const mascotBind = (id: MascotId): `mascot-${MascotId}` => `mascot-${id}`;
/** Which mascot an object is, or null. */
export const mascotOf = (object: Pick<RoomObject, "kind" | "bind">): Mascot | null =>
  object.kind === "prop" && object.bind?.startsWith("mascot-")
    ? (MASCOTS[object.bind.slice("mascot-".length) as MascotId] ?? null)
    : null;

/** Its picture's box about its feet; its feet are solid in lobby-solids.ts. */
const BOX = { w: 34, h: 44 } as const;
/** You talk to it from beside it, a little in front, so neither hides the other. */
const TALK = { x: 42, y: 14 } as const;

const inRoom = (id: LobbyRoomId): Mascot[] => MASCOT_IDS.flatMap((m) => MASCOTS[m] ?? []).filter((m) => m.room === id);

/** The mascots of room `id`, spread into its `objects`. */
export const mascotObjects = (id: LobbyRoomId): readonly RoomObject[] =>
  inRoom(id).map((m) => ({
    id: m.id,
    kind: "prop",
    bind: mascotBind(m.id),
    label: m.name,
    x: m.x - BOX.w / 2,
    y: m.y - BOX.h,
    ...BOX,
    stand: { x: m.x + m.side * TALK.x, y: m.y + TALK.y },
  }));
