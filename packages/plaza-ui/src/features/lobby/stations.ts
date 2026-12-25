import {
  handsOn,
  inUseRange,
  AVATAR_RADIUS,
  objectKind,
  slideTo,
  useMs,
  type LobbyFacing,
  type LobbyRoomDef,
  type ObjectUse,
  type RoomObject,
  type Seat,
} from "@plaza/contracts";
import { DUST_MS, jumpAge, JUMP_MS } from "./jump";
import { withinReach } from "./figure-draw";
import type { DrawPerson } from "./lobby-draw";
import { clamp01, easeInOutSine, lerp, smoothDamp, smoothstep, spring, type Spring } from "./procedural";

/**
 * Stations: things a person gets on, into or in front of and works with their whole body (a
 * treadmill, a bench, a bag, a games table, a piano, a coffee machine). This file is the engine;
 * the poses and the moving art are registered per object (`gym-props.ts`, `table-stations.ts`,
 * `touch.ts`).
 *
 * Once a frame `placeOnStations` works out who uses what from shared state only (their status, the
 * object's use, where the server says they stand), so every browser places them alike, also one
 * that walked in halfway. Per person it keeps two numbers: `k`, how far they are into the station
 * (0 where they stand .. 1 in it), and `e`, how hard they work (0 still .. 1 at full swing). From
 * those the station's `pose` gives the spot they are drawn at, their lift, turn, hands and feet.
 * `drawn.pos` moves with it, so the name tag, bubble, shadow, pet, tap target and draw order follow.
 *
 * Moving parts live in a `Rig` per object, stepped here and drawn from the same numbers as the
 * hands and feet, so a bar is always in the hands and a pedal under the foot. Cycles run on the
 * room's shared clock (`clock`): each rig falls in step with it, so onlookers see the same rep.
 *
 * Leaving (walking off, a jump, the use running out) runs `k` and `e` back, from wherever they were.
 */

type Ctx = CanvasRenderingContext2D;
type Point = { x: number; y: number };
const TAU = Math.PI * 2;

/** What a station does to a figure. One object per person, reused; `pose` fills it at full mount. */
export type StationPose = {
  /** Where the figure's ground point is drawn, room units. */
  x: number;
  y: number;
  lift: number;
  turn: number;
  facing: LobbyFacing | null;
  crouch: number;
  /** 0 standing .. 1 the seated body. `ownSit`: this alone says so, whatever seat they are on. */
  sit: number;
  ownSit: boolean;
  /** Bowed forward, seen from behind: the head goes down past the shoulders, on the far side of the body. */
  bow: number;
  /** The head alone turned aside, 0..1. */
  look: LobbyFacing | null;
  lookK: number;
  /** Seen from behind, the hands are in front of the body: drawn before it. */
  armsFar: boolean;
  /** Hands go to `lx, ly` and `rx, ry`: offsets from the ground point in the room, or on the body with `handsOnBody`. */
  hands: boolean;
  handsOnBody: boolean;
  lx: number;
  ly: number;
  rx: number;
  ry: number;
  /** Soles go to `lfx, lfy` (the far or screen-left foot) and `rfx, rfy`, in the same two frames. */
  feet: boolean;
  feetOnBody: boolean;
  lfx: number;
  lfy: number;
  rfx: number;
  rfy: number;
  legStretch: number;
  /** On their feet: they come up to this much closer when a hand would not get there. */
  near: number;
  /** A room y below which what they stand behind hides their body (not their arms), or null. */
  cut: number | null;
  /** How much of the floor shadow and your ring shows (none for someone lying on a bench). */
  floor: number;
  /** The work itself takes them along (washing down a car): their feet walk while the spot moves. */
  walks: boolean;
  /** Drawn between the far and the near leg side on (a bike's frame). */
  between: ((ctx: Ctx) => void) | null;
  // Worked out by the engine:
  /** How far the pose has taken hold, 0..1. */
  hold: number;
  /** How far what they hold is in their hands rather than in its place, 0..1 (`hold` unless `mount` says). */
  grip: number;
  /** Their feet are walking them in or out. */
  stepping: boolean;
};

