import { AVATAR_RADIUS, type LobbyRoomDef, type RoomDoor, type RoomObject, type Seat } from "@plaza/contracts";
import {
  computerTarget,
  doorTarget,
  objectTarget,
  personTarget,
  petTarget,
  seatTarget,
  type InteractTarget,
} from "./interact-targets";
import { onFurniture } from "./room-art-props";

/**
 * The mouse over the room: which thing it is on. `hoverHits` lists what lies under or right beside the
 * pointer, measured to what is really drawn; `pickHover` takes the top one and holds on to it at a
 * border; `HoverTracker` keeps it between moves of the mouse, as the camera, the person and the pets
 * move under it. No canvas and no React here: `gapTo` (interact-outline.ts) knows the silhouettes.
 */

type Point = { x: number; y: number };

/** The pointer counts as on a thing this close to its edge, in CSS pixels. */
export const HOVER_MARGIN_PX = 6;
/** Once on it, it stays on it this much further out. */
export const HOVER_KEEP_PX = 10;
/** Beside a neighbour the held one keeps the pointer until it is this far off its own edge. */
export const HOVER_SWAP_PX = 4;
/** The pointer moved this recently: whatever comes under it is what it points at. */
export const HOVER_FRESH_MS = 900;

/** `gap`: CSS pixels from the pointer to the thing's edge, 0 on it. `z`: the higher is drawn on top. */
export type HoverHit = { id: string; gap: number; z: number; target: InteractTarget | null };

/** You, and the seat you are on: they hide what is behind them but are nothing to point at. */
const SELF = "self";

export type HoverPerson = { sub: string; name: string; pos: Point; isYou?: boolean; lying?: "bed" | "hammock" | null };

export type HoverInput = {
  room: LobbyRoomDef;
  self: Point;
  /** Everyone as drawn, you too. */
  people: readonly HoverPerson[];
  pets: readonly { id: string; name: string; x: number; y: number }[];
  taken: ReadonlySet<string>;
  /** The seat you are on, and what its computer is called when it has one. */
  seat: Seat | null;
  computer?: string | null;
  verbOf?: (object: RoomObject) => string;
};

/** Room units from `p` to what is drawn of an object or a seat (0 on it), or null past `max`. */
export type GapTo = (item: { object: RoomObject } | { seat: Seat }, p: Point, max: number) => number | null;

const outside = (x0: number, y0: number, x1: number, y1: number, p: Point) =>
  Math.hypot(Math.max(x0 - p.x, 0, p.x - x1), Math.max(y0 - p.y, 0, p.y - y1));

const R = AVATAR_RADIUS;
/** The name tag over a head, as person-pick.ts has it: it keeps its size on the screen. */
const TAG = { half: 40, height: 18, bottom: 1.75, top: 2.17 };

/** Room units from `p` to a figure: a capsule from the head to the feet, or the bed they lie in. */
function toFigure({ pos, lying }: HoverPerson, p: Point): number {
  if (lying === "bed") return outside(pos.x - 28, pos.y - 34, pos.x + 28, pos.y + 44, p);
  if (lying === "hammock") return outside(pos.x - 46, pos.y - 18, pos.x + 46, pos.y + 18, p);
  const y = Math.min(pos.y + R * 0.25, Math.max(pos.y - R * 1.15, p.y));
  return Math.max(0, Math.hypot(p.x - pos.x, p.y - y) - R * 0.85);
}

function toTag({ pos }: HoverPerson, p: Point, scale: number): number {
  const half = TAG.half / scale;
  return outside(pos.x - half, pos.y - R * TAG.top - TAG.height / scale, pos.x + half, pos.y - R * TAG.bottom, p);
}

/** A door as it is painted: the opening stands in the wall above (or beside) the strip you walk into. */
export function doorBox(room: Pick<LobbyRoomDef, "walk">, door: RoomDoor): [number, number, number, number] {
  const { x, y, w, h } = door;
  if (h > w) return x < (room.walk.minX + room.walk.maxX) / 2 ? [x - 34, y, x + w, y + h] : [x, y, x + w + 34, y + h];
  return y <= room.walk.minY ? [x, y - 112, x + w, y + h] : [x, y, x + w, y + h + 30];
}

