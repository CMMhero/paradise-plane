/**
 * Space makes your figure hop (docs/lobby-gameplay.md, "Jump"). Pure parts here: the arc, the
 * landing squash and dust, the per-person store the renderer reads, and the guards the key and
 * the double tap go through. The hop is drawn as an offset of the figure only: the logical
 * position, the walking and the collisions all stay on the ground.
 *
 * The arc is a thrown ball's: up with an ease-out, down with an ease-in, the two quadratic halves
 * meeting at the peak. Then a short squash on landing and a dust puff at the feet. Reduced motion
 * shows a 6 unit nod with no squash and no dust.
 *
 * What someone wears may change the picture (jump-moves.ts): a wind-up before the floor is left, a higher and
 * longer way up, a hover, a soft way down. A second jump in the air goes on from where they are, and sitting down in
 * the middle of one lets them down in a moment.
 */

import { HOP, type JumpMove } from "./jump-moves";
import { clamp01, easeInOutSine, easeOutCubic } from "./procedural";

/** The hop in the air, ms. */
export const JUMP_MS = 450;
/** Peak height, lobby units (about 28 px at the default zoom). */
export const JUMP_HEIGHT = 28;
/** The reduced-motion nod's height. */
export const NOD_HEIGHT = 6;
/** One jump per this long, whatever presses it. */
export const JUMP_COOLDOWN_MS = 600;
/** The landing squash after touchdown. */
export const LAND_MS = 140;
/** The dust puff after touchdown. */
export const DUST_MS = 320;
/** Two taps on yourself this close together are a jump. */
export const DOUBLE_TAP_MS = 350;

/** Height (units up) `age` ms into a hop that peaks at `height`; 0 before, at and after the ends. */
export function hopHeight(age: number, height = JUMP_HEIGHT): number {
  if (!(age > 0) || age >= JUMP_MS) return 0;
  const p = age / JUMP_MS;
  if (p <= 0.5) {
    const u = p / 0.5;
    return height * (1 - (1 - u) * (1 - u)); // ease-out up
  }
  const u = (p - 0.5) / 0.5;
  return height * (1 - u * u); // ease-in down
}

/** Height at `age` ms into `move`, counted from the press; 0 before, at and after the ends. */
export function moveHeight(move: JumpMove, age: number): number {
  if (move === HOP) return hopHeight(age);
  const p = (age - move.wind) / move.air;
  if (!(p > 0) || p >= 1) return 0;
  const up = move.rise;
  const top = up + move.hover;
  if (p < up) {
    const u = 1 - p / up;
    return move.height * (1 - u * u);
  }
  // The bob starts and ends at nothing, so it never steps.
  if (p < top) return move.height + Math.sin(((p - up) / move.hover) * Math.PI * 2) * move.bob;
  const u = (p - top) / (1 - top);
  return move.height * (move.fall === "drop" ? 1 - u * u : 1 - easeInOutSine(u));
}

/**
 * The moment of a jump, for what is worn (`m.jump` in figure-worn.ts) and for what it leaves in the room. All 0 to 1
 * but `ms` and `rise`.
 */
export type Leap = {
  /** Since they left the floor, ms (below 0 while winding up). */
  ms: number;
  /** Winding up: 1 as they leave the floor, gone just after. */
  wind: number;
  /** The push off: 1 at take-off, dying away over the way up. */
  burst: number;
  /** Off the floor, eased in and out. */
  fly: number;
  /** 1 going up as fast as it gets, 0 at the top, -1 coming down. */
  rise: number;
  /** The touchdown: 1 there, settling to 0. */
  land: number;
};
/** Nobody jumping. */
export const REST: Leap = { ms: 0, wind: 0, burst: 0, fly: 0, rise: 0, land: 0 };

export type JumpPose = Leap & {
  /** Units up. */
  lift: number;
  /** Squash of the push and the landing, 0 to about 0.16: wider by this much and shorter by it, around the feet; a little under 0 going up. */
  squash: number;
  /** The dust puff's progress, 0 to 1, or null when there is none. */
  dust: number | null;
  /** 0 to 1: how high the figure is against a full hop (for the shadow). */
  air: number;
  move: JumpMove;
};
const blank = (): JumpPose => ({
  ms: 0,
  wind: 0,
  burst: 0,
  fly: 0,
  rise: 0,
  land: 0,
  lift: 0,
  squash: 0,
  dust: null,
  air: 0,
  move: HOP,
});