/** The moving parts of one object. What `angle`, `a`, `b` and `mark` mean is up to its station. */
export type Rig = {
  angle: number;
  speed: number;
  a: Spring;
  b: Spring;
  mark: number;
  /** 1 while someone holds the bar or the bell, easing back to 0 as they put it down. */
  grip: number;
  /** Who is on it this frame. */
  users: (Session | null)[];
};

export type Session = {
  def: Station;
  sub: string;
  object: RoomObject;
  slot: number;
  /** Into the station, linear in time, 0..1. */
  k: number;
  /** Effort, 0..1. */
  e: Spring;
  on: boolean;
  claim?: Claim;
  /** Where they stand, without the station. */
  from: Point;
  /** When they got on (this browser's clock), or 0 for someone already on it when we came in. */
  since: number;
  /** Several at one thing stand side by side: how far to the side this one is by now (`abreast`). */
  aside: Spring | null;
  /** Their left hand does the work: they stand to the right of what it goes to. */
  left: boolean;
  /** Walked off while using it: straight out of the pose, whatever they held goes back by itself. */
  dropped: boolean;
  pose: StationPose;
};

/** The room's shared clock and this frame's step, for poses and painters. */
export type Beat = { t: number; dt: number; now: number; still: boolean };

export type Station = {
  /** Where people are drawn while using it, one per place. */
  spots: (object: RoomObject) => readonly Point[];
  mountMs?: number;
  leaveMs?: number;
  /** Fills `p` (already reset, `x`/`y` at the spot) for someone fully on; the engine blends it by `k`. */
  pose: (p: StationPose, s: Session, rig: Rig, beat: Beat) => void;
  /** A server use puts them on it (lobby-machines.ts), until this long after its start; the rest of the kinds go by status. */
  ends?: (use: ObjectUse) => number;
  /** The name tag hangs under their feet: over the head it would cover what they do up there. */
  tagBelow?: boolean;
  /** They get on or into the thing itself (a belt, a stool, a cubicle). Everybody else stays on free floor: `settle`. */
  onto?: boolean;
  /** Out of sight while on it (behind a door): no name tag, and nobody can point at them. */
  veil?: boolean;
  /** After the blend: poses with a mount of their own (sitting down before lying back). */
  mount?: (p: StationPose, s: Session, from: Point) => void;
  step?: (rig: Rig, object: RoomObject, beat: Beat) => void;
  /** Live art under whoever uses it (also drawn with nobody there), then right before and right after them. */
  base?: (ctx: Ctx, object: RoomObject, rig: Rig, beat: Beat) => void;
  under?: (ctx: Ctx, s: Session, rig: Rig, beat: Beat) => unknown;
  over?: (ctx: Ctx, s: Session, rig: Rig, beat: Beat) => unknown;
};

const defs = new Map<string, Station>();
const keyOf = (object: Pick<RoomObject, "kind" | "bind">) => `${object.kind}:${object.bind ?? ""}`;
export const registerStation = (key: string, station: Station) => void defs.set(key, station);
export const stationOf = (object: Pick<RoomObject, "kind" | "bind">): Station | null => defs.get(keyOf(object)) ?? null;

// ---------------------------------------------------------------------------------------------
// Figure space
// ---------------------------------------------------------------------------------------------

/** The body turns about this height (lobby-draw.ts), feet at the origin. */
export const PIVOT = AVATAR_RADIUS * 0.2;
/** The sole of a standing foot. */
export const SOLE = AVATAR_RADIUS * 0.92;

const local = { x: 0, y: 0 };
/** An offset in the room, relative to the ground point, seen from the lifted and turned body. */
function toBody(p: Pick<StationPose, "lift" | "turn">, x: number, y: number): Point {
  const c = Math.cos(p.turn);
  const s = Math.sin(p.turn);
  const dy = y + p.lift - PIVOT;
  local.x = x * c + dy * s;
  local.y = PIVOT - x * s + dy * c;
  return local;
}
const world = { x: 0, y: 0 };
/** The other way: a point on the body in room units. */
export function toRoom(p: StationPose, x: number, y: number): Point {
  const c = Math.cos(p.turn);
  const s = Math.sin(p.turn);
  const dy = y - PIVOT;
  world.x = p.x + x * c - dy * s;
  world.y = p.y + PIVOT + x * s + dy * c - p.lift;
  return world;
}

