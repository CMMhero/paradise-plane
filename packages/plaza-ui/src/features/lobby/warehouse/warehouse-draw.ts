import {
  categoryOfBind,
  RACK_CATEGORIES,
  WAREHOUSE_CATEGORY_INFO,
  type RoomObject,
  type WarehouseSummary,
} from "@plaza/contracts";
import { FALLBACK_FONT } from "../lobby-font";
import { crateCount, inStockShare, shortQty, tallyOf, tickerText } from "./warehouse-model";

/**
 * The warehouse's live canvas widgets, drawn over the still room art every frame (room units):
 * the stock board on the top wall (a bar per rack and a ticker) and crates on each rack's top
 * deck that follow how much of that rack is in stock. Cheap: a few rectangles and two lines of text.
 */

const font = (px: number, weight = 700) => `${weight} ${px}px ${FALLBACK_FONT}`;

/** The stock board: dark glass over the board art, six bars (in stock vs out), totals and a ticker. */
export function drawStockBoard(
  ctx: CanvasRenderingContext2D,
  object: RoomObject,
  now: number,
  summary: WarehouseSummary | null,
  still: boolean,
) {
  const x = object.x + 4;
  const y = object.y + 4;
  const w = object.w - 8;
  const h = object.h - 8;
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.fillStyle = "#12161d";
  ctx.fillRect(x, y, w, h);
  ctx.textBaseline = "middle";

  ctx.font = font(7);
  ctx.textAlign = "left";
  ctx.fillStyle = "#7ee0ff";
  ctx.fillText("STOCK", x + 4, y + 6);
  if (!summary) {
    ctx.textAlign = "center";
    ctx.fillStyle = "#9aa3ad";
    ctx.fillText("Loading…", x + w / 2, y + h / 2);
    return;
  }
  ctx.textAlign = "right";
  ctx.fillStyle = summary.demo ? "#ffb347" : "#3fb68b";
  ctx.fillText(
    summary.demo ? "DEMO" : `${shortQty(summary.total.in_stock)}/${shortQty(summary.total.lines)} IN STOCK`,
    x + w - 4,
    y + 6,
  );

  // A column per rack: its height is the rack's lines against the busiest; green part in stock, red part out.
  const top = y + 12;
  const bottom = y + h - 12;
  const cols = RACK_CATEGORIES.length;
  const gap = 4;
  const colW = (w - 8 - gap * (cols - 1)) / cols;
  const max = Math.max(1, ...RACK_CATEGORIES.map((category) => tallyOf(summary, category).lines));
  RACK_CATEGORIES.forEach((category, i) => {
    const tally = tallyOf(summary, category);
    const cx = x + 4 + i * (colW + gap);
    const full = (bottom - top - 7) * (tally.lines / max);
    const inStock = full * inStockShare(tally);
    ctx.fillStyle = "#232a34";
    ctx.fillRect(cx, top, colW, bottom - top - 7);
    ctx.fillStyle = "#e5533d";
    ctx.fillRect(cx, bottom - 7 - full, colW, full - inStock);
    ctx.fillStyle = WAREHOUSE_CATEGORY_INFO[category].color;
    ctx.fillRect(cx, bottom - 7 - inStock, colW, inStock);
    ctx.font = font(5);
    ctx.textAlign = "center";
    ctx.fillStyle = "#c9d1d9";
    ctx.fillText(WAREHOUSE_CATEGORY_INFO[category].label.slice(0, 4).toUpperCase(), cx + colW / 2, bottom - 3);
  });

  // The ticker along the bottom.
  ctx.fillStyle = "#0b0e13";
  ctx.fillRect(x, y + h - 9, w, 9);
  ctx.font = font(6, 600);
  ctx.textAlign = "left";
  ctx.fillStyle = "#ffd166";
  const text = `${tickerText(summary)}   ·   `;
  const tw = ctx.measureText(text).width;
  const offset = still || tw <= 0 ? 0 : (now / 40) % tw;
  for (let tx = x + 2 - offset; tx < x + w; tx += tw) ctx.fillText(text, tx, y + h - 4.5);
}

const CRATE = { w: 16, h: 8, gap: 6 };

/**
 * Crates on a rack's top deck, more as more of its lines are in stock, and a light on its label
 * plate: green, amber when a quarter or more of its lines are low or out, red when nothing is in stock.
 */
export function drawRackStock(ctx: CanvasRenderingContext2D, object: RoomObject, summary: WarehouseSummary | null) {
  const category = categoryOfBind(object.bind);
  if (!category || !summary) return;
  const tally = tallyOf(summary, category);
  const count = crateCount(tally);
  const { x, y, w, h } = object;
  for (let i = 0; i < count; i++) {
    // Three at the left end of the deck, then three at the right end.
    const step = CRATE.w + CRATE.gap;
    const cx = i < 3 ? x + 14 + i * step : x + w - 14 - (6 - i) * step + CRATE.gap;
    ctx.fillStyle = "#a8743f";
    ctx.fillRect(cx, y - CRATE.h + 3, CRATE.w, CRATE.h);
    ctx.fillStyle = "#c99559";
    ctx.fillRect(cx + 1, y - CRATE.h + 4, CRATE.w - 2, 2);
    ctx.fillStyle = "#6e4a26";
    ctx.fillRect(cx + CRATE.w / 2 - 1, y - CRATE.h + 3, 2, CRATE.h);
  }
  if (tally.lines === 0) return;
  const short = (tally.low + tally.out) / tally.lines;
  ctx.fillStyle = tally.in_stock === 0 ? "#e5533d" : short >= 0.25 ? "#f0a35e" : "#3fb68b";
  ctx.beginPath();
  ctx.arc(x + w / 2 + 28, y + h - 9, 3, 0, Math.PI * 2);
  ctx.fill();
  if (tally.in_stock === 0) {
    // Nothing free: the shelves look bare.
    ctx.fillStyle = "rgba(20,24,32,0.45)";
    ctx.fillRect(x + 6, y + 14, w - 12, h - 30);
  }
}
