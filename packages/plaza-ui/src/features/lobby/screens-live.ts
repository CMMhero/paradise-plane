import type { LobbyRoomDef, RoomObject } from "@plaza/contracts";
import { boxInView, type ViewBox } from "./cull";
import { clamp01, easeInOutCubic, hash1, lerp, smoothstep } from "./procedural";
import type { Picture } from "./prop-desk";
import { panelsOf, type PanelMark } from "./room-art";

/**
 * The monitors on desks, consoles and counters at work: code being typed and scrolled, a sheet's cursor
 * moving on, bars that grow to new heights, dots traveling over a map. Drawn over the still picture the room
 * art gave the same panel (prop-desk.ts `screenPicture`), which stays as it is under reduced motion.
 *
 * Each panel runs on its own clock (its seed), so a row of desks never moves as one. Everything is a closed
 * function of time. Changes ease or type; nothing blinks faster than once a second.
 */

type Ctx = CanvasRenderingContext2D;
type Painter = (ctx: Ctx, m: PanelMark, t: number) => void;

const CODE_INK = ["#e879a8", "#7ee0ff", "#f2c94c"] as const;
const ROWS = 6;
/** Seconds to type a line; then the page moves up by one. */
const LINE_S = 2.6;

const code: Painter = (ctx, { x, y, w, h, seed }, t) => {
  const line = Math.max(0.8, h * 0.07);
  const step = h * 0.14;
  const lines = t / LINE_S;
  const top = Math.floor(lines);
  const typed = clamp01((lines - top) * 1.5);
  // The page slides up as the line is finished.
  const slide = smoothstep(clamp01((lines - top - 0.86) / 0.14)) * step;
  ctx.fillStyle = "#151a26";
  ctx.fillRect(x + w * 0.2, y, w * 0.8, h);
  for (let r = 0; r <= ROWS; r++) {
    const n = top + r;
    const ly = y + h * 0.05 + r * step - slide;
    if (ly < y || ly + line > y + h) continue;
    const last = r === ROWS - 1;
    if (r === ROWS && slide === 0) continue;
    const at = x + w * (0.26 + (Math.floor(hash1(n, seed) * 3) % 3) * 0.05);
    const word = w * 0.14;
    const rest = w * (0.12 + hash1(n, seed + 7) * 0.26);
    const shown = last ? typed * (word + w * 0.03 + rest) : r === ROWS ? 0 : Infinity;
    ctx.fillStyle = CODE_INK[Math.floor(hash1(n, seed + 3) * 3) % 3]!;
    if (shown > 0) ctx.fillRect(at, ly, Math.min(word, shown), line);
    ctx.fillStyle = "#a9b8d6";
    if (shown > word + w * 0.03) ctx.fillRect(at + w * 0.17, ly, Math.min(rest, shown - word - w * 0.03), line);
    if (last && (typed < 1 || t % 1.2 < 0.7)) {
      ctx.fillStyle = "#f4f7ff";
      ctx.fillRect(at + Math.min(shown, w * 0.17 + rest) + w * 0.01, ly - line * 0.3, line * 0.7, line * 1.6);
    }
  }
};

const sheet: Painter = (ctx, { x, y, w, h, seed }, t) => {
  const line = Math.max(0.8, h * 0.07);
  // A cell is chosen, something is typed in it, and the cursor moves on.
  const beat = t / 2.1;
  const n = Math.floor(beat);
  const k = beat - n;
  const cell = (i: number, out: { c: number; r: number }) => {
    out.c = Math.floor(hash1(i, seed + 11) * 4) % 4;
    out.r = Math.floor(hash1(i, seed + 12) * 5) % 5;
  };
  cell(n - 1, was);
  cell(n, is);
  const go = easeInOutCubic(clamp01(k / 0.22));
  const cx = x + w * (0.165 + lerp(was.c, is.c, go) * 0.2);
  const cy = y + h * (0.225 + lerp(was.r, is.r, go) * 0.14);
  if (go >= 1) {
    ctx.fillStyle = "#f3f7f5";
    ctx.fillRect(cx, cy, w * 0.19, h * 0.13);
    ctx.fillStyle = "#4c7f9b";
    ctx.fillRect(cx + w * 0.015, cy + h * 0.045, w * (0.06 + hash1(n, seed) * 0.09) * clamp01((k - 0.22) / 0.4), line);
  }
  ctx.strokeStyle = "#1f8f5f";
  ctx.lineWidth = Math.max(0.5, h * 0.04);
  ctx.strokeRect(cx, cy, w * 0.19, h * 0.13);
};
const was = { c: 0, r: 0 };
const is = { c: 0, r: 0 };

