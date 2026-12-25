import type { RoomObject } from "@plaza/contracts";
import { facesAway } from "./desk-side";

/**
 * Named points on the props, for the hands and eyes that go to them (act-things.ts, touch.ts). Shares of the
 * object's box, so moving or resizing a prop needs nothing here; redraw one and check only its row. A point a
 * prop has no row for falls back to `hand`, and that to the middle of its upper half.
 */

type At = readonly [x: number, y: number];
export type AnchorName = "hand" | "press" | "take" | "look" | "slot" | "lid" | "from" | "to" | "knob" | "pour";
type Row = Partial<Record<AnchorName, At>>;

const TOP: At = [0.5, 0.35];

const ANCHORS: Readonly<Record<string, Row>> = {
  coffee: { hand: [0.72, 0.34], take: [0.62, 0.86] },
  water: { hand: [0.6, 0.62], take: [0.6, 0.66] },
  microwave: { hand: [0.4, 0.7], press: [0.83, 0.5], take: [0.4, 0.62] },
  vending: { hand: [0.82, 0.4], press: [0.82, 0.4], take: [0.45, 0.88], look: [0.4, 0.4] },
  "toggle:lights": { hand: [0.5, 0.6] },
  "toggle:blinds": { hand: [0.95, 0.4], to: [0.95, 1.5] },
  "toggle:fan": { hand: [0.5, 0.75], look: [0.5, 0.3] },
  umbrella: { hand: [0.5, 0.64], look: [0.5, 0.2] },
  aquarium: { hand: [0.6, 0.03], look: [0.5, 0.5] },
  "prop:fishtank": { hand: [0.6, 0.03], look: [0.5, 0.5] },
  "prop:deskphone": { hand: [0.35, 0.3] },
  "prop:stickypad": { hand: [0.5, 0.5] },
  "prop:candyjar": { hand: [0.5, 0.05], lid: [0.5, 0], take: [0.5, 0.4] },
  "prop:sanitizer": { hand: [0.5, 0.85] },
  "prop:sanitizerstand": { hand: [0.5, 0.5] },
  "prop:firstaid": { hand: [0.7, 0.6], take: [0.45, 0.6] },
  "prop:printer": { hand: [0.83, 0.5], press: [0.83, 0.5], take: [0.42, 0.62] },
  "prop:filecabinet": { hand: [0.5, 0.3], take: [0.5, 0.42] },
  "prop:reception": { hand: [0.525, 0.66] },
  "prop:directory": { hand: [0.2, 0.32], from: [0.2, 0.32], to: [0.7, 0.86] },
  "prop:cashier": { hand: [0.3, 0.8] },
  "prop:gokiosk": { hand: [0.3, 0.4], from: [0.25, 0.35], to: [0.75, 0.6] },
  "prop:levelchart": { hand: [0.2, 0.7], from: [0.2, 0.7], to: [0.8, 0.4] },
  "prop:saplab": { hand: [0.2, 0.4], from: [0.2, 0.4], to: [0.8, 0.6] },
  "prop:displaytablet": { hand: [0.3, 0.5], from: [0.2, 0.5], to: [0.8, 0.6] },
  "prop:staffwall": { look: [0.5, 0.5] },
  "prop:seasonposter": { look: [0.5, 0.45] },
  "prop:trophyshelf": { look: [0.4, 0.4] },
  "prop:mailbox": { hand: [0.5, 0.35], take: [0.5, 0.45] },
  "prop:painting": { look: [0.5, 0.5] },
  "prop:wallcalendar": { hand: [0.2, 0.5], from: [0.2, 0.5], to: [0.8, 0.8] },
  "prop:calendar": { hand: [0.8, 0.6] },
  "prop:jukebox": { hand: [0.5, 0.55] },
  "prop:dartboard": { look: [0.5, 0.5] },
  "prop:rubik": { hand: [0.5, 0.3] },
  "prop:rccar": { look: [0.5, 0.5] },
  "prop:remote": { hand: [0.5, 0.3] },
  "prop:piggy": { hand: [0.5, -0.1], slot: [0.5, 0] },
  "prop:globe": { hand: [0.75, 0.35], from: [0.2, 0.35], to: [0.85, 0.35] },
  "prop:book": { hand: [0.5, 0.3] },
  "prop:laptop": { hand: [0.5, 0.8] },
  "prop:tips": { hand: [0.2, 0.4], from: [0.2, 0.4], to: [0.8, 0.7] },
  "prop:planter": { hand: [0.5, -0.2], pour: [0.5, 0.2], look: [0.5, 0.2] },
  "prop:miniplant": { hand: [0.7, -0.1], pour: [0.5, 0.2] },
  "prop:fern": { hand: [0.6, 0.2], look: [0.5, 0.3] },
  "prop:pondfeed": { look: [-0.6, 0.6] },
  "prop:duck": { hand: [0.5, 0.4], look: [0.5, 0.5] },
  "prop:feeder": { hand: [0.5, 0.3], pour: [0.5, 0.2], look: [0.5, 0] },
  "prop:gnome": { hand: [0.5, 0.45], look: [0.5, 0.3] },
  "prop:vane": { look: [0.5, 0] },
  "prop:newton": { hand: [0.1, 0.6] },
  "prop:spinner": { hand: [0.7, 0.5] },
  "prop:lavalamp": { hand: [0.5, 0.5], look: [0.5, 0.4] },
  "prop:snowglobe": { hand: [0.5, 0.5] },
  "prop:radio": { hand: [0.8, 0.6], knob: [0.8, 0.6] },
  "prop:inbox": { hand: [0.5, 0.3] },
  "prop:packbox": { hand: [0.5, 0.15], lid: [0.5, 0.1], look: [0.5, 0.3] },
  "prop:cabinet": { hand: [0.62, 0.45] },
  "prop:vitrine": { look: [0.5, 0.35] },
  "prop:albumshelf": { hand: [0.5, 0.35], take: [0.5, 0.35] },
  "prop:quranshelf": { hand: [0.5, 0.35], take: [0.5, 0.35] },
  "prop:kiblat": { look: [0.5, 0.4] },
  "prop:prayertimes": { hand: [0.2, 0.3], from: [0.25, 0.3], to: [0.7, 0.85] },
  "prop:sink": { hand: [0.5, 0.36], look: [0.5, 0.24] },
  "prop:handdryer": { hand: [0.5, 1.25], look: [0.5, 0.9] },
  "toggle:papertowel": { hand: [0.5, 0.92], look: [0.5, 0.7] },
  "prop:urinal": { look: [0.5, 0.2] },
  "prop:stalldoor": { hand: [0.62, 0.68], look: [0.5, 0.4] },
  "prop:changingtable": { hand: [0.5, 0.9], look: [0.4, 0.5] },
  "prop:bathduck": { hand: [0.5, 0.4], look: [0.5, 0.4] },
  "prop:mirror": { look: [0.5, 0.35] },
  "prop:vanity": { look: [0.5, 0.45] },
  "prop:fridge": { hand: [0.8, 0.56], take: [0.42, 0.62], look: [0.42, 0.62] },
  "prop:locker": { hand: [0.5, 0.72] },
  "prop:server-rack": { hand: [0.3, 0.5], look: [0.3, 0.4] },
  "prop:compactor": { hand: [0.5, 0.97] },
  bookshelf: { hand: [0.5, 0.45], take: [0.5, 0.45] },
  shelf: { hand: [0.5, 0.45], take: [0.5, 0.45] },
  terminal: { hand: [0.5, 0.75] },
  screen: { hand: [0.3, 0.55], from: [0.3, 0.45], to: [0.65, 0.7], look: [0.5, 0.4] },
  lift: { hand: [1.18, 0.6], look: [0.5, 0.08] },
  clock: { look: [0.5, 0.5] },
  camera: { look: [0.5, 0.5] },
  tv: { look: [0.5, 0.5] },
  doodle: { hand: [0.4, 0.45], from: [0.3, 0.4], to: [0.7, 0.6] },
  meetingscreen: { look: [0.5, 0.5] },
  sharescreen: { hand: [0.5, 0.5] },
};