/** Behind a closed door right now, to everyone but themself. */
export const veiled = (drawn: Pick<DrawPerson, "station" | "isYou">): boolean =>
  !drawn.isYou && drawn.station?.def.veil === true && drawn.station.k > 0.3;

const freshPose = (): StationPose => ({
  x: 0,
  y: 0,
  lift: 0,
  turn: 0,
  facing: null,
  crouch: 0,
  sit: 0,
  ownSit: false,
  bow: 0,
  armsFar: false,
  look: null,
  lookK: 0,
  hands: false,
  handsOnBody: false,
  lx: 0,
  ly: 0,
  rx: 0,
  ry: 0,
  feet: false,
  feetOnBody: false,
  lfx: 0,
  lfy: 0,
  rfx: 0,
  rfy: 0,
  legStretch: 1.15,
  near: 0,
  cut: null,
  floor: 1,
  walks: false,
  between: null,
  hold: 0,
  grip: 0,
  stepping: false,
});

function resetPose(p: StationPose, at: Point) {
  p.x = at.x;
  p.y = at.y;
  p.lift = p.turn = p.crouch = p.sit = p.bow = 0;
  p.ownSit = p.armsFar = false;
  p.look = null;
  p.lookK = 0;
  p.facing = null;
  p.hands = p.handsOnBody = p.feet = p.feetOnBody = false;
  p.legStretch = 1.15;
  p.near = 0;
  p.cut = null;
  p.floor = 1;
  p.walks = false;
  p.between = null;
}

// ---------------------------------------------------------------------------------------------
// Who is on what
// ---------------------------------------------------------------------------------------------

/** From this close to its spot you count as on a station; a walk to it ends on the spot itself. */
const ON = 26;
/** You keep it until you are this far (nudged by a correction, not walking). */
const OFF = 44;
const MOUNT_MS = 520;
const LEAVE_MS = 320;
/** Walking off never takes longer than this, however long putting things back would. */
const WALK_OFF_MS = 380;

type Walker = {
  session: Session | null;
  /** The use they hopped or walked out of. */
  blocked: string;
  /** The use they are on. */
  ticket: string;
  /** The machine they just finished on and still stand at. */
  done: RoomObject | null;
  seen: number;
  x: number;
  y: number;
};
const walkers = new Map<string, Walker>();
const rigs = new Map<string, Rig>();
const beat: Beat = { t: 0, dt: 0, now: 0, still: false };
let floor: LobbyRoomDef | null = null;
let roomId = "";
let frameNo = 0;

export const freshRig = (): Rig => ({
  angle: 0,
  speed: 0,
  a: spring(0),
  b: spring(0),
  mark: -1,
  grip: 0,
  users: [],
});
const IDLE = freshRig();

function rigOf(object: RoomObject): Rig {
  let rig = rigs.get(object.id);
  if (!rig) rigs.set(object.id, (rig = freshRig()));
  return rig;
}

/** Stations held open by something other than a server use: a panel (the arcade, the keyboard) or a touch. */
type Claim = { object: string; until: number; def?: Station };
const claims = new Map<string, Claim>();
export const claimStation = (sub: string, object: string, until: number, def?: Station) =>
  void claims.set(sub, { object, until, def });
export function releaseStation(sub: string, object: string) {
  if (claims.get(sub)?.object === object) claims.delete(sub);
}

/** A person may stand a little off the exact spot of the place they use. */
function placeAt(object: RoomObject, at: Point, reach: number): number {
  const spots = object.spots ?? [object.stand];
  let best = -1;
  let bestD = reach;
  for (let i = 0; i < spots.length; i++) {
    const d = Math.hypot(spots[i]!.x - at.x, spots[i]!.y - at.y);
    if (d < bestD) {
      best = i;
      bestD = d;
    }
  }
  return best;
}

type Find = { def: Station; object: RoomObject; slot: number; ticket: string } | null;

/** Kinds the status puts you on; the pretend machines go by the use itself, from anywhere in its reach. */
const BY_STATUS: ReadonlySet<string> = new Set(["exercise", "play"]);
const FAR = 76;

