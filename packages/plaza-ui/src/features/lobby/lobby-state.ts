import {
  AVATAR_RADIUS,
  BUBBLE_MS,
  EMOTE_GLYPH,
  INTERACTION_GLYPH,
  MAX_SPEED,
  SIT_RANGE,
  type LobbyFacing,
  type LobbyInteraction,
  type LobbyPerson,
  type LobbyRoomDef,
  type LobbyServerEvent,
  type Seat,
} from "@plaza/contracts";

/** Remote people are drawn this far in the past, so there are always two samples to blend. */
export const INTERP_DELAY_MS = 120;
/** An emote floats over a head this long. */
export const EMOTE_MS = 2_000;
/** Our own walking speed, a little under the server's limit so it never trips it. */
export const LOCAL_SPEED = MAX_SPEED * 0.9;
/** Further than this from the server (about a tick plus latency of walking), and the server corrected us. */
export const SNAP_DISTANCE = 56;
const MAX_SAMPLES = 24;

export type Point = { x: number; y: number };
type Sample = { t: number; x: number; y: number };

export type Entry = {
  person: LobbyPerson;
  samples: Sample[];
  bubble: { text: string; until: number } | null;
  /** An emote of theirs, or what someone did to them: drawn as a floating glyph. */
  emote: { glyph: string; until: number } | null;
};

export type LobbyState = {
  room: LobbyRoomDef;
  you: string | null;
  people: Map<string, Entry>;
  mutedUntil: string | null;
};

export type ChatLine = { id: string; sub: string; name: string; text: string; at: string };
export type Interaction = { from: string; to: string; action: LobbyInteraction; fromName: string };

/** What an event changed, so the caller knows which React state to refresh. */
export type Change =
  | "roster"
  | "muted"
  | "motion"
  | "none"
  | { chat: ChatLine }
  | { seatTaken: string }
  | { interaction: Interaction };

export function createLobbyState(room: LobbyRoomDef): LobbyState {
  return { room, you: null, people: new Map(), mutedUntil: null };
}

function bubbleOf(person: LobbyPerson, now: number): Entry["bubble"] {
  if (!person.bubble) return null;
  const until = Math.min(Date.parse(person.bubble.at) + BUBBLE_MS, now + BUBBLE_MS);
  return Number.isFinite(until) && until > now ? { text: person.bubble.text, until } : null;
}

function entryOf(person: LobbyPerson, now: number): Entry {
  return { person, samples: [{ t: now, x: person.x, y: person.y }], bubble: bubbleOf(person, now), emote: null };
}

function pushSample(entry: Entry, now: number, x: number, y: number) {
  entry.samples.push({ t: now, x, y });
  if (entry.samples.length > MAX_SAMPLES) entry.samples.splice(0, entry.samples.length - MAX_SAMPLES);
  entry.person = { ...entry.person, x, y };
}

/** Apply one server event in place. `now` is `Date.now()`; tests pass their own clock. */
export function applyEvent(state: LobbyState, event: LobbyServerEvent, now: number): Change {
  switch (event.kind) {
    case "snapshot":
      state.you = event.you;
      state.mutedUntil = event.muted_until;
      state.people = new Map(event.people.map((person) => [person.sub, entryOf(person, now)]));
      return "roster";
    case "join":
      state.people.set(event.person.sub, entryOf(event.person, now));
      return "roster";
    case "leave":
      return state.people.delete(event.sub) ? "roster" : "none";
    case "update": {
      const entry = state.people.get(event.person.sub);
      if (!entry) {
        state.people.set(event.person.sub, entryOf(event.person, now));
        return "roster";
      }
      const sat = event.person.seat !== null && event.person.seat !== entry.person.seat;
      // Position belongs to ticks and the bubble to chat events, except that sitting down puts a
      // person on the seat at once.
      entry.person = { ...event.person, x: entry.person.x, y: entry.person.y, bubble: entry.person.bubble };
      if (sat) pushSample(entry, now, event.person.x, event.person.y);
      return "roster";
    }
    case "tick": {
      let moved = false;
      for (const move of event.moves) {
        const entry = state.people.get(move.sub);
        if (!entry) continue;
        pushSample(entry, now, move.x, move.y);
        moved = true;
      }
      return moved ? "motion" : "none";
    }
    case "chat": {
      const entry = state.people.get(event.sub);
      if (entry) entry.bubble = { text: event.text, until: now + BUBBLE_MS };
      return { chat: { id: event.id, sub: event.sub, name: event.name, text: event.text, at: event.at } };
    }
    case "emote": {
      const entry = state.people.get(event.sub);
      if (entry) entry.emote = { glyph: EMOTE_GLYPH[event.emote], until: now + EMOTE_MS };
      return "motion";
    }
    case "interact": {
      const glyph = INTERACTION_GLYPH[event.action];
      const from = state.people.get(event.from);
      const to = state.people.get(event.to);
      if (from) from.emote = { glyph, until: now + EMOTE_MS };
      if (to) to.emote = { glyph, until: now + EMOTE_MS };
      return {
        interaction: { from: event.from, to: event.to, action: event.action, fromName: from?.person.name ?? "Someone" },
      };
    }
    case "seat_taken":
      return { seatTaken: event.seat };
    case "muted":
      state.mutedUntil = event.until;
      return "muted";
  }
}