const rowOf = (o: Pick<RoomObject, "kind" | "bind">): Row | undefined =>
  ANCHORS[`${o.kind}:${o.bind}`] ?? ANCHORS[o.kind];

/** Point `name` of `o` in the room, into `out`. */
export function anchor(
  o: Pick<RoomObject, "kind" | "bind" | "x" | "y" | "w" | "h">,
  name: AnchorName,
  out: { x: number; y: number } = { x: 0, y: 0 },
): { x: number; y: number } {
  const row = rowOf(o);
  const [u, v] = row?.[name] ?? row?.hand ?? row?.look ?? TOP;
  // Turned to a sitter who faces us, its left is on our right.
  out.x = o.x + o.w * (facesAway(o) ? 1 - u : u);
  out.y = o.y + o.h * v;
  return out;
}
/** Whether hands go to `o` at all (else it is only looked at). */
export const hasHand = (o: Pick<RoomObject, "kind" | "bind">): boolean => {
  const row = rowOf(o);
  return !row || row.hand !== undefined;
};
export const anchorKeys = (): string[] => Object.keys(ANCHORS);

/**
 * Bins people can throw a wrapper into, by room: the open top's middle. They are drawn by the rooms' decor, so
 * a bin that moves moves here too.
 */
export const BINS: Readonly<Record<string, readonly { x: number; y: number }[]>> = {
  pantry: [{ x: 737, y: 116 }],
  hallway: [
    { x: 880, y: 138 },
    { x: 1040, y: 138 },
  ],
  "restroom-men": [{ x: 424, y: 128 }],
  "restroom-women": [{ x: 424, y: 128 }],
  server: [{ x: 214, y: 630 }],
  office: [
    { x: 570, y: 470 },
    { x: 662, y: 610 },
  ],
};
/** How far a wrapper is thrown. */
export const BIN_REACH = 170;
export function binNear(room: string | undefined, p: { x: number; y: number }): { x: number; y: number } | null {
  let best: { x: number; y: number } | null = null;
  let bestD = BIN_REACH;
  for (const bin of (room && BINS[room]) || []) {
    const d = Math.hypot(bin.x - p.x, bin.y - p.y);
    if (d < bestD) {
      best = bin;
      bestD = d;
    }
  }
  return best;
}