/** What `drawn` uses right now, from what the room shares about them. */
function using(
  room: LobbyRoomDef,
  drawn: DrawPerson,
  held: Session | null,
  objects: ReadonlyMap<string, ObjectUse> | undefined,
  now: number,
): Find {
  const { person } = drawn.entry;
  if (drawn.ride || drawn.carrying) return null;
  if (person.seat !== null) return seatStation(room, drawn, now);
  if (drawn.walking) return null;
  const claim = claims.get(person.sub);
  if (claim) {
    const object = claim.until > now ? room.objects.find((one) => one.id === claim.object) : undefined;
    const def = object && (claim.def ?? stationOf(object));
    // Whoever has got away from the thing since does not go back to it when they stop.
    const there = !claim.def || (object && placeAt(object, drawn.pos, FAR) >= 0);
    if (def && there) return { def, object, slot: 0, ticket: `claim:${claim.object}` };
    claims.delete(person.sub);
  }
  if (objects)
    for (const [id, use] of objects) {
      if (use.by !== person.sub || use.until <= now) continue;
      const object = room.objects.find((one) => one.id === id);
      const def = object && !BY_STATUS.has(object.kind) ? stationOf(object) : null;
      if (!object || !def || placeAt(object, drawn.pos, FAR) < 0) continue;
      if (def.ends && now > use.until - useMs(object.kind, use.choice) + def.ends(use)) continue;
      return { def, object, slot: 0, ticket: `use:${use.until}` };
    }
  const { status } = person;
  if (!status || (status.kind !== "workout" && status.kind !== "playing")) return null;
  if (Date.parse(status.until) <= now) return null;
  for (const object of room.objects) {
    if (object.kind !== "exercise" && object.kind !== "play") continue;
    const slot = placeAt(object, drawn.pos, held?.object === object ? OFF : ON);
    const def = slot < 0 ? null : stationOf(object);
    if (!def) continue;
    const use = objects?.get(object.id);
    if (objectKind(object.kind).exclusive && use && use.until > now && use.by !== person.sub) continue;
    return { def, object, slot, ticket: "status" };
  }
  return null;
}

// Seats people do something on (typing at a desk, praying on a rug): seat-stations.ts registers them.
type SeatRule = (room: LobbyRoomDef, seat: Seat, drawn: DrawPerson, now: number) => Station | null;
let seatRule: SeatRule | null = null;
export const registerSeatStations = (rule: SeatRule) => void (seatRule = rule);
/** A seat as the object of a session: a point with nothing painted. */
const seatObjects = new WeakMap<Seat, RoomObject>();
function seatStation(room: LobbyRoomDef, drawn: DrawPerson, now: number): Find {
  const { seat: id } = drawn.entry.person;
  const seat = room.seats.find((one) => one.id === id);
  const def = seat && seatRule?.(room, seat, drawn, now);
  if (!seat || !def) return null;
  let object = seatObjects.get(seat);
  if (!object) {
    const { x, y } = seat;
    seatObjects.set(seat, (object = { id: `seat:${seat.id}`, kind: "prop", x, y, w: 0, h: 0, stand: { x, y } }));
  }
  return { def, object, slot: 0, ticket: "seat" };
}

export type StationScene = {
  room: LobbyRoomDef;
  objects?: ReadonlyMap<string, ObjectUse>;
  now: number;
  /** The clock everyone in the room shares, ms (interp.ts's render time). */
  clock: number;
  dtMs: number;
  reducedMotion: boolean;
};

/**
 * Puts everyone who uses a station on it: `pos` becomes where they are drawn and `station` how.
 * Call once a frame, after riders are placed and before anything reads `pos`.
 */
