/**
 * Space makes your figure hop (docs/lobby-gameplay.md, "Jump"). Pure parts here: the arc, the
 * landing squash and dust, the per-person store the renderer reads, and the guards the key and
 * the double tap go through. The hop is drawn as an offset of the figure only: the logical
 * position, the walking and the collisions all stay on the ground.
 *
 * The arc is a thrown ball's: up with an ease-out, down with an ease-in, the two quadratic halves
 * meeting at the peak. Then a short squash on landing and a dust puff at the feet. Reduced motion
 * shows a 6 unit nod with no squash and no dust.
 */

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

export type JumpPose = {
  /** Units up. */
  lift: number;
  /** Squash of the push and the landing, 0 to about 0.16: wider by this much and shorter by it, around the feet; a little under 0 going up. */
  squash: number;
  /** The dust puff's progress, 0 to 1, or null when there is none. */
  dust: number | null;
  /** 0 to 1: how high the figure is against a full hop (for the shadow). */
  air: number;
};

const SQUASH = 0.16;
/** The push off the floor. */
const PUSH_MS = 70;

/** What a hop `age` ms old looks like; null when it is over (or not started). */
export function jumpPose(age: number, reducedMotion: boolean): JumpPose | null {
  if (!(age >= 0)) return null;
  if (reducedMotion) {
    if (age >= JUMP_MS) return null;
    const lift = hopHeight(age, NOD_HEIGHT);
    return { lift, squash: 0, dust: null, air: lift / JUMP_HEIGHT };
  }
  if (age >= JUMP_MS + DUST_MS) return null;
  const lift = hopHeight(age);
  const landed = age - JUMP_MS;
  // A quick squash that springs back: sin over the landing window, 0 at both ends.
  // Down into the push at the very start, long and thin on the way up.
  const push = age < PUSH_MS ? Math.sin((age / PUSH_MS) * Math.PI) * SQUASH * 0.7 : 0;
  const long =
    age >= PUSH_MS && age < JUMP_MS / 2 ? -0.05 * Math.sin(((age - PUSH_MS) / (JUMP_MS / 2 - PUSH_MS)) * Math.PI) : 0;
  const squash = landed >= 0 && landed < LAND_MS ? Math.sin((landed / LAND_MS) * Math.PI) * SQUASH : push + long;
  const dust = landed >= 0 ? landed / DUST_MS : null;
  return { lift, squash, dust, air: lift / JUMP_HEIGHT };
}

// ---------------------------------------------------------------------------------------------
// Who is hopping (yours started locally, others' from the relay)
// ---------------------------------------------------------------------------------------------

const started = new Map<string, number>();

/** `sub` hopped at local time `now`. */
export function startJump(sub: string, now: number): void {
  started.set(sub, now);
  // Tidy: old hops are over, and a crowded room should not grow the map forever.
  if (started.size > 64) for (const [who, at] of started) if (now - at > JUMP_MS + DUST_MS) started.delete(who);
}

/** How far into a hop `sub` is, ms, or null when they are not hopping. */
export function jumpAge(sub: string, now: number): number | null {
  const at = started.get(sub);
  if (at === undefined) return null;
  const age = now - at;
  if (age > JUMP_MS + DUST_MS) {
    started.delete(sub);
    return null;
  }
  return age;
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
