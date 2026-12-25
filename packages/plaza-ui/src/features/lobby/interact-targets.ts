import {
  AVATAR_RADIUS,
  INTERACT_RANGE,
  inUseRange,
  isRestSeat,
  objectKind,
  roomById,
  SIT_RANGE,
  type LobbyRoomDef,
  type RoomArea,
  type RoomDoor,
  type RoomObject,
  type Seat,
  type LobbyFacing,
  isPrivateSeat,
  isStallSeat,
  stallSeatId,
} from "@plaza/contracts";
import type { TrainOffer } from "./train-offer";

/**
 * What you can act on from where you stand, as one list the prompt, the outline, E, Tab and taps
 * all read (pure: no React, no canvas). `collectTargets` lists them, `selectTarget` picks the one
 * to show with hysteresis so the prompt never flickers, `cycle` steps through them for Tab.
 */

type Point = { x: number; y: number };

/** A door this close to you (to its rectangle) is offered. Same as the canvas's `DOOR_RANGE`. */
export const DOOR_PROMPT_RANGE = 70;
/** An object is offered this much beyond the range it can be used from; E walks the rest. */
export const OBJECT_PROMPT_EXTRA = 60;
/** A pet is offered this far away (the pat reach is 60; E walks the rest). */
export const PET_PROMPT_RANGE = 100;
/** Someone is offered within the wave and high five reach. */
export const PERSON_PROMPT_RANGE = INTERACT_RANGE;

/** A new target must beat the held one by this many room units, or by `SWITCH_SHARE` of its distance, whichever is more. */
export const SWITCH_MARGIN = 18;
export const SWITCH_SHARE = 0.2;
/** Distances this close count as equal, so priority and then id decide. */
const TIE = 0.5;
/** Tap and pointer targets are never smaller than this many CSS pixels across. */
export const MIN_TARGET_PX = 44;

type Base = {
  /** Unique and stable while the target exists: "door:to-lounge", "object:coffee". */
  id: string;
  label: string;
  /** The action in a word or two ("Enter", "Make coffee"). */
  verb: string;
  emoji: string;
  /** Where the prompt anchors, in room units: the top centre of a box, the feet of a creature. */
  pos: Point;
  /** Where distance to you is measured from (a machine's stand spot, a door's nearest edge). */
  reach: Point;
  /** Half the target's size for taps and the ring, in room units. */
  hit: number;
  /** Lower wins a tie. */
  priority: number;
  /** The box to outline (objects, doors). */
  rect?: { x: number; y: number; w: number; h: number };
  /** Pointed at from out of reach (interact-hover.ts): using it walks there first, as a click does. */
  far?: boolean;
};

export type InteractTarget = Base &
  (
    | { kind: "door"; door: RoomDoor }
    | { kind: "object"; object: RoomObject }
    | { kind: "seat"; seat: Seat }
    | { kind: "pet"; petId: string }
    | { kind: "person"; sub: string; name: string }
    /** People walking in a line near you: join its end by following its `leader` (train-offer.ts). */
    | { kind: "train"; leader: string; name: string }
    | { kind: "showcase"; sub: string }
    /** Seated: get up from the seat (or out of the bed or hammock). */
    | { kind: "stand"; seat: Seat }
    /** Seated at a desk or the stage: open its computer. */
    | { kind: "computer" }
    /** Seated at a desk with no timer running: start a focus block. */
    | { kind: "focus" }
    /** The area you stand in opens a Plaza page (`area.link`). */
    | { kind: "link"; path: string }
    /** Standing with an inventory item in hand: use it (world-items.ts). */
    | { kind: "item"; item: string }
    /** On someone's back: get off it. */
    | { kind: "hop-off" }
  );

export type TargetKind = InteractTarget["kind"];

