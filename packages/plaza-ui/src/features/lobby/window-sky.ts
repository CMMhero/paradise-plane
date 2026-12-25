import type { LobbyRoomDef } from "@plaza/contracts";
import { drawPlaneInGlass } from "./plane-draw";
import { hash, rgba } from "./room-art-kit";
import { celShade } from "./cel";
import { SUNRISE, type Sky } from "./sky";

/**
 * What the windows show, drawn live every frame because the clouds drift (world-fx.ts
 * `drawSunlight` calls in here). The
 * still frames and sills are baked in the room layer (room-art.ts). A few gradients and a dozen
 * small shapes per window: well under a millisecond for a whole room.
 */

type Win = { x: number; y: number; w: number; h: number; open?: boolean };
type Ctx = CanvasRenderingContext2D;

/** The glass inside a window's frame, as both the baked frame and the blinds' frame draw it. */
export const glassOf = (win: Win): Win => (win.open ? win : { x: win.x + 4, y: win.y + 4, w: win.w - 8, h: win.h - 8 });

/** Where the sun (or the moon) stands in the sky over the room, in room x and 0 (horizon) to 1 (zenith). */
export function bodyAt(room: LobbyRoomDef, sky: Sky): { x: number; up: number; moon: boolean } {
  if (sky.sunAngle > -0.05)
    return { x: room.size.width * (0.05 + 0.9 * sky.dayT), up: Math.max(0, sky.sunAngle / 1.35), moon: false };
  // The moon crosses the night the same way, from evening to before dawn.
  const t = (((sky.hour - 18.3 + 24) % 24) / (24 - 18.3 + SUNRISE)) % 1;
  return { x: room.size.width * (0.05 + 0.9 * t), up: Math.sin(Math.PI * t) * 0.8, moon: true };
}

/** The sky in one window: gradient, a skyline, stars and street lights at night, the sun or moon, clouds. */
export function drawWindowSky(ctx: Ctx, room: LobbyRoomDef, win: Win, sky: Sky, now: number, still: boolean) {
  const g = glassOf(win);
  ctx.save();
  ctx.beginPath();
  ctx.rect(g.x, g.y, g.w, g.h);
  ctx.clip();
  // The sky in two hard bands (the cel look has no blends): the top colour, the horizon colour.
  ctx.fillStyle = sky.skyTop;
  ctx.fillRect(g.x, g.y, g.w, g.h);
  ctx.fillStyle = sky.skyBottom;
  ctx.fillRect(g.x, g.y + g.h * 0.55, g.w, g.h * 0.45);

  const seed = win.x;
  if (sky.night > 0.05) {
    for (let i = 0; i < 6; i++) {
      const twinkle = still ? 1 : 0.6 + 0.4 * Math.sin(now / 700 + i * 2.1 + seed);
      ctx.fillStyle = `rgba(255,255,240,${sky.night * 0.8 * twinkle})`;
      ctx.fillRect(g.x + hash(i, seed) * g.w, g.y + hash(seed, i) * g.h * 0.6, 1.1, 1.1);
    }
  }

  // The sun or moon, when it stands near this window.
  const body = bodyAt(room, sky);
  const near = 1 - Math.min(1, Math.abs(body.x - (win.x + win.w / 2)) / 320);
  if (near > 0 && (body.moon ? sky.night > 0.2 : sky.sunAngle > -0.05)) {
    const bx = g.x + g.w / 2 + (body.x - (win.x + win.w / 2)) * 0.12;
    const by = g.y + g.h * (1.05 - body.up * 1.1);
    // A flat halo ring round the disc, hard-edged.
    const colour = body.moon ? "#e8eeff" : sky.sunColor;
    const strength = body.moon ? sky.night * 0.5 : 0.35 + sky.sunStrength * 0.55;
    ctx.fillStyle = rgba(colour, strength * near * 0.35);
    ctx.beginPath();
    ctx.arc(bx, by, body.moon ? 6 : 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = rgba(body.moon ? "#f4f1e0" : "#fffbe8", Math.min(1, near * 1.4) * (body.moon ? sky.night : 1));
    ctx.beginPath();
    ctx.arc(bx, by, body.moon ? 3 : 3.6, 0, Math.PI * 2);
    ctx.fill();
  }

  // Clouds drift across, more and greyer under cloud cover.
  const clouds = 2 + Math.round(sky.cloud * 3);
  const white = sky.night > 0.5 ? "#6a7393" : sky.cloud > 0.6 ? "#c9ced6" : "#ffffff";
  for (let i = 0; i < clouds; i++) {
    const speed = 1.5 + hash(i, seed + 3) * 2;
    const span = g.w + 40;
    const drift = still ? hash(i, seed) * span : (now / 1000) * speed + hash(i, seed) * span;
    const cx = g.x - 20 + (((drift % span) + span) % span);
    const cy = g.y + 4 + hash(seed, i + 7) * g.h * 0.45;
    // A chunky cloud: its shade underside, then the lit puffs pulled up off it.
    const a = 0.6 + sky.cloud * 0.35;
    ctx.fillStyle = rgba(celShade(white), a);
    ctx.beginPath();
    ctx.ellipse(cx + 1, cy + 0.8, 8.5, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = rgba(white, a);
    ctx.beginPath();
    ctx.ellipse(cx, cy, 8, 2.8, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 5, cy - 2, 5, 3, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // The plane that passes now and then (plane-draw.ts): nothing unless a flight is on.
  drawPlaneInGlass(ctx, g, sky, now, still);

  // A skyline across the bottom: blue-grey by day, dark with lit windows and street lights at night.
  const skyline = sky.night > 0.5 ? "#141a33" : "#7d8aa3";
  ctx.fillStyle = rgba(skyline, 0.75);
  for (let bx = g.x, i = 0; bx < g.x + g.w; i++) {
    const bw = 6 + hash(i, seed + 11) * 8;
    const bh = 4 + hash(seed + 11, i) * 9;
    ctx.fillRect(bx, g.y + g.h - bh, bw - 1, bh);
    bx += bw;
  }
  if (sky.night > 0.2) {
    for (let i = 0; i < 7; i++) {
      ctx.fillStyle = `rgba(255,214,130,${sky.night * 0.85})`;
      ctx.fillRect(g.x + hash(i, seed + 5) * g.w, g.y + g.h - 2 - hash(seed + 5, i) * 8, 1, 1);
    }
    ctx.fillStyle = `rgba(255,190,110,${sky.night * 0.35})`;
    ctx.fillRect(g.x, g.y + g.h - 1.5, g.w, 1.5);
  }
  ctx.restore();

  if (win.open) return;
  // The mullion and a reflection on the glass.
  ctx.fillStyle = "rgba(60,50,70,0.85)";
  ctx.fillRect(win.x + win.w / 2 - 2, g.y, 4, g.h);
  ctx.fillStyle = "rgba(255,255,255,0.12)";
  ctx.beginPath();
  ctx.moveTo(g.x + g.w * 0.1, g.y);
  ctx.lineTo(g.x + g.w * 0.32, g.y);
  ctx.lineTo(g.x + g.w * 0.14, g.y + g.h);
  ctx.lineTo(g.x, g.y + g.h);
  ctx.lineTo(g.x, g.y + g.h * 0.5);
  ctx.closePath();
  ctx.fill();
}
