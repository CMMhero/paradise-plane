import { ARCHIVE_SHELVING, levelOf, serverMetrics, type RoomObject, type ServerLevel } from "@plaza/contracts";
import { demandServerStats, serverLoad, serverStatsSnapshot } from "./annex-stats";
import { hash } from "./room-art-kit";
import { clamp01 } from "./procedural";
import { CABINET_TOP, CABINET_W } from "./room-art-server";
import { FOLDER_BLUE, FOLDER_RED } from "./room-art-archive";
import { playFrame } from "./world-play";

/**
 * What moves in the server room and the archive, drawn every frame over the still art (room units):
 *
 * - the racks' LEDs, blinking faster and busier as the Plaza host's CPU climbs, the cabinets
 *   trembling a little under load (a fan you cannot hear);
 * - the status wall's gauges and CPU sparkline, and the red alarm beacon beside it;
 * - the console's little graph;
 * - the archive's mobile shelving: which aisle is open, and the slide when someone cranks it.
 *
 * Everything here is cheap rectangles; nothing allocates per frame beyond a few numbers.
 */

const still = (): boolean => playFrame()?.reducedMotion ?? false;
const LEVEL_COLOUR: Record<ServerLevel, string> = {
  ok: "#4ade80",
  warn: "#fbbf24",
  alarm: "#ef4444",
  unknown: "#6b7280",
};

/** The worst level of memory and disk in the latest reading, for the racks' status LEDs. */
function storageLevel(): ServerLevel {
  const latest = serverStatsSnapshot().latest;
  if (!latest) return "unknown";
  const m = serverMetrics(latest);
  const levels = [levelOf("mem", m.mem), levelOf("disk", m.disk)];
  return levels.includes("alarm") ? "alarm" : levels.includes("warn") ? "warn" : "ok";
}

