import type { LobbyFacing, LobbyPerson, LobbyRoomDef, RoomObject } from "@plaza/contracts";
import { Body, type Ctx } from "./act-body";
import type { FigurePose } from "./figure-draw";

/**
 * Acts: small performances of the whole figure (eating, reading, watering, a found secret). An act is a
 * function of time that tells a `Body` (act-body.ts) where its hands, head and trunk should be and draws
 * what it holds; the body's springs make it motion.
 *
 * Two ways to be in one:
 *
 * - started (`startAct`): something happened just now (a hand on a prop, a secret found). Its time runs from
 *   the moment the room heard of it.
 * - worked out (`registerActRule`): what the room shares about a person says it (a snack in the hand, an
 *   emote), with its own start time, so someone who walks in halfway sees the same bite.
 *
 * To add one: `registerActs({ "my:act": { ms, body } })`, and for a prop a row in act-things.ts, whose hands go
 * to named points of the prop (`prop-anchors.ts`), never to numbers of its drawing. Everything an act shows is
 * worked out from its seed and time; it changes no position, no hit box and no score.
 */

export type Cue = readonly [at: number, play: (loud: number, a: Playing) => void];
export type Act = {
  ms: number;
  /** Goes on while they walk. */
  walks?: boolean;
  /** The moment shown, held still, under reduced motion. */
  still?: number;
  /** Asked for again while it runs (E held): it goes on from here rather than from the start. */
  again?: number;
  /** At a prop: how far to the left of the hand's point they stand; 0 for both hands in front of them. */
  side?: number;
  /** Not a step from where they stand (the duck is out on the water). */
  stay?: boolean;
  /** What follows it by itself (a sweet from the jar is eaten). */
  next?: string;
  body: (b: Body, t: number, a: Playing) => void;
  /** What they hold and what flies about, in figure space, over the figure (behind it, seen from the back). */
  draw?: (ctx: Ctx, b: Body, t: number, a: Playing) => void;
  cues?: readonly Cue[];
};

export type Playing = {
  id: string;
  act: Act;
  at: number;
  /** When it was asked for; `at` moves on while they are still walking up. */
  since: number;
  /** Which prop, for the points its hands go to. */
  object: RoomObject | null;
  room: LobbyRoomDef | null;
  /** The same text on every screen: what varies from one time to the next is picked by it. */
  seed: string;
  n: number;
  /** They stood at it: an act waits for whoever is still on the last steps up to it. */
  begun: boolean;
  /** Sounds played so far, ms. */
  heard: number;
  sub: string;
};

const acts = new Map<string, Act>();
export function registerActs(more: Readonly<Record<string, Act>>) {
  for (const id in more) acts.set(id, more[id]!);
}
export const actById = (id: string): Act | null => acts.get(id) ?? null;
export const actIds = (): string[] => [...acts.keys()];

/** What a rule reads. */
export type Who = { person: LobbyPerson; room: LobbyRoomDef; now: number; walking: boolean; seated: boolean };
/** What the shared state says they are doing, and since when (this browser's clock); null for nothing. */
export type ActRule = (who: Who) => { id: string; at: number; seed: string } | null;
const rules: { order: number; rule: ActRule }[] = [];
/** Lower `order` wins: emotes 10, food and drink 20, idling 90. */
export function registerActRule(order: number, rule: ActRule) {
  rules.push({ order, rule });
  rules.sort((a, b) => a.order - b.order);
}

const started = new Map<string, Playing>();
const worked = new Map<string, Playing>();
const bodies = new Map<string, Body>();
const FORGET_MS = 20_000;
/** Walking off ends an act that does not walk along, after a moment (the step up to a prop is walking too). */
const WALK_OFF_MS = 120;
/** ...and one just started waits this long at most for them to arrive: others are drawn a moment behind the news. */
const ARRIVE_MS = 700;

const playing = (id: string, act: Act, sub: string, at: number, seed: string): Playing => ({
  id, act, at, since: at, object: null, room: null, seed, n: 0, begun: false, heard: -1, sub,
}); // prettier-ignore

/** `sub` starts act `id` now. False when this build has no such act: what happened before still does. */
export function startAct(
  sub: string,
  id: string,
  now: number,
  more: { object?: RoomObject | null; room?: LobbyRoomDef | null; seed?: string; n?: number } = {},
): boolean {
  const act = acts.get(id);
  if (!act) return false;
  const old = started.get(sub);
  const p = playing(id, act, sub, now, more.seed ?? String(now));
  p.object = more.object ?? null;
  p.room = more.room ?? null;
  p.n = more.n ?? 0;
  if (old && old.id === id && old.object === p.object && now - old.at < act.ms && act.again !== undefined) {
    p.at = now - act.again;
    p.heard = act.again;
  }
  started.set(sub, p);
  return true;
}
export const stopAct = (sub: string) => void started.delete(sub);
/** The started act of `sub` still running at `now`. */
export function actNow(sub: string, now: number): Playing | null {
  const p = started.get(sub);
  if (!p) return null;
  if (now - p.at < p.act.ms) return p;
  started.delete(sub);
  if (!p.act.next || now - p.at > p.act.ms + 1_000) return null;
  startAct(sub, p.act.next, p.at + p.act.ms, { object: p.object, room: p.room, seed: p.seed, n: p.n });
  return started.get(sub) ?? null;
}
/** Which way the act of `sub` turned them last frame, for whoever places them (touch.ts). */
export const actFace = (sub: string): LobbyFacing | null => bodies.get(sub)?.face ?? null;