/** Where to draw someone at `now`: blended between the two samples around `now - INTERP_DELAY_MS`. */
export function positionAt(state: LobbyState, sub: string, now: number): Point | null {
  const entry = state.people.get(sub);
  if (!entry) return null;
  const { samples } = entry;
  const first = samples[0]!;
  const last = samples[samples.length - 1]!;
  const target = now - INTERP_DELAY_MS;
  if (target <= first.t) return { x: first.x, y: first.y };
  if (target >= last.t) return { x: last.x, y: last.y };
  for (let i = samples.length - 1; i > 0; i -= 1) {
    const a = samples[i - 1]!;
    const b = samples[i]!;
    if (target >= a.t) {
      const f = (target - a.t) / (b.t - a.t || 1);
      return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
    }
  }
  return { x: last.x, y: last.y };
}

/** True while someone's last samples are still moving, so their feet animate. */
export function isWalking(entry: Entry, now: number): boolean {
  const n = entry.samples.length;
  if (n < 2) return false;
  const a = entry.samples[n - 2]!;
  const b = entry.samples[n - 1]!;
  return now - b.t < 300 + INTERP_DELAY_MS && (a.x !== b.x || a.y !== b.y);
}

/** The newest position the server told us, for reconciling our own avatar. */
export function latestPosition(state: LobbyState, sub: string): Point | null {
  const entry = state.people.get(sub);
  const last = entry?.samples[entry.samples.length - 1];
  return last ? { x: last.x, y: last.y } : null;
}

export function bubbleAt(entry: Entry, now: number): string | null {
  return entry.bubble && entry.bubble.until > now ? entry.bubble.text : null;
}

export function emoteAt(entry: Entry, now: number): { glyph: string; age: number } | null {
  return entry.emote && entry.emote.until > now
    ? { glyph: entry.emote.glyph, age: EMOTE_MS - (entry.emote.until - now) }
    : null;
}

/** The people in the room as a stable list, sorted by name, for the presence list. */
export function rosterOf(state: LobbyState): LobbyPerson[] {
  return [...state.people.values()].map((entry) => entry.person).sort((a, b) => a.name.localeCompare(b.name));
}

export const clampToRoom = ({ walk }: LobbyRoomDef, p: Point): Point => ({
  x: Math.min(walk.maxX, Math.max(walk.minX, p.x)),
  y: Math.min(walk.maxY, Math.max(walk.minY, p.y)),
});

export type Input = {
  /** Direction from keys or the joystick, each -1 to 1. A joystick pushed halfway walks at half speed. */
  dx: number;
  dy: number;
  /** A clicked spot to walk to; ignored while a direction is held. */
  target: Point | null;
};

/** Advance our own avatar by `dtMs`. Returns the new position and the target still to reach. */
export function stepLocal(
  room: LobbyRoomDef,
  pos: Point,
  input: Input,
  dtMs: number,
): { pos: Point; target: Point | null } {
  const reach = (LOCAL_SPEED * dtMs) / 1000;
  const length = Math.hypot(input.dx, input.dy);
  if (length > 0) {
    const scale = reach / Math.max(1, length);
    return { pos: clampToRoom(room, { x: pos.x + input.dx * scale, y: pos.y + input.dy * scale }), target: null };
  }
  if (!input.target) return { pos, target: null };
  const goal = clampToRoom(room, input.target);
  const distance = Math.hypot(goal.x - pos.x, goal.y - pos.y);
  if (distance <= reach) return { pos: goal, target: null };
  return {
    pos: { x: pos.x + ((goal.x - pos.x) / distance) * reach, y: pos.y + ((goal.y - pos.y) / distance) * reach },
    target: goal,
  };
}

