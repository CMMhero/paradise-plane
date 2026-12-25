import {
  featById,
  secretById,
  type LobbyFeatId,
  type LobbyRoomDef,
  type LobbySecretId,
  type ObjectUse,
  type RoomObject,
} from "@plaza/contracts";
import { canvasFont } from "./lobby-font";
import type { DrawPerson } from "./lobby-draw";
import type { Point } from "./lobby-state";
import { lobbySession } from "./use-lobby-session";

/**
 * What the playful objects share in the browser: the frame the canvas just drew (where you stand,
 * who is around, which switches are on), small speech labels floating in the room, the secrets
 * you found this visit, and a little per-account storage. lobby-canvas.tsx feeds `setPlayFrame`
 * every frame; handlers (world-props.ts and the panels) read it. Nothing here waits on the network.
 */

export type PlayFrame = {
  room: LobbyRoomDef;
  /** Your sub, or null before you joined. */
  you: string | null;
  /** Where you stand (your predicted spot), or null. */
  self: Point | null;
  /** You are walking this frame. */
  moving: boolean;
  /** Which way you face. */
  facing: "up" | "down" | "left" | "right";
  /** Everyone drawn this frame (you included). */
  people: readonly Point[];
  /** Everyone drawn this frame with their look and facing (mirrors reflect them). */
  drawn?: readonly DrawPerson[];
  /** Objects whose effect runs (switches that are on), by id, with the browser's clock. */
  objects: ReadonlyMap<string, ObjectUse> | undefined;
  now: number;
  reducedMotion: boolean;
  font: string;
  /** Room units per CSS pixel are 1 / scale. */
  scale: number;
};

let frame: PlayFrame | null = null;

export const setPlayFrame = (next: PlayFrame) => {
  frame = next;
};
export const playFrame = (): PlayFrame | null => frame;

/** Whether a switch (`toggle` object) of the current room is switched: lights off, blinds shut, a fan or TV on. */
export function switched(objectId: string, now = Date.now()): boolean {
  const use = frame?.objects?.get(objectId);
  return use !== undefined && use.until > now;
}

/** How far you stand from `object`'s spot, or Infinity. */
export const distanceTo = (object: Pick<RoomObject, "stand">): number =>
  frame?.self ? Math.hypot(frame.self.x - object.stand.x, frame.self.y - object.stand.y) : Infinity;

/** Local, time-boxed effects started by a use here (a fish-food sprinkle, a camera flash), by object id. */
const usedAt = new Map<string, number>();
export const markUse = (id: string, now = Date.now()) => void usedAt.set(id, now);
export const sinceUse = (id: string, now = Date.now()): number => now - (usedAt.get(id) ?? -Infinity);

// ---------------------------------------------------------------------------------------------
// Messages to the server (existing relays only)
// ---------------------------------------------------------------------------------------------

type Sender = (data: unknown) => void;
let sender: Sender = (data) => void lobbySession().publish(data);
/** For tests. */
export const setPlaySender = (next: Sender) => {
  sender = next;
};
export const sendPlay = (data: unknown) => sender(data);

// ---------------------------------------------------------------------------------------------
// Floating labels
// ---------------------------------------------------------------------------------------------

type Saying = { text: string; x: number; y: number; at: number; ms: number };
const sayings: Saying[] = [];

/** A short label floating up from `at` (room units) for `ms`: "Squeak!", the time, a secret found. */
export function say(text: string, at: Point, ms = 2_400, now = Date.now()) {
  // One label per spot: a new one replaces what was said there.
  for (let i = sayings.length - 1; i >= 0; i--)
    if (Math.abs(sayings[i]!.x - at.x) < 24 && Math.abs(sayings[i]!.y - at.y) < 24) sayings.splice(i, 1);
  sayings.push({ text, x: at.x, y: at.y, at: now, ms });
  if (sayings.length > 8) sayings.shift();
}

/** Above an object: its centre, a little over its top. */
export const over = (object: Pick<RoomObject, "x" | "y" | "w">): Point => ({
  x: object.x + object.w / 2,
  y: object.y - 6,
});

