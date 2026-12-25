import type { LobbyRoomDef } from "@plaza/contracts";
import { onCanvasReset } from "./canvas-reset";
import { burst } from "./item-sound";
import { JUMP_MS, jumpAge } from "./jump";
import { LAWN_END } from "./lawn-edge";
import { addMote } from "./motes";
import { clamp, hash1, spring, stepSpring, type Spring } from "./procedural";
import { POND_SHAPE } from "./prop-green";
import { roomFootprints } from "./room-art";
import { sharpStep } from "./sharp-scale";
import { gustAt } from "./wind";

/**
 * The garden's lawn: tufts that bow in the wind, are pushed aside by feet, paws and wheels, and come up again.
 * What is trodden stays low for a few seconds, so a walk over the lawn leaves a light trail that fades.
 *
 * The tufts stand on a fixed grid, off everything that is not lawn (the painters' own boxes say what is). Only
 * those in sight are stepped, only those somebody stirred have a spring at work, and each is one small copy out of
 * a sheet that has a tuft at every lean.
 */

type Ctx = CanvasRenderingContext2D;
type View = { x0: number; y0: number; x1: number; y1: number };
export type Foot = { x: number; y: number; walking: boolean; sub?: string | undefined; reach: number };

const CELL = 35;
/** Seconds until trodden grass has mostly stood up. */
const RECOVER_S = 2.6;

type Tuft = {
  x: number;
  y: number;
  tall: number;
  seed: number;
  bend: Spring;
  /** 0 standing to 1 flat, and which way it was pushed. */
  press: number;
  side: number;
  /** Somebody touched it and it has not come to rest. */
  stirred: boolean;
};
const lawns = new WeakMap<LobbyRoomDef, Tuft[]>();

/** Where the tufts of the garden stand. */
export function tuftsOf(room: LobbyRoomDef): readonly Tuft[] {
  let tufts = lawns.get(room);
  if (tufts) return tufts;
  tufts = [];
  const things = roomFootprints(room).filter((box) => box.op !== "contact" && box.w * box.h > 40);
  const { width, height } = room.size;
  for (let row = 0; row * CELL < height - 90; row++)
    for (let col = 0; col * CELL < LAWN_END - 60; col++) {
      const n = row * 97 + col;
      const x = 48 + col * CELL + hash1(n, 1) * 22;
      const y = 64 + row * CELL + hash1(n, 2) * 22;
      if (hash1(n, 3) < 0.18 || x > LAWN_END || y > height - 40 || x > width - 40) continue;
      const pond = Math.hypot((x - POND_SHAPE.cx) / (POND_SHAPE.rx + 26), (y - POND_SHAPE.cy) / (POND_SHAPE.ry + 26));
      if (pond < 1) continue;
      if (things.some((b) => x > b.x - 5 && x < b.x + b.w + 5 && y > b.y - 1 && y - 9 < b.y + b.h)) continue;
      tufts.push({
        x,
        y,
        tall: 6 + hash1(n, 4) * 4.5,
        seed: hash1(n, 5) * 40,
        bend: spring(0),
        press: 0,
        side: 1,
        stirred: false,
      });
    }
  lawns.set(room, tufts);
  return tufts;
}

let steppedAt = 0;
let kickedAt = 0;
let heardAt = 0;
const KICK_MS = 170;
const BLADES = ["#5f9a45", "#74ad52", "#8cc56b"] as const;
const PETALS = ["#f4f1ea", "#f2a0c4", "#f2d06b"] as const;

/** Whether (`x`, `y`) is on the lawn, near enough to a tuft to rustle. */
const onLawn = (tufts: readonly Tuft[], x: number, y: number): boolean => {
  for (const t of tufts) if (Math.abs(t.x - x) < 26 && Math.abs(t.y - y) < 22) return true;
  return false;
};

/** Blades and a petal fly from under quick feet, and more of them as a jump lands. */
function kick(room: LobbyRoomDef, tufts: readonly Tuft[], feet: readonly Foot[], self: string | null, now: number) {
  if (now - kickedAt < KICK_MS) return;
  kickedAt = now;
  const slot = Math.floor(now / KICK_MS);
  for (let i = 0; i < feet.length; i++) {
    const f = feet[i]!;
    const age = f.sub ? jumpAge(f.sub, now) : null;
    const landed = age !== null && age >= JUMP_MS && age < JUMP_MS + KICK_MS;
    if (!landed && !f.walking) continue;
    if (!onLawn(tufts, f.x, f.y)) continue;
    const luck = hash1(slot + i * 13, 7);
    const n = landed ? 6 : luck < 0.4 ? 1 : 0;
    for (let k = 0; k < n; k++) {
      const a = hash1(slot + k * 7, 8 + i) - 0.5;
      const petal = hash1(slot + k * 3, 9) < 0.18;
      addMote(petal ? "petal" : "blade", room.id, f.x + a * 16, f.y, now, {
        floor: f.y + 3,
        vx: a * (landed ? 90 : 46),
        up: petal ? 34 : 44 + hash1(k + slot, 4) * 26,
        size: petal ? 1.3 : 1.5,
        color: petal ? PETALS[(slot + k) % 3]! : BLADES[(slot + k) % 3]!,
      });
    }
    if (f.sub !== undefined && f.sub === self && now - heardAt > 310) {
      heardAt = now;
      burst(landed ? 0.5 : 0.16, 3_400 + luck * 900, 0.09, 0.05, { q: 0.6 });
    }
  }
}

