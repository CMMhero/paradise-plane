import {
  COSY_ROOMS,
  LOBBY_SHOES,
  type LobbyAvatar,
  type LobbyFacing,
  type LobbyRoomId,
  type LobbyShoes,
  type LockedPart,
  type UnlockField,
} from "@plaza/contracts";
import { PARTS } from "./avatar-parts";
import { easeInOutSine } from "./procedural";

/**
 * The pure parts of the shoe racks and mirrors (world-wardrobe.tsx): which footwear a rack offers,
 * the try-on state of the mirror, the little bend of changing shoes, the slipper auto-swap and the
 * mirror's cost guard. No React, no canvas, no clock of their own, so all of it is tested directly.
 */

// ---------------------------------------------------------------------------------------------
// Footwear
// ---------------------------------------------------------------------------------------------

/** How a rack groups its shelves. Values not listed here (new parts) land in "Everyday". */
const SHELF: Partial<Record<string, "cosy" | "work" | "guest">> = {
  slippers: "cosy",
  flipflops: "cosy",
  sandals: "cosy",
  clogs: "cosy",
  safetyboots: "work",
  boots: "work",
  rainboots: "work",
  guest: "guest",
};
export const SHELF_NAMES = {
  guest: "Guest sandals",
  cosy: "Cosy",
  everyday: "Everyday",
  work: "Work",
} as const;
export type ShelfId = keyof typeof SHELF_NAMES;

export type Footwear = { value: LobbyShoes; label: string; shelf: ShelfId; locked: LockedPart | null };

/**
 * Every shoe the look can wear (read from the parts table, so new footwear shows up on its own),
 * grouped by shelf, with the lock that still shuts it for this person. `none` (the plain shoe) is
 * left out: a rack holds shoes. The one already worn is never locked (grandfathered on save).
 */
export function rackFootwear(worn: LobbyShoes, locked: readonly LockedPart[] = []): Footwear[] {
  const names = PARTS.shoes as Record<string, string>;
  const shut = new Map(locked.filter((part) => part.field === "shoes").map((part) => [part.value, part]));
  const order: ShelfId[] = ["guest", "cosy", "everyday", "work"];
  return LOBBY_SHOES.filter((value) => value !== "none")
    .map((value): Footwear => ({
      value,
      label: names[value] ?? value,
      shelf: SHELF[value] ?? "everyday",
      locked: value === worn ? null : (shut.get(value) ?? null),
    }))
    .sort((a, b) => order.indexOf(a.shelf) - order.indexOf(b.shelf));
}

/** The look with other shoes (and, when given, another shoe colour; null is the style's own). */
export function withShoes(avatar: LobbyAvatar, shoes: LobbyShoes, color?: LobbyAvatar["shoes_color"]): LobbyAvatar {
  return { ...avatar, shoes, shoes_color: color === undefined ? avatar.shoes_color : color };
}

/** The slippers the auto-swap puts on: the cosy part when the parts table has it, else sandals. */
export const SLIPPERS: LobbyShoes = (LOBBY_SHOES as readonly string[]).includes("slippers")
  ? ("slippers" as LobbyShoes)
  : "sandals";

// ---------------------------------------------------------------------------------------------
// Try on (the mirror): preview without saving, then Save or Revert
// ---------------------------------------------------------------------------------------------

export type TryOn = {
  /** What the server has (the look everyone sees). */
  saved: LobbyAvatar;
  /** What the mirror shows. Equal to `saved` when nothing is being tried. */
  draft: LobbyAvatar;
};

export type TryOnAction =
  | { kind: "try"; field: UnlockField; value: string | null }
  | { kind: "look"; look: LobbyAvatar }
  | { kind: "revert" }
  /** The server's look moved (a save here, another tab): keep trying what is not yet saved. */
  | { kind: "saved"; avatar: LobbyAvatar };

export function tryOnReducer(state: TryOn, action: TryOnAction): TryOn {
  switch (action.kind) {
    case "try":
      return { ...state, draft: { ...state.draft, [action.field]: action.value } as LobbyAvatar };
    case "look":
      return { ...state, draft: action.look };
    case "revert":
      return { ...state, draft: state.saved };
    case "saved": {
      const dirty = changedFields(state);
      const draft = { ...action.avatar };
      for (const field of dirty) (draft as Record<string, unknown>)[field] = state.draft[field];
      return { saved: action.avatar, draft };
    }
  }
}

/** The fields the draft changes. */
export function changedFields({ saved, draft }: TryOn): (keyof LobbyAvatar)[] {
  return (Object.keys(draft) as (keyof LobbyAvatar)[]).filter((field) => draft[field] !== saved[field]);
}

/**
 * Whether the draft may be saved: every changed field must be open (or already worn, which the
 * draft would not change). Returns the first shut pick, so the panel can say why.
 */
export function blockedPick(state: TryOn, locked: readonly LockedPart[]): LockedPart | null {
  const shut = new Map(locked.map((part) => [`${part.field}:${part.value}`, part]));
  for (const field of changedFields(state)) {
    const part = shut.get(`${field}:${String(state.draft[field])}`);
    if (part) return part;
  }
  return null;
}

