import type { RoomObject } from "@plaza/contracts";
import { feedBirds, feedPond, feedTank } from "./critters";
import { canvasFont } from "./lobby-font";
import { boardFeed } from "./boards/board-feed";
import { badgeLabel } from "./boards/inbox-format";
import { PhotoBoothPanel } from "./world-photo-booth";
import { clockSaying, drawAnalogClock, drawDigitalClock, wishTime } from "./world-clocks";
import { burst, personalBest, reveal, throwPlane } from "./world-fx";
import {
  chance,
  foundSecret,
  localDay,
  markUse,
  over,
  playFrame,
  readPlay,
  say,
  sinceUse,
  switched,
  writePlay,
} from "./world-play";
import { registerObjectHandler, type ObjectHandler, type ObjectRunContext } from "./world-objects";

/**
 * The playful objects of v2.33, by `kind:bind`: what E or a tap does, the verb on the button, and
 * what moves on them every frame (their still art is in room-art-props.ts). Everything happens in
 * this browser except the switches, gym kit and game tables, which are server objects everyone
 * sees (see lobby-objects.ts). World-objects.ts calls `registerPropHandlers` once.
 *
 * Secrets are listed in docs/lobby-design.md for maintainers; the page only says secrets exist.
 */

type Key = Parameters<typeof registerObjectHandler>[0];
type Draw = NonNullable<ObjectHandler["draw"]>;

const reduced = () => playFrame()?.reducedMotion ?? false;
/** Animation time: frozen under reduced motion. */
const anim = (now: number) => (reduced() ? 0 : now);
const you = () => playFrame()?.you ?? "anon";
/** Running effect of a server object (a treadmill in use) as 0..1 progress, or null. */
function running(object: RoomObject, now: number, busyMs: number): number | null {
  const use = playFrame()?.objects?.get(object.id);
  if (!use || use.until <= now) return null;
  return Math.min(1, Math.max(0, 1 - (use.until - now) / busyMs));
}

const since = sinceUse;
const start = markUse;

/** Uses within a window, for combos (three arcade presses in six seconds). */
const presses = new Map<string, number[]>();
function combo(id: string, now: number, count: number, windowMs: number): boolean {
  const list = (presses.get(id) ?? []).filter((at) => now - at < windowMs);
  list.push(now);
  presses.set(id, list);
  if (list.length < count) return false;
  presses.set(id, []);
  return true;
}

const text = (
  ctx: CanvasRenderingContext2D,
  value: string,
  x: number,
  y: number,
  size: number,
  colour: string,
  weight = 700,
) => {
  ctx.font = canvasFont(playFrame()?.font ?? "sans-serif", size, weight);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = colour;
  ctx.fillText(value, x, y);
};

const pick = <T>(list: readonly T[], seed: string): T => list[Math.floor(chance(seed) * list.length) % list.length]!;

// ---------------------------------------------------------------------------------------------
// Tables of words (no free text: everything said is from here)
// ---------------------------------------------------------------------------------------------

export const TIPS = [
  "Stand up and stretch every hour.",
  "Drink a glass of water before your next coffee.",
  "Name your focus block before you start it.",
  "Tidy one thing on your desk today.",
  "Say thanks to someone who helped you this week.",
  "Look 20 metres away for 20 seconds.",
  "Close the tabs you will not read.",
  "Write tomorrow's first task before you leave.",
];
const MAIL = [
  "A postcard from the warehouse: all racks accounted for.",
  "A note: someone left biscuits in the pantry.",
  "A flyer: Friday's training starts at 2.",
  "A letter for 'whoever waters the planter'. Thank you!",
  "Nothing but a lost button. Odd.",
  "A coupon: one free smile at the cafe.",
];
const FERN = [
  "The fern rustles happily.",
  "The fern leans towards you.",
  "The fern seems to listen.",
  "The fern looks greener.",
  "The fern says nothing, politely.",
];
const CHANNELS = ["News", "Nature", "Test card", "Cooking", "Static"] as const;
const DIRECTIONS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
const CITIES = ["Jakarta", "Surabaya", "Medan", "Makassar", "Tokyo", "Lagos", "Lima", "Oslo", "Cairo", "Perth"];

// ---------------------------------------------------------------------------------------------
// Live drawing on the objects
// ---------------------------------------------------------------------------------------------