export function placeOnStations(people: DrawPerson[], scene: StationScene): void {
  const { room, now } = scene;
  if (room.id !== roomId) {
    roomId = room.id;
    resetStations();
  }
  floor = room;
  frameNo += 1;
  beat.t = scene.reducedMotion ? 0 : scene.clock / 1000;
  beat.dt = Math.min(0.1, Math.max(0, scene.dtMs / 1000));
  beat.now = now;
  beat.still = scene.reducedMotion;
  for (const rig of rigs.values()) rig.users.length = 0;
  for (const drawn of people) {
    const { sub } = drawn.entry.person;
    let w = walkers.get(sub);
    const isNew = !w;
    if (!w)
      walkers.set(
        sub,
        (w = { session: null, blocked: "", ticket: "", done: null, seen: 0, x: drawn.pos.x, y: drawn.pos.y }),
      );
    w.seen = frameNo;
    let found = using(room, drawn, w.session, scene.objects, now);
    // A hop gets you off until you use something again.
    const ticket = found
      ? `${found.object.id}:${found.ticket.startsWith("use:") ? found.ticket : (drawn.entry.person.status?.until ?? found.ticket)}`
      : "";
    // A long way up on a jetpack counts no longer than a plain hop.
    if ((jumpAge(sub, now) ?? Infinity) <= JUMP_MS + DUST_MS && w.session) w.blocked = ticket || w.blocked;
    // Walked off in the middle: stopping again near by does not pull them back to it.
    if (drawn.walking && w.session?.on) {
      if (claims.get(sub)?.def) claims.delete(sub);
      else if (w.ticket.includes(":use:")) w.blocked = w.ticket;
    }
    if (found) w.ticket = ticket;
    if (found && ticket === w.blocked) found = null;
    // Any number may touch a thing at once; a machine has its places.
    const places = found && !claims.get(sub)?.def ? rigOf(found.object).users : null;
    // One person per place: whoever is on it already, else whoever comes first.
    if (found && places?.[found.slot] && places[found.slot] !== w.session) found = null;
    let s = w.session;
    if (found && (!s || s.object !== found.object || s.slot !== found.slot || s.def !== found.def)) {
      // Straight from one station to the next: the first lets go before the second takes hold.
      if (!s || s.k <= 0) {
        s = w.session = {
          def: found.def,
          sub,
          object: found.object,
          slot: found.slot,
          // Someone already at it when we walked in is simply there.
          k: isNew ? 1 : 0,
          e: spring(isNew ? 1 : 0),
          on: true,
          from: { x: 0, y: 0 },
          since: isNew ? 0 : now,
          aside: null,
          left: false,
          dropped: false,
          pose: freshPose(),
        };
      } else found = null;
    }
    if (!s) {
      w.x = drawn.pos.x;
      w.y = drawn.pos.y;
      continue;
    }
    s.on = found !== null;
    // The same thing touched again before the hand was back: the gesture starts over from there.
    const claim = claims.get(sub);
    if (claim?.def && claim !== s.claim) {
      if (s.claim && s.on) s.since = now;
      s.claim = claim;
    }
    advance(s, drawn.walking);
    if (s.k <= 0 && !s.on) {
      // A set that ran its course, not one they walked or hopped away from.
      if (s.object.kind === "exercise" && !drawn.walking && !w.blocked) w.done = s.object;
      w.session = null;
      drawn.station = undefined;
      continue;
    }
    s.from.x = drawn.pos.x;
    s.from.y = drawn.pos.y;
    const rig = rigOf(s.object);
    if (s.def === stationOf(s.object)) rig.users[s.slot] = s;
    drawn.station = s;
  }
  // Everyone is on their place now, so two players at a table see each other.
  for (const drawn of people)
    if (drawn.station) settle(drawn.station, rigOf(drawn.station.object), drawn, walkers.get(drawn.entry.person.sub)!);
  if (walkers.size > people.length) for (const [sub, w] of walkers) if (w.seen !== frameNo) walkers.delete(sub);
  for (const object of room.objects) {
    const rig = rigs.get(object.id);
    if (!rig) continue;
    let grip = 0;
    for (const s of rig.users) if (s && !s.dropped) grip = Math.max(grip, s.pose.grip);
    // Let go in passing, a bar still settles back onto its hooks.
    rig.grip = grip >= rig.grip ? grip : Math.max(grip, rig.grip - beat.dt / 0.3);
    if (beat.still) rig.grip = grip;
    stationOf(object)?.step?.(rig, object, beat);
  }
}