// ---------------------------------------------------------------------------------------------
// The bend of changing shoes, and the mirror's pose
// ---------------------------------------------------------------------------------------------

/** Changing shoes: a 600 ms bend down to the feet and back up. */
export const SHOE_BEND_MS = 600;
/** Looking in the mirror: a quick twist and a hand through the hair. */
export const MIRROR_POSE_MS = 900;

export type Pose = { kind: "shoes" | "mirror"; at: number };

/**
 * The body motion of a pose at `now`, in the same terms as an emote's (lift up, turn in radians
 * round the waist), or null when none plays. The bend leans towards where the person faces and
 * dips a little, eased in and out with a sine so it never pops; the mirror pose sways and bobs.
 */
export function poseMotion(pose: Pose | null, facing: LobbyFacing, now: number): { lift: number; turn: number } | null {
  if (!pose) return null;
  const age = now - pose.at;
  const length = pose.kind === "shoes" ? SHOE_BEND_MS : MIRROR_POSE_MS;
  if (age < 0 || age >= length) return null;
  const t = age / length;
  if (pose.kind === "shoes") {
    // Down over the first 40%, hold, back up over the last 40%.
    const k = t < 0.4 ? easeInOutSine(t / 0.4) : t > 0.6 ? easeInOutSine((1 - t) / 0.4) : 1;
    const side = facing === "left" ? -1 : facing === "right" ? 1 : facing === "up" ? -0.6 : 0.6;
    return { lift: -2.5 * k, turn: 0.42 * side * k };
  }
  const env = Math.sin(t * Math.PI);
  return { lift: Math.abs(Math.sin(t * Math.PI * 2)) * 2.5 * env, turn: Math.sin(t * Math.PI * 3) * 0.14 * env };
}

// ---------------------------------------------------------------------------------------------
// Slippers in the cosy rooms
// ---------------------------------------------------------------------------------------------

/**
 * What the auto-swap does on arriving in `room`: put slippers on in a cosy room (remembering the
 * shoes taken off), put the remembered shoes back on elsewhere, or nothing. `before` is what it
 * remembered last time (null: nothing to put back). Shoes the person changed by hand in between
 * are left alone: it only takes off slippers it put on.
 */
export function slipperStep(
  on: boolean,
  room: LobbyRoomId,
  shoes: LobbyShoes,
  before: LobbyShoes | null,
  slippersOpen = true,
): { put: LobbyShoes; remember: LobbyShoes | null } | null {
  const cosy = COSY_ROOMS.includes(room);
  if (cosy) {
    if (!on || !slippersOpen || shoes === SLIPPERS) return null;
    return { put: SLIPPERS, remember: shoes };
  }
  if (before === null) return null;
  // Changed by hand in the cosy room: forget, and leave the shoes on.
  if (shoes !== SLIPPERS) return { put: shoes, remember: null };
  return { put: before, remember: null };
}

// ---------------------------------------------------------------------------------------------
// The mirror's cost guard
// ---------------------------------------------------------------------------------------------

/** How far from a mirror's spot a person is reflected in it (room units). */
export const REFLECT_RANGE = 170;

/** People a mirror reflects: in front of it (below its frame), within range, at most `max`, nearest first. */
export function reflected<T extends { pos: { x: number; y: number } }>(
  mirror: { x: number; y: number; w: number; h: number; stand: { x: number; y: number } },
  people: readonly T[],
  max = 3,
): T[] {
  const bottom = mirror.y + mirror.h;
  const near: { person: T; d: number }[] = [];
  for (const person of people) {
    if (person.pos.y < bottom) continue;
    const d = Math.hypot(person.pos.x - mirror.stand.x, person.pos.y - mirror.stand.y);
    if (d <= REFLECT_RANGE) near.push({ person, d });
  }
  near.sort((a, b) => a.d - b.d);
  return near.slice(0, max).map((entry) => entry.person);
}

/**
 * Whether a rectangle in room units shows on the canvas under transform `m` (a DOMMatrix-like
 * `a b c d e f`, no rotation). Used to skip mirrors that are off screen.
 */
export function onCanvas(
  m: { a: number; d: number; e: number; f: number },
  rect: { x: number; y: number; w: number; h: number },
  canvas: { width: number; height: number },
): boolean {
  const x0 = m.a * rect.x + m.e;
  const x1 = m.a * (rect.x + rect.w) + m.e;
  const y0 = m.d * rect.y + m.f;
  const y1 = m.d * (rect.y + rect.h) + m.f;
  return (
    Math.max(x0, x1) > 0 && Math.min(x0, x1) < canvas.width && Math.max(y0, y1) > 0 && Math.min(y0, y1) < canvas.height
  );
}

/** The facing a reflection in a wall mirror shows: front and back swap; sides stay (drawn flipped). */
export const reflectedFacing = (facing: LobbyFacing): LobbyFacing =>
  facing === "up" ? "down" : facing === "down" ? "up" : facing === "left" ? "right" : "left";
