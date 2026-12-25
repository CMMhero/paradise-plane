import type { RoomObject } from "@plaza/contracts";
import { clamp01, hash1, lerp, noise1, smoothstep } from "./procedural";
import { cycle, drawStationBase, effort, registerStation, toRoom, type Rig, type Station } from "./stations";
import type { ObjectHandler, registerObjectHandler } from "./world-objects";

/**
 * The lounge's games tables: a player stands at each end of the ping-pong table and on each long side
 * of the foosball table (`spots` in the contracts), and plays with their own hands. Both games are
 * worked out from the shared clock: where each ping-pong ball is hit decides where both the ball and
 * the paddles go, so the paddle always meets the ball; at foosball the man that meets the ball kicks.
 */

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const fill = (ctx: Ctx, x: number, y: number, rx: number, ry: number, colour: string, turn = 0) => {
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, turn, 0, TAU);
  ctx.fill();
};

// ---------------------------------------------------------------------------------------------
// Ping-pong
// ---------------------------------------------------------------------------------------------

/** One crossing of the table, seconds: even crossings go right. */
const LEG_S = 0.62;
/** The ball is met this high over the table. */
const HIT_Z = 9;
const PADDLE = 13;
const BOUNCE_AT = 0.7;

/** Where across the table the ball is met at hit `n`. */
const lane = (o: RoomObject, n: number) => o.y + o.h * (0.42 + (hash1(n, 4) - 0.5) * 0.5);

/** The hand of the player at `slot` (0 left, 1 right): in room units, from the table and the time alone. */
export function paddleAt(o: RoomObject, slot: number, t: number): { x: number; y: number; swing: number } {
  const n = t / LEG_S;
  // Their hits are every other one: the last and the next.
  const last = Math.floor((n - slot) / 2) * 2 + slot;
  const since = n - last;
  const until = 2 - since;
  const y = lerp(lane(o, last), lane(o, last + 2), smoothstep((since - 0.25) / 1.1));
  // Back, through the ball, and on past it.
  const swing =
    until < 0.7
      ? -smoothstep((0.7 - until) / 0.4) * (1 - smoothstep((0.3 - until) / 0.3))
      : since < 0.7
        ? Math.sin(Math.PI * clamp01(since / 0.7))
        : 0;
  const dir = slot === 0 ? 1 : -1;
  const end = slot === 0 ? o.x - 5 : o.x + o.w + 5;
  return { x: end + dir * swing * 5.5, y, swing };
}

/** The ball in a rally: over the floor point (x, y) at height z. */
export function rallyBall(o: RoomObject, t: number): { x: number; y: number; z: number } {
  const n = Math.floor(t / LEG_S);
  const k = t / LEG_S - n;
  const right = ((n % 2) + 2) % 2 === 0;
  const x0 = right ? o.x - 4 : o.x + o.w + 4;
  const x1 = right ? o.x + o.w + 4 : o.x - 4;
  const u = k / BOUNCE_AT;
  const v = (k - BOUNCE_AT) / (1 - BOUNCE_AT);
  return {
    x: lerp(x0, x1, k),
    y: lerp(lane(o, n), lane(o, n + 1), k),
    z: k < BOUNCE_AT ? HIT_Z * (1 - u) + 26 * u * (1 - u) : HIT_Z * v + 9 * v * (1 - v),
  };
}

function paddle(ctx: Ctx, x: number, y: number, dir: number, colour: string, tilt: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(dir * tilt);
  ctx.fillStyle = "#b07b4f";
  ctx.fillRect(-1.1, -4.5, 2.2, 5.5);
  fill(ctx, 0, -8, 4.6, 5.2, colour);
  fill(ctx, -1.2, -9.4, 1.5, 1.8, "rgba(255,255,255,0.22)");
  ctx.restore();
}
const PADDLES = ["#c81e2c", "#2b2b33"] as const;

/** Alone, you keep the ball up on the paddle. */
const KEEP_S = 0.62;
const keepUp = (t: number) => {
  const u = cycle(t, KEEP_S);
  return 4 * 17 * u * (1 - u);
};
const rallying = (rig: Rig) => effort(rig, 0) * effort(rig, 1);

