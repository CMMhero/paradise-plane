import { AVATAR_RADIUS, isAway, SHOWCASE_MAX, type ShowcaseItem } from "@plaza/contracts";
import { canvasFont } from "./lobby-font";
import type { DrawPerson, Scene } from "./lobby-draw";
import { chipPicture } from "./showcase-marks";
import { seatPose } from "./world-draw";

/**
 * The player showcase beside the figure: up to `SHOWCASE_MAX` (six) small chips (a medal, a
 * gadget on a tinted disc, or a tiny card back for a card) hovering at the figure's right, three to a row. They drift round a small ellipse while
 * the person stands still, and rest in a neat row while they walk or sit (and always when motion is
 * reduced). They sit at body height, well under the name tag, which is drawn later on top anyway.
 * No allocation per chip except the ease record kept once per person.
 */

const R = AVATAR_RADIUS;
const ORBIT_MS = 5_200;
const EASE_MS = 420;

/** Chip tints by tone: card rarities and the tier words. */
const TONES: Record<string, string> = {
  common: "#aab2bd",
  uncommon: "#4fae7a",
  rare: "#4b8fe0",
  epic: "#a46be8",
  legendary: "#f0b94a",
  mythic: "#ff9ad5",
  exotic: "#2fd6c3",
  class2500: "#ff5a36",
  bronze: "#c98a55",
  silver: "#b9c2cf",
  gold: "#f2c14e",
};
export const toneColour = (tone: string): string => TONES[tone] ?? "#8f98a6";

/** How far each chip has settled into its orbit (0 resting in the row, 1 orbiting), per person. */
const settled = new Map<string, number>();

/** Chip radius in room units: a little larger when the camera is zoomed out so it stays readable. */
export const chipRadius = (cameraScale: number): number => 8 / Math.min(1.4, Math.max(0.78, cameraScale));

/** Chips per row: past three the rest stack in a second row under the first, so six stay compact. */
export const CHIPS_PER_ROW = 3;

/**
 * Where chip `index` of `count` is centred: its spot in the rows at the figure's right (three to a
 * row, the rows centred on body height), plus the orbit offset (an ellipse, spread evenly round it)
 * scaled by `orbit`, 0 to 1.
 */
export function chipSpot(
  pos: { x: number; y: number },
  index: number,
  count: number,
  radius: number,
  now: number,
  orbit: number,
): { x: number; y: number } {
  const gap = radius * 2.3;
  const rows = Math.ceil(Math.max(1, count) / CHIPS_PER_ROW);
  const line = Math.floor(index / CHIPS_PER_ROW);
  const rowX = pos.x + R * 1.5 + radius + (index % CHIPS_PER_ROW) * gap;
  const rowY = pos.y - R * 0.35 + (line - (rows - 1) / 2) * gap;
  if (orbit <= 0) return { x: rowX, y: rowY };
  const angle = (now / ORBIT_MS) * Math.PI * 2 + (index / Math.max(1, count)) * Math.PI * 2;
  return {
    x: rowX + Math.cos(angle) * radius * 0.9 * orbit,
    y: rowY + Math.sin(angle) * radius * 0.55 * orbit - Math.sin(angle * 0.5) * radius * 0.2 * orbit,
  };
}

function drawChip(ctx: CanvasRenderingContext2D, item: ShowcaseItem, x: number, y: number, r: number, font: string) {
  const tint = toneColour(item.tone);
  if (item.kind === "card") {
    // A tiny card back: tinted frame, dark body, a spark in the middle.
    const w = r * 1.5;
    const h = r * 2;
    ctx.fillStyle = tint;
    ctx.beginPath();
    ctx.roundRect(x - w / 2, y - h / 2, w, h, r * 0.3);
    ctx.fill();
    ctx.fillStyle = "rgba(24,26,34,0.9)";
    ctx.beginPath();
    ctx.roundRect(x - w / 2 + r * 0.17, y - h / 2 + r * 0.17, w - r * 0.34, h - r * 0.34, r * 0.2);
    ctx.fill();
    ctx.fillStyle = tint;
    ctx.font = canvasFont(font, r * 0.9, 700);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("✦", x, y + r * 0.05);
    return;
  }
  const picture = chipPicture(item);
  // A medal is a disc of its own; everything else sits on one.
  if (item.kind === "badge" || item.kind === "achievement" || item.kind === "trophy") {
    if (picture) ctx.drawImage(picture, x - r * 1.12, y - r * 1.12, r * 2.24, r * 2.24);
    return;
  }
  ctx.fillStyle = "rgba(24,26,34,0.82)";
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = tint;
  ctx.lineWidth = Math.max(1, r * 0.2);
  ctx.beginPath();
  ctx.arc(x, y, r - ctx.lineWidth / 2, 0, Math.PI * 2);
  ctx.stroke();
  const half = item.kind === "item" ? r * 0.72 : r * 0.56;
  if (picture) ctx.drawImage(picture, x - half, y - half, half * 2, half * 2);
}

/** Draws one person's showcase chips. Cheap and a no-op for anyone with none. */
export function drawShowcase(ctx: CanvasRenderingContext2D, scene: Scene, drawn: DrawPerson): void {
  const person = drawn.entry.person;
  const items = person.showcase;
  if (!items || items.length === 0) return;
  const { pos } = drawn;
  const pose = seatPose(scene.room.seats.find((seat) => seat.id === person.seat));
  // Lying in a bed: the figure is drawn flat, nothing hovers.
  if (person.seat !== null && pose === "lie") return;
  const seated = person.seat !== null && pose !== "stand";
  const still = !drawn.walking && !seated && !scene.reducedMotion;
  const before = settled.get(person.sub) ?? 0;
  const step = (scene.dtMs ?? 16) / EASE_MS;
  const orbit = scene.reducedMotion ? 0 : still ? Math.min(1, before + step) : Math.max(0, before - step * 2);
  if (orbit !== before) {
    if (settled.size > 300 && !settled.has(person.sub)) settled.clear();
    settled.set(person.sub, orbit);
  }
  const shown = items.length > SHOWCASE_MAX ? items.slice(0, SHOWCASE_MAX) : items;
  const r = chipRadius(scene.camera.scale);
  ctx.globalAlpha = isAway(person) ? 0.55 : 1;
  for (let i = 0; i < shown.length; i++) {
    const spot = chipSpot(pos, i, shown.length, r, scene.now, orbit);
    drawChip(ctx, shown[i]!, spot.x, spot.y, r, scene.font);
  }
  ctx.globalAlpha = 1;
}

/** For tests. */
export const resetShowcaseDraw = () => settled.clear();
