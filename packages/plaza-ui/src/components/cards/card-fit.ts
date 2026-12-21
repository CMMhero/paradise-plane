import type { CSSProperties } from "react";
import type { CardDef, Finish } from "./card-model";

/*
 * Deterministic text fit for the card face. No canvas and no DOM: widths come from per-glyph advance tables, so the
 * same card gives the same answer in a test, on the server and in every browser, and the layout can reserve exactly
 * the room the text needs.
 *
 * All sizes are `cqw` (1/100 of the card's width). The card is a container, so one fit scales to a thumbnail, a pack
 * reveal, the inspector, the Wrapped slide and the lobby popover alike.
 *
 * The rule (docs/cards.md, "Text fit"):
 *   1. Start at the design size (tier 0). Text wraps, it does not run past the edge.
 *   2. If a text needs more lines than its cap, or the text block is taller than its budget, drop to the next tier
 *      (every text shrinks together, never below `MIN_SIZE`).
 *   3. Only when the smallest tier still does not fit, clamp with an ellipsis. The card then carries the full text
 *      in `title` attributes and the inspector prints it below the card.
 */

export type FaceLayout = "frame" | "full";

/** Special Edition is the full-art layout; every other finish keeps the paper frame. */
export const layoutOf = (finish: Finish | undefined): FaceLayout => (finish === "special" ? "full" : "frame");

// Advance widths in 1/1000 em, printable ASCII 32..126. Condensed is Barlow Condensed 800 read from the shipped TTF.
// Sans is Inter Regular, estimated per glyph and padded by `SANS_SAFETY` (the fallback stack can be a little wider).
const COND_W = [
  200, 289, 385, 626, 454, 761, 624, 188, 343, 343, 362, 437, 223, 337, 235, 444, 456, 294, 451, 446, 508, 450, 451,
  422, 446, 446, 298, 246, 437, 437, 437, 462, 760, 508, 477, 470, 480, 441, 427, 473, 483, 235, 462, 505, 437, 558,
  522, 479, 474, 467, 481, 454, 485, 480, 506, 707, 490, 492, 419, 360, 444, 360, 432, 437, 234, 457, 453, 445, 453,
  446, 305, 451, 455, 223, 223, 465, 219, 685, 455, 452, 456, 456, 336, 426, 299, 455, 456, 635, 462, 442, 377, 370,
  201, 370, 500,
];
const SANS_W = [
  280, 290, 420, 650, 640, 880, 730, 220, 350, 350, 480, 600, 250, 390, 270, 400, 620, 620, 620, 620, 620, 620, 620,
  620, 620, 620, 260, 260, 600, 600, 600, 560, 1000, 700, 660, 730, 750, 600, 580, 760, 760, 280, 540, 670, 560, 880,
  760, 790, 630, 790, 660, 620, 620, 740, 680, 1000, 660, 650, 630, 340, 400, 340, 550, 500, 350, 580, 640, 580, 650,
  600, 370, 650, 620, 270, 270, 570, 270, 930, 620, 620, 640, 640, 400, 540, 380, 620, 540, 800, 540, 540, 540, 380,
  270, 380, 600,
];
const SANS_SAFETY = 1.05;
const COND_SAFETY = 1.02;
const OTHER: Record<string, [number, number]> = {
  "°": [359, 450],
  "·": [235, 300],
  "’": [211, 260],
  "×": [409, 600],
  é: [446, 600],
  "–": [383, 600],
  "…": [739, 1000],
};

export type Face = "cond" | "sans";

function advance(face: Face, ch: string): number {
  const code = ch.charCodeAt(0);
  if (code >= 32 && code <= 126) return (face === "cond" ? COND_W : SANS_W)[code - 32]!;
  const other = OTHER[ch];
  if (other) return other[face === "cond" ? 0 : 1];
  return face === "cond" ? 480 : 600;
}

/** Width of one line of text in cqw. `tracking` is letter-spacing in em, `bold` widens the sans face a little. */
export function textWidth(text: string, face: Face, size: number, tracking = 0, bold = false): number {
  let sum = 0;
  for (const ch of text) sum += advance(face, ch) / 1000 + tracking;
  return sum * size * (face === "cond" ? COND_SAFETY : SANS_SAFETY) * (bold ? 1.03 : 1);
}

