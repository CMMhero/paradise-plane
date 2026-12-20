import type { RoomObject } from "@plaza/contracts";

/**
 * The clocks on the walls, drawn every frame in the device's own time zone: an analog face with
 * hour, minute and a smooth second hand, and an LED panel showing HH:MM:SS with a blinking colon.
 * Both are drawn with vector shapes in room units, so they stay sharp at every zoom.
 */

/** Hand angles in radians from twelve o'clock, clockwise, for a local time. Smooth unless `ticking`. */
export function handAngles(at: Date, ticking = false): { hour: number; minute: number; second: number } {
  const ms = ticking ? 0 : at.getMilliseconds();
  const s = at.getSeconds() + ms / 1000;
  const m = at.getMinutes() + s / 60;
  const h = (at.getHours() % 12) + m / 60;
  const turn = Math.PI * 2;
  return { hour: (h / 12) * turn, minute: (m / 60) * turn, second: (s / 60) * turn };
}

const two = (n: number) => String(n).padStart(2, "0");

/** "14:05:09" in the device's time zone. */
export const ledText = (at: Date): string => `${two(at.getHours())}:${two(at.getMinutes())}:${two(at.getSeconds())}`;

/** The colon shows for the first half of every second. */
export const colonOn = (at: Date): boolean => at.getMilliseconds() < 500;

/** What a tap on a clock says: the date, the time and the time zone. */
export function clockSaying(at: Date): string {
  const date = at.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || "local time";
  const offset = -at.getTimezoneOffset();
  const sign = offset >= 0 ? "+" : "-";
  const hours = Math.floor(Math.abs(offset) / 60);
  const minutes = Math.abs(offset) % 60;
  return `🕒 ${date}, ${two(at.getHours())}:${two(at.getMinutes())} · ${zone} (UTC${sign}${hours}${minutes ? `:${two(minutes)}` : ""})`;
}

/** Minutes worth a wish: 11:11, 22:22 and 12:34. */
export const wishTime = (at: Date): boolean => {
  const hm = `${two(at.getHours())}:${two(at.getMinutes())}`;
  return hm === "11:11" || hm === "22:22" || hm === "12:34";
};

function hand(ctx: CanvasRenderingContext2D, cx: number, cy: number, angle: number, length: number, width: number) {
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(cx - Math.sin(angle) * length * 0.18, cy + Math.cos(angle) * length * 0.18);
  ctx.lineTo(cx + Math.sin(angle) * length, cy - Math.cos(angle) * length);
  ctx.stroke();
}

export function drawAnalogClock(ctx: CanvasRenderingContext2D, o: RoomObject, at: Date, ticking: boolean) {
  const cx = o.x + o.w / 2;
  const cy = o.y + o.h / 2;
  const r = Math.min(o.w, o.h) / 2;
  ctx.fillStyle = "#2f2f35";
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#f6f2e8";
  ctx.beginPath();
  ctx.arc(cx, cy, r - 2.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#2b2b2b";
  ctx.lineCap = "round";
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const inner = i % 3 === 0 ? r - 7 : r - 5.5;
    ctx.lineWidth = i % 3 === 0 ? 1.6 : 0.8;
    ctx.beginPath();
    ctx.moveTo(cx + Math.sin(a) * inner, cy - Math.cos(a) * inner);
    ctx.lineTo(cx + Math.sin(a) * (r - 3.5), cy - Math.cos(a) * (r - 3.5));
    ctx.stroke();
  }
  const { hour, minute, second } = handAngles(at, ticking);
  ctx.strokeStyle = "#1f1f24";
  hand(ctx, cx, cy, hour, r * 0.5, 2.2);
  hand(ctx, cx, cy, minute, r * 0.72, 1.5);
  ctx.strokeStyle = "#c81e2c";
  hand(ctx, cx, cy, second, r * 0.8, 0.8);
  ctx.fillStyle = "#c81e2c";
  ctx.beginPath();
  ctx.arc(cx, cy, 1.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineCap = "butt";
}

/** Seven segments a..g per digit, as bits (a = 1, b = 2, … g = 64). */
const SEGMENTS = [0x3f, 0x06, 0x5b, 0x4f, 0x66, 0x6d, 0x7d, 0x07, 0x7f, 0x6f];

function digit(
  ctx: CanvasRenderingContext2D,
  value: number,
  x: number,
  y: number,
  w: number,
  h: number,
  on: string,
  off: string,
) {
  const t = Math.max(1.4, w * 0.18);
  const mid = y + h / 2 - t / 2;
  // a, b, c, d, e, f, g as rectangles.
  const rects: [number, number, number, number][] = [
    [x + t, y, w - 2 * t, t],
    [x + w - t, y + t, t, h / 2 - t],
    [x + w - t, y + h / 2, t, h / 2 - t],
    [x + t, y + h - t, w - 2 * t, t],
    [x, y + h / 2, t, h / 2 - t],
    [x, y + t, t, h / 2 - t],
    [x + t, mid, w - 2 * t, t],
  ];
  const bits = SEGMENTS[value] ?? 0;
  rects.forEach(([rx, ry, rw, rh], i) => {
    ctx.fillStyle = bits & (1 << i) ? on : off;
    ctx.fillRect(rx, ry, rw, rh);
  });
}

export function drawDigitalClock(ctx: CanvasRenderingContext2D, o: RoomObject, at: Date, blink: boolean) {
  const text = ledText(at);
  const on = "#ff4d3d";
  const off = "rgba(255,77,61,0.09)";
  const padX = 6;
  const padY = 7;
  const inner = o.w - padX * 2;
  // Six digits and two narrow colons, with a gap between each.
  const gap = inner * 0.025;
  const dw = (inner - gap * 7) / (6 + 0.8);
  const cw = dw * 0.4;
  const h = o.h - padY * 2;
  let x = o.x + padX;
  for (const ch of text) {
    if (ch === ":") {
      ctx.fillStyle = !blink || colonOn(at) ? on : off;
      const dot = Math.max(1.4, cw * 0.6);
      ctx.fillRect(x + (cw - dot) / 2, o.y + padY + h * 0.28, dot, dot);
      ctx.fillRect(x + (cw - dot) / 2, o.y + padY + h * 0.66, dot, dot);
      x += cw + gap;
    } else {
      digit(ctx, Number(ch), x, o.y + padY, dw, h, on, off);
      x += dw + gap;
    }
  }
  // A faint glow on the glass.
  ctx.fillStyle = "rgba(255,77,61,0.05)";
  ctx.fillRect(o.x + 3, o.y + 3, o.w - 6, o.h - 6);
}