/**
 * Everything within `HOVER_KEEP_PX` of `p` (room units), at the camera's `scale`. An object's own box
 * also counts, at the margin's distance: that is where a click on it lands.
 */
export function hoverHits(input: HoverInput, p: Point, scale: number, gapTo: GapTo): HoverHit[] {
  const { room, taken } = input;
  const max = HOVER_KEEP_PX / scale;
  const hits: HoverHit[] = [];
  const add = (id: string, gap: number | null, z: number, make: () => InteractTarget | null) => {
    if (gap !== null && gap <= max) hits.push({ id, gap: gap * scale, z, target: make() });
  };
  for (const door of room.doors)
    add(`door:${door.id}`, outside(...doorBox(room, door), p), 0, () => doorTarget(door, input.self));
  // The room's own paint order (room-art.ts): things on the floor, seats, then what stands on the furniture.
  room.objects.forEach((object, i) => {
    const drawn = gapTo({ object }, p, max);
    const boxed =
      outside(object.x, object.y, object.x + object.w, object.y + object.h, p) === 0 ? HOVER_MARGIN_PX / scale : null;
    const gap = drawn === null ? boxed : boxed === null ? drawn : Math.min(drawn, boxed);
    add(`object:${object.id}`, gap, (onFurniture(object) ? 3_000 : 1_000) + i, () =>
      objectTarget(object, input.verbOf),
    );
  });
  room.seats.forEach((seat, i) => {
    const mine = seat.id === input.seat?.id;
    if (taken.has(seat.id) && !mine) return;
    const gap = gapTo({ seat }, p, max);
    if (!mine) return add(`seat:${seat.id}`, gap, 2_000 + i, () => seatTarget(seat));
    const { computer } = input;
    add(computer ? "computer" : SELF, gap, 2_000 + i, () => (computer ? computerTarget(computer, input.self) : null));
  });
  for (const pet of input.pets)
    add(`pet:${pet.id}`, outside(pet.x - 13, pet.y - 20, pet.x + 13, pet.y + 5, p), 1e5 + pet.y, () => petTarget(pet));
  for (const person of input.people) {
    const id = person.isYou ? SELF : `person:${person.sub}`;
    const make = () => (person.isYou ? null : personTarget(person));
    const body = toFigure(person, p);
    const tag = person.lying ? Infinity : toTag(person, p, scale);
    // Tags lie over every body.
    if (tag < body) add(id, tag, 1e6 + person.pos.y, make);
    else add(id, body, 1e5 + person.pos.y, make);
  }
  return hits;
}

/**
 * The one the pointer is on: the top one it is really over, else the nearest edge within the margin.
 * `held` is kept at a border: beside a neighbour until the pointer is clearly off it, and out to
 * `HOVER_KEEP_PX` where there is nothing else. What is drawn over it takes the pointer at once.
 */
export function pickHover(hits: readonly HoverHit[], held: string | null): HoverHit | null {
  let best: HoverHit | null = null;
  for (const hit of hits) {
    if (hit.gap > HOVER_MARGIN_PX) continue;
    if (
      !best ||
      (hit.gap === 0 && best.gap === 0
        ? hit.z > best.z
        : hit.gap < best.gap || (hit.gap === best.gap && hit.z > best.z))
    )
      best = hit;
  }
  const kept = held === null ? undefined : hits.find((hit) => hit.id === held);
  if (!kept || kept === best) return best ?? kept ?? null;
  if (!best) return kept;
  if (best.gap === 0) return best.z > kept.z || kept.gap > HOVER_SWAP_PX ? best : kept;
  return kept.gap <= HOVER_MARGIN_PX ? kept : best;
}

export type HoverFrame = {
  hits: readonly HoverHit[];
  /** The pointer moved within `HOVER_FRESH_MS`. */
  fresh: boolean;
  /** You walked by hand (keys, stick) since the pointer last moved. */
  walked: boolean;
  /** Whether a target can be used from where you stand. */
  near: (id: string) => boolean;
};

