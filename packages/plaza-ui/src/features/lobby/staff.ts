import {
  planPath,
  roomById,
  seatOf,
  type LobbyAvatar,
  type LobbyFacing,
  type LobbyPerson,
  type LobbyRoomDef,
  type LobbyRoomId,
} from "@plaza/contracts";
import { createTrack } from "./interp";
import type { DrawPerson } from "./lobby-draw";
import { EMOTE_MS } from "./lobby-state";
import { GUARD_LOOK, OPERATOR_LOOK } from "./npc-looks";
import { detour, goRound, type Detour } from "./npc-way";
import { hash1, lerp, noise1, smoothstep } from "./procedural";
import type { PairPose } from "./together";

/**
 * The building's own people who get about: the guard at the security desk and the operator of the server room.
 * They are figures like everybody else, drawn by the players' own path (`drawCharacter`), so they sit down, get
 * up, walk and breathe as players do; they are in nobody's list, have no name tag and cannot be tapped.
 *
 * Their day is a loop on the shared clock (`staffAt`): a spell at the desk, up from the chair, a short round with
 * a stop at each thing to see to, and back. Every browser shows the same. Only what they do about people is this
 * browser's: they turn to whoever comes near, and greet them once a visit. Reduced motion keeps them in their chair.
 */

type Point = { x: number; y: number };
/** What they do while they stay somewhere. */
export type StaffAct = "type" | "watch" | "drink" | "stretch" | "look" | "radio" | "check";
type Stop = { at: Point; facing: LobbyFacing; act: StaffAct; ms: number };
export type Staff = {
  id: string;
  room: LobbyRoomId;
  seat: string;
  look: LobbyAvatar;
  /** What they do in the chair, in turn, before each round. */
  desk: readonly { act: StaffAct; ms: number }[];
  round: readonly Stop[];
  greet: "salute" | "wave";
  /** Where the hands lie on the desk, figure space. */
  hands: Point;
  /** How far their loop runs ahead of the clock, ms. */
  offset: number;
};

export const STAFF: readonly Staff[] = [
  {
    id: "npc:guard",
    room: "hallway",
    seat: "guard-1",
    look: GUARD_LOOK,
    desk: [
      { act: "watch", ms: 9_000 },
      { act: "type", ms: 5_000 },
      { act: "watch", ms: 7_000 },
      { act: "drink", ms: 5_200 },
      { act: "watch", ms: 8_000 },
      { act: "stretch", ms: 3_600 },
      { act: "type", ms: 6_000 },
    ],
    round: [
      { at: { x: 880, y: 540 }, facing: "down", act: "look", ms: 5_500 },
      { at: { x: 1130, y: 640 }, facing: "left", act: "radio", ms: 5_000 },
      { at: { x: 880, y: 660 }, facing: "up", act: "look", ms: 4_500 },
    ],
    greet: "salute",
    hands: { x: 6.2, y: 9.5 },
    offset: 0,
  },
  {
    id: "npc:operator",
    room: "server",
    seat: "operator-1",
    look: OPERATOR_LOOK,
    desk: [
      { act: "type", ms: 11_000 },
      { act: "watch", ms: 5_000 },
      { act: "type", ms: 9_000 },
      { act: "stretch", ms: 3_600 },
      { act: "type", ms: 8_000 },
      { act: "drink", ms: 5_200 },
      { act: "type", ms: 7_000 },
    ],
    round: [
      { at: { x: 140, y: 200 }, facing: "up", act: "check", ms: 6_000 },
      { at: { x: 330, y: 330 }, facing: "right", act: "check", ms: 6_500 },
      { at: { x: 330, y: 470 }, facing: "right", act: "look", ms: 3_500 },
    ],
    greet: "wave",
    hands: { x: 5.6, y: -3 },
    offset: 23_000,
  },
];

/** An easy walk, units per second. */
const PACE = 62;
/** Getting up from the chair and down into it: they stand by it this long. */
const RISE_MS = 700;

type Part =
  | { kind: "sit"; from: number; to: number; act: StaffAct }
  | { kind: "stay"; from: number; to: number; at: Point; facing: LobbyFacing; act: StaffAct | null }
  | { kind: "walk"; from: number; to: number; a: Point; b: Point };