/** Greedy word wrap, the way the browser breaks a paragraph: how many lines `text` takes in `width` cqw. */
export function wrapLines(text: string, face: Face, size: number, width: number, tracking = 0, bold = false): number {
  const space = textWidth(" ", face, size, tracking, bold);
  let lines = 1;
  let used = 0;
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const w = textWidth(word, face, size, tracking, bold);
    if (w > width) {
      // An unbreakable word longer than the line splits across lines (overflow-wrap: anywhere).
      const rows = Math.ceil(w / width);
      lines += used > 0 ? rows : rows - 1;
      used = w - (rows - 1) * width;
      continue;
    }
    if (used === 0) used = w;
    else if (used + space + w <= width) used += space + w;
    else {
      lines += 1;
      used = w;
    }
  }
  return lines;
}

// Geometry of the card face (cqw). Width 100, height 88/63 x 100. Front padding 3.4, frame padding 2.6 / 3 / 2.2.
export const FACE = {
  contentW: 87.2,
  contentH: 128.08,
  artH: 61.41,
  gap: 1.6,
  headMin: 7.6,
  footH: 4.7,
  typePad: 2.4,
  panelPad: 5.6,
  /** Room reserved for the text panel of the full-art layout, content only. */
  panelBudget: 60,
} as const;

export const MIN_SIZE = 2.3;
const TIERS = [1, 0.94, 0.88, 0.82, 0.76] as const;
const BASE = { type: 3.5, move: 3.1, flavor: 3.05 } as const;
const CAP = { type: 2, move: 2, flavor: 3 } as const;
const NAME_SIZES = [7.6, 6.8, 6.1, 5.5, 5.0, 4.5] as const;
const NAME_TWO_LINE = [6.2, 5.6, 5.0] as const;

export type TextFit = { size: number; lines: number; clamped: boolean };
export type NameFit = TextFit & { stat: number };
export type CardFit = {
  layout: FaceLayout;
  tier: number;
  name: NameFit;
  type: TextFit;
  /** The two move descriptions. */
  moves: readonly [TextFit, TextFit];
  flavor: TextFit;
  /** Height of the header row and of the type + moves + flavor + footer block, in cqw. */
  headH: number;
  bodyH: number;
  /** Height the body may take: the rest of the card (frame layout) or `FACE.panelBudget` (full art). */
  budget: number;
  /** Full-art layout only: the text panel's height, so the picture stops above it. */
  panelH: number;
  /** True when something had to be cut with an ellipsis. */
  clamped: boolean;
};

function fitName(card: CardDef): NameFit {
  const name = card.name.toUpperCase();
  const stat =
    textWidth(String(card.stat.value), "cond", 7.6) + textWidth(card.stat.label, "sans", 3.4, 0.04, true) + 0.8;
  const avail = FACE.contentW - stat - 2;
  for (const size of NAME_SIZES) {
    if (textWidth(name, "cond", size, 0.01) <= avail) return { size, lines: 1, clamped: false, stat };
  }
  for (const size of NAME_TWO_LINE) {
    if (wrapLines(name, "cond", size, avail, 0.01) <= 2) return { size, lines: 2, clamped: false, stat };
  }
  return { size: NAME_TWO_LINE.at(-1)!, lines: 2, clamped: true, stat };
}

type Caps = { type: number; move: number; flavor: number };

function measure(card: CardDef, tier: number, caps: Caps) {
  const k = TIERS[tier]!;
  const sz = { type: BASE.type * k, move: BASE.move * k, flavor: BASE.flavor * k };
  const typeLines = wrapLines(card.typeLine, "sans", sz.type, FACE.contentW - 4, 0.01, true);
  const moveLines = card.moves.map((m) => {
    const valueW = textWidth(String(m.value), "cond", 6.4);
    return wrapLines(m.text, "sans", sz.move, FACE.contentW - 7 - 4 - valueW - 0.5);
  });
  const flavorLines = wrapLines(card.flavor, "sans", sz.flavor, FACE.contentW);
  const need = { type: typeLines, moves: moveLines, flavor: flavorLines };
  const used = {
    type: Math.min(typeLines, caps.type),
    moves: moveLines.map((l) => Math.min(l, caps.move)),
    flavor: Math.min(flavorLines, caps.flavor),
  };
  const typeH = used.type * sz.type * 1.2 + FACE.typePad;
  const moveRows = used.moves.map((l) => Math.max(7, 4.3 * 1.1 + l * sz.move * 1.25));
  const movesH = moveRows[0]! + moveRows[1]! + 1.4 + 0.4;
  const flavorH = used.flavor * sz.flavor * 1.35 + 1.7;
  const height = typeH + movesH + flavorH + FACE.footH + 3 * FACE.gap;
  const ok = need.type <= caps.type && need.moves.every((l) => l <= caps.move) && need.flavor <= caps.flavor;
  return { sz, need, used, height, ok };
}

