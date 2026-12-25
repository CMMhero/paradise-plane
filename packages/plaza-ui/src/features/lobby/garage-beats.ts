import {
  CHARGE_MS,
  FLIP_BACK,
  LIFT_MOVE_MS,
  LIFT_UP_MS,
  PLUG_MS,
  SHINE_MS,
  UNPLUG_MS,
  WASH_MS,
  type ObjectUse,
} from "@plaza/contracts";
import { clamp01, lerp, smoothstep } from "./procedural";

/**
 * What happens when inside a use of the garage's charger, wash bay and car lift (contracts
 * lobby-garage.ts). Pure: every browser reads the same moment from the shared use, so the room sees
 * one story and someone who walks in halfway joins it there. garage-bays.ts draws and plays it.
 */

type Use = Pick<ObjectUse, "until" | "choice"> | null | undefined;
const span = (ms: number, from: number, to: number) => clamp01((ms - from) / (to - from));
const isBack = (use: NonNullable<Use>) => use.choice === FLIP_BACK;

// ---------------------------------------------------------------------------------------------
// The charger
// ---------------------------------------------------------------------------------------------

/** ms from the start: take the plug off its holster, carry it over, push it in, the lights come on. */
export const PLUG = { take: 620, over: 2_300, in: 2_700, on: 3_100 } as const;
/** ms from the start of unplugging: hand on the plug, pulled out, back in the holster. */
export const UNPLUG = { grab: 620, out: 1_000, home: 2_700 } as const;

export type Charging = {
  /** Where the plug is: 0 in its holster .. 1 in the car. */
  plug: number;
  /** Power flowing, 0..1. */
  on: number;
  /** How full the battery is. */
  level: number;
};
/** Where the battery starts, so there is always something to fill. */
const FLAT = 0.18;
/** A cable nobody came for goes home by itself in this long. */
const HOME_MS = 1_400;

export function chargeAt(use: Use, now: number): Charging {
  if (!use) return { plug: 0, on: 0, level: FLAT };
  if (use.until <= now) {
    const plug = isBack(use) ? 0 : 1 - smoothstep((now - use.until) / HOME_MS);
    return { plug, on: 0, level: isBack(use) ? FLAT : 1 };
  }
  if (isBack(use)) {
    const ms = now - (use.until - UNPLUG_MS);
    return { plug: 1 - smoothstep(span(ms, UNPLUG.out, UNPLUG.home)), on: 1 - span(ms, 300, UNPLUG.grab), level: FLAT };
  }
  const ms = now - (use.until - CHARGE_MS);
  return {
    plug: smoothstep(span(ms, PLUG.take, PLUG.over)),
    on: span(ms, PLUG.on, PLUG.on + 260),
    level: lerp(FLAT, 1, span(ms, PLUG_MS, CHARGE_MS)),
  };
}

// ---------------------------------------------------------------------------------------------
// The wash
// ---------------------------------------------------------------------------------------------

/** ms from the start: foam from the tail to the nose, rinsed back from the nose to the tail, then the shine. */
export const WASH = {
  take: 700,
  foam: 1_200,
  foamed: 5_200,
  rinse: 6_000,
  rinsed: 10_400,
  shine: 10_700,
  put: 12_600,
} as const;
/** Where they stand along the front of the car with the lance at its tail and at its nose. */
export const LANCE_SPAN = [376, 520] as const;
/** The clean car dulls over this long at the end of its shine. */
const DULL_MS = 60_000;

export type Washing = {
  /** ms into the wash itself, or null when nobody is at it. */
  ms: number | null;
  /** Along the car, 0 tail .. 1 nose: foam covers up to `foam`; the dirt shows from `clean` on. */
  foam: number;
  dirt: number;
  dirtFrom: number;
  /** How shiny its paint is, 0..1. */
  shine: number;
  /** How wet the floor is, 0..1. */
  wet: number;
};
const DIRTY: Washing = { ms: null, foam: 0, dirt: 1, dirtFrom: 0, shine: 0, wet: 0 };

export function washAt(use: Use, now: number): Washing {
  if (!use || use.until <= now) return DIRTY;
  const ms = now - (use.until - WASH_MS - SHINE_MS);
  if (ms >= WASH_MS) {
    const dull = 1 - clamp01((use.until - now) / DULL_MS);
    return {
      ms: null,
      foam: 0,
      dirt: dull,
      dirtFrom: 0,
      shine: 1 - dull,
      wet: 1 - span(ms, WASH_MS, WASH_MS + 40_000),
    };
  }
  const on = span(ms, WASH.foam, WASH.foamed);
  const off = span(ms, WASH.rinse, WASH.rinsed);
  return {
    ms,
    foam: ms < WASH.rinse ? on : 1 - off,
    dirt: ms < WASH.foamed ? 1 : 0,
    dirtFrom: on,
    shine: smoothstep(span(ms, WASH.shine, WASH.shine + 900)),
    wet: smoothstep(span(ms, WASH.foam + 600, WASH.rinse + 1_800)),
  };
}
/** Where along the car the lance points, 0 tail .. 1 nose, and whether it runs: 0 off, 1 foam, 2 water. */
export function lanceAt(ms: number): { at: number; flow: 0 | 1 | 2 } {
  if (ms < WASH.rinse - 200)
    return { at: span(ms, WASH.foam, WASH.foamed), flow: ms > WASH.foam && ms < WASH.foamed ? 1 : 0 };
  return { at: 1 - span(ms, WASH.rinse, WASH.rinsed), flow: ms > WASH.rinse && ms < WASH.rinsed ? 2 : 0 };
}

// ---------------------------------------------------------------------------------------------
// The lift
// ---------------------------------------------------------------------------------------------

/** The hand is on the button this long before the lift moves. */
export const LIFT_PRESS = 520;
export const LIFT_TRAVEL_MS = LIFT_MOVE_MS - LIFT_PRESS - 200;
/** Up: it gathers pace, slows and settles a touch into its catches. */
function rise(ms: number): number {
  const k = clamp01(ms / LIFT_TRAVEL_MS);
  const e = k * k * k * (k * (k * 6 - 15) + 10);
  const after = ms - LIFT_TRAVEL_MS;
  return after > 0 && after < 420 ? 1 - Math.sin((after / 420) * Math.PI) * 0.018 : e;
}

/** How high the car is, 0..1, and whether the lift is on its way. */
export function liftAt(use: Use, now: number): { up: number; moving: boolean } {
  if (!use) return { up: 0, moving: false };
  if (use.until <= now) {
    // Left up for too long, it comes down by itself.
    const ms = now - use.until;
    if (isBack(use) || ms >= LIFT_TRAVEL_MS) return { up: 0, moving: false };
    return { up: 1 - rise(ms), moving: true };
  }
  const back = isBack(use);
  const ms = now - (use.until - (back ? LIFT_MOVE_MS : LIFT_UP_MS)) - LIFT_PRESS;
  const k = rise(ms);
  return { up: back ? 1 - k : k, moving: ms > 0 && ms < LIFT_TRAVEL_MS };
}
