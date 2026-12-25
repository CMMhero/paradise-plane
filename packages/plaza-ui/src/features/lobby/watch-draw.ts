import { watchPosition, youtubeThumbnail, type RoomObject } from "@plaza/contracts";
import { drawingClean } from "./clean-draw";
import { canvasFont } from "./lobby-font";
import { drawIdleScreen } from "./screen-idle";
import { createPhotoCache, type PhotoCache } from "./photo-cache";
import { chance, playFrame, readPlay } from "./world-play";
import { watchOf } from "./watch-store";

/**
 * A TV in the room while something is on (watch together): the video's thumbnail from YouTube's
 * image host, and a strip with a play or pause mark, the title, the time and how many watch,
 * scrolling unless motion is reduced. Thumbnails are plain images: no `crossOrigin`, no pixels
 * read back (a picture or clip of the room is drawn without them, see clean-draw.ts). The sound and the video itself only ever play in the
 * Watch panel or mini player of someone who joined.
 */

let thumbs: PhotoCache | null = null;
function thumbnail(id: string): HTMLImageElement | null {
  try {
    thumbs ??= createPhotoCache({ max: 8 });
    return thumbs.get(youtubeThumbnail(id));
  } catch {
    return null;
  }
}

/** "1:05", "1:02:03". */
export function tvClock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}

/** The strip's words: "▶ Title · 1:05 · 2 watching". */
export function tvMarquee(
  state: { playing: boolean; current: { title: string | null } | null; watchers: readonly string[] },
  position: number,
): string {
  const title = state.current?.title ?? "YouTube";
  const mark = state.playing ? "▶" : "❚❚";
  return `${mark} ${title} · ${tvClock(position)} · ${state.watchers.length} watching`;
}

/** Draws the video layer on TV `o`. False when nothing is on (the caller draws the TV as usual). */
export function drawWatchTv(ctx: CanvasRenderingContext2D, o: RoomObject, now: number): boolean {
  const heard = watchOf(o.id);
  const current = heard?.state.current;
  if (!heard || !current) return false;
  const sx = o.x + 5;
  const sy = o.y + 5;
  const sw = o.w - 10;
  const sh = o.h - 10;
  ctx.save();
  ctx.beginPath();
  ctx.rect(sx, sy, sw, sh);
  ctx.clip();
  ctx.fillStyle = "#0e1014";
  ctx.fillRect(sx, sy, sw, sh);
  const image = drawingClean() ? null : thumbnail(current.id);
  if (image) {
    // Cover: crop the 16:9 thumbnail to the screen's shape.
    const scale = Math.max(sw / image.naturalWidth, sh / image.naturalHeight);
    const w = image.naturalWidth * scale;
    const h = image.naturalHeight * scale;
    try {
      ctx.drawImage(image, sx + (sw - w) / 2, sy + (sh - h) / 2, w, h);
    } catch {
      // A broken image: the dark screen stays.
    }
  }
  const strip = Math.max(7, sh * 0.24);
  ctx.fillStyle = "rgba(10,12,16,0.78)";
  ctx.fillRect(sx, sy + sh - strip, sw, strip);
  const frame = playFrame();
  const words = tvMarquee(heard.state, watchPosition(heard.state, now + heard.offset));
  ctx.font = canvasFont(frame?.font ?? "sans-serif", strip * 0.7, 700);
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#fff";
  const width = ctx.measureText(words).width;
  const still = frame?.reducedMotion || width <= sw - 4;
  const x = still ? sx + 2 : sx + sw - ((now / 30) % (width + sw));
  ctx.fillText(words, x, sy + sh - strip / 2);
  ctx.restore();
  // The power light, red while it plays for the room.
  ctx.fillStyle = heard.state.playing ? "#e5533d" : "#f2d06b";
  ctx.fillRect(o.x + o.w - 6, o.y + o.h - 4, 2, 2);
  return true;
}

/** The remote's pretend channels, each person's own (world-props.ts flips them). */
export const TV_CHANNELS = ["News", "Nature", "Test card", "Cooking", "Static"] as const;

const text = (ctx: CanvasRenderingContext2D, value: string, x: number, y: number, size: number, colour: string) => {
  ctx.font = canvasFont(playFrame()?.font ?? "sans-serif", size, 700);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = colour;
  ctx.fillText(value, x, y);
};

const idleGlass = { x: 0, y: 0, w: 0, h: 0 };

/**
 * A TV (`kind: "tv"`, watch together): the room's video when one is on (watch-draw.ts), else the
 * pretend channel this person picked with the remote (world-props.ts), else the bouncing mark.
 * Registered with the Watch panel in world-handlers-panels.ts.
 */
export function drawTv(ctx: CanvasRenderingContext2D, o: RoomObject, now: number): void {
  if (drawWatchTv(ctx, o, now)) return;
  const on = readPlay<boolean>("tvOn", false);
  const sx = o.x + 5;
  const sy = o.y + 5;
  const sw = o.w - 10;
  const sh = o.h - 10;
  if (!on) {
    // Nothing on: our mark bounces over the dark glass (screen-idle.ts).
    idleGlass.x = sx;
    idleGlass.y = sy;
    idleGlass.w = sw;
    idleGlass.h = sh;
    drawIdleScreen(ctx, idleGlass, now, playFrame()?.reducedMotion ?? false);
    return;
  }
  const t = playFrame()?.reducedMotion ? 0 : now;
  const channel = readPlay<number>("tvChannel", 0) % TV_CHANNELS.length;
  ctx.save();
  ctx.beginPath();
  ctx.rect(sx, sy, sw, sh);
  ctx.clip();
  switch (TV_CHANNELS[channel]) {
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
}