type Day = { parts: Part[]; ms: number };
const days = new Map<string, Day>();

const facingOf = (a: Point, b: Point): LobbyFacing =>
  Math.abs(b.x - a.x) > Math.abs(b.y - a.y) * 0.9 ? (b.x > a.x ? "right" : "left") : b.y > a.y ? "down" : "up";

/** One loop of their day, worked out once from the room as it is. */
export function dayOf(def: Staff): Day {
  const known = days.get(def.id);
  if (known) return known;
  const room = roomById(def.room);
  const seat = seatOf(room, def.seat)!;
  const parts: Part[] = [];
  let t = 0;
  const add = (part: Part) => {
    parts.push(part);
    t = part.to;
  };
  for (const { act, ms } of def.desk) add({ kind: "sit", from: t, to: t + ms, act });
  let here: Point = { x: seat.x, y: seat.y };
  add({ kind: "stay", from: t, to: t + RISE_MS, at: here, facing: seat.facing, act: null });
  const go = (to: Point) => {
    for (const next of planPath(room, here, to)) {
      const ms = (Math.hypot(next.x - here.x, next.y - here.y) / PACE) * 1000;
      if (ms > 1) add({ kind: "walk", from: t, to: t + ms, a: here, b: next });
      here = next;
    }
  };
  for (const stop of def.round) {
    go(stop.at);
    add({ kind: "stay", from: t, to: t + stop.ms, at: here, facing: stop.facing, act: stop.act });
  }
  go({ x: seat.x, y: seat.y });
  // Beside the chair, or where the way to it ends; then into it.
  if (Math.hypot(here.x - seat.x, here.y - seat.y) > 0.5)
    add({
      kind: "walk",
      from: t,
      to: t + (Math.hypot(here.x - seat.x, here.y - seat.y) / PACE) * 1000,
      a: here,
      b: { x: seat.x, y: seat.y },
    });
  const day = { parts, ms: t };
  days.set(def.id, day);
  return day;
}

export type StaffNow = {
  x: number;
  y: number;
  facing: LobbyFacing;
  walking: boolean;
  seated: boolean;
  act: StaffAct | null;
  /** How far into the act they are, and how long it lasts, ms. */
  into: number;
  ms: number;
};

/** Where `def` is at `now` and what they are doing. Pure: every browser agrees. */
export function staffAt(def: Staff, now: number, out: StaffNow): StaffNow {
  const { parts, ms } = dayOf(def);
  const t = (((now + def.offset) % ms) + ms) % ms;
  let i = 0;
  while (i < parts.length - 1 && t >= parts[i]!.to) i++;
  const p = parts[i]!;
  out.into = t - p.from;
  out.ms = p.to - p.from;
  out.walking = p.kind === "walk";
  out.seated = p.kind === "sit";
  out.act = p.kind === "walk" ? null : p.act;
  if (p.kind === "walk") {
    const k = out.into / out.ms;
    out.x = lerp(p.a.x, p.b.x, k);
    out.y = lerp(p.a.y, p.b.y, k);
    out.facing = facingOf(p.a, p.b);
  } else if (p.kind === "stay") {
    out.x = p.at.x;
    out.y = p.at.y;
    out.facing = p.facing;
  } else {
    const seat = seatOf(roomById(def.room), def.seat)!;
    out.x = seat.x;
    out.y = seat.y;
    out.facing = seat.facing;
  }
  return out;
}

// ---------------------------------------------------------------------------------------------
// What their hands do

const windowed = (at: number, ms: number, ramp: number) => smoothstep(at / ramp) * smoothstep((ms - at) / ramp);