export type CollectInput = {
  room: LobbyRoomDef;
  /** Your feet. */
  pos: Point;
  /** The seat you sit on, or null when you stand. Seated, the list is only about you: get up, plus the offers below. */
  seat: Seat | null;
  /** The area under you, whose link is offered. */
  area?: RoomArea | null;
  /** Seated at a desk or the stage: what its computer is called ("Use the computer"), or null. */
  computer?: string | null;
  /** Seated at a desk with no timer of your own running: offer a focus block. */
  focus?: boolean;
  /** Seats someone sits on. */
  taken: ReadonlySet<string>;
  people: readonly { sub: string; name: string; pos: Point; showcase?: number; isYou?: boolean }[];
  pets: readonly { id: string; name: string; x: number; y: number }[];
  doorRange?: number;
  /** The item in your hand (lobby-inventory.ts), offered standing as "use it": its id, name, verb and emoji. */
  carry?: { id: string; name: string; verb: string; emoji: string } | null;
  /** A train to join, when one is near (`trainOffer`). */
  train?: TrainOffer | null;
  /** What using an object is called (`objectVerb` from world-objects.ts, which knows handler wording); the kind's verb by default. */
  verbOf?: (object: RoomObject) => string;
  /** The door of the stall you are in, while someone waits for an answer to their knock. */
  knocked?: RoomObject | null;
  /** You are on someone's back: getting off is all there is. */
  riding?: boolean;
};

const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/** The closest point of a rectangle to `p` (p itself when inside). */
const nearestOn = (r: { x: number; y: number; w: number; h: number }, p: Point): Point => ({
  x: Math.min(r.x + r.w, Math.max(r.x, p.x)),
  y: Math.min(r.y + r.h, Math.max(r.y, p.y)),
});

/** The target for one thing, wherever you stand: `collectTargets` lists the ones in reach, the pointer picks any. */
export const doorTarget = (door: RoomDoor, pos: Point): InteractTarget => ({
  kind: "door",
  door,
  id: `door:${door.id}`,
  label: `Enter ${roomById(door.to).name}`,
  verb: "Enter",
  emoji: roomById(door.to).emoji,
  pos: { x: door.x + door.w / 2, y: door.y },
  reach: nearestOn(door, pos),
  hit: Math.max(door.w, door.h) / 2,
  priority: 0,
  rect: { x: door.x, y: door.y, w: door.w, h: door.h },
});

export function objectTarget(object: RoomObject, verbOf?: (object: RoomObject) => string): InteractTarget {
  const info = objectKind(object.kind);
  const verb = verbOf?.(object) ?? info.verb;
  return {
    kind: "object",
    object,
    id: `object:${object.id}`,
    label: verb,
    verb,
    emoji: info.emoji,
    pos: { x: object.x + object.w / 2, y: object.y },
    reach: object.stand,
    hit: Math.max(object.w, object.h) / 2,
    priority: 1,
    rect: { x: object.x, y: object.y, w: object.w, h: object.h },
  };
}

export function seatTarget(seat: Seat): InteractTarget {
  const lie = isRestSeat(seat);
  if (isPrivateSeat(seat)) {
    const verb = isStallSeat(seat) ? "Go in" : "Use the urinal";
    return {
      kind: "seat",
      seat,
      id: `seat:${seat.id}`,
      label: verb,
      verb,
      emoji: "🚪",
      pos: { x: seat.x, y: seat.y },
      reach: { x: seat.x, y: seat.y },
      hit: AVATAR_RADIUS,
      priority: 2,
    };
  }
  return {
    kind: "seat",
    seat,
    id: `seat:${seat.id}`,
    label: lie ? "Lie down" : "Sit",
    verb: lie ? "Lie down" : "Sit",
    emoji: lie ? "🛏️" : "🪑",
    pos: { x: seat.x, y: seat.y },
    reach: { x: seat.x, y: seat.y },
    hit: AVATAR_RADIUS,
    priority: 2,
  };
}

export function petTarget(pet: { id: string; name: string; x: number; y: number }): InteractTarget {
  const at = { x: pet.x, y: pet.y };
  return {
    kind: "pet",
    petId: pet.id,
    id: `pet:${pet.id}`,
    label: `Pat ${pet.name}`,
    verb: "Pat",
    emoji: "🐾",
    pos: at,
    reach: at,
    hit: AVATAR_RADIUS,
    priority: 2,
  };
}

export const personTarget = (person: { sub: string; name: string; pos: Point }): InteractTarget => ({
  kind: "person",
  sub: person.sub,
  name: person.name,
  id: `person:${person.sub}`,
  label: `Say hi to ${person.name}`,
  verb: "Say hi",
  emoji: "👋",
  pos: person.pos,
  reach: person.pos,
  hit: AVATAR_RADIUS * 1.8,
  priority: 3,
});