const ping: Station = {
  spots: (o) => [
    { x: o.x - 18, y: o.y + 36 },
    { x: o.x + o.w + 18, y: o.y + 36 },
  ],
  pose(p, s, rig, b) {
    const e = s.e.x;
    const dir = s.slot === 0 ? 1 : -1;
    const both = rallying(rig);
    const hand = paddleAt(s.object, s.slot, b.t);
    p.facing = dir > 0 ? "right" : "left";
    p.near = 12;
    // They follow the ball across the table on their feet, and lean into the stroke.
    p.y += (hand.y - (s.object.y + s.object.h * 0.42)) * 0.75 * both;
    p.x += dir * hand.swing * 1.6 * both;
    p.turn = dir * (0.05 + hand.swing * 0.07) * both;
    p.crouch = 1.6 * both;
    p.lift = b.still ? 0 : Math.abs(Math.sin(b.t * 4.6)) * 0.8 * both;
    const bounce = Math.max(0, 1 - keepUp(b.t) / 5) * 1.6 * e;
    p.hands = true;
    p.rx = lerp(dir * PADDLE, hand.x - p.x, both);
    p.ry = lerp(1 - bounce, hand.y - HIT_Z + 6 - p.y, both);
    // The free hand out for balance.
    p.lx = dir * 5;
    p.ly = 1;
  },
  base(ctx, o, rig, b) {
    for (let i = 0; i < 2; i++) {
      if (rig.users[i]) continue;
      paddle(ctx, i ? o.x + o.w - 16 : o.x + 16, i ? o.y + 22 : o.y + o.h - 10, i ? -1 : 1, PADDLES[i]!, 1.2);
    }
    const both = rallying(rig);
    if (both < 0.6) return;
    const ball = rallyBall(o, b.t);
    ctx.globalAlpha = clamp01((both - 0.6) / 0.3);
    fill(ctx, ball.x, ball.y + 1, 2.4, 1.1, "rgba(10,40,25,0.35)");
    fill(ctx, ball.x, ball.y - ball.z, 2.2, 2.2, "#fffdf4");
    ctx.globalAlpha = 1;
  },
  over(ctx, s, rig, b) {
    const h = toRoom(s.pose, s.pose.rx, s.pose.ry);
    const dir = s.slot === 0 ? 1 : -1;
    const both = rallying(rig);
    ctx.globalAlpha = s.pose.hold;
    // Flat like a tray to keep the ball up, upright in a rally.
    paddle(ctx, h.x, h.y + 1, dir, PADDLES[s.slot]!, lerp(1.35, 0.25, both));
    const alone = s.e.x * (1 - clamp01(both * 2.5));
    if (alone > 0.02) {
      ctx.globalAlpha = clamp01(alone * 1.5);
      fill(ctx, h.x + dir * 8, h.y - 4 - keepUp(b.t), 2.2, 2.2, "#fffdf4");
    }
    ctx.globalAlpha = 1;
  },
};

// ---------------------------------------------------------------------------------------------
// Foosball
// ---------------------------------------------------------------------------------------------

/** The four rods' x, as in the still art. */
export const rodX = (o: RoomObject, i: number) => o.x + 7.8 + i * ((o.w - 16) / 3);
const PASS_S = 0.42;
const slide = (t: number, i: number) => noise1(t * 1.5 + i * 3.3, 8) * 6.5;
/** Which rod and man meet the ball at pass `n`. */
const passRod = (n: number) => Math.floor(hash1(n, 5) * 4) % 4;
const passMan = (n: number) => Math.floor(hash1(n, 6) * 3) % 3;
const manY = (o: RoomObject, j: number) => o.y + 14.5 + j * 13.5;
/** Where the ball is met at pass `n`: at a man's foot, wherever his rod has slid to by then. */
const passY = (o: RoomObject, n: number) => manY(o, passMan(n)) + slide(n * PASS_S, passRod(n));

