import { clamp01 } from "./procedural";

/**
 * The office kit's pure logic (v2.35): how full a sanitizer or candy jar is, where a print job is in
 * its run, and the word tables every browser picks from with the same seed. world-office-kit.ts
 * keeps the per-object state and draws; placements are in contracts `lobby-office-kit.ts`.
 *
 * No free text travels: a play sends only a seed and a count, and what everyone sees is picked here.
 */

// ---------------------------------------------------------------------------------------------
// Word tables
// ---------------------------------------------------------------------------------------------

export const SANITIZER_LINES = [
  "Smells like lemon",
  "Smells like lemon. Squeaky clean!",
  "Lemony fresh",
  "Smells like lemon (and a bit like a hospital)",
  "Zesty. Germs gone.",
] as const;

export type Plaster = { name: string; colour: string; dots: string };
export const PLASTERS: readonly Plaster[] = [
  { name: "a plain plaster", colour: "#e8b98f", dots: "#c99468" },
  { name: "a dinosaur plaster", colour: "#8fd17f", dots: "#3f8a3a" },
  { name: "a star plaster", colour: "#ffd166", dots: "#e09a1c" },
  { name: "a rainbow plaster", colour: "#ff9fbf", dots: "#7c5cff" },
  { name: "a cat plaster", colour: "#9ad0ff", dots: "#2f6fb6" },
];

export type Candy = { flavour: string; colour: string };
export const CANDIES: readonly Candy[] = [
  { flavour: "Strawberry", colour: "#e5484d" },
  { flavour: "Lemon", colour: "#f2c94c" },
  { flavour: "Lime", colour: "#46a758" },
  { flavour: "Blueberry", colour: "#3e63dd" },
  { flavour: "Grape", colour: "#8e4ec6" },
  { flavour: "Orange", colour: "#f76b15" },
  { flavour: "Mint", colour: "#4cc9b0" },
  { flavour: "Cola", colour: "#8b5a2b" },
  { flavour: "Mystery flavour", colour: "#f4f1ea" },
];

export const TEST_PAGES = [
  "a very serious bar chart",
  "'Hello, World' in 72 pt",
  "a cat, in landscape",
  "the quarterly memes report",
  "a lovely colour gradient",
  "someone's lunch order",
  "a smiley face, slightly smudged",
  "page 1 of 1. Phew.",
] as const;

export const FOLDERS = [
  "Final_FINAL_v7 (2)",
  "Taxes 1998",
  "Do not open",
  "Ideas (mostly bad)",
  "Receipts from the moon",
  "Passwords (not really)",
  "Meetings about meetings",
  "Misc. (misc.)",
  "Plans for world domination",
  "The good stapler (empty)",
  "Old party photos",
  "Stuff",
] as const;

/** A stable pick from `list` by a 0..1 number. */
export const pickBy = <T>(list: readonly T[], k: number): T =>
  list[Math.min(list.length - 1, Math.max(0, Math.floor(k * list.length)))]!;

// ---------------------------------------------------------------------------------------------
// Sanitizer: a bottle that empties a tenth a press and slowly fills back up
// ---------------------------------------------------------------------------------------------

export const GEL_PER_PRESS = 0.1;
/** Empty to full in this long. */
export const GEL_REFILL_MS = 200_000;

export type Gel = { level: number; at: number };

/** How full the bottle is now (0..1). */
export const gelLevel = (gel: Gel | undefined, now: number): number =>
  gel ? clamp01(gel.level + Math.max(0, now - gel.at) / GEL_REFILL_MS) : 1;

/** A press: the level after it, and whether gel came out. */
export function pressGel(gel: Gel | undefined, now: number): { gel: Gel; squirted: boolean } {
  const level = gelLevel(gel, now);
  const squirted = level >= GEL_PER_PRESS - 1e-9;
  return { gel: { level: squirted ? level - GEL_PER_PRESS : level, at: now }, squirted };
}

// ---------------------------------------------------------------------------------------------
// Candy jar: twelve candies, then a joke refill timer
// ---------------------------------------------------------------------------------------------

export const JAR_FULL = 12;
export const JAR_REFILL_MS = 180_000;

export type Jar = { left: number; emptyAt: number | null };

/** The jar now: full again once the refill time after it emptied has passed. */
export function jarNow(jar: Jar | undefined, now: number): Jar {
  if (!jar) return { left: JAR_FULL, emptyAt: null };
  if (jar.left <= 0 && jar.emptyAt !== null && now - jar.emptyAt >= JAR_REFILL_MS)
    return { left: JAR_FULL, emptyAt: null };
  return jar;
}

/** Taking one: the jar after, or null when it is empty (then `refillIn` says how long). */
export function takeCandy(jar: Jar | undefined, now: number): Jar | null {
  const current = jarNow(jar, now);
  if (current.left <= 0) return null;
  const left = current.left - 1;
  return { left, emptyAt: left === 0 ? now : null };
}

/** Milliseconds until an empty jar refills (0 when it has candy). */
export const refillIn = (jar: Jar | undefined, now: number): number => {
  const current = jarNow(jar, now);
  return current.left > 0 || current.emptyAt === null ? 0 : Math.max(0, JAR_REFILL_MS - (now - current.emptyAt));
};

/** "2:59" */
export const clockText = (ms: number): string => {
  const s = Math.ceil(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

// ---------------------------------------------------------------------------------------------
// Printer: scan, print, the page out in the tray (or stuck half way)
// ---------------------------------------------------------------------------------------------

export const SCAN_MS = 1_400;
export const FEED_MS = 2_200;
/** How long the printed page lies in the tray. */
export const PAGE_STAYS_MS = 9_000;
/** Roughly one print in seven jams. */
export const JAM_CHANCE = 0.15;
/** A jammed page stops this far out. */
export const JAM_AT = 0.45;

export type PrintPhase =
  | { phase: "idle" }
  | { phase: "scan"; k: number }
  | { phase: "feed"; k: number; jam: boolean }
  | { phase: "done"; k: number; jam: boolean };

/** Where a job started `ms` ago is: `k` is progress through the phase (the page's way out when feeding). */
export function printPhase(ms: number, jam: boolean): PrintPhase {
  if (!(ms >= 0)) return { phase: "idle" };
  if (ms < SCAN_MS) return { phase: "scan", k: ms / SCAN_MS };
  const feed = ms - SCAN_MS;
  if (feed < FEED_MS) return { phase: "feed", k: jam ? Math.min(JAM_AT, feed / FEED_MS) : feed / FEED_MS, jam };
  const rest = feed - FEED_MS;
  if (rest < PAGE_STAYS_MS) return { phase: "done", k: rest / PAGE_STAYS_MS, jam };
  return { phase: "idle" };
}

/** The printer is busy (a new job would be refused) until its page is out. */
export const printBusy = (ms: number): boolean => ms >= 0 && ms < SCAN_MS + FEED_MS;

// ---------------------------------------------------------------------------------------------
// The feat: four of the five kinds
// ---------------------------------------------------------------------------------------------

export const KIT_FEAT_KINDS = 4;

/** The kinds used so far with `kind` added (no repeats). */
export const addKind = (seen: readonly string[], kind: string): string[] =>
  seen.includes(kind) ? [...seen] : [...seen, kind];