/** Which way a step from `a` to `b` faces: the longer axis wins. Null when there was no step. */
export function facingOf(a: Point, b: Point): LobbyFacing | null {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  if (Math.abs(dx) < 0.01 && Math.abs(dy) < 0.01) return null;
  if (Math.abs(dx) >= Math.abs(dy)) return dx > 0 ? "right" : "left";
  return dy > 0 ? "down" : "up";
}

/** Keep our prediction unless the server put us somewhere else (it corrected a move). */
export function reconcile(local: Point, server: Point): Point {
  return Math.hypot(local.x - server.x, local.y - server.y) > SNAP_DISTANCE ? { ...server } : local;
}

/** The seat whose spot is under `p`, generous enough for a fingertip. */
export function seatAt(room: LobbyRoomDef, p: Point, radius = 26): Seat | null {
  let best: Seat | null = null;
  let bestD = radius;
  for (const seat of room.seats) {
    const d = Math.hypot(seat.x - p.x, seat.y - p.y);
    if (d <= bestD) {
      best = seat;
      bestD = d;
    }
  }
  return best;
}

/** Seats someone in the room sits on. */
export function takenSeats(state: LobbyState): Set<string> {
  const taken = new Set<string>();
  for (const entry of state.people.values()) if (entry.person.seat) taken.add(entry.person.seat);
  return taken;
}

/** The nearest free seat within reach of `p`, for the Sit button and the E key. */
export function nearestFreeSeat(state: LobbyState, p: Point): Seat | null {
  const taken = takenSeats(state);
  let best: Seat | null = null;
  let bestD = SIT_RANGE;
  for (const seat of state.room.seats) {
    if (taken.has(seat.id)) continue;
    const d = Math.hypot(seat.x - p.x, seat.y - p.y);
    if (d <= bestD) {
      best = seat;
      bestD = d;
    }
  }
  return best;
}

/** The person drawn under `p`, not counting `except` (you). Their head sits above their feet. */
export function personAt(
  positions: readonly { sub: string; pos: Point }[],
  p: Point,
  except: string | null,
): string | null {
  let best: string | null = null;
  let bestD = AVATAR_RADIUS * 1.8;
  for (const { sub, pos } of positions) {
    if (sub === except) continue;
    const d = Math.hypot(pos.x - p.x, pos.y - AVATAR_RADIUS - p.y);
    if (d <= bestD) {
      best = sub;
      bestD = d;
    }
  }
  return best;
}

export type Camera = { scale: number; x: number; y: number };

/** Below this many CSS pixels per lobby unit, characters get too small to read: the camera zooms in and follows. */
export const MIN_SCALE = 0.78;
export const MAX_SCALE = 1.4;
/** A stage at least this wide (CSS pixels) is a desk screen: characters stay at full size. */
export const DESK_WIDTH = 560;

/**
 * Which part of the room a `view` (CSS pixels) shows. The room covers the view (no empty bands),
 * never zoomed out below `MIN_SCALE`, and centred on `focus` when it does not fit. `x`/`y` is the
 * room point at the view's top-left corner.
 */
export function cameraFor(room: LobbyRoomDef, view: { width: number; height: number }, focus: Point | null): Camera {
  const { width, height } = room.size;
  const cover = Math.max(view.width / width, view.height / height);
  // A wide stage keeps characters at full size and lets the camera roam the bigger rooms.
  const floor = view.width >= DESK_WIDTH ? 1 : MIN_SCALE;
  const scale = Math.min(MAX_SCALE, Math.max(cover, floor));
  const axis = (viewPx: number, size: number, centre: number) => {
    const span = viewPx / scale;
    if (span >= size) return (size - span) / 2;
    return Math.min(size - span, Math.max(0, centre - span / 2));
  };
  const f = focus ?? { x: width / 2, y: height / 2 };
  return { scale, x: axis(view.width, width, f.x), y: axis(view.height, height, f.y) };
}

export const screenToRoom = (camera: Camera, px: number, py: number): Point => ({
  x: camera.x + px / camera.scale,
  y: camera.y + py / camera.scale,
});

/** A joystick pushed from `origin` to `point`, as a direction of length 0 to 1. Small pushes count as none. */
export function joystickVector(origin: Point, point: Point, radius: number): Point {
  const dx = point.x - origin.x;
  const dy = point.y - origin.y;
  const length = Math.hypot(dx, dy);
  if (length < radius * 0.18) return { x: 0, y: 0 };
  const k = Math.min(1, length / radius) / length;
  return { x: dx * k, y: dy * k };
}