/** A status LED: a rounded pip, and while lit a soft halo and a bright core, so it reads as light and not paint. */
function led(ctx: CanvasRenderingContext2D, x: number, y: number, colour: string, on: boolean) {
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.roundRect(x, y, 2.6, 2, 0.9);
  ctx.fill();
  if (!on) return;
  ctx.globalAlpha *= 0.22;
  ctx.beginPath();
  ctx.arc(x + 1.3, y + 1, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha /= 0.22;
  ctx.fillStyle = "rgba(255,255,255,0.7)";
  ctx.fillRect(x + 0.7, y + 0.4, 1.1, 0.7);
}

/** One rack object's LEDs: three per server unit, in the column between the drive bays and the handle. */
export function drawServerRack(ctx: CanvasRenderingContext2D, o: RoomObject, now: number) {
  demandServerStats(now);
  const load = serverLoad();
  const cpu = load ?? 0.15;
  const quiet = still();
  const period = 1_000 - 820 * cpu;
  const tick = quiet ? 0 : Math.floor(now / period);
  const busy = 0.2 + 0.7 * cpu;
  const status = LEVEL_COLOUR[load === null ? "unknown" : storageLevel()];
  // A fan's tremble under load: a fraction of a unit, never at rest or with reduced motion.
  const shake =
    !quiet && cpu > 0.55 ? (Math.sin(now / 17 + o.x) * 0.6 + Math.sin(now / 41 + o.y) * 0.4) * (cpu - 0.5) * 0.9 : 0;
  const fh = o.h - CABINET_TOP;
  const uh = (fh - 12) / 7;
  ctx.save();
  if (shake) ctx.translate(shake, 0);
  for (let c = 0; c * CABINET_W < o.w; c++) {
    const cx = o.x + c * CABINET_W;
    for (let u = 0; u < 7; u++) {
      if (hash(cx + u, 3) < 0.14) continue;
      const uy = o.y + CABINET_TOP + 5 + u * uh + uh / 2 - 1;
      const lx = cx + 34;
      // Activity: each unit flickers on its own beat.
      const seed = cx * 7 + u * 13;
      const lit = hash(seed, tick + u) < busy;
      led(ctx, lx, uy, lit ? "#4ade80" : "#14351f", lit);
      // Power: steady blue.
      led(ctx, lx + 4.5, uy, load === null ? "#1e3a5f" : "#60a5fa", load !== null);
      // Health: memory and disk, amber or red when they run short.
      led(ctx, lx + 9, uy, status, load !== null);
    }
    // A link light on top that pulses with the load.
    const pulse = quiet ? 0.6 : 0.4 + 0.6 * Math.abs(Math.sin(now / (300 + 500 * (1 - cpu)) + c));
    ctx.globalAlpha = pulse;
    ctx.fillStyle = "#7dd3fc";
    ctx.beginPath();
    ctx.roundRect(cx + 6, o.y + 3, 6, 2, 1);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

/** A small polyline of `values` (0..1, null gaps) inside the box. */
function sparkline(
  ctx: CanvasRenderingContext2D,
  values: readonly (number | null)[],
  x: number,
  y: number,
  w: number,
  h: number,
  colour: string,
) {
  if (values.length < 2) return;
  const step = w / (values.length - 1);
  ctx.strokeStyle = colour;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  let pen = false;
  values.forEach((v, i) => {
    if (v === null) {
      pen = false;
      return;
    }
    const px = x + i * step;
    const py = y + h - Math.min(1, Math.max(0, v)) * h;
    if (pen) ctx.lineTo(px, py);
    else ctx.moveTo(px, py);
    pen = true;
  });
  ctx.stroke();
}

/** Where the alarm beacon hangs, beside the status wall. */
export const beaconOf = (wall: Pick<RoomObject, "x" | "y" | "w">) => ({ x: wall.x + wall.w + 18, y: wall.y + 16 });

/** The status wall: CPU, memory and disk bars and the CPU history; the alarm beacon beside it. */
export function drawStatusWall(ctx: CanvasRenderingContext2D, o: RoomObject, now: number) {
  demandServerStats(now);
  const { latest, history, status, alarms } = serverStatsSnapshot();
  const x = o.x + 7;
  const y = o.y + 7;
  const w = o.w - 14;
  const h = o.h - 14;
  ctx.save();
  ctx.fillStyle = "#06121d";
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 3);
  ctx.fill();
  ctx.strokeStyle = "rgba(125,170,210,0.22)";
  ctx.lineWidth = 0.8;
  ctx.stroke();
  ctx.font = "bold 7px ui-monospace, monospace";
  ctx.textBaseline = "middle";
  if (!latest || status === "unavailable") {
    ctx.fillStyle = "#64748b";
    ctx.textAlign = "center";
    ctx.fillText(status === "unavailable" ? "NO SIGNAL" : "CONNECTING", x + w / 2, y + h / 2);
  } else {
    const m = serverMetrics(latest);
    const bars: [string, "cpu" | "mem" | "disk"][] = [
      ["CPU", "cpu"],
      ["MEM", "mem"],
      ["DSK", "disk"],
    ];
    ctx.textAlign = "left";
    bars.forEach(([label, key], i) => {
      const by = y + 6 + i * 11;
      ctx.fillStyle = "#94a3b8";
      ctx.fillText(label, x + 4, by + 2);
      ctx.fillStyle = "#13263a";
      ctx.beginPath();
      ctx.roundRect(x + 24, by - 1, 50, 6, 3);
      ctx.fill();
      const v = m[key];
      const fill = 50 * Math.min(1, v ?? 0);
      if (fill > 0.5) {
        ctx.fillStyle = LEVEL_COLOUR[levelOf(key, v)];
        ctx.beginPath();
        ctx.roundRect(x + 24, by - 1, Math.max(fill, 3), 6, 3);
        ctx.fill();
        ctx.fillStyle = "rgba(255,255,255,0.28)";
        ctx.fillRect(x + 26, by, Math.max(fill - 4, 0), 1.2);
      }
    });
    // CPU history on the right half.
    ctx.fillStyle = "#0b1d2e";
    ctx.beginPath();
    ctx.roundRect(x + 82, y + 4, w - 86, h - 8, 2);
    ctx.fill();
    sparkline(
      ctx,
      history.slice(-40).map((s) => s.cpu),
      x + 84,
      y + 6,
      w - 90,
      h - 12,
      "#38bdf8",
    );
    ctx.fillStyle = "#94a3b8";
    ctx.textAlign = "right";
    ctx.fillText(`${Math.round((m.cpu ?? 0) * 100)}%`, x + w - 4, y + 9);
  }
  ctx.restore();
  // The beacon: a red dome; spinning with a glow while anything is at alarm level.
  const b = beaconOf(o);
  const alarm = alarms.length > 0 && status === "ok";
  ctx.fillStyle = "#3a3f46";
  ctx.beginPath();
  ctx.roundRect(b.x - 7.5, b.y + 6, 15, 4, 1.5);
  ctx.fill();
  ctx.fillStyle = alarm ? "#ef4444" : "#7f1d1d";
  ctx.beginPath();
  ctx.arc(b.x, b.y + 6, 7, Math.PI, 0);
  ctx.fill();
  // The dome's highlight, and a deeper rim on its shaded side.
  ctx.fillStyle = "rgba(255,255,255,0.35)";
  ctx.beginPath();
  ctx.ellipse(b.x - 2.4, b.y + 2.4, 2.2, 1.3, -0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(0,0,0,0.2)";
  ctx.beginPath();
  ctx.arc(b.x, b.y + 6, 7, 0.15, Math.PI * 0.45);
  ctx.arc(b.x, b.y + 6, 5, Math.PI * 0.45, 0.15, true);
  ctx.fill();
  if (alarm) {
    const spin = still() ? 0 : now / 220;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    // A steady halo, then the two turning beams.
    // Flat hard-edged light: a disc and two wedges, no falloff.
    ctx.fillStyle = "rgba(255,70,70,0.22)";
    ctx.beginPath();
    ctx.arc(b.x, b.y + 3, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(255,60,60,0.16)";
    ctx.beginPath();
    ctx.moveTo(b.x, b.y + 3);
    ctx.arc(b.x, b.y + 3, 70, spin, spin + 0.9);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(b.x, b.y + 3);
    ctx.arc(b.x, b.y + 3, 70, spin + Math.PI, spin + Math.PI + 0.9);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

/** The console's screen: the last few minutes of CPU, green on black. */
export function drawConsole(ctx: CanvasRenderingContext2D, o: RoomObject, now: number) {
  demandServerStats(now);
  const { history, status } = serverStatsSnapshot();
  const sx = o.x + 4;
  const sy = o.y + 4;
  const sw = o.w - 8;
  const sh = o.h * 0.56 - 10;
  ctx.fillStyle = "#04140d";
  ctx.beginPath();
  ctx.roundRect(sx, sy, sw, sh, 2);
  ctx.fill();
  // A faint glass sheen across the top.
  ctx.fillStyle = "rgba(160,255,210,0.06)";
  ctx.fillRect(sx + 1, sy + 1, sw - 2, Math.max(1, sh * 0.3));
  if (status !== "ok") {
    // A cursor that fades in and out while it waits (steady with reduced motion).
    const glow = still() ? 1 : clamp01(0.5 + Math.cos((now / 1000) * Math.PI * 2) * 0.9);
    ctx.globalAlpha = glow;
    ctx.fillStyle = "#3fb68b";
    ctx.fillRect(sx + 3, sy + sh - 5, 4, 2);
    ctx.globalAlpha = 1;
    return;
  }
  sparkline(
    ctx,
    history.slice(-24).map((s) => s.cpu),
    sx + 1,
    sy + 1,
    sw - 2,
    sh - 2,
    "#4ade80",
  );
}

// ---------------------------------------------------------------------------------------------
// The archive's mobile shelving
// ---------------------------------------------------------------------------------------------

/** The open aisle's width; the units share the rest of the bank. */
export const AISLE_W = 72;
const SLIDE_MS = 1_400;
const UNIT_W = (ARCHIVE_SHELVING.w - AISLE_W) / ARCHIVE_SHELVING.units;
/** Aisle positions: 0 (before the first unit) to `units` (after the last). */
export const AISLES = ARCHIVE_SHELVING.units + 1;

type Slide = { from: number; to: number; at: number };
/** Where the aisle is open in this browser, and the slide in progress. Late arrivals see the middle aisle. */
let slide: Slide = { from: 4, to: 4, at: 0 };

export const openAisle = (): number => slide.to;

/** Starts the slide to aisle `to` at `now` (a crank here or someone else's, relayed). */
export function crankTo(to: number, now: number) {
  const target = Math.max(0, Math.min(AISLES - 1, Math.round(to)));
  // From wherever the units are now (a crank during a slide carries on from there).
  slide = { from: slide.to, to: target, at: now };
}

/** The next aisle a crank seeded by `seed` (0..1) opens: never the one already open. */
export const nextAisle = (current: number, seed: number): number =>
  (current + 1 + Math.floor(seed * (AISLES - 1))) % AISLES;

const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

/** Each unit's left edge at `now`, in room units. */
export function unitPositions(now: number): number[] {
  const t = still() ? 1 : Math.min(1, Math.max(0, (now - slide.at) / SLIDE_MS));
  const k = ease(t);
  const out: number[] = [];
  for (let i = 0; i < ARCHIVE_SHELVING.units; i++) {
    const from = i >= slide.from ? AISLE_W : 0;
    const to = i >= slide.to ? AISLE_W : 0;
    out.push(ARCHIVE_SHELVING.x + i * UNIT_W + from + (to - from) * k);
  }
  return out;
}

/** For tests. */
export const resetShelving = () => {
  slide = { from: 4, to: 4, at: 0 };
};

const UNIT_TOP = "#c7cbc8";
const UNIT_SIDE = "#9fa4a1";

/** The shelving units over their rails, the folders seen down the open aisle, and the crank wheels. */
export function drawShelving(ctx: CanvasRenderingContext2D, o: RoomObject, now: number) {
  const xs = unitPositions(now);
  const { x: bankX, y, h } = ARCHIVE_SHELVING;
  const front = y + h - 30;
  const progress = still() ? 1 : Math.min(1, Math.max(0, (now - slide.at) / SLIDE_MS));
  // Two full turns over the slide, the way the units go.
  const spin = ease(progress) * Math.PI * 4 * Math.sign(slide.to - slide.from);
  // Gaps between units (and at the bank's ends): the floor in shadow, folder spines on both sides.
  const edges = [bankX, ...xs.map((x) => x + UNIT_W - 3), bankX + ARCHIVE_SHELVING.w];
  const starts = [...xs, bankX + ARCHIVE_SHELVING.w];
  for (let i = 0; i < starts.length; i++) {
    const g0 = edges[i]!;
    const g1 = starts[i]!;
    const gw = g1 - g0;
    if (gw < 6) continue;
    ctx.fillStyle = "rgba(40,44,50,0.28)";
    ctx.fillRect(g0, y + 4, gw, h - 10);
    for (let k = 0; k < 18; k++) {
      const fy = y + 12 + k * 17;
      if (fy > front - 12) break;
      for (const [sx, side] of [
        [g0, 0],
        [g1 - 7, 1],
      ] as const) {
        const r = hash(i * 31 + k, side);
        ctx.fillStyle = r < 0.45 ? FOLDER_RED : r < 0.85 ? FOLDER_BLUE : "#f4f1ea";
        ctx.fillRect(sx, fy, 7, 14);
        ctx.fillStyle = "rgba(255,255,255,0.55)";
        ctx.fillRect(sx + (side ? 0 : 5), fy + 4, 2, 5);
      }
    }
  }
  xs.forEach((x, i) => {
    const w = UNIT_W - 3;
    // Top cap, a darker side towards the light's shadow, then the front end panel.
    ctx.fillStyle = "rgba(20,16,30,0.18)";
    ctx.fillRect(x + 3, y + 6, w, h - 6);
    ctx.fillStyle = UNIT_TOP;
    ctx.beginPath();
    ctx.roundRect(x, y, w, front - y, [4, 4, 0, 0]);
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.4)";
    ctx.fillRect(x + 2, y + 2, w - 4, 1.4);
    ctx.fillStyle = UNIT_SIDE;
    ctx.fillRect(x + w - 3, y + 4, 3, front - y - 4);
    // Three pressed panels down the top: a shaded groove round a lit field.
    const third = (front - y - 10) / 3;
    for (let k = 0; k < 3; k++) {
      const py = y + 5 + k * third;
      ctx.fillStyle = "rgba(60,64,78,0.22)";
      ctx.fillRect(x + 5, py, w - 14, third - 5);
      ctx.fillStyle = "#d3d8d5";
      ctx.fillRect(x + 6.2, py + 1.4, w - 15.2, third - 6.4);
    }
    ctx.fillStyle = "#a9afac";
    ctx.fillRect(x, front - 5, w, 5);
    ctx.fillStyle = "rgba(255,255,255,0.45)";
    ctx.fillRect(x + 1, front - 5, w - 2, 1);
    ctx.fillStyle = "#8f9995";
    ctx.beginPath();
    ctx.roundRect(x, front, w, 52, [0, 0, 3, 3]);
    ctx.fill();
    ctx.fillStyle = "#b7beba";
    ctx.beginPath();
    ctx.roundRect(x, front, w - 2.4, 50.4, [0, 0, 3, 3]);
    ctx.fill();
    ctx.fillStyle = "rgba(0,0,0,0.12)";
    ctx.fillRect(x, front, w, 2);
    // The label card: lines and a colour stripe for the years it holds.
    ctx.fillStyle = "#f6f3ec";
    ctx.fillRect(x + 8, front + 6, w - 16, 12);
    ctx.fillStyle = i % 2 ? FOLDER_BLUE : FOLDER_RED;
    ctx.fillRect(x + 8, front + 6, 3, 12);
    ctx.fillStyle = "rgba(64,70,76,0.6)";
    ctx.font = "700 6.4px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(`BAY ${i + 1}`, x + w / 2 + 1, front + 12.4);
    // A pull bar down the end panel's edge, then the crank wheel: three spokes, turning while its unit moves.
    ctx.fillStyle = "#8d959c";
    ctx.fillRect(x + 3, front + 22, 2.4, 24);
    // The crank wheel: three spokes, turning while its unit moves.
    const cx = x + w / 2;
    const cy = front + 34;
    ctx.fillStyle = "rgba(40,44,58,0.2)";
    ctx.beginPath();
    ctx.arc(cx + 0.8, cy + 1.2, 11.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#cfd5d2";
    ctx.beginPath();
    ctx.arc(cx, cy, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#3a3f46";
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(cx, cy, 9, 0, Math.PI * 2);
    ctx.stroke();
    // The wheel's angle follows the slide itself, so it never snaps back when the slide ends.
    const turn = 0.3 + (i >= Math.min(slide.from, slide.to) && i < Math.max(slide.from, slide.to) ? spin : 0);
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    for (let s = 0; s < 3; s++) {
      const a = turn + (s * Math.PI * 2) / 3;
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a) * 9, cy + Math.sin(a) * 9);
    }
    ctx.stroke();
    ctx.fillStyle = "#e5533d";
    ctx.beginPath();
    ctx.arc(cx + Math.cos(turn) * 9, cy + Math.sin(turn) * 9, 2.2, 0, Math.PI * 2);
    ctx.fill();
  });
  void o;
}