function advance(s: Session, walking: boolean) {
  const { def } = s;
  if (beat.still) {
    s.k = s.on ? 1 : 0;
    s.e.x = s.k;
    s.e.v = 0;
    return;
  }
  smoothDamp(s.e, s.on && s.k >= 1 ? 1 : 0, s.on ? 0.35 : 0.12, beat.dt);
  if (!s.on && walking && s.k > 0.95) s.dropped = true;
  else if (s.on) s.dropped = false;
  if (s.on) s.k = Math.min(1, s.k + (beat.dt * 1000) / (def.mountMs ?? MOUNT_MS));
  // Standing up from it, the weight goes down first; walking off, everything lets go at once.
  else if (walking || s.e.x < 0.25)
    s.k = Math.max(
      0,
      s.k - (beat.dt * 1000) / (walking ? Math.min(WALK_OFF_MS, def.leaveMs ?? LEAVE_MS) : (def.leaveMs ?? LEAVE_MS)),
    );
}

/** Free floor on the way from `from` straight to `to`: everything solid is gone round or stopped at. */
export const onFloor = (from: Point, to: Point): Point => (floor ? slideTo(floor, from, to) : to);

/** Their feet this far apart, two people do not overlap. */
const ABREAST = 32;
/**
 * How far to the side of the thing `s` stands: `alone` with nobody else at it. Several share the side they came
 * from in the order they stand in, which every screen knows, and make room as one comes or goes.
 */
export function abreast(s: Session, alone: number): number {
  const { object, from } = s;
  const middle = object.y + object.h / 2;
  const behind = from.y < middle;
  let before = 0;
  let after = 0;
  for (const w of walkers.values()) {
    const one = w.session;
    if (!one || one === s || !one.on || one.object !== object || one.from.y < middle !== behind) continue;
    if (one.from.x < from.x || (one.from.x === from.x && one.sub < s.sub)) before += 1;
    else after += 1;
  }
  const want = before + after === 0 ? alone : ((before - after) / 2) * ABREAST;
  if (!s.aside || beat.still) s.aside = spring(want);
  else if (s.on) smoothDamp(s.aside, want, 0.12, beat.dt);
  return s.aside.x;
}

/** Steps toward what the hands go to, as far as the hand that falls shortest needs. */
function comeNear(p: StationPose, facing: LobbyFacing, hold: number) {
  let dx = 0;
  let dy = 0;
  for (const slot of [0, 1] as const) {
    const q = toBody(p, slot ? p.rx : p.lx, slot ? p.ry : p.ly);
    const { x, y } = q;
    withinReach(q, slot, facing, false, p.crouch);
    if (Math.hypot(x - q.x, y - q.y) <= Math.hypot(dx, dy)) continue;
    dx = x - q.x;
    dy = y - q.y;
  }
  const far = Math.hypot(dx, dy);
  if (far === 0) return;
  const k = Math.min(1, p.near / far) * hold;
  dx *= k;
  dy *= k;
  p.x += dx;
  p.y += dy;
  p.lx -= dx;
  p.rx -= dx;
  p.ly -= dy;
  p.ry -= dy;
}

/** Puts the pose's ground point on the floor `from` leads to, with the hands and feet still where they were in the room. */
function keepOnFloor(p: StationPose, from: Point) {
  const at = onFloor(from, p);
  const dx = p.x - at.x;
  const dy = p.y - at.y;
  if (dx === 0 && dy === 0) return;
  p.x = at.x;
  p.y = at.y;
  if (p.hands && !p.handsOnBody) {
    p.lx += dx;
    p.rx += dx;
    p.ly += dy;
    p.ry += dy;
  }
  if (p.feet && !p.feetOnBody) {
    p.lfx += dx;
    p.rfx += dx;
    p.lfy += dy;
    p.rfy += dy;
  }
}