const drawTv: Draw = (ctx, o, now) => {
  const on = switched(o.id, now);
  const sx = o.x + 5;
  const sy = o.y + 5;
  const sw = o.w - 10;
  const sh = o.h - 10;
  if (!on) {
    ctx.fillStyle = "#0e1014";
    ctx.fillRect(sx, sy, sw, sh);
    ctx.fillStyle = "rgba(255,255,255,0.06)";
    ctx.fillRect(sx + 6, sy + 4, sw * 0.3, 3);
    return;
  }
  const t = anim(now);
  const channel = readPlay<number>("tvChannel", 0) % CHANNELS.length;
  ctx.save();
  ctx.beginPath();
  ctx.rect(sx, sy, sw, sh);
  ctx.clip();
  switch (CHANNELS[channel]) {
    case "News":
      ctx.fillStyle = "#1d3f73";
      ctx.fillRect(sx, sy, sw, sh);
      ctx.fillStyle = "#f2c9a0";
      ctx.fillRect(sx + sw * 0.4, sy + 6, 14, 14);
      ctx.fillStyle = "#2b2b33";
      ctx.fillRect(sx + sw * 0.4 - 4, sy + 20, 22, 14);
      ctx.fillStyle = "#c81e2c";
      ctx.fillRect(sx, sy + sh - 9, sw, 9);
      text(
        ctx,
        "PLAZA NEWS · LOBBY GETS LIVELIER · CLOCKS NOW TICK ·",
        sx + sw - ((t / 30) % (sw * 3)),
        sy + sh - 4.5,
        6,
        "#fff",
      );
      break;
    case "Nature":
      ctx.fillStyle = "#8fd0f0";
      ctx.fillRect(sx, sy, sw, sh);
      ctx.fillStyle = "#4fa66b";
      ctx.fillRect(sx, sy + sh * 0.6, sw, sh * 0.4);
      ctx.fillStyle = "#357a4c";
      ctx.fillRect(sx + 20, sy + sh * 0.45, 30, sh * 0.2);
      ctx.fillStyle = "#2b2b33";
      ctx.fillRect(sx + ((t / 25) % sw), sy + 8 + Math.sin(t / 300) * 3, 4, 2);
      break;
    case "Test card": {
      const bars = ["#f4f1ea", "#f2d06b", "#7cc4ea", "#3fb68b", "#e879a8", "#e5533d", "#3c64b1"];
      bars.forEach((colour, i) => {
        ctx.fillStyle = colour;
        ctx.fillRect(sx + (i * sw) / bars.length, sy, sw / bars.length + 1, sh * 0.75);
      });
      ctx.fillStyle = "#1b1f27";
      ctx.fillRect(sx, sy + sh * 0.75, sw, sh * 0.25);
      break;
    }
    case "Cooking":
      ctx.fillStyle = "#f4e4c8";
      ctx.fillRect(sx, sy, sw, sh);
      ctx.fillStyle = "#40464c";
      ctx.fillRect(sx + sw * 0.3, sy + sh * 0.55, sw * 0.4, 8);
      ctx.fillRect(sx + sw * 0.7, sy + sh * 0.57, 16, 3);
      ctx.fillStyle = "#e9b824";
      ctx.fillRect(sx + sw * 0.4, sy + sh * 0.5 + Math.sin(t / 200) * 2, 10, 5);
      ctx.fillStyle = "rgba(255,255,255,0.7)";
      for (let i = 0; i < 3; i++) ctx.fillRect(sx + sw * 0.4 + i * 8, sy + sh * 0.4 - ((t / 40 + i * 6) % 14), 3, 3);
      break;
    default:
      for (let y = 0; y < sh; y += 3)
        for (let x = 0; x < sw; x += 3) {
          const v = Math.floor(chance(`${x}:${y}:${Math.floor(t / 80)}`) * 200) + 40;
          ctx.fillStyle = `rgb(${v},${v},${v})`;
          ctx.fillRect(sx + x, sy + y, 3, 3);
        }
  }
  ctx.restore();
  // The power light.
  ctx.fillStyle = "#3fb68b";
  ctx.fillRect(o.x + o.w - 6, o.y + o.h - 4, 2, 2);
};

const drawFan: Draw = (ctx, o, now) => {
  const on = switched(o.id, now);
  const cx = o.x + o.w / 2;
  const cy = o.y + o.h * 0.38;
  const r = o.w * 0.48;
  ctx.fillStyle = "rgba(200,210,220,0.35)";
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  const angle = on ? anim(now) / 40 : 0.4;
  ctx.fillStyle = "#e9edf0";
  for (let i = 0; i < 3; i++) {
    const a = angle + (i * Math.PI * 2) / 3;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(a);
    ctx.fillRect(0, -1.5, r * 0.9, 3);
    ctx.restore();
  }
  ctx.strokeStyle = "#5f6870";
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  if (on && !reduced()) {
    // A breeze: lines drifting off, and a page fluttering beside it.
    ctx.fillStyle = "rgba(255,255,255,0.5)";
    for (let i = 0; i < 3; i++) {
      const k = (((now / 600 + i / 3) % 1) + 1) % 1;
      ctx.fillRect(cx + r + k * 26, cy - 4 + i * 4, 6 * (1 - k) + 2, 1);
    }
    ctx.save();
    ctx.translate(cx + r + 10, o.y + o.h - 2);
    ctx.rotate(Math.sin(now / 140) * 0.35);
    ctx.fillStyle = "#fbfbf8";
    ctx.fillRect(0, -3, 8, 6);
    ctx.restore();
  }
};

const drawLightSwitch: Draw = (ctx, o, now) => {
  const off = switched(o.id, now);
  ctx.fillStyle = off ? "#5f6870" : "#f2d06b";
  ctx.fillRect(o.x + o.w / 2 - 2, off ? o.y + o.h / 2 : o.y + 4, 4, o.h / 2 - 4);
};

const drawTreadmill: Draw = (ctx, o, now) => {
  const k = running(o, now, 8_000);
  const shift = k === null ? 0 : (anim(now) / 30) % 10;
  ctx.fillStyle = "#5a6168";
  for (let y = o.y + 18 + shift; y < o.y + o.h - 8; y += 10) ctx.fillRect(o.x + 10, y, o.w - 20, 2);
  ctx.fillStyle = k === null ? "#1b1f27" : "#3fb68b";
  ctx.fillRect(o.x + o.w / 2 - 8, o.y + 3, 16, 4);
};

const drawPunchbag: Draw = (ctx, o, now) => {
  const k = running(o, now, 8_000);
  const swing = k === null ? Math.sin(anim(now) / 1600) * 0.03 : Math.sin(anim(now) / 130) * 0.2;
  ctx.save();
  ctx.translate(o.x + o.w / 2, o.y + 12);
  ctx.rotate(swing);
  ctx.fillStyle = "#c81e2c";
  ctx.fillRect(-o.w / 2, 0, o.w, 58);
  ctx.fillStyle = "#a0161f";
  ctx.fillRect(-o.w / 2, 0, o.w, 6);
  ctx.fillRect(-o.w / 2, 50, o.w, 8);
  ctx.restore();
};