/** Draws the floating labels, at screen size, in room units (after people, before tags). */
export function drawSayings(ctx: CanvasRenderingContext2D, now: number, font: string, unit: (px: number) => number) {
  for (let i = sayings.length - 1; i >= 0; i--) if (now - sayings[i]!.at > sayings[i]!.ms) sayings.splice(i, 1);
  if (sayings.length === 0) return;
  const size = unit(11);
  ctx.font = canvasFont(font, size, 700);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (const saying of sayings) {
    const age = (now - saying.at) / saying.ms;
    const lift = Math.min(1, age * 4) * size * 1.2;
    ctx.globalAlpha = age > 0.8 ? (1 - age) / 0.2 : 1;
    const w = ctx.measureText(saying.text).width + size * 1.2;
    const h = size * 1.8;
    const y = saying.y - lift - h / 2;
    ctx.fillStyle = "rgba(22,24,32,0.85)";
    ctx.beginPath();
    ctx.roundRect(saying.x - w / 2, y - h / 2, w, h, h / 2);
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.fillText(saying.text, saying.x, y + size * 0.05);
  }
  ctx.globalAlpha = 1;
}

// ---------------------------------------------------------------------------------------------
// Secrets
// ---------------------------------------------------------------------------------------------

let repeating = false;
/**
 * Runs `play` as one more move of a held E (interact-hold.ts): it looks and sounds as always, but finds
 * no secret and moves no feat on. Holding a key earns nothing that a press did not.
 */
export function asHeldRepeat(play: () => void): void {
  repeating = true;
  try {
    play();
  } finally {
    repeating = false;
  }
}
export const heldRepeat = (): boolean => repeating;

/** The finder's own performance (act-eggs.ts plugs in: it reads this file). */
let onFind: ((id: string, now: number) => void) | null = null;
export const onFound = (play: (id: string, now: number) => void) => void (onFind = play);
export const celebrate = (id: string, now: number) => onFind?.(id, now);

const foundNow = new Set<string>();

/**
 * You found a secret: a label over you (or `at`) the first time this visit, and the server records
 * it once for the achievement (it checks you are where the secret is). Repeats cost nothing.
 */
export function foundSecret(id: LobbySecretId, at?: Point, now = Date.now()) {
  const secret = secretById(id);
  if (!secret || repeating) return;
  const where = at ?? frame?.self;
  if (!foundNow.has(id)) {
    foundNow.add(id);
    if (where) say(`Secret found: ${secret.name}`, { x: where.x, y: where.y - 40 }, 4_000, now);
    celebrate(id, now);
    sendPlay({ kind: "secret", id });
  }
}

const doneNow = new Set<string>();

/**
 * You did something worth a badge (a feat, see lobby-play.ts): a label over you the first time this
 * visit, and the server records it once for its achievement (it checks room and distance).
 */
export function foundFeat(id: LobbyFeatId, at?: Point, now = Date.now()) {
  const feat = featById(id);
  if (!feat || repeating || doneNow.has(id)) return;
  doneNow.add(id);
  const where = at ?? frame?.self;
  if (where) say(feat.name, { x: where.x, y: where.y - 40 }, 3_500, now);
  celebrate(id, now);
  sendPlay({ kind: "feat", id });
}

/**
 * One more step towards a feat that wants `goal` of something (feeds, notes). The count is kept per
 * account in this browser and stops at `goal`; the feat is reported once it is reached.
 */
export function stepFeat(id: LobbyFeatId, goal: number, at?: Point, now = Date.now()) {
  if (repeating) return;
  const key = `feat.${id}`;
  const steps = Math.min(goal, readPlay<number>(key, 0) + 1);
  writePlay(key, steps);
  if (steps >= goal) foundFeat(id, at, now);
}

/** For tests. */
export const resetPlay = () => {
  foundNow.clear();
  doneNow.clear();
  sayings.length = 0;
  frame = null;
  memory.clear();
  usedAt.clear();
};

// ---------------------------------------------------------------------------------------------
// Small per-account storage
// ---------------------------------------------------------------------------------------------

const memory = new Map<string, string>();
const storeKey = (key: string) => `plaza.lobby.play.${frame?.you ?? "anon"}.${key}`;

/** Reads a small JSON value kept for this account in this browser; `fallback` when missing or broken. */
export function readPlay<T>(key: string, fallback: T): T {
  const full = storeKey(key);
  try {
    const raw = window.localStorage.getItem(full) ?? memory.get(full);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    const raw = memory.get(full);
    return raw ? (JSON.parse(raw) as T) : fallback;
  }
}

export function writePlay(key: string, value: unknown) {
  const full = storeKey(key);
  const raw = JSON.stringify(value);
  memory.set(full, raw);
  try {
    window.localStorage.setItem(full, raw);
  } catch {
    // Private windows: the in-memory copy lasts the visit.
  }
}

/** A stable 0..1 number from a text, for deterministic surprises (1 in 20 golden cups). */
export function chance(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return ((h >>> 0) % 100_000) / 100_000;
}

/** The local day as YYYY-MM-DD (the device's time zone), for daily things. */
export const localDay = (now: number): string => {
  const d = new Date(now);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
