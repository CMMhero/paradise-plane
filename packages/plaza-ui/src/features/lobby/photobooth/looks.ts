import type { PhotoBackdrop, PhotoFilter, PhotoFrame } from "@plaza/contracts";
import type { Rect } from "./layout";

type Ctx = CanvasRenderingContext2D;

/** A small seeded generator, so confetti, stars and grain are the same in the preview and the saved file. */
export function rng(seed: number): () => number {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type SeasonPalette = { name: string; a: string; b: string; accent: string; flake: boolean };

/** The studio's seasonal colours by calendar month (Jakarta time is close enough for a backdrop). */
export function seasonPalette(date: Date): SeasonPalette {
  const month = date.getMonth();
  if (month === 11 || month === 0)
    return { name: "Holidays", a: "#12324a", b: "#2b6a8f", accent: "#e63946", flake: true };
  if (month === 7) return { name: "Merdeka", a: "#c1121f", b: "#ffe5e5", accent: "#ffffff", flake: false };
  if (month >= 2 && month <= 4) return { name: "Spring", a: "#ffd1e3", b: "#d7f5dd", accent: "#ff7aa8", flake: false };
  if (month >= 5 && month <= 7) return { name: "Summer", a: "#9be7ff", b: "#fff3a8", accent: "#ff9f1c", flake: false };
  return { name: "Autumn", a: "#f4a259", b: "#8c4a2f", accent: "#ffe8c2", flake: false };
}

export const BACKDROP_NAMES: Record<PhotoBackdrop, string> = {
  butter: "Butter",
  mint: "Mint",
  blush: "Blush",
  ocean: "Ocean",
  grape: "Grape",
  peach: "Peach",
  office: "Plaza office",
  sunset: "Sunset",
  confetti: "Confetti",
  starfield: "Starfield",
  retro: "Retro wall",
  season: "Season",
  "night-city": "Night city",
};

const SOLID: Partial<Record<PhotoBackdrop, string>> = { butter: "#fff0b3", mint: "#c9f2dc", blush: "#ffd6df" };
const GRADIENT: Partial<Record<PhotoBackdrop, [string, string]>> = {
  ocean: ["#5ec8ff", "#1b5fd1"],
  grape: ["#c79bff", "#5b2aa8"],
  peach: ["#ffd9b0", "#ff8f8f"],
};

const vertical = (ctx: Ctx, r: Rect, from: string, to: string) => {
  const g = ctx.createLinearGradient(0, r.y, 0, r.y + r.h);
  g.addColorStop(0, from);
  g.addColorStop(1, to);
  ctx.fillStyle = g;
  ctx.fillRect(r.x, r.y, r.w, r.h);
};

/** Paints backdrop `id` into `r`. `seed` varies confetti and stars per shot; `date` picks the season's colours. */
export function drawBackdrop(ctx: Ctx, r: Rect, id: PhotoBackdrop, seed: number, date: Date): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(r.x, r.y, r.w, r.h);
  ctx.clip();
  const solid = SOLID[id];
  const grad = GRADIENT[id];
  const rand = rng(seed * 31 + id.length);
  if (solid) {
    ctx.fillStyle = solid;
    ctx.fillRect(r.x, r.y, r.w, r.h);
  } else if (grad) vertical(ctx, r, grad[0], grad[1]);
  else if (id === "sunset") {
    vertical(ctx, r, "#2b1055", "#ff7e5f");
    const g = ctx.createLinearGradient(0, r.y + r.h * 0.45, 0, r.y + r.h * 0.8);
    g.addColorStop(0, "rgba(255,200,87,0)");
    g.addColorStop(1, "rgba(255,200,87,0.9)");
    ctx.fillStyle = g;
    ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.fillStyle = "#ffe29a";
    ctx.beginPath();
    ctx.arc(r.x + r.w * 0.5, r.y + r.h * 0.62, r.h * 0.17, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#3a1d4f";
    ctx.fillRect(r.x, r.y + r.h * 0.74, r.w, r.h * 0.26);
  } else if (id === "office") {
    // The Plaza office: a pale wall, a window with the sky, a wooden floor and a plant.
    vertical(ctx, r, "#eef1f6", "#dfe5ee");
    ctx.fillStyle = "#9ed4ff";
    ctx.fillRect(r.x + r.w * 0.1, r.y + r.h * 0.12, r.w * 0.34, r.h * 0.38);
    ctx.fillStyle = "rgba(255,255,255,0.8)";
    ctx.fillRect(r.x + r.w * 0.1 + r.w * 0.17 - 3, r.y + r.h * 0.12, 6, r.h * 0.38);
    ctx.fillStyle = "#d9b98c";
    ctx.fillRect(r.x, r.y + r.h * 0.72, r.w, r.h * 0.28);
    ctx.fillStyle = "#c19a68";
    for (let i = 0; i < 6; i++) ctx.fillRect(r.x, r.y + r.h * (0.72 + i * 0.05), r.w, 2);
    ctx.fillStyle = "#e0463c";
    ctx.fillRect(r.x + r.w * 0.58, r.y + r.h * 0.22, r.w * 0.3, r.h * 0.2);
    ctx.fillStyle = "#fff";
    ctx.font = `700 ${Math.round(r.h * 0.07)}px ui-sans-serif, system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.fillText("PARADISE", r.x + r.w * 0.73, r.y + r.h * 0.34);
    ctx.fillStyle = "#2f9e6e";
    ctx.beginPath();
    ctx.ellipse(r.x + r.w * 0.93, r.y + r.h * 0.66, r.w * 0.04, r.h * 0.1, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === "confetti") {
    vertical(ctx, r, "#fff7e6", "#ffe0f0");
    const colours = ["#ff5d8f", "#ffc300", "#38b6ff", "#7ae582", "#b388ff"];
    for (let i = 0; i < 90; i++) {
      ctx.save();
      ctx.translate(r.x + rand() * r.w, r.y + rand() * r.h);
      ctx.rotate(rand() * Math.PI);
      ctx.fillStyle = colours[i % colours.length]!;
      ctx.fillRect(-r.w * 0.012, -r.w * 0.006, r.w * 0.024, r.w * 0.012);
      ctx.restore();
    }
  } else if (id === "starfield") {
    vertical(ctx, r, "#050a24", "#1b1b4d");
    for (let i = 0; i < 140; i++) {
      ctx.fillStyle = `rgba(255,255,255,${0.35 + rand() * 0.65})`;
      const s = 1 + rand() * (r.w / 400);
      ctx.fillRect(r.x + rand() * r.w, r.y + rand() * r.h, s, s);
    }
    ctx.fillStyle = "rgba(180,140,255,0.25)";
    ctx.beginPath();
    ctx.ellipse(r.x + r.w * 0.7, r.y + r.h * 0.3, r.w * 0.28, r.h * 0.12, -0.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === "retro") {
    // Orange and brown wallpaper stripes with a row of circles, the way an old booth looks.
    ctx.fillStyle = "#e8a33d";
    ctx.fillRect(r.x, r.y, r.w, r.h);
    const stripe = r.w / 12;
    for (let i = 0; i < 12; i += 2) {
      ctx.fillStyle = "#c4661f";
      ctx.fillRect(r.x + i * stripe, r.y, stripe, r.h);
    }
    ctx.fillStyle = "#fff1cf";
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.arc(r.x + stripe * (1 + i * 2), r.y + r.h * 0.2, stripe * 0.45, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = "#5b3a1e";
    ctx.fillRect(r.x, r.y + r.h * 0.8, r.w, r.h * 0.2);
  } else if (id === "season") {
    const p = seasonPalette(date);
    vertical(ctx, r, p.a, p.b);
    ctx.fillStyle = p.accent;
    for (let i = 0; i < 40; i++) {
      const x = r.x + rand() * r.w;
      const y = r.y + rand() * r.h;
      const s = (p.flake ? 2 : 4) + rand() * (r.w / 120);
      ctx.beginPath();
      ctx.arc(x, y, s, 0, Math.PI * 2);
      ctx.globalAlpha = 0.45 + rand() * 0.45;
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  } else if (id === "night-city") {
    vertical(ctx, r, "#0b132b", "#3a506b");
    for (let i = 0; i < 14; i++) {
      const w = r.w / 14;
      const h = r.h * (0.25 + rand() * 0.4);
      ctx.fillStyle = "#1c2541";
      ctx.fillRect(r.x + i * w, r.y + r.h - h, w - 2, h);
      ctx.fillStyle = "#ffd166";
      for (let k = 0; k < 6; k++)
        if (rand() > 0.5)
          ctx.fillRect(
            r.x + i * w + 4 + (k % 2) * (w * 0.4),
            r.y + r.h - h + 8 + Math.floor(k / 2) * (h / 4),
            w * 0.18,
            h * 0.07,
          );
    }
  }
  // A soft floor so people do not float, on every backdrop.
  const floor = ctx.createLinearGradient(0, r.y + r.h * 0.8, 0, r.y + r.h);
  floor.addColorStop(0, "rgba(0,0,0,0)");
  floor.addColorStop(1, "rgba(0,0,0,0.14)");
  ctx.fillStyle = floor;
  ctx.fillRect(r.x, r.y + r.h * 0.8, r.w, r.h * 0.2);
  ctx.restore();
}

export const FRAME_NAMES: Record<PhotoFrame, string> = {
  none: "None",
  classic: "Classic",
  polaroid: "Polaroid",
  film: "Film strip",
  neon: "Neon",
  gold: "Gold",
  pixel: "Pixel",
  comic: "Comic dots",
  season: "Season",
};

/** Paints frame `frame` over the whole `w` x `h` sheet, outside `inner` (the pictures' bounding box). Under the caption text. */
export function drawFrame(ctx: Ctx, w: number, h: number, frame: PhotoFrame, date: Date): void {
  if (frame === "none") return;
  ctx.save();
  const hole = (x: number, y: number, a: number, b: number) => ctx.fillRect(x, y, a, b);
  const ring = (colour: string, line: number, inset: number) => {
    ctx.strokeStyle = colour;
    ctx.lineWidth = line;
    ctx.strokeRect(inset, inset, w - 2 * inset, h - 2 * inset);
  };
  const solid = (colour: string) => {
    ctx.fillStyle = colour;
    ctx.fillRect(0, 0, w, h);
  };
  // Each frame paints the whole sheet first, then the pictures are drawn into their cells over it.
  switch (frame) {
    case "classic":
      solid("#fbfaf6");
      ring("#d9d4c7", 2, 14);
      break;
    case "polaroid":
      solid("#f7f3ea");
      break;
    case "film": {
      solid("#15151a");
      ctx.fillStyle = "#f1efe6";
      for (let y = 22; y < h - 30; y += 56) {
        ctx.beginPath();
        ctx.roundRect(24, y, 30, 36, 6);
        ctx.roundRect(w - 54, y, 30, 36, 6);
        ctx.fill();
      }
      break;
    }
    case "neon": {
      solid("#0d0221");
      ctx.shadowColor = "#ff2bd6";
      ctx.shadowBlur = 24;
      ring("#ff7bf0", 8, 20);
      ctx.shadowColor = "#00e5ff";
      ring("#7df3ff", 4, 32);
      break;
    }
    case "gold": {
      const g = ctx.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, "#f6d365");
      g.addColorStop(0.5, "#b8860b");
      g.addColorStop(1, "#ffe9a3");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      ring("#6b4e06", 4, 10);
      ring("#fff3c4", 3, 40);
      break;
    }
    case "pixel": {
      solid("#2b2d42");
      const s = 20;
      ctx.fillStyle = "#ef476f";
      for (let x = 0; x < w; x += s * 2) {
        hole(x, 0, s, s);
        hole(x + s, h - s, s, s);
      }
      ctx.fillStyle = "#06d6a0";
      for (let y = s; y < h; y += s * 2) {
        hole(0, y, s, s);
        hole(w - s, y - s, s, s);
      }
      break;
    }
    case "comic": {
      solid("#ffd23f");
      ctx.fillStyle = "#ee4266";
      for (let y = 10; y < h; y += 24)
        for (let x = (y / 24) % 2 === 0 ? 10 : 22; x < w; x += 24) {
          ctx.beginPath();
          ctx.arc(x, y, 5, 0, Math.PI * 2);
          ctx.fill();
        }
      break;
    }
    case "season": {
      const p = seasonPalette(date);
      solid(p.a);
      ring(p.accent, 6, 14);
      ctx.fillStyle = p.accent;
      for (let x = 20; x < w; x += 48) {
        ctx.beginPath();
        ctx.arc(x, 20, 6, 0, Math.PI * 2);
        ctx.arc(x, h - 20, 6, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
  }
  ctx.restore();
}

/** A thin keyline round a cell so photos read against the frame. */
export function drawCellEdge(ctx: Ctx, r: Rect, frame: PhotoFrame): void {
  if (frame === "none") return;
  ctx.save();
  ctx.strokeStyle = frame === "neon" || frame === "film" ? "rgba(255,255,255,0.55)" : "rgba(0,0,0,0.25)";
  ctx.lineWidth = 3;
  ctx.strokeRect(r.x - 1.5, r.y - 1.5, r.w + 3, r.h + 3);
  ctx.restore();
}

/** Colour of the caption text that reads on `frame`. */
export const captionColour = (frame: PhotoFrame): string =>
  frame === "neon" || frame === "film" || frame === "pixel" ? "#f4f1ea" : frame === "season" ? "#ffffff" : "#3b3226";

// ---------------------------------------------------------------------------------------------
// Filters: plain pixel maths, so the preview, the saved file and Safari (no `ctx.filter`) agree
// ---------------------------------------------------------------------------------------------

const clamp = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : v);

/** One colour through `filter` (grain and vignette are positional and live in `applyFilter`). */
export function filterColour(filter: PhotoFilter, r: number, g: number, b: number): [number, number, number] {
  const luma = 0.299 * r + 0.587 * g + 0.114 * b;
  switch (filter) {
    case "none":
      return [r, g, b];
    case "sepia":
      return [
        clamp(0.393 * r + 0.769 * g + 0.189 * b),
        clamp(0.349 * r + 0.686 * g + 0.168 * b),
        clamp(0.272 * r + 0.534 * g + 0.131 * b),
      ];
    case "mono": {
      const v = clamp((luma - 128) * 1.12 + 128);
      return [v, v, v];
    }
    case "cool":
      return [clamp(r * 0.9), clamp(g * 0.99 + 2), clamp(b * 1.12 + 6)];
    case "warm":
      return [clamp(r * 1.08 + 6), clamp(g * 1.02), clamp(b * 0.88)];
    case "vivid": {
      const sat = 1.38;
      const mix = (c: number) => clamp((luma + (c - luma) * sat - 128) * 1.07 + 128);
      return [mix(r), mix(g), mix(b)];
    }
    case "vintage": {
      const [sr, sg, sb] = filterColour("sepia", r, g, b);
      // Half sepia, faded blacks.
      return [clamp(((r + sr) / 2) * 0.9 + 22), clamp(((g + sg) / 2) * 0.9 + 18), clamp(((b + sb) / 2) * 0.88 + 14)];
    }
  }
}

/** Filters RGBA pixels in place. Vintage adds a vignette and film grain (seeded, so it repeats). */
export function applyFilter(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  filter: PhotoFilter,
  seed = 1,
): void {
  if (filter === "none") return;
  const rand = filter === "vintage" ? rng(seed) : null;
  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    let [r, g, b] = filterColour(filter, data[i]!, data[i + 1]!, data[i + 2]!);
    if (rand) {
      const x = (p % width) / width - 0.5;
      const y = Math.floor(p / width) / height - 0.5;
      const dark = 1 - Math.min(0.42, (x * x + y * y) * 0.95);
      const grain = (rand() - 0.5) * 26;
      r = clamp(r * dark + grain);
      g = clamp(g * dark + grain);
      b = clamp(b * dark + grain);
    }
    data[i] = r;
    data[i + 1] = g;
    data[i + 2] = b;
  }
}

/** Filters a rectangle of the canvas in place. */
export function filterRect(ctx: Ctx, r: Rect, filter: PhotoFilter, seed: number): void {
  if (filter === "none") return;
  const image = ctx.getImageData(r.x, r.y, r.w, r.h);
  applyFilter(image.data, r.w, r.h, filter, seed);
  ctx.putImageData(image, r.x, r.y);
}