export type ActFrame = {
  who: Who;
  x: number;
  y: number;
  facing: LobbyFacing;
  /** Their hands are taken (a machine, someone else, a toy at play): no act. */
  busy: boolean;
  /** The right hand holds something, or they stand to the right of what they reach for: acts use the other. */
  full: boolean;
  /** Their hands already have a pose (a cup, a toy): the act goes over it. */
  holding: boolean;
  reduced: boolean;
  lite: boolean;
  dt: number;
  pose: FigurePose;
  /** What the body does by itself under any act (shifting its weight, looking at who speaks); null for nothing. */
  base: ((b: Body) => void) | null;
};

/** This frame's act and the body it moved, for `drawAct`; the pair is reused. */
export type Acted = { body: Body; a: Playing | null; t: number };
const acted = new Map<string, Acted>();

function choose(f: ActFrame): Playing | null {
  const { person, now, walking } = f.who;
  const { sub } = person;
  const p = actNow(sub, now);
  if (p) {
    if (!walking) p.begun = true;
    else if (!p.begun && !p.act.walks && p.object && now - p.since < ARRIVE_MS) p.at = now;
    if (f.busy || (walking && !p.act.walks && now - p.at > WALK_OFF_MS)) started.delete(sub);
    else return p;
  }
  if (f.busy) return null;
  for (const { rule } of rules) {
    const found = rule(f.who);
    if (!found) continue;
    const act = acts.get(found.id);
    if (!act || (walking && !act.walks) || now < found.at || now - found.at >= act.ms) continue;
    let w = worked.get(sub);
    if (!w || w.id !== found.id || w.seed !== found.seed) {
      worked.set(sub, (w = playing(found.id, act, sub, found.at, found.seed)));
      w.heard = now - found.at;
      w.room = f.who.room;
    }
    w.at = found.at;
    return w;
  }
  return null;
}

/**
 * Works out what `f.who` does this frame and writes it into their pose (after `animateFigure`). Null when
 * nothing moves them: that costs a few map reads.
 */
export function stepAct(f: ActFrame): Acted | null {
  const { sub } = f.who.person;
  const { now } = f.who;
  const a = choose(f);
  let b = bodies.get(sub);
  if (!a && !b?.live && !f.base) return null;
  if (!b) {
    if (bodies.size > 64)
      for (const [key, one] of bodies)
        if (now - one.seen > FORGET_MS) {
          bodies.delete(key);
          worked.delete(key);
          acted.delete(key);
        }
    bodies.set(sub, (b = new Body()));
  }
  if (now - b.seen > 1_000) b.reset();
  b.seen = now;
  b.main = f.full ? 0 : 1;
  const turned = !f.who.walking && !f.who.seated && b.face;
  b.begin({
    x: f.x, y: f.y, facing: turned || f.facing, seated: f.who.seated, walking: f.who.walking,
    now, reduced: f.reduced, lite: f.lite, pose: f.pose,
  }); // prettier-ignore
  let t = 0;
  if (f.base && !f.reduced) f.base(b);
  if (a) {
    t = f.reduced ? (a.act.still ?? a.act.ms * 0.5) : now - a.at;
    a.act.body(b, t, a);
    // Both hands in front of them: from behind, the body hides what they do.
    if (a.act.side === 0) b.far = false;
  }
  b.step(Math.min(0.1, Math.max(0, f.dt)));
  b.write(f.pose, f.holding);
  let out = acted.get(sub);
  if (!out) acted.set(sub, (out = { body: b, a, t }));
  out.body = b;
  out.a = a;
  out.t = t;
  return out;
}

/** What `sub` was doing on the frame drawn at `now`, or null. */
export function shownAct(sub: string, now: number): string | null {
  const out = acted.get(sub);
  return out?.a && out.body.seen === now ? out.a.id : null;
}

/** Something worth every frame: a real act, not a scratch of the head while standing about. */
export const busyActing = (sub: string, now: number): boolean => shownAct(sub, now)?.startsWith("idle:") === false;

/** A sound this late is over. */
const LATE_MS = 350;
/** Plays what the act sounds like since the last frame; `loud` 0..1 by whose it is and how far. */
export function hearAct(out: Acted, now: number, loud: number) {
  const { a } = out;
  if (!a?.act.cues) return;
  const t = now - a.at;
  if (loud > 0.02) for (const [at, play] of a.act.cues) if (at > a.heard && at <= t && t - at < LATE_MS) play(loud, a);
  a.heard = Math.max(a.heard, t);
}

/** Draws what they hold, in figure space. */
export function drawAct(ctx: Ctx, out: Acted) {
  const { a, body, t } = out;
  if (!a?.act.draw) return;
  ctx.save();
  a.act.draw(ctx, body, t, a);
  ctx.restore();
}

/** Forgets everyone (tests). */
export function resetActs() {
  started.clear();
  worked.clear();
  bodies.clear();
  acted.clear();
}

// ---------------------------------------------------------------------------------------------
// Picking by the seed
// ---------------------------------------------------------------------------------------------

/** A stable 0..1 for `a`, one per `salt`. */
export function roll(a: Pick<Playing, "seed" | "sub">, salt = 0): number {
  let h = 2166136261 ^ Math.imul(salt + 1, 0x9e3779b1);
  const text = a.seed;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  for (let i = 0; i < a.sub.length; i++) h = Math.imul(h ^ a.sub.charCodeAt(i), 16777619);
  h ^= h >>> 13;
  h = Math.imul(h, 0x5bd1e995);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}
export const pickOf = <T>(list: readonly T[], a: Pick<Playing, "seed" | "sub">, salt = 0): T =>
  list[Math.min(list.length - 1, Math.floor(roll(a, salt) * list.length))]!;
