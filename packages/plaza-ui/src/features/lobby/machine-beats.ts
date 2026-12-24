import { useMs, type LobbyAvatar, type LobbyDrink, type ObjectKind, type ObjectUse } from "@plaza/contracts";
import { clamp01, smoothstep } from "./procedural";
import { chance } from "./world-play";

/**
 * What happens when inside one use of a pretend machine (contracts lobby-machines.ts), in ms from its
 * start. Pure: every browser reads the same beats from the shared use (who, until when, what was
 * picked) and that person's look, so the whole room sees one story and someone walking in halfway
 * joins at the right place. world-machines.ts draws and plays them.
 */

// ---------------------------------------------------------------------------------------------
// The readers
// ---------------------------------------------------------------------------------------------

export type ScanBeats = {
  /** The finger is down, or the face is in the frame: the first scan runs from here to `read`. */
  scan: number;
  read: number;
  /** A first try that did not take: told until `again`, then a second scan up to `ok`. */
  again: number | null;
  ok: number;
};
export type ScanStage = "idle" | "scan" | "miss" | "ok";

const FINGER: ScanBeats = { scan: 620, read: 1_500, again: null, ok: 1_500 };
const FINGER_TWICE: ScanBeats = { scan: 620, read: 1_400, again: 2_150, ok: 2_950 };
const FACE: ScanBeats = { scan: 560, read: 1_900, again: null, ok: 1_900 };
const FACE_COVERED: ScanBeats = { scan: 560, read: 1_250, again: 2_500, ok: 3_500 };

/** One scan in this many asks for the finger again. */
const MISS_CHANCE = 0.16;
export const fingerBeats = (key: string): ScanBeats => (chance(`${key}:finger`) < MISS_CHANCE ? FINGER_TWICE : FINGER);

/** What hides a face from the reader, in the order it asks. */
export type Cover = "mask" | "shades" | "helmet";
const DARK_GLASSES: ReadonlySet<string> = new Set([
  "shades",
  "aviator",
  "tinted",
  "wraparound",
  "sport-shades",
  "smart-shades",
  "smart-sand",
  "visor",
  "led-visor",
  "goggles",
  "brass-goggles",
  "snorkel",
  "shutter",
  "pixel",
  "threed",
  "swirl",
  "vr-cardboard",
  "vr-white",
  "vr-gaming",
]);
const FULL_HELMETS: ReadonlySet<string> = new Set(["moto-helmet", "astro-bubble"]);

/** What covers this look's face, or null. `face_mask` may come from a newer look than this browser knows. */
export function coverOf(look: Pick<LobbyAvatar, "glasses" | "hat" | "face_mask">): Cover | null {
  if (look.face_mask !== "none") return "mask";
  if (FULL_HELMETS.has(look.hat)) return "helmet";
  return DARK_GLASSES.has(look.glasses) ? "shades" : null;
}
export const COVER_LINES: Record<Cover, string> = {
  mask: "Peek out of that mask for me?",
  shades: "Too cool! Lift the shades a sec?",
  helmet: "Anyone in there? Visor up, please!",
};
export const faceBeats = (cover: Cover | null): ScanBeats => (cover ? FACE_COVERED : FACE);

/** Where a scan is at `ms`: its stage and how far through it, 0..1 (`ok` keeps counting ms in `k`'s place past 1). */
export function scanAt(beats: ScanBeats, ms: number): { stage: ScanStage; k: number } {
  if (ms < beats.scan) return { stage: "idle", k: clamp01(ms / beats.scan) };
  if (ms >= beats.ok) return { stage: "ok", k: clamp01((ms - beats.ok) / 420) };
  if (ms < beats.read) return { stage: "scan", k: (ms - beats.scan) / (beats.read - beats.scan) };
  const again = beats.again ?? beats.ok;
  if (ms < again) return { stage: "miss", k: (ms - beats.read) / (again - beats.read) };
  return { stage: "scan", k: (ms - again) / (beats.ok - again) };
}

/** The gate after a good scan: 0 shut .. 1 open, over a use of `total` ms. */
export const gateOpen = (beats: ScanBeats, ms: number, total: number): number =>
  smoothstep((ms - beats.ok - 120) / 420) * (1 - smoothstep((ms - total + 420) / 420));

/** Someone's first name, short enough for a small screen. */
export function firstName(name: string): string {
  const first = name.trim().split(/\s+/)[0] ?? "";
  const letters = [...first];
  return letters.length > 10 ? `${letters.slice(0, 9).join("")}…` : first;
}

// ---------------------------------------------------------------------------------------------
// The machines that pour
// ---------------------------------------------------------------------------------------------

export type PourBeats = {
  /** The cup is put down under the spout. */
  cup: number;
  press: number;
  /** Beans, for coffee. */
  grind: readonly [number, number] | null;
  /** Coffee, or the water. */
  pour: readonly [number, number];
  /** The steam wand, then milk (or the americano's hot water) on top. */
  steam: readonly [number, number] | null;
  top: readonly [number, number] | null;
  /** The share of the cup the first pour fills. */
  first: number;
  /** The cup is full and the last drops have fallen: a hand takes it. */
  take: number;
};

const WATER: PourBeats = {
  cup: 420,
  press: 760,
  grind: null,
  pour: [900, 3_550],
  steam: null,
  top: null,
  first: 1,
  take: 4_150,
};
const POURS: Record<LobbyDrink, PourBeats> = {
  "water-normal": WATER,
  "water-cold": WATER,
  "water-hot": WATER,
  espresso: {
    cup: 420,
    press: 800,
    grind: [900, 2_000],
    pour: [2_300, 4_300],
    steam: null,
    top: null,
    first: 1,
    take: 4_800,
  },
  americano: {
    cup: 420,
    press: 800,
    grind: [900, 2_000],
    pour: [2_300, 3_900],
    steam: null,
    top: [4_000, 5_200],
    first: 0.4,
    take: 5_600,
  },
  latte: {
    cup: 420,
    press: 800,
    grind: [900, 2_000],
    pour: [2_300, 3_900],
    steam: [4_000, 5_250],
    top: [5_300, 6_800],
    first: 0.32,
    take: 7_200,
  },
  cappuccino: {
    cup: 420,
    press: 800,
    grind: [900, 2_000],
    pour: [2_300, 3_900],
    steam: [4_000, 5_450],
    top: [5_500, 6_800],
    first: 0.4,
    take: 7_200,
  },
};
export const pourBeats = (drink: LobbyDrink): PourBeats => POURS[drink];

const share = (ms: number, span: readonly [number, number]): number => clamp01((ms - span[0]) / (span[1] - span[0]));
export const during = (ms: number, span: readonly [number, number] | null): boolean =>
  span !== null && ms >= span[0] && ms < span[1];

/** How full the cup is at `ms`, 0..1: slower as a stream starts and stops, never less than before. */
export function levelAt(beats: PourBeats, ms: number): number {
  const flow = (k: number) => k * 0.7 + smoothstep(k) * 0.3;
  const base = flow(share(ms, beats.pour)) * (beats.top ? beats.first : 1);
  return beats.top ? base + flow(share(ms, beats.top)) * (1 - beats.first) : base;
}
/** How much of what is in the cup came on top (milk, the americano's water), 0..1 of its full share. */
export const toppedAt = (beats: PourBeats, ms: number): number => (beats.top ? share(ms, beats.top) : 0);

/** How long `use` of an object of `kind` has run at `now`, ms (negative before it, past its length after). */
export const ranFor = (kind: ObjectKind, use: ObjectUse, now: number): number =>
  now - (use.until - useMs(kind, use.choice));
