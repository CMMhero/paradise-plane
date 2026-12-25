import type { LobbyRoomDef, RoomObject } from "@plaza/contracts";
import { celShade } from "./cel";
import { boxInView, type ViewBox } from "./cull";
import { softOval } from "./light-cast";
import { clamp01, lerp, smoothstep } from "./procedural";
import { rgba, shade } from "./room-art-kit";
import { officeHour } from "./sky";
import { cloudCover, currentWeather, officeWeather, rainAmount, windLean } from "./weather";
import { playFrame } from "./world-play";

/**
 * The terrace's umbrellas (v2.48). Anybody cranks one open or shut, and everybody sees it so: a use says which
 * way (`states` in contracts lobby-objects.ts), and the room keeps it for half an hour. After that, and before
 * anybody touches it, it is open while the sun shines and shut at night and in bad weather.
 *
 * The foot and pole are still art (prop-office.ts `umbrellaPole`). The cloth is drawn here: shut, with the
 * objects, so people stand in front of it; open, over everyone, see-through while somebody is under it.
 */

type Ctx = CanvasRenderingContext2D;
type Point = { x: number; y: number };
type Umbrella = Pick<RoomObject, "id" | "x" | "y">;

const RIBS = 8;
/** Open: the rim's reach to either side and towards us, its middle above the foot, and how high the top is over that. */
const OPEN = { rx: 62, ry: 25, up: 80, dome: 27 } as const;
/** Shut: the cloth hangs this far down along the pole. */
const HANG = 56;
const TOP = OPEN.up + OPEN.dome;
/** The dry, shaded floor round the foot. */
const FLOOR = { rx: 66, ry: 42 } as const;
const OPEN_MS = 1_300;
const SHUT_MS = 1_000;
const CLOTH = "#a32f39";
const TRIM = "#f1e3c8";

const footOf = (o: Umbrella): Point => ({ x: o.x + 10, y: o.y + 96 });

/** How it stands when nobody has touched it lately: from the office's clock and weather, so all agree. */
export function openByItself(now: number): boolean {
  const hour = officeHour(now);
  const weather = officeWeather();
  return hour >= 7 && hour < 17.5 && rainAmount(weather) === 0 && cloudCover(weather) < 0.8;
}
/** Whether `o` is open (or on its way), for everybody in the room. */
export function umbrellaOpen(o: Pick<RoomObject, "id">, now = Date.now()): boolean {
  const use = playFrame()?.objects?.get(o.id);
  return use && use.until > now ? use.choice === "open" : openByItself(now);
}

type Cloth = { room: string; open: boolean; k: number; at: number; last: number; clear: number; drawn: number };
const cloths = new Map<string, Cloth>();
/** For tests. */
export const resetUmbrellas = () => cloths.clear();

/** The cloth of `o` as it is now: `k` 0 shut to 1 open. The first look finds it where it stands. */
function clothOf(o: Umbrella, now: number): Cloth {
  const frame = playFrame();
  const room = frame?.room.id ?? "";
  const open = umbrellaOpen(o, now);
  let c = cloths.get(o.id);
  if (!c || c.room !== room || now - c.last > 1_500 || now < c.last) {
    cloths.set(o.id, (c = { room, open, k: open ? 1 : 0, at: -Infinity, last: now, clear: 0, drawn: now }));
    return c;
  }
  if (open !== c.open) {
    c.open = open;
    c.at = now;
  }
  const dt = now - c.last;
  c.last = now;
  if (frame?.reducedMotion) c.k = open ? 1 : 0;
  else c.k = clamp01(c.k + (open ? dt / OPEN_MS : -dt / SHUT_MS));
  return c;
}

/** Rib `i` of a cloth `k` open: they go up one after the other, the near ones last. */
const ribAt = (k: number, i: number) => smoothstep(clamp01(k * 1.55 - 0.55 * (i / (RIBS - 1))));

type Rim = { x: number; y: number };
const rim: Rim[] = Array.from({ length: RIBS }, () => ({ x: 0, y: 0 }));
/** Ribs from the back round to the front, so near panels lie over far ones. */
const ORDER = [5, 6, 4, 7, 0, 3, 1, 2];