const drawPingpong: Draw = (ctx, o, now) => {
  const k = running(o, now, 8_000);
  if (k === null) return;
  const t = anim(now) / 420;
  const x = o.x + 8 + ((Math.sin(t) + 1) / 2) * (o.w - 16);
  const hop = Math.abs(Math.sin(t * 2)) * 10;
  ctx.fillStyle = "#fff";
  ctx.beginPath();
  ctx.arc(x, o.y + o.h / 2 - hop, 2.5, 0, Math.PI * 2);
  ctx.fill();
};

const drawFoosball: Draw = (ctx, o, now) => {
  const k = running(o, now, 8_000);
  const t = k === null ? 0 : anim(now);
  for (let i = 0; i < 4; i++) {
    const rx = o.x + 16 + i * ((o.w - 32) / 3);
    const slide = Math.sin(t / 160 + i) * 6;
    ctx.fillStyle = "#c4cad0";
    ctx.fillRect(rx, o.y + 2, 2, o.h - 4);
    ctx.fillStyle = i % 2 ? "#3c64b1" : "#c81e2c";
    for (let j = 0; j < 3; j++) ctx.fillRect(rx - 2, o.y + 12 + j * 14 + slide, 6, 5);
  }
  if (k !== null) {
    ctx.fillStyle = "#fff";
    ctx.fillRect(o.x + o.w / 2 + Math.sin(t / 300) * (o.w * 0.35), o.y + o.h / 2 + Math.cos(t / 210) * 8, 3, 3);
  }
};

/** The arcade cabinet's screen: an attract mode, and fireworks after the secret combo. */
const drawArcade: Draw = (ctx, o, now) => {
  const t = anim(now);
  const sx = o.x + 6;
  const sy = o.y + 8;
  const sw = 32;
  const sh = 26;
  ctx.fillStyle = "#0c0c22";
  ctx.fillRect(sx, sy, sw, sh);
  ctx.fillStyle = "#fff";
  for (let i = 0; i < 6; i++) ctx.fillRect(sx + ((i * 13 + t / 60) % sw), sy + ((i * 7) % sh), 1, 1);
  const invader = sx + 4 + ((Math.floor(t / 400) * 3) % (sw - 10));
  ctx.fillStyle = "#3fb68b";
  ctx.fillRect(invader, sy + 6, 6, 3);
  ctx.fillRect(invader + 1, sy + 9, 1, 2);
  ctx.fillRect(invader + 4, sy + 9, 1, 2);
  if (since(o.id, now) < 4_000) {
    text(ctx, "HI-SCORE!", sx + sw / 2, sy + sh - 6, 5, Math.floor(t / 150) % 2 ? "#f2d06b" : "#e5533d");
  } else if (Math.floor(t / 600) % 2 === 0) {
    text(ctx, "INSERT COIN", sx + sw / 2, sy + sh - 5, 4, "#f2d06b");
  }
};

const drawJukebox: Draw = (ctx, o, now) => {
  const t = anim(now);
  const colours = ["#e5533d", "#f2d06b", "#3fb68b", "#38a3d8", "#8b7fe0"];
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = colours[(i + Math.floor(t / 300)) % colours.length]!;
    ctx.fillRect(o.x + 6 + i * ((o.w - 12) / 5), o.y + 3, (o.w - 12) / 5 - 1, 5);
  }
};

const drawDartboard: Draw = (ctx, o, now) => {
  const hit = readPlay<{ dx: number; dy: number; at: number } | null>("dart", null);
  if (!hit || now - hit.at > 6_000) return;
  ctx.fillStyle = "#2b2b33";
  ctx.fillRect(o.x + o.w / 2 + hit.dx - 1, o.y + o.h / 2 + hit.dy - 1, 3, 3);
  ctx.fillStyle = "#f2d06b";
  ctx.fillRect(o.x + o.w / 2 + hit.dx + 1, o.y + o.h / 2 + hit.dy + 1, 4, 1);
};

const drawPhotoBooth: Draw = (ctx, o, now) => {
  const flash = since(o.id, now);
  if (flash < 300) {
    ctx.fillStyle = `rgba(255,255,255,${0.8 * (1 - flash / 300)})`;
    ctx.fillRect(o.x - 20, o.y - 20, o.w + 40, o.h + 40);
  }
};

/** Twists so far, and the cube's faces: scrambled by the twist count, solved every 12. */
const RUBIK_SOLVE = 12;
const CUBE = ["#f4f1ea", "#c81e2c", "#2563eb", "#f59e0b", "#16a34a", "#f2d06b"];
const drawRubik: Draw = (ctx, o, now) => {
  const twists = readPlay<number>("rubik", 0);
  const solved = twists % RUBIK_SOLVE === 0;
  const turning = since(o.id, now) < 300 && !reduced();
  ctx.save();
  ctx.translate(o.x + o.w / 2, o.y + o.h / 2);
  if (turning) ctx.rotate((since(o.id, now) / 300) * (Math.PI / 2));
  ctx.fillStyle = "#1b1b1f";
  ctx.fillRect(-7, -7, 14, 14);
  for (let i = 0; i < 9; i++) {
    const colour = solved ? CUBE[0]! : CUBE[Math.floor(chance(`${twists}:${i}`) * 6)]!;
    ctx.fillStyle = colour;
    ctx.fillRect(-6 + (i % 3) * 4.2, -6 + Math.floor(i / 3) * 4.2, 3.6, 3.6);
  }
  ctx.restore();
};

