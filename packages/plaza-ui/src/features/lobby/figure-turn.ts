import type { LobbyFacing } from "@plaza/contracts";
import { clampDt } from "./ease";
import { smoothstep } from "./procedural";

/**
 * A change of facing is not a pop: the body narrows a little, the sprite swaps at the narrowest
 * moment and it widens again, about a tenth of a second in all. Per person, from the clock the
 * figure is drawn with, so it is the same at 30 and 144 frames a second.
 *
 * The drawn facing lags the real one by at most half a turn (about 60 ms), and several changes in
 * a row (a walk round a diagonal) just keep the body narrow instead of flickering between sprites:
 * it swaps to whatever the facing is *when it is narrowest*.
 *
 * Turning right round goes through the side between (left, front, right; up, side, down), like a real one:
 * three quick swaps, a little longer in all.
 */

/** How narrow the body gets mid-turn (1 is no change). */
export const TURN_MIN = 0.8;
/** The whole turn, ms: half closing, half opening. */
export const TURN_MS = 120;
const FORGET_MS = 10_000;

export type Turn = {
  /** The facing the sprite is drawn with. */
  shown: LobbyFacing;
  /** 1 open .. 0 narrowest. */
  open: number;
  last: number;
  seen: number;
};

const turns = new Map<number, Turn>();

/** The horizontal scale for an `open` amount. */
export const turnScale = (open: number): number => TURN_MIN + (1 - TURN_MIN) * smoothstep(open);

const OPPOSITE: Record<LobbyFacing, LobbyFacing> = { left: "right", right: "left", up: "down", down: "up" };
/** The side passed on the way from one facing to the opposite: we see their front, or the shoulder. */
const between = (from: LobbyFacing, to: LobbyFacing): LobbyFacing =>
  OPPOSITE[from] !== to ? to : from === "left" || from === "right" ? "down" : "right";
/** How far the half-way side opens before the next swap. */
const PASSING = 0.5;

/** Advances `st` toward `facing` by `dtMs`. */
export function stepTurn(st: Turn, facing: LobbyFacing, dtMs: number): Turn {
  const step = (clampDt(dtMs) / TURN_MS) * 2;
  if (st.shown !== facing) {
    st.open -= step;
    if (st.open <= 0) {
      const next = between(st.shown, facing);
      st.shown = next;
      st.open = next === facing ? 0 : PASSING;
    }
  } else if (st.open < 1) st.open = Math.min(1, st.open + step);
  return st;
}

/**
 * The turn state of the person with `seed`, advanced to `now` (ms). `snap` (a seat, reduced motion,
 * someone just seen) keeps the facing exact and fully open. Null without a seed: no state kept.
 */
export function turnOf(seed: number, facing: LobbyFacing, now: number, snap: boolean): Turn | null {
  if (seed === 0 || !Number.isFinite(now)) return null;
  let st = turns.get(seed);
  if (!st || now - st.seen > 1500 || now < st.last) {
    st = { shown: facing, open: 1, last: now, seen: now };
    turns.set(seed, st);
    if (turns.size > 96) for (const [k, v] of turns) if (now - v.seen > FORGET_MS) turns.delete(k);
    return st;
  }
  const dt = now - st.last;
  st.last = now;
  st.seen = now;
  if (snap) {
    st.shown = facing;
    st.open = 1;
  } else if (dt > 0) stepTurn(st, facing, dt);
  return st;
}

export const forgetTurns = (): void => turns.clear();
export const turnCount = (): number => turns.size;
