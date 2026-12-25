import type { LobbyAvatar, LobbyFacing } from "@plaza/contracts";
import { MOMENT_MS, STATES, triggersWorn, type MomentTrigger, type StateTrigger } from "./live-moves";
import { damp } from "./interp";
import { clamp01 } from "./procedural";

/**
 * When what somebody wears moves (live-moves.ts says what and why). Each frame the lobby says what they are doing;
 * this eases the lasting ones in and out and starts the short ones, one at a time, with a rest after each. A
 * standing still move comes round on a slot of the shared clock, so every screen shows it together, and two people
 * side by side who wear the same thing get the same slot.
 */

/** What an art reads. States are 0 to 1; a moment is `hit` and how far it is, `k` 0 to 1 (0 and null for none). */
export type Cue = { [K in StateTrigger]: number } & { hit: MomentTrigger | null; k: number; ms: number };
export const NO_CUE: Cue = {
  run: 0,
  talk: 0,
  wave: 0,
  music: 0,
  rain: 0,
  dark: 0,
  sun: 0,
  hit: null,
  k: 0,
  ms: 0,
};
/** How far moment `which` is, 0 to 1, or 0 when it is not playing. */
export const hitOf = (cue: Cue, which: MomentTrigger): number => (cue.hit === which ? cue.k : 0);
/** The same as a swell: up and gone again. */
export const swell = (cue: Cue, which: MomentTrigger): number =>
  cue.hit === which ? Math.sin(Math.min(1, cue.k) * Math.PI) : 0;

/** What the lobby knows about somebody this frame. */
export type CueInput = { [K in StateTrigger]: number } & {
  walking: boolean;
  seated: boolean;
  facing: LobbyFacing;
  /** They just came in. */
  arrived: boolean;
  /** Somebody beside them wears the same: their waiting moves go together. */
  twin: boolean;
  /** Play this moment now (a preview's button). */
  ask: MomentTrigger | null;
};
export const cueInput = (): CueInput => ({
  run: 0,
  talk: 0,
  wave: 0,
  music: 0,
  rain: 0,
  dark: 0,
  sun: 0,
  walking: false,
  seated: false,
  facing: "down",
  arrived: false,
  twin: false,
  ask: null,
});

/** The rest after a moment, ms. */
export const REST_MS = 1_400;
/** They ran at least this long for a stop to count. */
const RUN_MS = 450;
/** Standing this long is standing still. */
const STILL_MS = 5_000;
/** Waiting moves come round this often. */
export const WAIT_SLOT_MS = 13_000;
/** Two changes of direction inside this, or straight back the other way, is a sharp turn. */
const SHARP_MS = 420;
/** States follow at this rate, and the light more slowly. */
const FOLLOW: Record<StateTrigger, number> = { run: 7, talk: 12, wave: 9, music: 5, rain: 3, dark: 3, sun: 2.4 };
const BACK: Record<LobbyFacing, LobbyFacing> = { left: "right", right: "left", up: "down", down: "up" };

type Track = {
  cue: Cue;
  seen: number;
  walking: boolean;
  since: number;
  seated: boolean;
  facing: LobbyFacing;
  turnedAt: number;
  at: number;
  restUntil: number;
  slot: number;
  fresh: boolean;
};
const tracks = new Map<string, Track>();
const FORGET_MS = 20_000;

/** Moves `sub`'s cue on to `now`. Null when nothing they wear moves: that costs one lookup. */
export function stepCue(
  sub: string,
  look: LobbyAvatar,
  f: CueInput,
  now: number,
  dtMs: number,
  seed: number,
  reduced: boolean,
): Cue | null {
  const listens = triggersWorn(look);
  if (!listens) return null;
  let t = tracks.get(sub);
  if (!t || now - t.seen > 2_000) {
    if (tracks.size > 80) for (const [who, one] of tracks) if (now - one.seen > FORGET_MS) tracks.delete(who);
    t = {
      cue: { ...NO_CUE },
      seen: now,
      walking: f.walking,
      since: now,
      seated: f.seated,
      facing: f.facing,
      turnedAt: 0,
      at: 0,
      restUntil: 0,
      slot: slotOf(now, seed, f.twin),
      fresh: true,
    };
    // Coming into view in the rain, it is raining already.
    for (const state of STATES) t.cue[state] = f[state];
    tracks.set(sub, t);
  }
  const { cue } = t;
  t.seen = now;
  for (const state of STATES)
    cue[state] = !listens.has(state)
      ? 0
      : reduced
        ? f[state]
        : settle(damp(cue[state], f[state], FOLLOW[state], dtMs), f[state]);

  // What just happened, the clearest first.
  let hit: MomentTrigger | null = f.ask;
  if (t.fresh && f.arrived) hit ??= "arrive";
  t.fresh = false;
  if (f.walking !== t.walking) {
    if (!f.walking && !f.seated && now - t.since > RUN_MS) hit ??= "stop";
    t.walking = f.walking;
    t.since = now;
  }
  if (f.seated !== t.seated) {
    hit ??= "sit";
    t.seated = f.seated;
    t.since = now;
  }
  if (f.facing !== t.facing) {
    if (!f.seated && (f.facing === BACK[t.facing] || now - t.turnedAt < SHARP_MS)) hit ??= "turn";
    t.facing = f.facing;
    t.turnedAt = now;
  }
  const slot = slotOf(now, seed, f.twin);
  if (slot !== t.slot) {
    t.slot = slot;
    if (!f.walking && !f.seated && now - t.since > STILL_MS) hit ??= "idle";
  }

  if (cue.hit) {
    cue.ms = now - t.at;
    cue.k = cue.ms / MOMENT_MS[cue.hit];
    // A waiting move gives way to something that happens; the rest are played to their end.
    if (cue.k >= 1 || (cue.hit === "idle" && (f.walking || hit !== null))) {
      cue.hit = null;
      cue.k = 0;
      t.restUntil = f.ask ? 0 : now + (hit ? 0 : REST_MS);
    }
  }
  if (hit && !cue.hit && !reduced && listens.has(hit) && (f.ask !== null || now >= t.restUntil)) {
    cue.hit = hit;
    cue.k = 0;
    cue.ms = 0;
    t.at = now;
  }
  return cue;
}
/** Close enough is there: so a calm look costs nothing and tests can say 0. */
const settle = (v: number, to: number) => (Math.abs(v - to) < 0.004 ? to : clamp01(v));
const slotOf = (now: number, seed: number, twin: boolean) =>
  Math.floor((now + (twin ? 0 : (seed % 97) * 131)) / WAIT_SLOT_MS);

export const forgetCue = (sub: string): void => void tracks.delete(sub);
export const clearCues = (): void => tracks.clear();
