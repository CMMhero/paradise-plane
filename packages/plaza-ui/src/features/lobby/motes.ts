import type { LobbyRoomId } from "@plaza/contracts";
import type { ViewBox } from "./cull";
import { clamp01, hash1 } from "./procedural";

/**
 * Small things in the air because something happened: a leaf shaken off a plant, blades and petals kicked up,
 * paper bits, a drop. A fixed pool, used round and round: a new one takes the place of the oldest, and nothing
 * is allocated per frame. Each flies on a closed curve from where it began to the floor, so it looks the same
 * at any frame rate.
 */

type Ctx = CanvasRenderingContext2D;
export type MoteKind = "leaf" | "blade" | "petal" | "paper" | "drop" | "dust" | "spark" | "ring";
type Mote = {
  kind: MoteKind;
  room: LobbyRoomId;
  x: number;
  y: number;
  /** Where it lands, below `y`. */
  floor: number;
  vx: number;
  up: number;
  at: number;
  ms: number;
  size: number;
  color: string;
  seed: number;
};

export const MAX_MOTES = 72;
const pool: Mote[] = [];
let next = 0;
let made = 0;

const LIFE: Record<MoteKind, number> = {
  leaf: 2_600,
  blade: 950,
  petal: 2_200,
  paper: 1_900,
  drop: 520,
  dust: 700,
  spark: 620,
  ring: 1_100,
};

/** One more, thrown from (`x`, `y`) with `vx` and `up` in room units a second, landing at `floor`. */
export function addMote(
  kind: MoteKind,
  room: LobbyRoomId,
  x: number,
  y: number,
  now: number,
  { floor = y + 20, vx = 0, up = 0, size = 1, color = "#ffffff" } = {},
): void {
  const mote = (pool[next] ??= {} as Mote);
  next = (next + 1) % MAX_MOTES;
  made += 1;
  mote.kind = kind;
  mote.room = room;
  mote.x = x;
  mote.y = y;
  mote.floor = Math.max(floor, y);
  mote.vx = vx;
  mote.up = up;
  mote.at = now;
  mote.ms = LIFE[kind] * (0.85 + hash1(made, 5) * 0.3);
  mote.size = size;
  mote.color = color;
  mote.seed = made;
}

const spot = { x: 0, y: 0, turn: 0, fade: 1, down: false };
/** Where a mote is `ms` after it began. Leaves and paper sail down side to side; the rest are thrown. */
function moteAt(m: Mote, ms: number) {
  const k = ms / m.ms;
  const s = ms / 1_000;
  const airy = m.kind === "leaf" || m.kind === "petal" || m.kind === "paper";
  const slow = airy ? (1 - Math.exp(-s * 2.2)) / 2.2 : s;
  const swing = airy ? Math.sin(s * 5.2 + m.seed) * 4 * Math.min(1, s * 2) : 0;
  const rise = airy ? m.up * slow : m.up * s;
  const fall = airy ? 15 * s * Math.min(1, s * 1.6) : 170 * s * s;
  const y = m.y - rise + fall;
  spot.down = y >= m.floor;
  spot.x = m.x + m.vx * slow + (spot.down ? 0 : swing);
  spot.y = Math.min(m.floor, y);
  spot.turn = spot.down ? m.seed : m.seed + s * (airy ? 2.6 : 6);
  spot.fade = clamp01((1 - k) * 3.2);
  return spot;
}

/** Draws what is still flying in `room` and in sight. */
export function drawMotes(ctx: Ctx, room: LobbyRoomId, now: number, seen: ViewBox): void {
  let drew = false;
  for (let i = 0; i < pool.length; i++) {
    const m = pool[i]!;
    const ms = now - m.at;
    if (m.room !== room || ms < 0 || ms > m.ms) continue;
    if (m.x < seen.x0 - 60 || m.x > seen.x1 + 60 || m.y < seen.y0 - 60 || m.y > seen.y1 + 80) continue;
    drew = true;
    const { x, y, turn, fade } = moteAt(m, ms);
    ctx.globalAlpha = fade;
    if (m.kind === "ring") {
      const k = ms / m.ms;
      ctx.globalAlpha = (1 - k) * 0.7;
      ctx.strokeStyle = m.color;
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.ellipse(m.x, m.y, (2 + k * 15) * m.size, (1 + k * 6.5) * m.size, 0, 0, Math.PI * 2);
      ctx.stroke();
      continue;
    }
    ctx.fillStyle = m.color;
    ctx.beginPath();
    if (m.kind === "dust") {
      ctx.globalAlpha = fade * 0.5;
      ctx.arc(x, y, m.size * (1 + (ms / m.ms) * 2.4), 0, Math.PI * 2);
    } else if (m.kind === "drop" || m.kind === "spark") {
      ctx.rect(x - m.size / 2, y - m.size / 2, m.size, m.size * (m.kind === "drop" ? 1.7 : 1));
    } else {
      // A flat flake seen from all sides as it turns: long along its own axis, thin as it stands on edge.
      const long = m.size * (m.kind === "blade" ? 2.6 : 2);
      const wide = m.size * (m.kind === "blade" ? 0.4 : 0.3 + 0.7 * Math.abs(Math.sin(turn * 1.3)));
      const c = Math.cos(turn);
      const n = Math.sin(turn);
      ctx.moveTo(x - c * long, y - n * long * 0.6);
      ctx.quadraticCurveTo(x - n * wide, y + c * wide, x + c * long, y + n * long * 0.6);
      ctx.quadraticCurveTo(x + n * wide, y - c * wide, x - c * long, y - n * long * 0.6);
    }
    ctx.fill();
  }
  if (drew) ctx.globalAlpha = 1;
}

/** How many fly in `room` right now. */
export const flying = (room: LobbyRoomId, now: number): number =>
  pool.filter((m) => m.room === room && now >= m.at && now - m.at <= m.ms).length;

/** For tests. */
export const resetMotes = (): void => {
  pool.length = 0;
  next = 0;
  made = 0;
};