function settle(s: Session, rig: Rig, drawn: DrawPerson, w: Walker) {
  const { def } = s;
  const p = s.pose;
  const from = drawn.pos;
  s.from.x = from.x;
  s.from.y = from.y;
  resetPose(p, def.spots(s.object)[s.slot] ?? s.object.stand);
  def.pose(p, s, rig, beat);
  const place = beat.still ? s.k : easeInOutSine(s.k / 0.7);
  const hold = beat.still ? s.k : smoothstep((s.k - 0.3) / 0.7);
  p.hold = p.grip = hold;
  p.x = lerp(from.x, p.x, place);
  p.y = lerp(from.y, p.y, place);
  p.lift *= hold;
  p.turn *= hold;
  p.crouch *= hold;
  p.sit *= hold;
  p.bow *= hold;
  p.floor = lerp(1, p.floor, hold);
  def.mount?.(p, s, from);
  if (p.hands && !p.handsOnBody && p.near > 0) comeNear(p, p.facing ?? drawn.facing, hold);
  if (!def.onto && drawn.entry.person.seat === null) keepOnFloor(p, from);
  if (p.hands && !p.handsOnBody) {
    let q = toBody(p, p.lx, p.ly);
    p.lx = q.x;
    p.ly = q.y;
    q = toBody(p, p.rx, p.ry);
    p.rx = q.x;
    p.ry = q.y;
  }
  // One place for every seat and machine: nothing further off than an arm is long is reached for, so what is
  // drawn in the hand (`toRoom` of these) stays in it.
  if (p.hands) {
    const facing = p.facing ?? drawn.facing;
    const seated = p.sit >= 0.8 || (!p.ownSit && drawn.entry.person.seat !== null);
    local.x = p.lx;
    local.y = p.ly;
    withinReach(local, 0, facing, seated, p.crouch);
    p.lx = local.x;
    p.ly = local.y;
    local.x = p.rx;
    local.y = p.ry;
    withinReach(local, 1, facing, seated, p.crouch);
    p.rx = local.x;
    p.ry = local.y;
  }
  if (p.feet && !p.feetOnBody) {
    let q = toBody(p, p.lfx, p.lfy);
    p.lfx = q.x;
    p.lfy = q.y;
    q = toBody(p, p.rfx, p.rfy);
    p.rfx = q.x;
    p.rfy = q.y;
  }
  const pace = beat.dt > 0 ? Math.hypot(p.x - w.x, p.y - w.y) / beat.dt : 0;
  p.stepping = !beat.still && (hold < 0.5 || p.walks) && pace > 22;
  w.x = p.x;
  w.y = p.y;
  drawn.pos = { x: p.x, y: p.y };
  if (p.facing && (s.on || hold > 0.6)) drawn.facing = p.facing;
}

// ---------------------------------------------------------------------------------------------
// Drawing
// ---------------------------------------------------------------------------------------------

/** The object's live art under everyone (called by its object handler). */
export function drawStationBase(ctx: Ctx, object: RoomObject) {
  stationOf(object)?.base?.(ctx, object, rigs.get(object.id) ?? IDLE, beat);
}
/** The parts just behind (`under`) or in front of (`over`) the person using it. */
export function drawStationPart(ctx: Ctx, drawn: DrawPerson, part: "under" | "over") {
  const s = drawn.station;
  if (s) s.def[part]?.(ctx, s, rigOf(s.object), beat);
}

// ---------------------------------------------------------------------------------------------
// Motion helpers
// ---------------------------------------------------------------------------------------------

/**
 * Turns `rig.angle` at `rate` rad/s times `drive` (0..1), spinning up and coasting down, and pulls
 * it into step with the shared clock while driven, so the same pedal is up on every screen.
 */
export function turnRig(rig: Rig, rate: number, drive: number, b: Beat, coast = 0.5) {
  if (b.still) {
    rig.speed = 0;
    return;
  }
  const target = rate * drive;
  rig.speed += (target - rig.speed) * (1 - Math.exp(-b.dt / (target > rig.speed ? 0.12 : coast)));
  if (drive <= 0 && rig.speed < 0.05) rig.speed = 0;
  rig.angle += rig.speed * b.dt;
  if (drive > 0.9) {
    const off = rate * b.t - rig.angle;
    const wrapped = off - Math.round(off / TAU) * TAU;
    rig.angle += wrapped * Math.min(1, b.dt * 1.6);
  }
  if (rig.angle > 1e5) rig.angle -= Math.floor(rig.angle / TAU) * TAU;
}

/** The effort of whoever is in `slot`, 0 with nobody there. */
export const effort = (rig: Rig, slot = 0): number => clamp01(rig.users[slot]?.e.x ?? 0);

/** 0..1 through a cycle of `period` seconds on the shared clock. */
export const cycle = (t: number, period: number): number => {
  const u = t / period;
  return u - Math.floor(u);
};

// ---------------------------------------------------------------------------------------------
// Walking up to one, and making room
// ---------------------------------------------------------------------------------------------

