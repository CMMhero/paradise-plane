import { roomById, vacuumDock, type LobbyRoomId, type RoomObject } from "@plaza/contracts";
import { celShade } from "./cel";
import type { Paint } from "./room-art-kit";

/** What the robot vacuum and its dock look like (vacuum.ts moves it and draws it every frame). */

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const SHELL = "#f4f1ec";
const SHELL_SIDE = celShade("#dcd7d0", 0.18);
const DARK = "#3b414b";
const RED = "#d3122a";
const GLASS = "#20252d";
/** The floor is seen at a slant. */
const FLAT = 0.7;
const HIGH = 5.4;
/** How far round to each side the bumper reaches, radians. */
const BUMPER = 1.25;

export const disc = (ctx: Ctx, x: number, y: number, rx: number, ry: number, fill: string) => {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
  ctx.fill();
};

/** The robot with its middle on the floor at the origin. */
export function paintVacuum(
  ctx: Ctx,
  o: { angle: number; spin: number; lamp: { colour: string; glow: number }; squash?: number; hop?: number },
) {
  const { spin, lamp, squash = 0, hop = 0 } = o;
  const angle = ((o.angle % TAU) + TAU) % TAU;
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  disc(ctx, 0, 2.6, 14.4, 9.6, "rgba(24,16,34,0.26)");
  // The side brush, at the front of its right side, just over the floor.
  const bx = (c * 0.72 - s * 0.72) * 12;
  const by = (s * 0.72 + c * 0.72) * 12 * FLAT + 1;
  ctx.strokeStyle = "#6b7280";
  ctx.lineWidth = 1.1;
  ctx.lineCap = "round";
  ctx.beginPath();
  for (let i = 0; i < 3; i++) {
    const a = spin + (i * TAU) / 3;
    ctx.moveTo(bx, by);
    ctx.lineTo(bx + Math.cos(a) * 6.4, by + Math.sin(a) * 6.4 * FLAT);
  }
  ctx.stroke();
  ctx.save();
  ctx.translate(-c * squash, -s * squash * FLAT - hop);
  // Body: the side, then the top.
  const r = 13;
  const ry = r * FLAT;
  ctx.fillStyle = SHELL_SIDE;
  ctx.beginPath();
  ctx.ellipse(0, 0, r, ry, 0, 0, Math.PI);
  ctx.lineTo(-r, -HIGH);
  ctx.ellipse(0, -HIGH, r, ry, 0, Math.PI, 0, true);
  ctx.closePath();
  ctx.fill();
  // The bumper runs round the front: the part of its side turned to us, then its rim on top.
  ctx.fillStyle = DARK;
  for (const turn of [-TAU, 0, TAU]) {
    const from = Math.max(0, angle - BUMPER + turn);
    const to = Math.min(Math.PI, angle + BUMPER + turn);
    if (from >= to) continue;
    ctx.beginPath();
    ctx.ellipse(0, 0, r, ry, 0, from, to);
    ctx.ellipse(0, -HIGH, r, ry, 0, to, from, true);
    ctx.closePath();
    ctx.fill();
  }
  disc(ctx, 0, -HIGH, r, ry, SHELL);
  ctx.save();
  ctx.translate(0, -HIGH);
  ctx.scale(1, FLAT);
  ctx.rotate(angle);
  ctx.strokeStyle = DARK;
  ctx.lineWidth = 2.8;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.arc(0, 0, r - 1.4, -BUMPER, BUMPER);
  ctx.stroke();
  // The red ring.
  ctx.strokeStyle = RED;
  ctx.lineWidth = 1.7;
  ctx.beginPath();
  ctx.arc(0, 0, 8.4, 0, TAU);
  ctx.stroke();
  ctx.restore();
  // The lidar turret stands a little back of the middle.
  const tx = -c * 2.4;
  const ty = -s * 2.4 * FLAT - HIGH;
  ctx.fillStyle = GLASS;
  ctx.beginPath();
  ctx.ellipse(tx, ty, 4.4, 3.1, 0, 0, Math.PI);
  ctx.lineTo(tx - 4.4, ty - 3);
  ctx.ellipse(tx, ty - 3, 4.4, 3.1, 0, Math.PI, 0, true);
  ctx.closePath();
  ctx.fill();
  disc(ctx, tx, ty - 3, 4.4, 3.1, DARK);
  disc(ctx, tx - 1.1, ty - 3.7, 1.7, 1, "rgba(255,255,255,0.22)");
  // The light, at the front of the lid.
  const lx = c * 6;
  const ly = s * 6 * FLAT - HIGH;
  ctx.globalAlpha = 0.28 * lamp.glow;
  disc(ctx, lx, ly, 3.6, 2.7, lamp.colour);
  ctx.globalAlpha = 0.35 + 0.65 * lamp.glow;
  disc(ctx, lx, ly, 1.7, 1.25, lamp.colour);
  ctx.globalAlpha = 1;
  ctx.restore();
}

/** The dock's still art: a low charger against the wall and its plate on the floor. */
export function paintVacuumDock(p: Paint, object: RoomObject): void {
  const at = vacuumDock(roomById(object.bind as LobbyRoomId))?.dock;
  if (!at) return;
  const { x, y } = at;
  p.contact(x, y + 6, 19, 6, 0.2);
  p.box(x - 17, y - 8, 34, 17, celShade(DARK, 0.24), [2, 2, 6, 6]);
  p.box(x - 17, y - 8, 34, 15, "#4a515d", [2, 2, 6, 6]);
  p.box(x - 14, y - 27, 28, 21, celShade(SHELL, 0.24), [5, 5, 2, 2]);
  p.box(x - 14, y - 27, 25.6, 21, SHELL, [5, 5, 2, 2]);
  p.rect(x - 14, y - 13.4, 28, 2.2, RED);
  p.box(x - 6, y - 25, 9, 5, DARK, 2);
  // The two contacts it backs onto.
  p.box(x - 7, y - 8, 4, 3, "#d9b25e", 1);
  p.box(x + 3, y - 8, 4, 3, "#d9b25e", 1);
}
