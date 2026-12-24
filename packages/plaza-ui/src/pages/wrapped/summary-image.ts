import { medalSvg, PERSONAS, personaMark, type WrappedStats } from "@plaza/contracts";
import { PALETTES, topStats } from "./slides";

/*
 * The summary card as a 1080 x 1920 PNG (a phone story's size), drawn on a canvas in the browser.
 * No image library and no server: the same colours and figures as the outro slide.
 */

export const IMAGE_W = 1080;
export const IMAGE_H = 1920;

function fontFamily(): string {
  try {
    const family = getComputedStyle(document.body).fontFamily;
    if (family) return family;
  } catch {
    /* no DOM */
  }
  return "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";
}

/** Shrinks `text` until it fits `max` px wide at `size` down to `min`; returns the size used. */
function fit(
  ctx: CanvasRenderingContext2D,
  text: string,
  weight: number,
  size: number,
  min: number,
  max: number,
  family: string,
) {
  let s = size;
  for (; s > min; s -= 4) {
    ctx.font = `${weight} ${s}px ${family}`;
    if (ctx.measureText(text).width <= max) break;
  }
  ctx.font = `${weight} ${s}px ${family}`;
  return s;
}

function blob(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `${color}cc`);
  g.addColorStop(1, `${color}00`);
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Draws the card onto `canvas` (resized to 1080 x 1920). Returns false when there is no 2D context. */
/** The persona's medal as an image, or null when the browser will not make one (the pill then has words only). */
function personaMedal(stats: WrappedStats): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const image = new Image();
    image.addEventListener("load", () => resolve(image));
    image.addEventListener("error", () => resolve(null));
    const svg = medalSvg({ mark: personaMark(stats.persona), metal: "gold" }, ' width="256" height="256"');
    image.src = `data:image/svg+xml,${encodeURIComponent(svg)}`;
  });
}

export function drawSummary(
  canvas: HTMLCanvasElement,
  stats: WrappedStats,
  medal: CanvasImageSource | null = null,
): boolean {
  canvas.width = IMAGE_W;
  canvas.height = IMAGE_H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return false;
  const family = fontFamily();
  const p = PALETTES.outro;
  const persona = PERSONAS[stats.persona];

  ctx.fillStyle = p.bg;
  ctx.fillRect(0, 0, IMAGE_W, IMAGE_H);
  blob(ctx, 180, 320, 620, p.a);
  blob(ctx, 960, 900, 680, p.b);
  blob(ctx, 300, 1700, 640, p.c);

  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "rgba(255,255,255,0.78)";
  ctx.font = `700 40px ${family}`;
  ctx.letterSpacing = "8px";
  ctx.fillText("PLAZA WRAPPED", 96, 190);
  ctx.letterSpacing = "0px";
  ctx.fillStyle = "#ffffff";
  ctx.font = `900 220px ${family}`;
  ctx.fillText(String(stats.year), 84, 410);

  fit(ctx, stats.person.name, 800, 84, 44, IMAGE_W - 192, family);
  ctx.fillText(stats.person.name, 96, 560);

  // Persona pill.
  ctx.font = `800 58px ${family}`;
  const lead = medal ? 96 : 0;
  const pillW = Math.min(IMAGE_W - 192, ctx.measureText(persona.title).width + 96 + lead);
  roundRect(ctx, 96, 620, pillW, 110, 55);
  ctx.fillStyle = "rgba(255,255,255,0.16)";
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.fillText(persona.title, 144 + lead, 696);
  if (medal) ctx.drawImage(medal, 122, 625, 100, 100);

  // Level block.
  roundRect(ctx, 96, 790, IMAGE_W - 192, 250, 44);
  ctx.fillStyle = "rgba(0,0,0,0.28)";
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.7)";
  ctx.font = `700 40px ${family}`;
  ctx.fillText("LEVEL", 150, 880);
  ctx.fillStyle = "#ffffff";
  ctx.font = `900 150px ${family}`;
  ctx.fillText(String(stats.level.reached), 150, 1005);
  ctx.textAlign = "right";
  ctx.fillStyle = "rgba(255,255,255,0.7)";
  ctx.font = `700 40px ${family}`;
  ctx.fillText("LEVEL XP", IMAGE_W - 150, 880);
  ctx.fillStyle = "#ffffff";
  ctx.font = `900 96px ${family}`;
  ctx.fillText(stats.xp.total.toLocaleString("en-US"), IMAGE_W - 150, 990);
  ctx.textAlign = "left";

  // Stats grid, two columns.
  const rows = topStats(stats, 6).filter((row) => row.label !== "Level XP");
  const colW = (IMAGE_W - 192 - 40) / 2;
  rows.slice(0, 6).forEach((row, i) => {
    const x = 96 + (i % 2) * (colW + 40);
    const y = 1100 + Math.floor(i / 2) * 200;
    roundRect(ctx, x, y, colW, 170, 32);
    ctx.fillStyle = "rgba(255,255,255,0.1)";
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.7)";
    ctx.font = `700 34px ${family}`;
    ctx.fillText(row.label.toUpperCase(), x + 36, y + 62);
    ctx.fillStyle = "#ffffff";
    fit(ctx, row.value, 850, 64, 34, colW - 72, family);
    ctx.fillText(row.value, x + 36, y + 136);
  });

  ctx.fillStyle = "rgba(255,255,255,0.6)";
  ctx.font = `600 36px ${family}`;
  ctx.fillText("Paradise Plaza", 96, 1840);
  return true;
}

export async function summaryPng(stats: WrappedStats): Promise<Blob | null> {
  const canvas = document.createElement("canvas");
  if (!drawSummary(canvas, stats, await personaMedal(stats))) return null;
  return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), "image/png"));
}

export const imageName = (stats: WrappedStats) => `plaza-wrapped-${stats.year}.png`;

export async function downloadSummary(stats: WrappedStats): Promise<boolean> {
  const blob = await summaryPng(stats);
  if (!blob) return false;
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = imageName(stats);
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return true;
}

export const shareText = (stats: WrappedStats) => {
  const persona = PERSONAS[stats.persona];
  return `My ${stats.year} at Paradise: level ${stats.level.reached}, ${stats.xp.total.toLocaleString("en-US")} XP, ${persona.title}.`;
};

/**
 * Shares the image with the Web Share API when the browser can share files, else shares the text,
 * else copies the text. Returns what happened, for the toast.
 */
export async function shareSummary(stats: WrappedStats): Promise<"shared" | "copied" | "failed"> {
  const text = shareText(stats);
  try {
    const blob = await summaryPng(stats);
    const file = blob ? new File([blob], imageName(stats), { type: "image/png" }) : null;
    if (file && navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title: `Plaza Wrapped ${stats.year}`, text });
      return "shared";
    }
    if (typeof navigator.share === "function") {
      await navigator.share({ title: `Plaza Wrapped ${stats.year}`, text });
      return "shared";
    }
  } catch (error) {
    // The person closed the share sheet: nothing to report.
    if (error instanceof DOMException && error.name === "AbortError") return "shared";
  }
  try {
    await navigator.clipboard.writeText(text);
    return "copied";
  } catch {
    return "failed";
  }
}