const SQUASH = 0.16;
/** The push off the floor. */
const PUSH_MS = 70;
/** What is worn opens and closes over this long at either end of the way through the air. */
const OPEN_MS = 110;
const CLOSE_MS = 150;

/** How long a move shows something, from the press. */
export const moveMs = (move: JumpMove): number => move.wind + move.air + Math.max(DUST_MS, move.land);

/** What a jump `age` ms old looks like, written into `out`; null when it is over (or not started). */
export function jumpPose(age: number, reducedMotion: boolean, move = HOP, out = blank()): JumpPose | null {
  if (!(age >= 0)) return null;
  out.move = move;
  out.ms = age - move.wind;
  out.wind = out.burst = out.fly = out.rise = out.land = out.squash = 0;
  out.dust = null;
  if (reducedMotion) {
    if (age >= JUMP_MS) return null;
    out.lift = hopHeight(age, NOD_HEIGHT);
    out.air = out.lift / JUMP_HEIGHT;
    return out;
  }
  if (age >= moveMs(move)) return null;
  const { ms } = out;
  const landed = ms - move.air;
  out.lift = moveHeight(move, age);
  out.air = Math.min(1, out.lift / JUMP_HEIGHT);
  out.wind = ms < 0 ? clamp01(age / move.wind) ** 2 : Math.max(0, 1 - ms / 90);
  if (ms >= 0) {
    out.burst = clamp01(1 - ms / (move.air * move.rise)) ** 2;
    out.fly = Math.min(1, ms / OPEN_MS, Math.max(0, -landed / CLOSE_MS));
    const p = ms / move.air;
    const top = move.rise + move.hover;
    out.rise =
      p < move.rise
        ? 1 - p / move.rise
        : p < top || landed >= 0
          ? 0
          : -Math.sin(clamp01((p - top) / (1 - top)) * (move.fall === "drop" ? Math.PI / 2 : Math.PI));
  }
  if (landed >= 0) {
    out.land = 1 - clamp01(landed / move.land);
    out.dust = landed < DUST_MS ? landed / DUST_MS : null;
  }
  // Down into the push at the very start, long and thin on the way up; then a quick squash that springs back.
  const push = move.wind || PUSH_MS;
  const climb = move.air * move.rise;
  if (age < push) out.squash = Math.sin((age / push) * Math.PI) * SQUASH * 0.7;
  else if (ms >= 0 && ms < climb && age >= PUSH_MS) {
    const from = move.wind ? 0 : PUSH_MS;
    out.squash = -0.05 * Math.sin(((ms - from) / (climb - from)) * Math.PI);
  } else if (landed >= 0 && landed < LAND_MS) out.squash = Math.sin((landed / LAND_MS) * Math.PI) * SQUASH * move.thud;
  return out;
}

// ---------------------------------------------------------------------------------------------
// Who is hopping (yours started locally, others' from the relay)
// ---------------------------------------------------------------------------------------------

/** `from`: how high they were already when this one began. `cut`: when a seat ended it, and how high they were then. */
type Hop = { at: number; move: JumpMove; from: number; cut: number; cutLift: number; pose: JumpPose };
const started = new Map<string, Hop>();
/** What is left of an earlier jump goes into the new one over this long; a seat takes a jump back this fast. */
const CARRY_MS = 260;
const SETTLE_MS = 170;

const over = (hop: Hop, now: number) => (hop.cut > 0 ? now - hop.cut >= SETTLE_MS : now - hop.at > moveMs(hop.move));

/** `sub` hopped at local time `now`, the way `move` goes. In the air already, it pushes off from there at once. */
export function startJump(sub: string, now: number, move: JumpMove = HOP): void {
  const last = started.get(sub);
  const from = last && !over(last, now) ? (jumpNow(sub, now, false)?.lift ?? 0) : 0;
  if (last) {
    last.at = from > 1 ? now - move.wind : now;
    last.move = move;
    last.from = from;
    last.cut = 0;
  } else started.set(sub, { at: now, move, from: 0, cut: 0, cutLift: 0, pose: blank() });
  // Tidy: old hops are over, and a crowded room should not grow the map forever.
  if (started.size > 64) for (const [who, hop] of started) if (over(hop, now)) started.delete(who);
}

/** How far into a hop `sub` is, ms, or null when they are not hopping. */
export function jumpAge(sub: string, now: number): number | null {
  const hop = started.get(sub);
  if (!hop) return null;
  if (over(hop, now)) {
    started.delete(sub);
    return null;
  }
  return now - hop.at;
}

