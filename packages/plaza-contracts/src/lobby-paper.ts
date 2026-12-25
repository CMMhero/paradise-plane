import { curvedPlace, curvedStand } from "./lobby-curve.ts";
import type { LobbyRoomId } from "./lobby.ts";
import type { RoomObject } from "./lobby-objects.ts";

/**
 * Paper stacks (v2.36): scratch paper on tables and desks. Each is a local `prop` with bind
 * `paperstack`; using one opens a sheet you can type or draw on. What you write is NOT saved: it
 * lives in this browser's memory, only you see it, and it is gone when you leave the room, reload,
 * or leave it untouched for a while (plaza-ui `paper-store.ts`). So nothing here travels to the
 * server and no server limit applies.
 *
 * Placements are rows in `STACKS`, kept apart from the room tables (like lobby-stickies.ts and
 * lobby-phone.ts); a room's table only spreads `paperStackObjects(id)` into its objects. A new
 * desk is one new row. The contracts tests check every stack is on free floor, clear of blocks and
 * other small props, with a stand spot on free floor off the doors where E picks that stack.
 *
 * Still art is `room-art-paper.ts`, the panel `panel-paper.tsx`, the live scribble `world-paper.tsx`.
 */

export const PAPER_BIND = "paperstack";
/** A stack's footprint: small enough to count as a gadget on furniture (painted over the table). */
export const PAPER_SIZE = { w: 16, h: 12 } as const;
/** The longest note you can type on a sheet. */
export const PAPER_TEXT_MAX = 600;
/** How long an untouched sheet lives before it is wiped. */
export const PAPER_IDLE_MS = 15 * 60_000;

type Row = {
  id: string;
  /** Top-left corner of the stack. */
  at: readonly [number, number];
  /** Where you stand to use it. */
  stand: { x: number; y: number };
  /** Footprint, when not `PAPER_SIZE`. */
  size?: readonly [number, number];
};

/** The curved desk's last place. */
const curved = curvedPlace("c6", 24);

const STACKS: Partial<Record<LobbyRoomId, readonly Row[]>> = {
  // Two stacks on the table's inner side, each used from between two chairs.
  meeting: [
    { id: "paper-1", at: [488, 345], stand: { x: 554, y: 351 } },
    { id: "paper-2", at: [392, 469], stand: { x: 342, y: 475 } },
  ],
  "meeting-valve": [{ id: "paper-1", at: [376, 345], stand: { x: 326, y: 351 } }],
  "meeting-pipe": [{ id: "paper-1", at: [376, 345], stand: { x: 326, y: 351 } }],
  // The study table, and two desks' right-hand corner (the left one holds gadgets and pads). The
  // library's desks sit below their chairs (v2.43): desk anchor = chair y + 62.
  library: [
    { id: "paper-1", at: [722, 268], stand: { x: 672, y: 300 } },
    { id: "paper-2", at: [214, 240], stand: { x: 244, y: 298 } },
    { id: "paper-3", at: [406, 358], stand: { x: 436, y: 418 } },
  ],
  // The right-hand corner of four desks (desk anchored at x, y: stack at x + 16, y - 54), used
  // from the floor in front of the desk (the chairs sit behind it since v2.43).
  office: [
    { id: "paper-1", at: [336, 266], stand: { x: 364, y: 324 } },
    { id: "paper-2", at: [528, 266], stand: { x: 556, y: 324 } },
    { id: "paper-3", at: [528, 406], stand: { x: 556, y: 464 } },
    { id: "paper-4", at: [curved.x + 16, curved.y - 54], stand: curvedStand("c6", -44) },
  ],
  // Four of the cafe's round tables: a corner of the top between the two cups, used from the south side.
  cafe: [
    { id: "paper-1", at: [613, 163], size: [14, 9], stand: { x: 620, y: 214 } },
    { id: "paper-2", at: [833, 283], size: [14, 9], stand: { x: 840, y: 334 } },
    { id: "paper-3", at: [613, 403], size: [14, 9], stand: { x: 620, y: 454 } },
    { id: "paper-4", at: [833, 403], size: [14, 9], stand: { x: 840, y: 454 } },
  ],
  // The pantry's two round tables, beside the mugs.
  pantry: [
    { id: "paper-1", at: [338, 370], size: [14, 10], stand: { x: 374, y: 414 } },
    { id: "paper-2", at: [610, 370], size: [14, 10], stand: { x: 590, y: 414 } },
  ],
  // The coffee table (below the mug) and the board-game table.
  lounge: [
    { id: "paper-1", at: [240, 278], size: [14, 10], stand: { x: 250, y: 336 } },
    { id: "paper-2", at: [320, 628], size: [14, 10], stand: { x: 330, y: 712 } },
  ],
};

const stack = ({ id, at: [x, y], stand, size }: Row): RoomObject => ({
  id,
  kind: "prop",
  bind: PAPER_BIND,
  label: "Paper stack",
  x,
  y,
  w: size?.[0] ?? PAPER_SIZE.w,
  h: size?.[1] ?? PAPER_SIZE.h,
  stand,
});

/** The paper stacks of room `id`, spread into its `objects`. */
export const paperStackObjects = (id: LobbyRoomId): readonly RoomObject[] => (STACKS[id] ?? []).map(stack);

export const isPaperStack = (object: Pick<RoomObject, "kind" | "bind">): boolean =>
  object.kind === "prop" && object.bind === PAPER_BIND;
