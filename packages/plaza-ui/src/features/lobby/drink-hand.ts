import type { LobbyDrink, LobbyFacing, LobbyPerson } from "@plaza/contracts";
import { drawCup, cupHeight } from "./drink-art";
import type { AnimInput, HandTargets } from "./figure-anim";
import { HAND_REST_X, HAND_REST_Y, headY, type FigurePose } from "./figure-draw";
import { heldHands } from "./item-rig";
import { clamp01, smoothstep } from "./procedural";

/**
 * The cup from the water filter or the espresso machine, in the hand it was poured for: held at the
 * chest, sipped every few seconds, a little less in it each time, until the status runs out. All of it
 * comes from the shared status (`drink`, `from`, `until`), so every screen sees the same sip.
 * lobby-draw.ts asks for it per person; world-machines.ts draws it while it is still at the machine.
 */

type Ctx = CanvasRenderingContext2D;
type Point = { x: number; y: number };

/** One sip every this long, the first after `FIRST_SIP`. */
const SIP_EVERY = 5_200;
const FIRST_SIP = 1_300;
const RAISE = 420;
const HOLD = 760;
const LOWER = 460;

/** How far the cup is up at the mouth, `ms` after it was taken. */
export function sipAt(ms: number): number {
  const t = ms - FIRST_SIP;
  if (t < 0) return 0;
  const u = t % SIP_EVERY;
  return smoothstep(u / RAISE) * (1 - smoothstep((u - RAISE - HOLD) / LOWER));
}
/** What is left in it: each sip takes a share of `total`, while the cup is at the mouth. */
export function leftIn(ms: number, total: number): number {
  const sips = Math.max(1, Math.floor((total - FIRST_SIP - RAISE - HOLD) / SIP_EVERY) + 1);
  const t = ms - FIRST_SIP;
  if (t < 0) return 1;
  const n = Math.floor(t / SIP_EVERY);
  const part = clamp01(((t % SIP_EVERY) - RAISE) / HOLD);
  return Math.max(0.06, 1 - ((n + part) / sips) * 0.94);
}

/** Cups their people walked away from, by sub, until when: they are not in a hand. */
const leftBehind = new Map<string, number>();
export const leaveCup = (sub: string, until: number) => void leftBehind.set(sub, until);
export const takeCup = (sub: string) => void leftBehind.delete(sub);

type Status = LobbyPerson["status"];
/** The drink someone has in hand at `now`, how long ago they took it and for how long they have it; or null. */
export function drinkInHand(sub: string, status: Status, now: number): LobbyDrink | null {
  if (!status?.drink || Date.parse(status.until) <= now) return null;
  if (status.from !== undefined && Date.parse(status.from) > now) return null;
  const gone = leftBehind.get(sub);
  if (gone !== undefined) {
    if (gone > now) return null;
    leftBehind.delete(sub);
  }
  return status.drink;
}

type Hold = {
  drink: LobbyDrink;
  sip: number;
  level: number;
  back: boolean;
  toe: -1 | 0 | 1;
  /** Where the hand was drawn, for the view from behind, where the cup comes first. */
  R: Point;
  pose: FigurePose | null;
  seen: number;
};
const holds = new Map<string, Hold>();
const L: Point = { x: 0, y: 0 };
const hands: HandTargets = { lx: 0, ly: 0, rx: 0, ry: 0 };

/** Sets the hands for `drink` in `input`; the hold goes to `drawDrink` and `seeDrink`. Null: nothing in hand. */
export function poseDrink(
  sub: string,
  status: Status,
  facing: LobbyFacing,
  seated: boolean,
  now: number,
  reduced: boolean,
  input: AnimInput,
): Hold | null {
  const drink = drinkInHand(sub, status, now);
  if (!drink || !status) return null;
  let hold = holds.get(sub);
  if (!hold) {
    if (holds.size > 64) for (const [key, one] of holds) if (now - one.seen > 60_000) holds.delete(key);
    holds.set(sub, (hold = { drink, sip: 0, level: 1, back: false, toe: 0, R: { x: 8, y: 0 }, pose: null, seen: 0 }));
  }
  const until = Date.parse(status.until);
  const from = status.from === undefined ? until - 20_000 : Date.parse(status.from);
  hold.drink = drink;
  hold.sip = reduced ? 0 : sipAt(now - from);
  hold.level = leftIn(now - from, until - from);
  hold.back = facing === "up";
  hold.toe = facing === "left" ? -1 : facing === "right" ? 1 : 0;
  hold.seen = now;
  // The free hand keeps swinging with the walk; the other steadies the cup against the bob.
  const step = hold.pose ? Math.sin(hold.pose.phase) * hold.pose.stride : 0;
  const drop = headY(seated, 0) - headY(false, 0);
  const mouth = headY(seated, Math.abs(step) * 1.5) + 7.5;
  const s = hold.sip;
  if (hold.toe === 0) {
    hands.lx = -(HAND_REST_X - Math.max(0, step) * 0.8);
    hands.ly = HAND_REST_Y + drop - Math.max(0, step) * 1.8;
    hands.rx = 8.6 + (4.6 - 8.6) * s;
    hands.ry = 1.4 + drop + (mouth + 2.6 - 1.4 - drop) * s;
  } else {
    hands.lx = -hold.toe * 2 + hold.toe * step * 5;
    hands.ly = HAND_REST_Y + drop - Math.abs(step) * 0.6;
    hands.rx = hold.toe * (9.4 + (11.6 - 9.4) * s);
    hands.ry = 1 + drop + (mouth + 1.6 - 1 - drop) * s;
  }
  input.hands = hands;
  return hold;
}
/** After `animateFigure`: the head tips back a little with the sip, and the stride is kept for the next frame. */
export function tipHead(hold: Hold | null, pose: FigurePose) {
  if (!hold) return;
  hold.pose = pose;
  pose.lookY = -0.9 * hold.sip;
  pose.tilt = 0;
  // At the mouth the hand is in front of the head, not behind it.
  pose.over = true;
}
/** Whether the cup itself says it (in the hand, still being poured, or left standing): no floating glyph then. */
export function cupShown(sub: string, status: Status, now: number): boolean {
  if (!status?.drink || Date.parse(status.until) <= now) return false;
  return drinkInHand(sub, status, now) === null || holds.get(sub)?.seen === now;
}
/** Reads where the figure's hand was just drawn. */
export const seeDrink = (hold: Hold) => heldHands(L, hold.R);

/** Draws the cup at the hand, in figure space, its rim tipping to the mouth. */
export function drawDrink(ctx: Ctx, hold: Hold) {
  const h = cupHeight(hold.drink);
  ctx.save();
  ctx.translate(hold.R.x, hold.R.y + h * 0.3);
  const lean = (hold.toe === 0 ? -0.62 : -hold.toe * 0.72) * hold.sip;
  if (lean !== 0) {
    ctx.translate(0, -h * 0.4);
    ctx.rotate(lean);
    ctx.translate(0, h * 0.4);
  }
  drawCup(ctx, hold.drink, hold.level);
  ctx.restore();
}