/**
 * One frame of pointing. `aimed` is what the mouse was last moved onto; only a moving mouse changes it,
 * so a room sliding by under a still pointer lights nothing up. `on` is it while it counts for E: under
 * the pointer still, and, once you have walked off by hand since, only within reach. Then E goes back to
 * the item in hand or the nearest thing instead of to something left behind.
 */
export function stepHover(aimed: string | null, frame: HoverFrame): { aimed: string | null; on: HoverHit | null } {
  const picked = frame.fresh ? pickHover(frame.hits, aimed) : null;
  const now = frame.fresh ? (picked?.id ?? null) : aimed;
  const on = picked ?? (now === null ? null : (frame.hits.find((hit) => hit.id === now) ?? null));
  if (!on?.target || (!frame.fresh && frame.walked && !frame.near(on.id))) return { aimed: now, on: null };
  return { aimed: now, on };
}

/** The pointer over one canvas, from its events to what E gets. */
export class HoverTracker {
  /** Where it is, in the canvas's CSS pixels; null when it is off the room (on a panel, the bar, outside). */
  at: Point | null = null;
  private movedAt = -Infinity;
  private walked = false;
  private aimed: string | null = null;
  private seat: string | null = null;
  private last: InteractTarget | null = null;
  /** On the prompt itself: whatever it is for stays pointed at, so it can be clicked. */
  private resting = false;

  /**
   * Follows the mouse over `canvas` (touches and pens never hover). `onPrompt` tells the prompt from
   * the rest of what lies over the room. Returns the stop.
   */
  listen(canvas: HTMLElement, onPrompt: (over: Element) => boolean): () => void {
    const move = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      const over = event.target instanceof Element ? event.target : null;
      this.resting = over !== null && over !== canvas && onPrompt(over);
      if (this.resting) return;
      if (over !== canvas) return void (this.at = null);
      const box = canvas.getBoundingClientRect();
      this.at = { x: event.clientX - box.left, y: event.clientY - box.top };
      this.movedAt = performance.now();
      this.walked = false;
    };
    const leave = () => {
      this.at = null;
      this.resting = false;
    };
    const { ownerDocument: doc } = canvas;
    doc.addEventListener("pointermove", move);
    // Fires when something opens under a still pointer too.
    doc.addEventListener("pointerover", move);
    doc.documentElement.addEventListener("pointerleave", leave);
    window.addEventListener("blur", leave);
    return () => {
      doc.removeEventListener("pointermove", move);
      doc.removeEventListener("pointerover", move);
      doc.documentElement.removeEventListener("pointerleave", leave);
      window.removeEventListener("blur", leave);
    };
  }

  /** You steered by hand this frame. */
  steered(): void {
    this.walked = true;
  }

  /**
   * What the pointer is on this frame. `hits` is asked only when it is over the room. `near` lists what
   * is in reach; anything else comes back marked `far`. Sitting down or getting up starts over: the
   * chair just clicked is not what E is for next.
   */
  frame(args: {
    seat: string | null;
    hits: (at: Point) => HoverHit[];
    near: (id: string) => boolean;
  }): InteractTarget | null {
    if (args.seat !== this.seat) {
      this.seat = args.seat;
      this.movedAt = -Infinity;
      this.aimed = null;
      this.last = null;
    }
    if (this.resting) return this.last;
    if (!this.at) {
      this.aimed = null;
      return (this.last = null);
    }
    const { aimed, on } = stepHover(this.aimed, {
      hits: args.hits(this.at),
      fresh: performance.now() - this.movedAt < HOVER_FRESH_MS,
      walked: this.walked,
      near: args.near,
    });
    this.aimed = aimed;
    const target = on?.target ?? null;
    // Seated, using something means getting up and going to it.
    const far = target !== null && target.kind !== "computer" && !args.near(target.id);
    return (this.last = target && far ? { ...target, far } : target);
  }
}