const cache = new WeakMap<CardDef, Partial<Record<FaceLayout, CardFit>>>();

/** The fit for one card in one layout. Pure and cached per card object. */
export function fitCard(card: CardDef, layout: FaceLayout = "frame"): CardFit {
  const hit = cache.get(card)?.[layout];
  if (hit) return hit;
  const fit = computeFit(card, layout);
  const entry = cache.get(card) ?? {};
  entry[layout] = fit;
  cache.set(card, entry);
  return fit;
}

function computeFit(card: CardDef, layout: FaceLayout): CardFit {
  const name = fitName(card);
  // The name sits on the stat's baseline (see `.tcg-c-name` padding), so a smaller name is nudged down a little.
  const headH = Math.max(
    FACE.headMin,
    name.lines === 1 ? 0 : 0.8 * (FACE.headMin - name.size) + name.lines * name.size * 1.02,
  );
  const budget = layout === "full" ? FACE.panelBudget : FACE.contentH - headH - FACE.artH - 2 * FACE.gap;

  let caps: Caps = { ...CAP };
  let tier = 0;
  let m = measure(card, 0, caps);
  while ((!m.ok || m.height > budget) && tier < TIERS.length - 1) {
    tier += 1;
    m = measure(card, tier, caps);
  }
  // The smallest tier still does not fit: last resort, fewer lines with an ellipsis (flavor first, moves last).
  if (!m.ok || m.height > budget) {
    const order: (keyof Caps)[] = ["flavor", "type", "move"];
    for (let guard = 0; guard < 12 && m.height > budget; guard += 1) {
      const key = order.find((k) => caps[k] > 1);
      if (!key) break;
      caps = { ...caps, [key]: caps[key] - 1 };
      m = measure(card, tier, caps);
    }
  }
  const clampedType = m.need.type > m.used.type;
  const clampedMoves = m.need.moves.map((l, i) => l > m.used.moves[i]!);
  const clampedFlavor = m.need.flavor > m.used.flavor;
  const clamped = clampedType || clampedMoves.some(Boolean) || clampedFlavor || name.clamped;
  return {
    layout,
    tier,
    name,
    type: { size: m.sz.type, lines: m.used.type, clamped: clampedType },
    moves: [
      { size: m.sz.move, lines: m.used.moves[0]!, clamped: clampedMoves[0]! },
      { size: m.sz.move, lines: m.used.moves[1]!, clamped: clampedMoves[1]! },
    ],
    flavor: { size: m.sz.flavor, lines: m.used.flavor, clamped: clampedFlavor },
    headH,
    bodyH: m.height,
    budget,
    panelH: m.height + FACE.panelPad,
    clamped,
  };
}

/** `--*` custom properties the card face reads (all cqw / line counts); see tcg-card.css. */
export function fitStyle(fit: CardFit): CSSProperties {
  // One line of slack when nothing is cut, so a font that runs a little wide wraps instead of showing an ellipsis.
  const cap = (t: TextFit) => (t.clamped ? t.lines : t.lines + 1);
  return {
    "--f-name": `${fit.name.size.toFixed(2)}cqw`,
    "--l-name": fit.name.clamped ? fit.name.lines : fit.name.lines + 1,
    "--f-type": `${fit.type.size.toFixed(2)}cqw`,
    "--l-type": cap(fit.type),
    "--f-mv": `${fit.moves[0].size.toFixed(2)}cqw`,
    "--l-mv": Math.max(cap(fit.moves[0]), cap(fit.moves[1])),
    "--f-flv": `${fit.flavor.size.toFixed(2)}cqw`,
    "--l-flv": cap(fit.flavor),
    "--fit-panel": `${fit.panelH.toFixed(2)}cqw`,
  } as CSSProperties;
}

/** Back-compat helper: the header name size in cqw. */
export function nameSize(name: string, statLabel: string, statValue: string | number): number {
  return fitName({ name, stat: { label: statLabel, value: String(statValue) } } as CardDef).size;
}