/**
 * Where to walk before using `object` from `from`: its spot, or for a table the nearest place
 * nobody stands at. The spot is part of the use: the server and everyone else see you walk to it.
 * With somebody at the stand already you stop beside them, where `room` has the floor for it.
 */
export function useSpot(object: RoomObject, from: Point, others: readonly Point[] = [], room?: LobbyRoomDef): Point {
  if (!object.spots) {
    const { stand } = object;
    const by = (p: Point, at: Point, reach: number) => Math.hypot(p.x - at.x, p.y - at.y) < reach;
    // Whoever is at the thing is drawn a step up from where they stand, and comes back to it.
    const users = [...walkers.values()].flatMap(({ session: s }) =>
      s?.object === object && !by(s.from, from, 1) ? [s.from] : [],
    );
    const near = (at: Point) =>
      others.some((p) => by(p, at, AVATAR_RADIUS)) || users.some((p) => by(p, at, AVATAR_RADIUS));
    if (!room || needsSpot(object) || !near(stand)) return stand;
    const side = from.x < stand.x ? -1 : 1;
    for (const dx of [side * ABREAST, -side * ABREAST]) {
      const at = { x: stand.x + dx, y: stand.y };
      const got = slideTo(room, stand, at);
      if (got.x === at.x && got.y === at.y && inUseRange(object, at) && !near(at)) return at;
    }
    return stand;
  }
  let best = object.stand;
  let bestD = Infinity;
  for (const spot of object.spots) {
    const taken = others.some((p) => Math.hypot(p.x - spot.x, p.y - spot.y) < AVATAR_RADIUS);
    const d = Math.hypot(spot.x - from.x, spot.y - from.y) + (taken ? 1e4 : 0);
    if (d < bestD) {
      best = spot;
      bestD = d;
    }
  }
  return best;
}

/** Whether using `object` starts on its exact spot (you walk there first) rather than from anywhere in reach. */
export const needsSpot = (object: RoomObject): boolean => {
  const key = keyOf(object);
  return object.kind === "exercise" || object.kind === "play" || (WALK_TO.has(key) && defs.has(key));
};
const WALK_TO: ReadonlySet<string> = new Set(["prop:arcade", "prop:piano"]);

/** Someone else runs `object` now, so walking onto it would put two people in one place. */
export const takenByOther = (object: RoomObject, use: ObjectUse | undefined, you: string | null, now: number) =>
  use !== undefined && use.by !== you && handsOn(object.kind, use, now);

/**
 * Where to step to when you stand idle on a one-person machine: someone else is using it, or your own
 * set just ran out (so you leave it free). Null when you are in nobody's way.
 */
export function stepAside(
  room: LobbyRoomDef,
  self: Point,
  you: string | null,
  objects: ReadonlyMap<string, ObjectUse> | undefined,
  now: number,
): Point | null {
  const w = you ? walkers.get(you) : undefined;
  const done = w?.done;
  if (w) w.done = null;
  if (done && Math.hypot(done.stand.x - self.x, done.stand.y - self.y) <= AVATAR_RADIUS) return exitOf(room, done);
  if (!objects || objects.size === 0) return null;
  for (const object of room.objects) {
    if (object.kind !== "exercise") continue;
    if (Math.hypot(object.stand.x - self.x, object.stand.y - self.y) > AVATAR_RADIUS) continue;
    if (takenByOther(object, objects.get(object.id), you, now)) return exitOf(room, object);
  }
  return null;
}

/** In front of a machine, clear of it and of its user. */
export const exitOf = (room: LobbyRoomDef, object: RoomObject): Point => ({
  x: object.stand.x,
  y: Math.min(room.walk.maxY, Math.max(object.y + object.h, object.stand.y) + AVATAR_RADIUS * 1.6),
});

/** Whether `sub` is on a station here right now, and which (tests, the workout hold). */
export const stationNow = (sub: string): Session | null => walkers.get(sub)?.session ?? null;
/** Forgets everyone and every rig (a new room, tests). */
export function resetStations() {
  walkers.clear();
  rigs.clear();
  for (const [sub, claim] of claims) if (claim.until <= beat.now) claims.delete(sub);
}