/** The RC car: parked at the mat's corner, or driving its loop for six seconds after a use. */
const RC_MS = 6_000;
export function rcCarAt(o: RoomObject, k: number): { x: number; y: number; heading: number } {
  // A rounded-rectangle loop inset in the mat; k 0..1 is one lap.
  const x0 = o.x + 13;
  const y0 = o.y + 13;
  const w = o.w - 26;
  const h = o.h - 26;
  const perimeter = 2 * (w + h);
  let d = (((k % 1) + 1) % 1) * perimeter;
  if (d < w) return { x: x0 + d, y: y0, heading: 0 };
  d -= w;
  if (d < h) return { x: x0 + w, y: y0 + d, heading: Math.PI / 2 };
  d -= h;
  if (d < w) return { x: x0 + w - d, y: y0 + h, heading: Math.PI };
  d -= w;
  return { x: x0, y: y0 + h - d, heading: -Math.PI / 2 };
}
const drawRcCar: Draw = (ctx, o, now) => {
  const driving = since(o.id, now) < RC_MS;
  const k = driving ? (since(o.id, now) / RC_MS) * 2 : 0;
  const car = rcCarAt(o, k);
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.heading);
  ctx.fillStyle = "#e5533d";
  ctx.fillRect(-6, -3.5, 12, 7);
  ctx.fillStyle = "#9fd3e8";
  ctx.fillRect(-1, -2.5, 4, 5);
  ctx.fillStyle = "#1b1b1f";
  for (const [wx, wy] of [
    [-5, -4.5],
    [3, -4.5],
    [-5, 3.5],
    [3, 3.5],
  ] as const)
    ctx.fillRect(wx, wy, 3, 1.5);
  ctx.restore();
};

const drawBook: Draw = (ctx, o, now) => {
  const open = since(o.id, now) < 20_000;
  if (!open) return;
  // The shelf beside the book swings open a crack and a warm light spills out.
  const glow = reduced() ? 0.5 : 0.4 + Math.sin(now / 300) * 0.1;
  ctx.fillStyle = `rgba(255,214,120,${glow})`;
  ctx.fillRect(o.x + 12, o.y - 22, 26, 62);
  ctx.strokeStyle = "rgba(255,214,120,0.9)";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(o.x + 12, o.y - 22, 26, 62);
  ctx.fillStyle = `rgba(255,230,150,${glow * 0.5})`;
  ctx.beginPath();
  ctx.moveTo(o.x + 12, o.y + 40);
  ctx.lineTo(o.x + 38, o.y + 40);
  ctx.lineTo(o.x + 70, o.y + 130);
  ctx.lineTo(o.x - 20, o.y + 130);
  ctx.closePath();
  ctx.fill();
};

const drawGlobe: Draw = (ctx, o, now) => {
  const spin = anim(now) / (since(o.id, now) < 3_000 ? 60 : 900);
  const cx = o.x + o.w / 2;
  const cy = o.y + o.h / 2 - 3;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, 7, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = "#3d84bb";
  ctx.fillRect(cx - 7, cy - 7, 14, 14);
  ctx.fillStyle = "#4fa66b";
  for (let i = 0; i < 3; i++) ctx.fillRect(cx - 7 + ((spin * 3 + i * 6) % 18) - 2, cy - 4 + i * 3, 5, 3);
  ctx.restore();
};

/** The host's unread inbox count, or null when the host serves no inbox here. */
const inboxUnread = (): number | null => {
  const slot = boardFeed.read("inbox");
  return slot.status === "off" ? null : (slot.data?.unread ?? 0);
};

/** A red count badge over the top-right corner of `o`, drawn in the moving layer. */
function drawInboxBadge(ctx: CanvasRenderingContext2D, o: RoomObject, count: number) {
  const label = badgeLabel(count);
  if (!label) return;
  const r = label.length > 1 ? 8 : 6;
  ctx.fillStyle = "#dc2626";
  ctx.beginPath();
  ctx.arc(o.x + o.w, o.y, r, 0, Math.PI * 2);
  ctx.fill();
  text(ctx, label, o.x + o.w, o.y + 0.5, label.length > 2 ? 5 : 7, "#ffffff");
}

const drawMailbox: Draw = (ctx, o, now) => {
  const unread = inboxUnread();
  if (unread !== null) {
    // The host's mail: the flag is up while there is unread mail, with its count on top.
    if (unread > 0) {
      ctx.fillStyle = "#f2d06b";
      ctx.fillRect(o.x + o.w - 2, o.y + 4, 2, 12);
      ctx.fillRect(o.x + o.w, o.y + 4, 6, 4);
    }
    drawInboxBadge(ctx, o, unread);
    return;
  }
  // The red flag is up until you check today's mail.
  if (readPlay<string>("mail", "") === localDay(now)) return;
  ctx.fillStyle = "#f2d06b";
  ctx.fillRect(o.x + o.w - 2, o.y + 4, 2, 12);
  ctx.fillRect(o.x + o.w, o.y + 4, 6, 4);
};

const drawInboxTray: Draw = (ctx, o) => {
  const unread = inboxUnread();
  if (unread !== null) drawInboxBadge(ctx, o, unread);
};

/** Opens the Inbox panel when the host serves one; true when it did. */
function openInbox({ openTool }: ObjectRunContext): boolean {
  if (inboxUnread() === null) return false;
  openTool("inbox");
  return true;
}

const drawPainting: Draw = (ctx, o, now) => {
  const shown = now - reveal.painting;
  if (shown > 8_000) return;
  ctx.globalAlpha = Math.min(1, shown / 600, (8_000 - shown) / 600);
  text(ctx, "terima kasih ♥", o.x + o.w / 2, o.y + o.h - 8, 6, "#8a5a2b", 600);
  ctx.globalAlpha = 1;
};

const drawTips: Draw = (ctx, o, now) => {
  const tip = TIPS[Math.floor(Date.parse(`${localDay(now)}T00:00:00Z`) / 86_400_000) % TIPS.length]!;
  text(ctx, "TIP", o.x + 10, o.y + 8, 5, "#2d3557");
  text(ctx, tip.length > 26 ? `${tip.slice(0, 25)}…` : tip, o.x + o.w / 2 + 4, o.y + o.h - 9, 4.2, "#2d3557", 600);
};