/** The desk you sit at. */
export const computerTarget = (label: string, pos: Point): InteractTarget => ({
  kind: "computer",
  id: "computer",
  label,
  verb: label,
  emoji: "🖥️",
  priority: 1,
  pos,
  reach: pos,
  hit: AVATAR_RADIUS,
});

/** Everything in reach, in a stable order (by priority, then id) so Tab walks it the same way each time. */
export function collectTargets(input: CollectInput): InteractTarget[] {
  const { room, pos, seat: seated, taken } = input;
  const out: InteractTarget[] = [];
  const own = { pos, reach: pos, hit: AVATAR_RADIUS };
  const finish = () => out.sort((a, b) => a.priority - b.priority || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  if (input.riding)
    return [{ kind: "hop-off", id: "hop-off", label: "Hop off", verb: "Hop off", emoji: "🎒", priority: 0, ...own }];
  if (input.area)
    out.push({
      kind: "link",
      path: input.area.link.path,
      id: `link:${input.area.id}`,
      label: input.area.link.label,
      verb: input.area.link.label,
      emoji: input.area.emoji,
      priority: 5,
      ...own,
    });
  if (seated) {
    const lie = isRestSeat(seated);
    out.push({
      kind: "stand",
      seat: seated,
      id: `stand:${seated.id}`,
      label: lie ? "Wake up" : isStallSeat(seated) ? "Come out" : isPrivateSeat(seated) ? "Done" : "Stand up",
      verb: lie ? "Wake up" : isStallSeat(seated) ? "Come out" : isPrivateSeat(seated) ? "Done" : "Stand up",
      emoji: lie ? "🛏️" : "🧍",
      priority: 0,
      ...own,
    });
    // Someone knocked: answering comes before coming out.
    if (input.knocked) out.push({ ...objectTarget(input.knocked, () => "Say “Occupied”"), priority: -1, reach: pos });
    if (input.computer) out.push(computerTarget(input.computer, pos));
    if (input.focus)
      out.push({
        kind: "focus",
        id: "focus",
        label: "Start a focus block",
        verb: "Start focus",
        emoji: "🍅",
        priority: 2,
        ...own,
      });
    return finish();
  }

  if (input.carry)
    out.push({
      kind: "item",
      item: input.carry.id,
      id: `item:${input.carry.id}`,
      label: input.carry.verb,
      verb: input.carry.verb,
      emoji: input.carry.emoji,
      priority: 6,
      ...own,
    });

  if (input.train)
    out.push({
      kind: "train",
      leader: input.train.leader,
      name: input.train.name,
      id: `train:${input.train.leader}`,
      label: "Join the train",
      verb: "Join train",
      emoji: "🚂",
      pos: input.train.place,
      reach: input.train.place,
      hit: AVATAR_RADIUS,
      priority: 3,
    });

  const doorRange = input.doorRange ?? DOOR_PROMPT_RANGE;
  for (const door of room.doors) {
    if (dist(nearestOn(door, pos), pos) <= doorRange) out.push(doorTarget(door, pos));
  }

  for (const object of room.objects) {
    // A urinal and the door of a free stall are only the way in: their seats offer that.
    if (object.bind === "urinal") continue;
    if (object.bind === "stalldoor" && !taken.has(stallSeatId(object.id))) continue;
    const range = objectKind(object.kind).range;
    if (!inUseRange(object, pos) && dist(object.stand, pos) > range + OBJECT_PROMPT_EXTRA) continue;
    out.push(objectTarget(object, input.verbOf));
  }

  for (const seat of room.seats) if (!taken.has(seat.id) && dist(seat, pos) <= SIT_RANGE) out.push(seatTarget(seat));

  for (const pet of input.pets) if (dist(pet, pos) <= PET_PROMPT_RANGE) out.push(petTarget(pet));

  for (const person of input.people) {
    if (person.isYou || dist(person.pos, pos) > PERSON_PROMPT_RANGE) continue;
    out.push(personTarget(person));
    if (person.showcase) {
      out.push({
        kind: "showcase",
        sub: person.sub,
        id: `showcase:${person.sub}`,
        label: `Inspect ${person.name}'s showcase`,
        verb: "Inspect showcase",
        emoji: "🏆",
        pos: person.pos,
        reach: person.pos,
        hit: AVATAR_RADIUS * 1.8,
        priority: 4,
      });
    }
  }

  return finish();
}

/**
 * People count as this much further away than they are: someone who merely stands close never takes E
 * (or the big button) from a door, a machine or the item in your hand.
 */
export const SOCIAL_BIAS = 270;

/** A train going past beats a wave and the item in your hand, never a thing at your feet. */
export const TRAIN_BIAS = 90;

/** An area's link is under your feet always; it counts as this far, so it is what E does only when nothing nearer is on offer. */
export const LINK_BIAS = 420;

/**
 * What you look at counts as this much nearer than what is beside or behind you. A machine is measured from
 * its spot on the floor, a seat from the seat itself: walking to the lounge's sofa from the display case
 * behind you, that spot is the nearer of the two, and it is still the sofa you are after.
 */
export const FACING_BONUS = 56;

/**
 * On a phone the item in your hand counts as this far away: the big button does what you walked up to and
 * the item only when nothing is nearer. With a pointer to aim with, `chooseTarget` puts the item first instead.
 */
export const ITEM_BIAS = 260;

/** Targets about you, not about something in the room: they have no rect, and a tap on the room never picks them. */
export const isSelfTarget = (target: InteractTarget): boolean =>
  target.kind === "stand" ||
  target.kind === "hop-off" ||
  target.kind === "computer" ||
  target.kind === "focus" ||
  target.kind === "link" ||
  target.kind === "item";

const LOOK: Record<LobbyFacing, Point> = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

/** Whether `target` is in front of you: within about 50 degrees of where you look, or anywhere ahead with a lower `cos`. */
function faced(target: InteractTarget, pos: Point, facing: LobbyFacing, cos = 0.64): boolean {
  const at = target.rect ? nearestOn(target.rect, pos) : target.pos;
  const d = dist(at, pos);
  if (d < 1) return true;
  const look = LOOK[facing];
  return ((at.x - pos.x) * look.x + (at.y - pos.y) * look.y) / d > cos;
}

const isSocial = (target: InteractTarget) => target.kind === "person" || target.kind === "showcase";

/** Distance from you to a target, as selection sees it; what you face (`facing`) counts as nearer. */
export const targetDistance = (target: InteractTarget, pos: Point, facing: LobbyFacing | null = null): number =>
  dist(target.reach, pos) +
  (isSocial(target)
    ? SOCIAL_BIAS
    : target.kind === "train"
      ? TRAIN_BIAS
      : target.kind === "link"
        ? LINK_BIAS
        : target.kind === "item"
          ? ITEM_BIAS
          : 0) -
  (facing && !isSelfTarget(target) && faced(target, pos, facing) ? FACING_BONUS : 0);

/** The nearest of `targets`; a tie (within half a unit) goes to the lower priority number, then the lower id. */
function nearest(targets: readonly InteractTarget[], pos: Point, facing: LobbyFacing | null): InteractTarget | null {
  let best: InteractTarget | null = null;
  let bestD = Infinity;
  for (const target of targets) {
    const d = targetDistance(target, pos, facing);
    if (!best) {
      best = target;
      bestD = d;
      continue;
    }
    const delta = d - bestD;
    const wins =
      delta < -TIE ||
      (Math.abs(delta) <= TIE &&
        (target.priority < best.priority || (target.priority === best.priority && target.id < best.id)));
    if (wins) {
      best = target;
      bestD = Math.min(d, bestD);
    }
  }
  return best;
}

/**
 * The id to show. The held target (`prev`) stays while it is still listed, unless the best other
 * one is closer by `max(SWITCH_MARGIN, SWITCH_SHARE of its distance)`: two things a few units
 * apart never trade places as you shuffle, but walking up to something clearly closer takes over.
 * `facing` leans the choice toward what you look at.
 */
export function selectTarget(
  prev: string | null,
  targets: readonly InteractTarget[],
  pos: Point,
  facing: LobbyFacing | null = null,
): string | null {
  if (targets.length === 0) return null;
  // Someone waits for an answer: that comes before whatever was offered.
  const urgent = targets.find((target) => target.priority < 0);
  if (urgent) return urgent.id;
  const held = prev ? targets.find((target) => target.id === prev) : undefined;
  const best = nearest(targets, pos, facing);
  if (!held) return best?.id ?? null;
  if (!best || best.id === held.id) return held.id;
  // A wave gives way at once to something to use: only like for like is held on to.
  if (isSocial(held) && !isSocial(best)) return best.id;
  // Turned away from it towards something better: no holding on to what is behind you.
  if (facing && !isSelfTarget(best) && faced(best, pos, facing, 0.3) && !faced(held, pos, facing, 0.3)) return best.id;
  const heldD = targetDistance(held, pos, facing);
  const margin = Math.max(SWITCH_MARGIN, SWITCH_SHARE * dist(held.reach, pos));
  return targetDistance(best, pos, facing) < heldD - margin ? best.id : held.id;
}

/**
 * What E does, as the prompt shows it, in this order: what you keep E down on (`held`), what you picked
 * with Tab or a click (`pinned`), what the pointer is on, the item in your hand (while it is playing on
 * any screen; with a pointer to aim with, `itemFirst`, always), then the nearest thing.
 */
export function chooseTarget(args: {
  targets: readonly InteractTarget[];
  held: string | null;
  pinned: string | null;
  hovered: string | null;
  /** The item is in the middle of a run of presses. */
  running: boolean;
  itemFirst: boolean;
  /** What the nearest-thing rule showed last, for its hysteresis. */
  prev: string | null;
  pos: Point;
  facing: LobbyFacing | null;
}): string | null {
  const { targets } = args;
  for (const id of [args.held, args.pinned, args.hovered])
    if (id !== null && targets.some((target) => target.id === id)) return id;
  const item = args.running || args.itemFirst ? targets.find((target) => target.kind === "item") : undefined;
  return item?.id ?? selectTarget(args.prev, targets, args.pos, args.facing);
}

/** Tab (`dir` 1) and Shift+Tab (-1): the next id in list order, wrapping. Nothing selected starts at the first (or last). */
export function cycle(targets: readonly InteractTarget[], selectedId: string | null, dir: 1 | -1): string | null {
  if (targets.length === 0) return null;
  const at = targets.findIndex((target) => target.id === selectedId);
  if (at < 0) return targets[dir > 0 ? 0 : targets.length - 1]!.id;
  return targets[(at + dir + targets.length) % targets.length]!.id;
}

/**
 * The target a tap at `p` (room units) lands on, or null. Each gets at least `MIN_TARGET_PX` across
 * at the camera's `scale`, so a coffee machine stays tappable zoomed far out. Of several, the
 * nearest centre wins, then priority. People and pets keep their own taps (card, pat) and are skipped.
 */
export function targetAtTap(targets: readonly InteractTarget[], p: Point, scale: number): InteractTarget | null {
  const half = MIN_TARGET_PX / 2 / Math.max(scale, 0.01);
  let best: InteractTarget | null = null;
  let bestD = Infinity;
  for (const target of targets) {
    if (
      target.kind === "person" ||
      target.kind === "showcase" ||
      target.kind === "pet" ||
      target.kind === "train" ||
      isSelfTarget(target)
    )
      continue;
    const r = target.rect;
    const grow = r ? Math.max(0, half - Math.min(r.w, r.h) / 2) : 0;
    const hit = r
      ? p.x >= r.x - grow && p.x <= r.x + r.w + grow && p.y >= r.y - grow && p.y <= r.y + r.h + grow
      : dist(target.pos, p) <= Math.max(target.hit, half);
    if (!hit) continue;
    const centre = r ? { x: r.x + r.w / 2, y: r.y + r.h / 2 } : target.pos;
    const d = dist(centre, p);
    if (!best || d < bestD - TIE || (Math.abs(d - bestD) <= TIE && target.priority < best.priority)) {
      best = target;
      bestD = d;
    }
  }
  return best;
}

/** What a target is drawn as when it is a real thing rather than a place or a gesture (target-glyph.tsx). */
export type GlyphArt = { item: string } | "showcase";
export const glyphArt = (target: InteractTarget): GlyphArt | undefined =>
  target.kind === "item" ? { item: target.item } : target.kind === "showcase" ? "showcase" : undefined;