/** Puts `pose` to what they do at `now`. */
function poseAct(def: Staff, at: StaffNow, now: number, pose: PairPose) {
  const { act, into, ms } = at;
  const { hands } = pose.own;
  const { x, y } = def.hands;
  pose.hands = undefined;
  pose.gesture = null;
  if (act === null) return;
  if (at.seated) {
    pose.hands = hands;
    // Both at rest on the desk; what is done moves them from there.
    hands.lx = -x;
    hands.rx = x;
    hands.ly = hands.ry = y;
    if (act === "type") {
      const slot = Math.floor(now / 1_700);
      const burst = smoothstep((now - slot * 1_700) / 150) * smoothstep((1_500 - (now - slot * 1_700)) / 160);
      const on = burst * (hash1(slot % 9_973) > 0.25 ? 1 : 0);
      hands.lx += noise1(now / 300, 5) * 1.6 * on;
      hands.rx += noise1(now / 260, 9) * 1.6 * on;
      hands.ly -= Math.max(0, Math.sin(now / 60)) * 1.7 * on;
      hands.ry -= Math.max(0, Math.sin(now / 53 + 1.4)) * 1.7 * on;
    } else if (act === "watch") {
      // One hand on the mouse, small moves and a click.
      hands.rx += noise1(now / 900, 3) * 2.2;
      hands.ry += noise1(now / 1_100, 4) * 0.8;
      hands.lx = -3.4;
    } else if (act === "drink") {
      // The cup and the sips are the players' own (drink-hand.ts), from the status they get in `staffIn`.
      pose.hands = undefined;
    } else if (act === "stretch") reachUp(hands, x, y, windowed(into, ms, 1_000), into);
    return;
  }
  if (act === "stretch") {
    pose.hands = hands;
    return reachUp(hands, 8, 4, windowed(into, ms, 1_000), into);
  }
  if (act === "radio") {
    // Up to the mouth, a word, down to listen, and once more.
    const talk = Math.max(windowed(into, ms * 0.42, 420), windowed(into - ms * 0.52, ms * 0.36, 420));
    if (talk < 0.02) return;
    pose.hands = hands;
    hands.lx = lerp(-10.5, -5.4, talk);
    hands.ly = lerp(3, -9.2, talk);
    hands.rx = 9.6;
    hands.ry = 4;
  } else if (act === "check") {
    // A finger down the row of lights, a tap, the next one.
    const k = windowed(into, ms, 600);
    const row = Math.floor(into / 1_150);
    const tap = Math.max(0, Math.sin(((into % 1_150) / 1_150) * Math.PI * 2 - 1.2)) * 1.6;
    pose.hands = hands;
    hands.rx = lerp(9.6, 8.6 + tap, k);
    hands.ry = lerp(4, -9 + (row % 4) * 3.2, k);
    hands.lx = lerp(-9.6, -4.2, k);
    hands.ly = lerp(4, 1.4, k);
  }
}

function reachUp(hands: PairPose["own"]["hands"], x: number, y: number, k: number, into: number) {
  const out = Math.sin(k * Math.PI * 0.62) * 13.5;
  const sway = Math.sin(into / 420) * 0.8 * k;
  hands.lx = lerp(-x, -out, Math.min(1, k * 2)) + sway;
  hands.rx = lerp(x, out, Math.min(1, k * 2)) + sway;
  hands.ly = hands.ry = lerp(y, -27, k);
}

// ---------------------------------------------------------------------------------------------
// In the room

/** This close they look up at somebody, and this close they greet them. */
const LOOK_R = 190;
const GREET_R = 115;
const GREET_MS = 1_900;
/** They pass people with this much between the two middles. */
const CLEAR = 34;

type Live = { way: Detour; drawn: DrawPerson; pose: PairPose; at: StaffNow; visit: number | null; seen: number };
const live = new Map<string, Live>();
/** For tests. */
export const resetStaff = (): void => live.clear();

function create(def: Staff): Live {
  const person: LobbyPerson = {
    sub: def.id,
    name: "",
    initials: "",
    avatar: def.look,
    photo: null,
    x: 0,
    y: 0,
    facing: "down",
    badge: null,
    seat: null,
    idle: false,
    away: false,
    focus: null,
    bubble: null,
  };
  return {
    way: detour(),
    drawn: {
      entry: {
        person,
        track: createTrack({ t: 0, x: 0, y: 0, f: "down" }),
        bubble: null,
        typing: null,
        emote: null,
        arrival: null,
        back: null,
      },
      pos: { x: 0, y: 0 },
      isYou: false,
      walking: false,
      facing: "down",
    },
    pose: {
      lift: 0,
      turn: 0,
      crouch: 0,
      hands: undefined,
      gesture: null,
      mood: null,
      item: null,
      tag: { side: 0, half: 0, k: 0 },
      glyphX: null,
      glyph: null,
      glyphMs: 0,
      own: { hands: { lx: 0, ly: 0, rx: 0, ry: 0 }, item: { x: 0, y: 0 } },
    },
    at: { x: 0, y: 0, facing: "down", walking: false, seated: true, act: null, into: 0, ms: 1 },
    visit: null,
    seen: 0,
  };
}