const chart: Painter = (ctx, { x, y, w, h, seed }, t) => {
  const line = Math.max(0.8, h * 0.07);
  ctx.fillStyle = "#12304a";
  ctx.fillRect(x + w * 0.06, y + h * 0.28, w * 0.54, h * 0.64);
  for (let i = 0; i < 6; i++) {
    // Each bar finds a new height in its own time, and stays a while.
    const beat = t / 4.2 + hash1(i, seed + 21);
    const n = Math.floor(beat);
    const from = 0.16 + hash1(n + i * 31, seed + 3) * 0.44;
    const to = 0.16 + hash1(n + 1 + i * 31, seed + 3) * 0.44;
    const bar = h * lerp(from, to, easeInOutCubic(clamp01((beat - n) * 3.4)));
    ctx.fillStyle = i === 4 ? "#f2c94c" : "#4cc592";
    ctx.fillRect(x + w * (0.08 + i * 0.085), y + h * 0.9 - bar, w * 0.055, bar);
  }
  // The small graph draws itself from left to right, over and over.
  ctx.fillStyle = "#1f4e6b";
  ctx.fillRect(x + w * 0.64, y + h * 0.14, w * 0.29, h * 0.32);
  const run = t * 0.9;
  ctx.strokeStyle = "#7ee0ff";
  ctx.lineWidth = line * 0.7;
  ctx.beginPath();
  for (let i = 0; i <= 8; i++) {
    const v = hash1(Math.floor(run) + i, seed + 5);
    const px = x + w * (0.65 + clamp01((i - (run - Math.floor(run))) / 8) * 0.27);
    const py = y + h * (0.42 - v * 0.22);
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();
};

const map: Painter = (ctx, { x, y, w, h, seed }, t) => {
  // Two trucks on their way over the roads, and a stop that lights up softly.
  for (let i = 0; i < 2; i++) {
    const k = (t / (13 + i * 5) + hash1(i, seed + 2)) % 1;
    const row = 1 + ((i + seed) % 3);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(x + k * (w - 1.6), y + (h * row) / 4 - k * h * 0.08 - 0.8, 1.6, 1.3);
  }
  const i = Math.floor(t / 3 + seed) % 4;
  const k = (t / 3 + seed) % 1;
  ctx.strokeStyle = "#f2c94c";
  ctx.lineWidth = 0.6;
  ctx.globalAlpha = 1 - k;
  ctx.beginPath();
  ctx.arc(x + w * (0.15 + i * 0.22), y + h * (0.25 + hash1(i, seed) * 0.5), 1 + k * 3.4, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 1;
};

const LIVE: Record<Picture, Painter> = { code, sheet, chart, map };

/** Every monitor of the room that is in sight. Nothing under reduced motion: the still pictures stay. */
export function drawPanels(ctx: Ctx, room: LobbyRoomDef, now: number, still: boolean, seen: ViewBox): void {
  if (still) return;
  const panels = panelsOf(room);
  // Seconds of the day keep the numbers small.
  const t = (now % 86_400_000) / 1_000;
  for (let i = 0; i < panels.length; i++) {
    const m = panels[i]!;
    if (!boxInView(seen, m)) continue;
    LIVE[m.kind](ctx, m, t + hash1(m.seed + i, 9) * 60);
  }
}

/** Seconds a stand's screen takes to type its three lines, hold them and clear. */
const TYPING = 11;

/** A stand with a keyboard (prop-appliances.ts `terminalStand`): its lines are typed one after another, over and over. */
export function drawTerminal(
  ctx: Ctx,
  { x, y, w, h }: Pick<RoomObject, "x" | "y" | "w" | "h">,
  now: number,
  still: boolean,
) {
  if (still) return;
  const s = now / 1_000 + hash1(x, 3) * TYPING;
  const page = Math.floor(s / TYPING);
  const at = s - page * TYPING;
  const across = w - 18;
  ctx.fillStyle = "#0f2d22";
  // Its glass ends where the keyboard shelf starts.
  const end = y + h * 0.56 - 8;
  const rows = Math.min(3, Math.floor((end - y - 8) / 6 + 0.55));
  ctx.fillRect(x + 7, y + 7, w - 14, end - y - 7);
  ctx.fillStyle = "#46c492";
  let cursor = 0;
  let row = 0;
  for (let i = 0; i < rows; i++) {
    const typed = clamp01((at - i * 2.2) / 1.8);
    if (typed <= 0) break;
    // In steps, a few letters at a time.
    const long = across * (0.45 + hash1(page * 3 + i, 7) * 0.5) * (Math.ceil(typed * 9) / 9);
    ctx.fillRect(x + 8, y + 8 + i * 6, long, 2.6);
    cursor = long;
    row = i;
  }
  if (at % 1 < 0.6) ctx.fillRect(x + 9.5 + cursor, y + 7.6 + row * 6, 2.4, 3.4);
}

/** Seconds between two passes of light over a vending machine's glass. */
const GLINT = 9;

/** A vending machine nobody uses: now and then light slides over its glass, and its display counts dots. */
export function drawVendingIdle(ctx: Ctx, { x, y, w, h }: Pick<RoomObject, "x" | "y" | "w" | "h">, now: number) {
  const s = now / 1_000 + hash1(x, 5) * GLINT;
  const [gx, gy, gw, gh] = [x + 6, y + h * 0.13, w * 0.64, h * 0.64];
  const u = (s % GLINT) / 1.6;
  if (u < 1) {
    const at = gx - 16 + (gw + 32) * easeInOutCubic(u);
    ctx.save();
    ctx.beginPath();
    ctx.rect(gx, gy, gw, gh);
    ctx.clip();
    ctx.fillStyle = "rgba(255,255,255,0.22)";
    ctx.beginPath();
    ctx.moveTo(at + 7, gy);
    ctx.lineTo(at + 17, gy);
    ctx.lineTo(at + 3, gy + gh);
    ctx.lineTo(at - 7, gy + gh);
    ctx.fill();
    ctx.restore();
  }
  ctx.fillStyle = "#17505f";
  const px = gx + gw + 5;
  const pw = x + w - px - 6;
  const lit = Math.floor(s / 0.8) % 4;
  for (let i = 0; i < lit; i++) ctx.fillRect(px + pw * (0.24 + i * 0.22), gy + 2 + h * 0.0275 - 0.8, 1.6, 1.6);
}