export function foosBall(o: RoomObject, t: number): { x: number; y: number } {
  const n = Math.floor(t / PASS_S);
  const k = 1 - (1 - (t / PASS_S - n)) ** 1.6;
  return { x: lerp(rodX(o, passRod(n)), rodX(o, passRod(n + 1)), k), y: lerp(passY(o, n), passY(o, n + 1), k) };
}
/** How far rod `i` has swung its men, -1..1: drawn back before its pass, snapping through it. */
function kick(t: number, i: number): number {
  const n = Math.floor(t / PASS_S);
  const k = t / PASS_S - n;
  if (passRod(n) === i && k < 0.5) return Math.sin(Math.PI * clamp01(k / 0.5));
  if (passRod(n + 1) === i && k > 0.6) return -0.6 * smoothstep((k - 0.6) / 0.3) * (1 - smoothstep((k - 0.92) / 0.08));
  return 0;
}

const foosball: Station = {
  spots: (o) => [
    { x: o.x + o.w / 2, y: o.y + o.h + 23 },
    { x: o.x + o.w / 2, y: o.y - 20 },
  ],
  pose(p, s, _rig, b) {
    const o = s.object;
    const e = s.e.x;
    const top = s.slot === 1;
    p.facing = top ? "down" : "up";
    p.near = 16;
    if (top) p.cut = o.y + 1;
    p.crouch = top ? 2.4 : 1.2;
    const l = b.still ? 0 : slide(b.t, 1) * e;
    const r = b.still ? 0 : slide(b.t, 2) * e;
    p.x += (l + r) * 0.1;
    p.turn = b.still ? 0 : (kick(b.t, 2) - kick(b.t, 1)) * 0.035 * e;
    const edge = top ? o.y - 3 : o.y + o.h + 3;
    const wrist = 1.1 * e;
    p.hands = true;
    // Screen left is the second rod, screen right the third, from either side.
    p.lx = rodX(o, 1) - p.x + (b.still ? 0 : kick(b.t, 1) * wrist);
    p.rx = rodX(o, 2) - p.x + (b.still ? 0 : kick(b.t, 2) * wrist);
    p.ly = edge + l * 0.5 - p.y;
    p.ry = edge + r * 0.5 - p.y;
  },
  base(ctx, o, rig, b) {
    const e = Math.max(effort(rig, 0), effort(rig, 1));
    for (let i = 0; i < 4; i++) {
      const x = rodX(o, i);
      const s = b.still ? 0 : slide(b.t, i) * e;
      const swing = b.still ? 0 : kick(b.t, i) * e;
      ctx.fillStyle = "#c4cad0";
      ctx.fillRect(x - 0.8, o.y - 3 + s * 0.5, 1.6, o.h + 6);
      ctx.fillStyle = "#2b2b33";
      ctx.fillRect(x - 1.7, o.y - 7 + s * 0.5, 3.4, 5);
      ctx.fillRect(x - 1.7, o.y + o.h + 2 + s * 0.5, 3.4, 5);
      const dir = i % 2 ? -1 : 1;
      for (let j = 0; j < 3; j++) {
        const y = manY(o, j) + s;
        ctx.fillStyle = "rgba(0,0,0,0.2)";
        ctx.fillRect(x - 2.4 + dir * swing * 3, y - 1.4, 6, 5);
        ctx.fillStyle = i % 2 ? "#3c64b1" : "#c81e2c";
        ctx.beginPath();
        ctx.roundRect(x - 3 + dir * swing * 3.4, y - 2.4, 6, 5, 2);
        ctx.fill();
        fill(ctx, x + dir * swing * 1.2, y, 1.5, 1.5, "#f0d2b0");
      }
    }
    if (e < 0.05) return;
    const ball = foosBall(o, b.t);
    ctx.globalAlpha = clamp01(e * 1.4);
    fill(ctx, ball.x + 0.8, ball.y + 0.9, 1.8, 1.8, "rgba(0,0,0,0.25)");
    fill(ctx, ball.x, ball.y, 1.8, 1.8, "#ffffff");
    ctx.globalAlpha = 1;
  },
};

export function registerTableHandlers(register: typeof registerObjectHandler) {
  registerStation("play:pingpong", ping);
  registerStation("play:foosball", foosball);
  const handler = (verb: string): ObjectHandler => ({ verb: () => verb, draw: drawStationBase });
  register("play:pingpong", handler("Play ping-pong"));
  register("play:foosball", handler("Play foosball"));
}