const NOBODY: readonly DrawPerson[] = [];
/** Everyone of the staff in this room, as they are now, ready to be drawn among the others. */
export function staffIn(scene: {
  room: LobbyRoomDef;
  now: number;
  reducedMotion: boolean;
  dtMs?: number;
  people: readonly { pos: Point; entry?: DrawPerson["entry"] }[];
}): readonly DrawPerson[] {
  const { room, now, reducedMotion } = scene;
  const here = STAFF.filter((def) => def.room === room.id);
  if (here.length === 0) return NOBODY;
  // Whoever sits is behind the furniture they go round anyway.
  const up = scene.people.filter((one) => !one.entry?.person.seat).map((one) => one.pos);
  return here.map((def) => {
    let one = live.get(def.id);
    if (!one) live.set(def.id, (one = create(def)));
    const { drawn, pose, at } = one;
    staffAt(def, now, at);
    if (reducedMotion) {
      const seat = seatOf(room, def.seat)!;
      Object.assign(at, { x: seat.x, y: seat.y, facing: seat.facing, walking: false, seated: true, act: null });
    }
    let near: Point | null = null;
    let best = LOOK_R;
    for (const { pos } of scene.people) {
      const d = Math.hypot(pos.x - at.x, pos.y - at.y);
      if (d < best) {
        best = d;
        near = pos;
      }
    }
    // A visit begins as somebody comes up, and is over a while after the last one went.
    if (now - one.seen > 4_000 || now < one.seen) one.visit = null;
    if (best < GREET_R && !reducedMotion) {
      if (!at.walking) one.visit ??= now;
      one.seen = now;
    }
    const greeting = one.visit !== null && now - one.visit - 250 < GREET_MS && !at.walking && near !== null;
    drawn.pos.x = at.x;
    drawn.pos.y = at.y;
    if (at.seated || reducedMotion) one.way = detour();
    else goRound(one.way, room, at, up, CLEAR, Math.min(0.1, (scene.dtMs ?? 16) / 1000), drawn.pos);
    drawn.walking = at.walking;
    drawn.entry.person.seat = at.seated ? def.seat : null;
    // Something hot for the time it takes, poured before we look.
    const cup = at.act === "drink" && at.seated && !reducedMotion;
    if (!cup) drawn.entry.person.status = null;
    else
      drawn.entry.person.status ??= {
        kind: "coffee",
        from: new Date(now - at.into - 1_000).toISOString(),
        until: new Date(now - at.into + at.ms).toISOString(),
        drink: "cappuccino",
      };
    drawn.swivel = undefined;
    let { facing } = at;
    if (near && !at.walking && !reducedMotion) {
      const dx = near.x - at.x;
      const side = dx < -34 ? "left" : dx > 34 ? "right" : near.y > at.y ? "down" : "up";
      // Busy at the desk they only glance up at somebody passing.
      if (best < GREET_R || !at.seated) facing = side;
      if (at.seated && best < GREET_R) drawn.swivel = greeting && side !== "up" ? "down" : side;
      else if (!at.seated && greeting && side !== "up") facing = "down";
    }
    drawn.facing = facing;
    poseAct(def, at, now, pose);
    if (reducedMotion || (near && best < GREET_R)) pose.hands = undefined;
    pose.gesture = null;
    if (greeting) {
      const into = now - one.visit! - 250;
      if (into > 0) pose.gesture = def.greet;
      // The gesture's own clock (lobby-draw.ts reads the age of an emote for it).
      drawn.entry.emote = into > 0 ? { glyph: "", emote: null, until: now + EMOTE_MS - into } : null;
      pose.glyphMs = GREET_MS;
    } else drawn.entry.emote = null;
    drawn.pair = pose.hands || pose.gesture ? pose : undefined;
    return drawn;
  });
}