/** The cloth, with the foot at (0, 0). */
function drawCloth(ctx: Ctx, c: Cloth, now: number, seed: number) {
  const still = playFrame()?.reducedMotion ?? false;
  const { k } = c;
  // Never cranked since you came in: long settled.
  const since = Math.min(60_000, now - c.at);
  const wind = still ? 0 : windLean(currentWeather());
  const t = now / 1000 + seed;
  // Up it goes a little too far and settles; shut, it flutters once more.
  const settle = since > OPEN_MS * 0.8 && c.open ? since - OPEN_MS * 0.8 : -1;
  const over = !still && settle >= 0 ? 0.09 * Math.exp(-settle / 260) * Math.sin(settle / 75) : 0;
  const flap = still || c.open || since > SHUT_MS + 700 ? 0 : 1 - since / (SHUT_MS + 700);
  const sway = (0.006 + wind * 0.05) * Math.sin(t * (1.1 + wind)) + wind * 0.03 * Math.sin(t * 2.7);
  ctx.save();
  ctx.rotate(still ? 0 : sway * (0.35 + 0.65 * k) * 0.5);
  const top = -TOP + (1 - k) * 4;
  for (let i = 0; i < RIBS; i++) {
    // Rib 0 to our right, 2 towards us, 6 away.
    const a = (i / RIBS) * Math.PI * 2;
    const r = ribAt(k, ORDER.indexOf(i)) * (1 + over);
    const ripple = still
      ? 0
      : (0.6 + wind * 2.4) * Math.sin(t * 3.1 + i * 1.7) * k + flap * 3.2 * Math.sin(now / 46 + i * 2.1);
    rim[i]!.x = lerp(Math.cos(a) * 7.5, Math.cos(a) * OPEN.rx, r) + flap * 1.6 * Math.sin(now / 60 + i);
    rim[i]!.y = lerp(top + HANG + Math.sin(a) * 2.4, -OPEN.up + Math.sin(a) * OPEN.ry, r) + ripple - over * 40;
  }
  ctx.lineJoin = "round";
  for (const i of ORDER) {
    const p = rim[i]!;
    const q = rim[(i + 1) % RIBS]!;
    const mid = Math.cos(((i + 0.5) / RIBS) * Math.PI * 2);
    // Lit from the upper left, every other panel a touch deeper.
    ctx.fillStyle = shade(CLOTH, -0.075 * mid + (i % 2 ? 0.025 : -0.025));
    ctx.beginPath();
    ctx.moveTo(0, top);
    const bulge = 0.12 * k;
    ctx.quadraticCurveTo(p.x * 0.55, lerp(top, p.y, 0.5) - 14 * bulge * 4, p.x, p.y);
    // The hem hangs between two ribs.
    ctx.quadraticCurveTo((p.x + q.x) / 2, (p.y + q.y) / 2 + 3 + 3 * k, q.x, q.y);
    ctx.quadraticCurveTo(q.x * 0.55, lerp(top, q.y, 0.5) - 14 * bulge * 4, 0, top);
    ctx.fill();
  }
  // Seams over the ribs, the pale hem along the near side.
  ctx.strokeStyle = rgba(celShade(CLOTH, 0.4), 0.55);
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  for (const { x, y } of rim) {
    ctx.moveTo(0, top);
    ctx.quadraticCurveTo(x * 0.55, lerp(top, y, 0.5) - 6.5 * k, x, y);
  }
  ctx.stroke();
  ctx.strokeStyle = TRIM;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let i = 0; i < RIBS / 2; i++) {
    const p = rim[i]!;
    const q = rim[i + 1]!;
    if (i === 0) ctx.moveTo(p.x, p.y);
    ctx.quadraticCurveTo((p.x + q.x) / 2, (p.y + q.y) / 2 + 3 + 3 * k, q.x, q.y);
  }
  ctx.stroke();
  // Shut and quiet: the strap round it.
  if (k < 0.04 && flap < 0.3) {
    ctx.fillStyle = TRIM;
    ctx.fillRect(-6.2, top + 33, 12.4, 2.6);
  }
  ctx.fillStyle = "#e9e3d6";
  ctx.beginPath();
  ctx.arc(0, top - 1.6, 2.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** The crank on the pole, going round while the cloth moves. */
function drawCrank(ctx: Ctx, c: Cloth) {
  const turn = c.k * Math.PI * 7;
  ctx.strokeStyle = "#2c2c31";
  ctx.lineWidth = 1.6;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(3, -31.5);
  ctx.lineTo(6 + Math.cos(turn) * 1.4, -31.5 + Math.sin(turn) * 4.6);
  ctx.stroke();
  ctx.fillStyle = CLOTH;
  ctx.beginPath();
  ctx.arc(6 + Math.cos(turn) * 1.4, -31.5 + Math.sin(turn) * 4.6, 1.7, 0, Math.PI * 2);
  ctx.fill();
}

/** Under this it is a bundle on a pole; from here on it is a roof over people. */
const ROOF = 0.16;
const seedOf = (o: Umbrella) => (o.x * 0.37 + o.y) % 10;

/** Its live parts before people: the shade on the floor, the crank, and the cloth while it is shut. */
export function drawUmbrella(ctx: Ctx, object: RoomObject, now: number) {
  const c = clothOf(object, now);
  const foot = footOf(object);
  if (c.k > 0.02) softOval(ctx, foot.x, foot.y, FLOOR.rx * lerp(0.3, 1, c.k), FLOOR.ry * lerp(0.3, 1, c.k), 0.2 * c.k);
  ctx.save();
  ctx.translate(foot.x, foot.y);
  drawCrank(ctx, c);
  if (c.k < ROOF) drawCloth(ctx, c, now, seedOf(object));
  ctx.restore();
}

/** How much of the cloth is left to see over people: whole over nobody, a veil once somebody is under it. */
export const VEIL = 0.3;
/** Whether the cloth would lie over any part of someone standing or sitting at `p`. */
export function covers(o: Umbrella, p: Point): boolean {
  const { x, y } = footOf(o);
  return Math.abs(p.x - x) < OPEN.rx + 10 && p.y - 58 < y - OPEN.up + OPEN.ry + 6 && p.y + 14 > y - TOP;
}

/** The open umbrellas over everyone, and in the rain the drops off their rims. */
export function drawUmbrellasAbove(ctx: Ctx, room: LobbyRoomDef, people: readonly Point[], now: number, seen: ViewBox) {
  for (const o of room.objects) {
    if (o.kind !== "umbrella") continue;
    const { x, y } = footOf(o);
    if (!boxInView(seen, { x: x - OPEN.rx - 12, y: y - TOP - 12, w: (OPEN.rx + 12) * 2, h: TOP + 60 })) continue;
    const c = clothOf(o, now);
    if (c.k < ROOF) continue;
    const step = Math.min(1, Math.max(0, now - c.drawn) / 180);
    c.drawn = now;
    c.clear += ((people.some((p) => covers(o, p)) ? 1 : 0) - c.clear) * step;
    ctx.save();
    // Its shade lies on the table and on people too, lightly: faces stay clear.
    softOval(ctx, x, y - 12, FLOOR.rx, FLOOR.ry, 0.1 * c.k);
    ctx.translate(x, y);
    ctx.globalAlpha = lerp(1, VEIL, c.clear);
    drawCloth(ctx, c, now, seedOf(o));
    ctx.globalAlpha = 1;
    drawDrips(ctx, c, now);
    ctx.restore();
  }
}

/** Drops that gather on the near rim and fall to the floor round the dry patch. */
function drawDrips(ctx: Ctx, c: Cloth, now: number) {
  const rain = rainAmount(currentWeather());
  if (rain <= 0.05 || c.k < 0.7 || playFrame()?.reducedMotion) return;
  ctx.strokeStyle = "rgba(214,230,250,0.85)";
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  const n = 5 + Math.round(rain * 5);
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) / n) * Math.PI;
    const s = (now / (620 + (i % 3) * 90) + i * 0.37) % 1;
    const x = Math.cos(a) * OPEN.rx;
    const from = -OPEN.up + Math.sin(a) * OPEN.ry + 5;
    const y = from + (Math.sin(a) * FLOOR.ry - from) * s * s;
    ctx.moveTo(x, y);
    ctx.lineTo(x, y + 2 + s * 4);
  }
  ctx.stroke();
}

const isUp = (o: RoomObject) => o.kind === "umbrella" && (cloths.get(o.id)?.k ?? 0) > 0.7;
/** Whether the floor at (`x`, `y`) is dry: under an umbrella that is open. */
export const underUmbrella = (room: LobbyRoomDef, x: number, y: number): boolean =>
  room.objects.some((o) => {
    if (!isUp(o)) return false;
    const foot = footOf(o);
    return ((x - foot.x) / FLOOR.rx) ** 2 + ((y - foot.y) / FLOOR.ry) ** 2 < 1;
  });
/** Whether a drop drawn at (`x`, `y`) would fall through an open umbrella: below its rim, over its dry floor. */
export const dryUnderUmbrella = (room: LobbyRoomDef, x: number, y: number): boolean =>
  room.objects.some((o) => {
    if (!isUp(o)) return false;
    const foot = footOf(o);
    const across = (x - foot.x) / OPEN.rx;
    if (across < -1 || across > 1) return false;
    const deep = Math.sqrt(1 - across * across);
    return y > foot.y - OPEN.up - deep * OPEN.ry && y < foot.y + deep * FLOOR.ry;
  });