/** The move of the jump `sub` is in. */
export const jumpingAs = (sub: string): JumpMove => started.get(sub)?.move ?? HOP;

/**
 * What `sub`'s jump looks like now, or null. `grounded` (a seat, a bed, someone's back) ends it: they come down in a
 * moment instead of all at once. The pose is the person's own, written again by the next call for them.
 */
export function jumpNow(sub: string, now: number, reducedMotion: boolean, grounded = false): JumpPose | null {
  const age = jumpAge(sub, now);
  if (age === null) return null;
  const hop = started.get(sub)!;
  if (grounded && hop.cut === 0) {
    const was = jumpPose(age, reducedMotion, hop.move, hop.pose);
    hop.cutLift = was ? carried(hop, age) : 0;
    hop.cut = now;
  }
  if (hop.cut > 0) {
    const pose = jumpPose(0, reducedMotion, hop.move, hop.pose)!;
    pose.lift = reducedMotion ? 0 : hop.cutLift * (1 - easeOutCubic((now - hop.cut) / SETTLE_MS));
    pose.air = Math.min(1, pose.lift / JUMP_HEIGHT);
    pose.ms = 0;
    if (pose.lift > 0) return pose;
    started.delete(sub);
    return null;
  }
  const pose = jumpPose(age, reducedMotion, hop.move, hop.pose);
  // Reduced motion is over sooner than the full move.
  if (!pose) return null;
  if (hop.from > 0 && !reducedMotion) {
    pose.lift = carried(hop, age);
    pose.air = Math.min(1, pose.lift / JUMP_HEIGHT);
    if (pose.ms < CARRY_MS) pose.fly = Math.max(pose.fly, 1 - pose.ms / CARRY_MS);
  }
  return pose;
}
const carried = (hop: Hop, age: number): number =>
  hop.pose.lift + (hop.from > 0 ? hop.from * (1 - easeOutCubic((age - hop.move.wind) / CARRY_MS)) : 0);

/** `sub`'s hop is off at once (a preview that closes). */
export function stopJump(sub: string): void {
  started.delete(sub);
}

/** Forget every hop (leaving a room; tests). */
export function clearJumps(): void {
  started.clear();
}

// ---------------------------------------------------------------------------------------------
// Guards
// ---------------------------------------------------------------------------------------------

export type JumpBlock = "repeat" | "modifier" | "focus" | "layer" | "panel" | "seated" | "offline" | "cooldown";

export type JumpAsk = {
  /** A held key's auto-repeat. */
  repeat?: boolean;
  /** Ctrl, Alt, Meta or Shift held. */
  modifier?: boolean;
  /** Where the key went: the room (canvas, body, nothing) or something else (a field, a button). */
  onRoom: boolean;
  /** A dialog, the map, the room picker, the emote picker, a person's card, the lift or the help. */
  layerOpen: boolean;
  /** A panel that reads Space itself is open, or a mini golf round is on (arcade, golf, photo studio). */
  panelUsesSpace: boolean;
  seated: boolean;
  joined: boolean;
  now: number;
  /** When the last jump went (-Infinity: never). */
  last: number;
};

/** Why a jump press is ignored, or null when it hops. Checked in this order. */
export function jumpBlocked(ask: JumpAsk): JumpBlock | null {
  if (ask.repeat) return "repeat";
  if (ask.modifier) return "modifier";
  if (!ask.onRoom) return "focus";
  if (ask.layerOpen) return "layer";
  if (ask.panelUsesSpace) return "panel";
  if (!ask.joined) return "offline";
  if (ask.seated) return "seated";
  if (ask.now - ask.last < JUMP_COOLDOWN_MS) return "cooldown";
  return null;
}

/**
 * The key went to the room: nowhere in particular, <body>, or the room's canvas. A focused button
 * or link keeps Space for itself (it presses it), and a field types it.
 */
export function keyOnRoom(target: EventTarget | null, stage: Element | null): boolean {
  if (!target || typeof (target as Element).closest !== "function") return true;
  const element = target as Element;
  if (element === element.ownerDocument?.body) return true;
  return element.tagName === "CANVAS" && (stage === null || stage.contains(element));
}

/** A second tap on yourself inside `DOUBLE_TAP_MS` of the first. */
export const isDoubleTap = (lastTap: number, now: number) => now - lastTap <= DOUBLE_TAP_MS;