const drawPiggy: Draw = (ctx, o, now) => {
  const k = since(o.id, now) / 500;
  if (k >= 1) return;
  ctx.fillStyle = "#f2d06b";
  ctx.fillRect(o.x + o.w / 2 - 2, o.y - 14 + k * 14, 5, 5);
};

/** The planter's three herbs: taller with every day watered (up to five), drooping and brown after two dry days. */
type Garden = { days: string[] };
export function plantState(garden: Garden, today: string): { stage: number; wilted: boolean } {
  const days = new Set(garden.days);
  const last = garden.days.length > 0 ? garden.days[garden.days.length - 1]! : null;
  const dry = last
    ? Math.floor((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${last}T00:00:00Z`)) / 86_400_000)
    : Infinity;
  // A long dry spell costs a stage every three days past the second.
  const lost = dry > 2 && Number.isFinite(dry) ? Math.floor((dry - 2) / 3) : 0;
  return { stage: Math.max(0, Math.min(5, days.size) - lost), wilted: dry > 2 };
}
const drawPlanter: Draw = (ctx, o, now) => {
  const { stage, wilted } = plantState(readPlay<Garden>("planter", { days: [] }), localDay(now));
  const sway = reduced() ? 0 : Math.sin(now / 1200) * 1;
  for (let i = 0; i < 3; i++) {
    const px = o.x + 22 + i * 38;
    const base = o.y + o.h * 0.4;
    const height = 6 + stage * 5 + (i === 1 ? 3 : 0);
    ctx.fillStyle = wilted ? "#8a7a3a" : "#3f8f5a";
    ctx.fillRect(px + (wilted ? 2 : sway), base - height, 3, height);
    ctx.fillStyle = wilted ? "#a8954a" : "#4fa66b";
    ctx.fillRect(px - 4 + (wilted ? 5 : sway), base - height + (wilted ? 6 : 0), 5, 4);
    ctx.fillRect(px + 2 + (wilted ? 3 : sway), base - height * 0.6, 5, 4);
    if (stage >= 4 && !wilted) {
      ctx.fillStyle = i === 1 ? "#f2d06b" : "#e879a8";
      ctx.fillRect(px - 1 + sway, base - height - 4, 5, 4);
    }
  }
  const drip = since(o.id, now);
  if (drip < 1_600) {
    ctx.fillStyle = "#7cc4ea";
    for (let i = 0; i < 4; i++) ctx.fillRect(o.x + 30 + i * 18, o.y - 10 + ((drip / 8 + i * 9) % 26), 2, 4);
  }
};

const drawDuck: Draw = (ctx, o, now) => {
  const t = anim(now);
  const bob = Math.sin(t / 600) * 1.2;
  const x = o.x + 4 + Math.sin(t / 4000) * 10;
  const spin = since(o.id, now) < 800 ? since(o.id, now) / 800 : 0;
  ctx.save();
  ctx.translate(x + 6, o.y + 8 + bob);
  if (spin) ctx.rotate(spin * Math.PI * 2);
  ctx.fillStyle = "#f2d06b";
  ctx.fillRect(-6, -2, 12, 6);
  ctx.fillRect(1, -7, 6, 6);
  ctx.fillStyle = "#f08a24";
  ctx.fillRect(7, -5, 3, 2);
  ctx.fillStyle = "#1b1b1f";
  ctx.fillRect(4, -6, 1, 1);
  ctx.restore();
};

/** The vane turns once every ten minutes with a little gusting: north lines up for about 20 s a turn. */
export const vaneAngle = (now: number): number => ((now / 600_000) % 1) * Math.PI * 2 + Math.sin(now / 7_000) * 0.08;
const drawVane: Draw = (ctx, o, now) => {
  const angle = vaneAngle(reduced() ? 0 : now);
  const cx = o.x + o.w / 2;
  const cy = o.y + 14;
  ctx.save();
  ctx.translate(cx, cy);
  // Seen from above-ish: the arrow is drawn flattened.
  ctx.scale(1, 0.55);
  ctx.rotate(angle);
  ctx.fillStyle = "#2b2b33";
  ctx.fillRect(-1, -14, 2, 22);
  ctx.beginPath();
  ctx.moveTo(0, -18);
  ctx.lineTo(-4, -11);
  ctx.lineTo(4, -11);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(-5, 6, 10, 4);
  ctx.restore();
  text(ctx, "N", cx, o.y + 2, 5, "#c81e2c");
};

const drawFern: Draw = (ctx, o, now) => {
  const sway = reduced() ? 0 : Math.sin(now / 900) * 2;
  const happy = since(o.id, now) < 1_200 ? 3 : 0;
  const leaves: [number, number, number, number, string][] = [
    [6, 14, 12, 34, "#2f7d4a"],
    [22, 10, 12, 38, "#3f8f5a"],
    [14, 2, 12, 40, "#4fa66b"],
    [2, 26, 10, 22, "#357a4c"],
    [28, 24, 10, 24, "#357a4c"],
  ];
  for (const [lx, ly, lw, lh, colour] of leaves) {
    ctx.fillStyle = colour;
    ctx.fillRect(o.x + lx + sway * (ly < 12 ? 1 : 0.5), o.y + ly - happy, lw, lh);
  }
};

const drawLavaLamp: Draw = (ctx, o, now) => {
  const t = anim(now);
  ctx.fillStyle = "#ff7a59";
  for (let i = 0; i < 3; i++) {
    const k = (Math.sin(t / (1800 + i * 500) + i * 2) + 1) / 2;
    ctx.fillRect(o.x + 5 + (i % 2) * 2, o.y + 4 + k * (o.h - 14), 4, 4);
  }
};

const drawNewton: Draw = (ctx, o, now) => {
  const k = since(o.id, now) < 8_000 && !reduced() ? Math.sin(now / 160) : 0;
  for (let i = 0; i < 4; i++) {
    let dx = 0;
    if (i === 0 && k < 0) dx = k * 4;
    if (i === 3 && k > 0) dx = k * 4;
    const bx = o.x + 3.5 + i * 3 + dx;
    ctx.strokeStyle = "#c4cad0";
    ctx.lineWidth = 0.4;
    ctx.beginPath();
    ctx.moveTo(o.x + 4.5 + i * 3, o.y + 1);
    ctx.lineTo(bx + 1, o.y + o.h - 7);
    ctx.stroke();
    ctx.fillStyle = "#d5dadd";
    ctx.fillRect(bx, o.y + o.h - 8, 2.6, 2.6);
  }
};

const drawSpinner: Draw = (ctx, o, now) => {
  const spun = since(o.id, now);
  const speed = spun < 6_000 ? (1 - spun / 6_000) * 0.05 : 0;
  const angle = reduced() ? 0 : spun < 6_000 ? spun * speed : 0.3;
  ctx.save();
  ctx.translate(o.x + o.w / 2, o.y + o.h / 2);
  ctx.rotate(angle);
  ctx.fillStyle = "#38a3d8";
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3;
    ctx.fillRect(Math.cos(a) * 4 - 2, Math.sin(a) * 4 - 2, 4, 4);
  }
  ctx.fillStyle = "#1b1f27";
  ctx.fillRect(-1.5, -1.5, 3, 3);
  ctx.restore();
};

const drawCalendar: Draw = (ctx, o, now) => {
  const d = new Date(now);
  text(ctx, String(d.getDate()), o.x + o.w / 2, o.y + o.h * 0.68, 7, "#2b2b33");
};

/** The hallway's wall calendar: the month on its red band and today's date, from the device's clock. */
const drawWallCalendar: Draw = (ctx, o, now) => {
  const d = new Date(now);
  text(ctx, d.toLocaleDateString("en", { month: "short" }).toUpperCase(), o.x + o.w / 2, o.y + o.h * 0.2, 6, "#ffffff");
  text(ctx, String(d.getDate()), o.x + o.w / 2, o.y + o.h * 0.64, 14, "#2b2b33");
};

/** Both calendars open the Calendar panel (the same as Apps > Calendar). */
const calendarHandler = (draw: Draw): ObjectHandler => ({
  verb: () => "Open the calendar",
  run: ({ openTool }) => openTool("calendar"),
  draw,
});

const drawSnowGlobe: Draw = (ctx, o, now) => {
  const shaken = since(o.id, now);
  if (shaken > 6_000) return;
  ctx.fillStyle = "#ffffff";
  for (let i = 0; i < 6; i++) {
    const fall = ((shaken / 1200 + i / 6) % 1) * (o.h - 10);
    ctx.fillRect(o.x + 3 + ((i * 5) % (o.w - 6)), o.y + 3 + fall, 1.2, 1.2);
  }
};

const drawRadio: Draw = (ctx, o, now) => {
  if (!readPlay<boolean>("radioOn", false)) return;
  ctx.fillStyle = "#3fb68b";
  for (let i = 0; i < 3; i++) {
    const h = reduced() ? 3 : 1 + Math.abs(Math.sin(now / 180 + i)) * 5;
    ctx.fillRect(o.x + 3 + i * 2, o.y + o.h - 3 - h, 1.4, h);
  }
  if (!reduced()) text(ctx, "♪", o.x + o.w / 2 + Math.sin(now / 500) * 3, o.y - 4 - ((now / 60) % 10), 6, "#f2d06b");
};

/** The mini plant needs light: upright in a lit room, drooping with the lights off. */
const drawMiniPlant: Draw = (ctx, o, now) => {
  const room = playFrame()?.room;
  const lights = room?.objects.find((object) => object.bind === "lights");
  const dark = lights ? switched(lights.id, now) : false;
  const colour = dark ? "#6f8f4a" : "#4fa66b";
  ctx.fillStyle = colour;
  if (dark) {
    ctx.fillRect(o.x + 3, o.y + 6, 4, 3);
    ctx.fillRect(o.x + 9, o.y + 7, 4, 3);
    ctx.fillRect(o.x + 7, o.y + 4, 2, 6);
  } else {
    ctx.fillRect(o.x + 6, o.y, 3, 11);
    ctx.fillRect(o.x + 2, o.y + 2, 4, 3);
    ctx.fillRect(o.x + 9, o.y + 3, 4, 3);
  }
};

// ---------------------------------------------------------------------------------------------
// What using them does
// ---------------------------------------------------------------------------------------------

type Run = (context: ObjectRunContext, now: number) => void;

const runArcade: Run = ({ object }, now) => {
  say(`🕹️ Score ${Math.floor(chance(`${you()}:${now}`) * 9000) + 1000}`, over(object), 1_800, now);
  if (combo(object.id, now, 3, 6_000)) {
    start(object.id, now);
    burst(over(object), now, 30);
    foundSecret("arcade-combo", over(object), now);
  }
};

const runDarts: Run = ({ object }, now) => {
  const seed = `${you()}:${Math.floor(now / 1000)}`;
  const bull = chance(seed) < 0.125;
  const a = chance(`${seed}:a`) * Math.PI * 2;
  const r = bull ? 0 : 4 + chance(`${seed}:r`) * 12;
  writePlay("dart", { dx: Math.cos(a) * r, dy: Math.sin(a) * r, at: now });
  const score = bull ? 50 : Math.max(1, Math.round(20 - r));
  say(bull ? "🎯 Bullseye!" : `🎯 ${score}`, over(object), 2_000, now);
  if (bull) foundSecret("bullseye", over(object), now);
};

const runRubik: Run = ({ object }, now) => {
  const twists = readPlay<number>("rubik", 0) + 1;
  writePlay("rubik", twists);
  start(object.id, now);
  if (twists % RUBIK_SOLVE === 0) {
    say("🧊 Solved!", over(object), 2_400, now);
    foundSecret("rubik-solved", over(object), now);
  } else say(`Twist ${twists % RUBIK_SOLVE}/${RUBIK_SOLVE}`, over(object), 1_000, now);
};

const runRemote: Run = ({ object, room }, now) => {
  const tv = room.objects.find((candidate) => candidate.bind === "tv");
  if (!tv || !switched(tv.id, now)) return say("📺 The TV is off.", over(object), 1_800, now);
  const channel = (readPlay<number>("tvChannel", 0) + 1) % CHANNELS.length;
  writePlay("tvChannel", channel);
  say(`📺 ${channel + 1}: ${CHANNELS[channel]}`, over(tv), 1_800, now);
};

const runPiggy: Run = ({ object }, now) => {
  // The coins are capped: the piggy is full at ten and starts again.
  const coins = readPlay<number>("piggy", 0) + 1;
  start(object.id, now);
  if (coins >= 10) {
    writePlay("piggy", 0);
    say("🐷 Oink! The piggy is full.", over(object), 2_400, now);
    foundSecret("piggy-full", over(object), now);
  } else {
    writePlay("piggy", coins);
    say(`🪙 ${coins}/10`, over(object), 1_200, now);
  }
};

const runPlanter: Run = ({ object }, now) => {
  const garden = readPlay<Garden>("planter", { days: [] });
  const today = localDay(now);
  if (garden.days[garden.days.length - 1] === today) return say("🌱 Already watered today.", over(object), 1_800, now);
  const days = [...garden.days, today].slice(-30);
  writePlay("planter", { days });
  start(object.id, now);
  const { stage } = plantState({ days }, today);
  say(stage >= 5 ? "🌼 In full bloom!" : `💧 Watered. Growth ${stage}/5`, over(object), 2_000, now);
};

const runPlanes: Run = ({ object, room }, now) => {
  const frame = playFrame();
  if (!frame?.self) return;
  const { distance } = throwPlane(room, frame.self, frame.facing, `${you()}:${now}`, now);
  const record = personalBest("planeBest", distance);
  say(record ? `✈️ ${distance} — new record!` : `✈️ ${distance}`, over(object), 2_200, now);
};

const sayAt =
  (words: (object: RoomObject, now: number) => string, ms = 2_400): Run =>
  ({ object }, now) =>
    say(words(object, now), over(object), ms, now);

/** Handlers by key. Built inside a function: the import cycle with world-objects.ts may call it before this module's top level ran. */
function propHandlers(): [Key, ObjectHandler][] {
  const local = (verb: string, run: Run, draw?: Draw): ObjectHandler => ({
    verb: () => verb,
    run: (context) => run(context, Date.now()),
    draw,
  });
  const toggle = (on: string, off: string, draw?: Draw): ObjectHandler => ({
    verb: (object) => (switched(object.id) ? off : on),
    draw,
  });
  return [
    [
      "clock",
      {
        verb: () => "Check the time",
        run: ({ object }) => {
          const now = Date.now();
          const at = new Date(now);
          say(clockSaying(at), over(object), 4_000, now);
          if (wishTime(at)) foundSecret("make-a-wish", over(object), now);
        },
        draw: (ctx, object, now) =>
          object.bind === "digital"
            ? drawDigitalClock(ctx, object, new Date(now), !reduced())
            : drawAnalogClock(ctx, object, new Date(now), reduced()),
      },
    ],
    [
      "toggle:lights",
      { verb: (o) => (switched(o.id) ? "Turn the lights on" : "Turn the lights off"), draw: drawLightSwitch },
    ],
    ["toggle:blinds", toggle("Close the blinds", "Open the blinds")],
    ["toggle:fan", toggle("Turn the fan on", "Turn the fan off", drawFan)],
    ["toggle:tv", toggle("Turn the TV on", "Turn the TV off", drawTv)],
    ["exercise:treadmill", { verb: () => "Run on the treadmill", draw: drawTreadmill }],
    ["exercise:punchbag", { verb: () => "Punch the bag", draw: drawPunchbag }],
    ["exercise:yoga", { verb: () => "Do some yoga" }],
    ["exercise:pullup", { verb: () => "Do pull-ups" }],
    ["play:pingpong", { verb: () => "Play ping-pong", draw: drawPingpong }],
    ["play:foosball", { verb: () => "Play foosball", draw: drawFoosball }],
    ["prop:arcade", local("Play the arcade", runArcade, drawArcade)],
    [
      "prop:jukebox",
      local(
        "Pick a song",
        ({ object, openPath }, now) => {
          say("🎵 Tuning in…", over(object), 1_400, now);
          openPath("/radio");
        },
        drawJukebox,
      ),
    ],
    ["prop:dartboard", local("Throw a dart", runDarts, drawDartboard)],
    ["prop:photobooth", { verb: () => "Take a photo", Panel: PhotoBoothPanel, draw: drawPhotoBooth }],
    ["prop:rubik", local("Twist the cube", runRubik, drawRubik)],
    ["prop:rccar", local("Drive the RC car", ({ object }, now) => start(object.id, now), drawRcCar)],
    ["prop:remote", local("Change the channel", runRemote)],
    [
      "prop:book",
      local(
        "Pull the red book",
        ({ object }, now) => {
          start(object.id, now);
          say("📕 Click. Something moved…", over(object), 2_400, now);
          foundSecret("secret-shelf", over(object), now);
        },
        drawBook,
      ),
    ],
    [
      "prop:globe",
      local(
        "Spin the globe",
        ({ object }, now) => {
          start(object.id, now);
          say(`🌍 It stops on ${pick(CITIES, `${you()}:${Math.floor(now / 1000)}`)}`, over(object), 2_200, now);
        },
        drawGlobe,
      ),
    ],
    [
      "prop:mailbox",
      local(
        "Check the mail",
        (context, now) => {
          // With a host inbox the mailbox opens it; otherwise it is the daily flavour line.
          if (openInbox(context)) return;
          const { object } = context;
          writePlay("mail", localDay(now));
          say(`📬 ${pick(MAIL, `${you()}:${localDay(now)}`)}`, over(object), 3_600, now);
        },
        drawMailbox,
      ),
    ],
    [
      "prop:inbox",
      local(
        "Check the inbox",
        (context) => {
          if (!openInbox(context)) say("📥 Nothing to check here.", over(context.object), 2_000, Date.now());
        },
        drawInboxTray,
      ),
    ],
    [
      "prop:painting",
      local(
        "Look at the painting",
        sayAt(() => "🖼️ A sunny landscape. Look a little longer…"),
        drawPainting,
      ),
    ],
    [
      "prop:tips",
      local(
        "Read the tip",
        sayAt(
          (_o, now) => `💡 ${TIPS[Math.floor(Date.parse(`${localDay(now)}T00:00:00Z`) / 86_400_000) % TIPS.length]}`,
          4_000,
        ),
        drawTips,
      ),
    ],
    ["prop:piggy", local("Drop a coin", runPiggy, drawPiggy)],
    [
      "prop:fishtank",
      local("Feed the fish", ({ object }, now) => {
        if (since(object.id, now) < 5_000) return;
        start(object.id, now);
        feedTank(now);
        say("🐠 Dinner time!", over(object), 1_600, now);
      }),
    ],
    ["prop:planter", local("Water the herbs", runPlanter, drawPlanter)],
    [
      "prop:pondfeed",
      local("Feed the fish", ({ object }, now) => {
        if (since(object.id, now) < 5_000) return;
        start(object.id, now);
        feedPond({ x: object.x - 50, y: object.y + 30 }, now);
        say("🐟 Pellets in!", over(object), 1_600, now);
      }),
    ],
    [
      "prop:duck",
      local(
        "Squeeze the duck",
        ({ object }, now) => {
          start(object.id, now);
          say("🦆 Squeak!", over(object), 1_400, now);
          foundSecret("rubber-duck", over(object), now);
        },
        drawDuck,
      ),
    ],
    [
      "prop:feeder",
      local("Fill the feeder", ({ object }, now) => {
        if (since(object.id, now) < 8_000) return;
        start(object.id, now);
        feedBirds(now);
        say("🐦 Seeds out!", over(object), 1_600, now);
      }),
    ],
    [
      "prop:gnome",
      local("Say hi to the gnome", ({ object }, now) => {
        say("🧙 …it winked.", over(object), 2_000, now);
        foundSecret("garden-gnome", over(object), now);
      }),
    ],
    [
      "prop:vane",
      local(
        "Check the wind",
        ({ object }, now) => {
          const turn = (((vaneAngle(now) / (Math.PI * 2)) % 1) + 1) % 1;
          const dir = DIRECTIONS[Math.round(turn * 8) % 8]!;
          say(`🧭 The vane points ${dir}`, over(object), 2_000, now);
          if (turn < 0.035 || turn > 0.965) foundSecret("true-north", over(object), now);
        },
        drawVane,
      ),
    ],
    [
      "prop:fern",
      local(
        "Talk to the plant",
        ({ object }, now) => {
          start(object.id, now);
          say(`🌿 ${pick(FERN, `${now}`)}`, over(object), 2_000, now);
          if (combo(`${object.id}:talk`, now, 5, 60_000)) foundSecret("plant-whisperer", over(object), now);
        },
        drawFern,
      ),
    ],
    [
      "prop:lavalamp",
      local(
        "Watch the lava lamp",
        sayAt(() => "🫧 Blub… blub…", 1_400),
        drawLavaLamp,
      ),
    ],
    ["prop:newton", local("Swing the balls", ({ object }, now) => start(object.id, now), drawNewton)],
    ["prop:spinner", local("Spin it", ({ object }, now) => start(object.id, now), drawSpinner)],
    ["prop:calendar", calendarHandler(drawCalendar)],
    ["prop:wallcalendar", calendarHandler(drawWallCalendar)],
    ["prop:snowglobe", local("Shake the snow globe", ({ object }, now) => start(object.id, now), drawSnowGlobe)],
    [
      "prop:radio",
      local(
        "Turn the radio on or off",
        ({ object }, now) => {
          const on = !readPlay<boolean>("radioOn", false);
          writePlay("radioOn", on);
          say(on ? "📻 Soft music plays (only for you)." : "📻 Off.", over(object), 1_800, now);
        },
        drawRadio,
      ),
    ],
    [
      "prop:miniplant",
      local(
        "Check the mini plant",
        ({ object, room }, now) => {
          const lights = room.objects.find((candidate) => candidate.bind === "lights");
          say(
            lights && switched(lights.id, now) ? "🪴 It's too dark in here." : "🪴 Happy in the light ☀️",
            over(object),
            1_800,
            now,
          );
        },
        drawMiniPlant,
      ),
    ],
    ["prop:planes", local("Throw a paper plane", runPlanes)],
  ];
}

export function registerPropHandlers() {
  for (const [key, handler] of propHandlers()) registerObjectHandler(key, handler);
}

/** For tests. */
export const resetProps = () => {
  presses.clear();
};