/** Steps and draws the lawn in sight. `force` is the wind's (wind.ts). */
export function drawLawn(
  ctx: Ctx,
  room: LobbyRoomDef,
  feet: readonly Foot[],
  self: string | null,
  now: number,
  force: number,
  still: boolean,
  view: View,
): void {
  const tufts = tuftsOf(room);
  const gap = (now - steppedAt) / 1_000;
  steppedAt = now;
  const dt = clamp(gap, 0, 0.05);
  const stand = Math.exp(-Math.max(0, gap) / RECOVER_S);
  if (!still) kick(room, tufts, feet, self, now);
  const m = ctx.getTransform?.();
  const k = m ? Math.hypot(m.a, m.b) : 0;
  // Close by there are few in sight and each is large: those are drawn as they are.
  const near = k > SHEET_MOST;
  const art = near ? null : sheetOf(k);
  if (art) ctx.imageSmoothingEnabled = true;
  for (let i = 0; i < tufts.length; i++) {
    const t = tufts[i]!;
    if (t.x < view.x0 - 14 || t.x > view.x1 + 14 || t.y < view.y0 - 2 || t.y > view.y1 + 14) continue;
    t.press = t.press < 0.01 ? 0 : t.press * stand;
    for (let j = 0; j < feet.length; j++) {
      const f = feet[j]!;
      const dx = t.x - f.x;
      const dy = (t.y - f.y) * 1.5;
      const by = 1 - (dx * dx + dy * dy) / (f.reach * f.reach);
      if (by <= 0) continue;
      if (by > t.press) t.press = by;
      t.side = dx >= 0 ? 1 : -1;
      t.stirred = true;
    }
    const lean = still
      ? 0
      : force * (0.05 + gustAt(t.x, t.y, now) * (0.26 + 0.03 * Math.sin(now / 230 + t.seed))) * (1 - t.press * 0.7) +
        Math.sin(now / 900 + t.seed) * 0.05;
    const target = lean + t.side * t.press * 1.15;
    if (still || gap > 0.5 || !t.stirred) {
      t.bend.x = target;
      t.bend.v = 0;
    } else {
      stepSpring(t.bend, target, 95, 9, dt);
      // Up again and quiet: from here the wind alone moves it.
      t.stirred = t.press > 0 || Math.abs(t.bend.x - target) > 0.004 || Math.abs(t.bend.v) > 0.05;
    }
    const a = clamp(t.bend.x, -MAX_LEAN, MAX_LEAN);
    const tall = (t.tall * (1 - t.press * 0.3)) / BASE;
    if (near) {
      ctx.save();
      ctx.translate(t.x, t.y);
      ctx.scale(tall, tall);
      paintTuft(ctx, a);
      ctx.restore();
    }
    if (!art) continue;
    const step = Math.round(((a + MAX_LEAN) / (MAX_LEAN * 2)) * (LEANS - 1));
    ctx.drawImage(
      art.image,
      (step % COLS) * art.w,
      Math.floor(step / COLS) * art.h,
      art.w,
      art.h,
      t.x - HALF * tall,
      t.y - UP * tall,
      HALF * 2 * tall,
      (art.h / art.scale) * tall,
    );
  }
}

/** The sheet's tuft is painted `BASE` units tall; its cell reaches `HALF` to each side of the root, `UP` and `DOWN`. */
const BASE = 10.5;
const HALF = 16;
const UP = 13;
const DOWN = 4;
const MAX_LEAN = 1.3;
/** So many that one lean to the next is less than a third of a pixel at the tip. */
const LEANS = 96;
const COLS = 12;
/** The closest zoom the sheet is made for, device pixels a unit. */
const SHEET_MOST = 6;
type Sheet = { image: HTMLCanvasElement; scale: number; w: number; h: number };
let sheet: Sheet | null = null;
onCanvasReset(() => {
  sheet = null;
});

function sheetOf(k: number): Sheet | null {
  const scale = Math.max(1, sharpStep(k));
  if (sheet?.scale === scale || typeof document === "undefined") return sheet;
  const w = HALF * 2 * scale;
  const h = Math.ceil((UP + DOWN) * scale);
  const image = document.createElement("canvas");
  image.width = w * COLS;
  image.height = h * (LEANS / COLS);
  const g = image.getContext("2d");
  if (!g) return (sheet = null);
  for (let i = 0; i < LEANS; i++) {
    g.setTransform(scale, 0, 0, scale, (i % COLS) * w + HALF * scale, Math.floor(i / COLS) * h + UP * scale);
    paintTuft(g, (i / (LEANS - 1)) * MAX_LEAN * 2 - MAX_LEAN);
  }
  return (sheet = { image, scale, w, h });
}

/** Three blades from (0, 0), leaning `a`: two in the first tone, the short one in front in the lighter. */
function paintTuft(g: Ctx, a: number) {
  const x = Math.sin(a) * BASE;
  const y = Math.cos(a) * BASE;
  g.lineCap = "round";
  g.lineWidth = 1.3;
  g.strokeStyle = BLADES[0];
  g.beginPath();
  g.moveTo(-1, 0);
  g.quadraticCurveTo(-2 + x * 0.25, -y * 0.6, -3.4 + x, -y);
  g.moveTo(1.4, 0);
  g.quadraticCurveTo(1.8 + x * 0.25, -y * 0.65, 3.6 + x, -y * 0.92);
  g.stroke();
  g.strokeStyle = BLADES[1];
  g.beginPath();
  g.moveTo(0.2, 0.6);
  g.quadraticCurveTo(0.2 + x * 0.23, -y * 0.47, 0.3 + x * 0.78, -y * 0.78);
  g.stroke();
}

/** For tests. */
export const resetGrass = (room: LobbyRoomDef): void => {
  lawns.delete(room);
  steppedAt = kickedAt = heardAt = 0;
};
