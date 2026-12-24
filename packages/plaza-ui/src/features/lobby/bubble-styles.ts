import { type LobbyChatBubble } from "@plaza/contracts";
import { BUBBLE_PALETTE, tintOf } from "../../components/cosmetics/bubble-palette";
import { canvasFont } from "./lobby-font";
import { hash1, lerp, noise1 } from "./procedural";

/**
 * The chat bubble over a head and the "..." one while typing, in the style its owner picked
 * (`LobbyAvatar.chat_bubble`). `classic` is the plain white one everybody starts with.
 *
 * Everything is in `s`, the text size in room units, so a bubble keeps its size on screen at any zoom.
 * A style is its room round the text, its ink, the colours the ink can end up on (`paper`, whose
 * contrast is tested) and a painter for the body and tail. Motion comes from the clock only.
 */

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

/** The bubble being painted. One shared object, filled per bubble: painters must not keep it. */
type Box = {
  left: number;
  top: number;
  w: number;
  h: number;
  /** The text size. */
  s: number;
  /** Where the tail points: over the head. */
  x: number;
  /** The tail's root on the bottom edge, kept off the corners. */
  root: number;
  /** Milliseconds, 0 with reduced motion. */
  t: number;
  still: boolean;
  /** The owner's body colour. */
  colour: string;
  lines: readonly string[];
  /** Width of the last line, for the terminal's cursor. */
  last: number;
  typing: boolean;
  textLeft: number;
  textTop: number;
};

type Style = {
  ink: string;
  /** Every colour text can sit on. */
  paper: readonly string[];
  /** Room round the text, in `s`. */
  padX?: number;
  padY?: number;
  /** Extra room above the text (a title bar). */
  head?: number;
  /** How far the drawing reaches out of its box: kept inside the room, and off the name tag. */
  out?: number;
  /** Line height, where the frame needs more than `LINE`. */
  lead?: number;
  weight?: number;
  mono?: boolean;
  /** Has motion of its own beyond the typing dots. */
  live?: boolean;
  paint: (ctx: Ctx, b: Box) => void;
};

const MONO = `ui-monospace, "Cascadia Mono", Menlo, Consolas, "DejaVu Sans Mono", monospace`;
const LINE = 1.25;

// ---------------------------------------------------------------------------------------------
// Shapes

/** A box with round corners and its tail in one outline, so a border runs round both. */
function balloon(ctx: Ctx, b: Box, radius: number, tail = 0.45, drop = 0.55) {
  const { left, top, w, h, s, root } = b;
  const r = Math.min(radius * s, h / 2, w / 2);
  const right = left + w;
  const bottom = top + h;
  ctx.beginPath();
  ctx.moveTo(left + r, top);
  ctx.arcTo(right, top, right, bottom, r);
  ctx.arcTo(right, bottom, left, bottom, r);
  ctx.lineTo(root + tail * s, bottom);
  ctx.lineTo(b.x, bottom + drop * s);
  ctx.lineTo(root - tail * s, bottom);
  ctx.arcTo(left, bottom, left, top, r);
  ctx.arcTo(left, top, right, top, r);
  ctx.closePath();
}

function dot(ctx: Ctx, x: number, y: number, r: number) {
  ctx.moveTo(x + r, y);
  ctx.arc(x, y, r, 0, TAU);
}

/** Hard bands of tone on metal. The gradients live in a 1 by 1 square and are stretched over the bubble by the transform, so each is made once. */
const gradients = new Map<string, CanvasGradient>();
function unitGradient(ctx: Ctx, key: string, stops: readonly (readonly [number, string])[], x1: number, y1: number) {
  let g = gradients.get(key);
  if (!g) {
    g = ctx.createLinearGradient(0, 0, x1, y1);
    for (const [at, colour] of stops) g.addColorStop(at, colour);
    gradients.set(key, g);
  }
  return g;
}
/** Fills the current path with a unit gradient laid over the box. */
function fillUnit(ctx: Ctx, b: Box, gradient: CanvasGradient) {
  ctx.save();
  ctx.translate(b.left, b.top);
  ctx.scale(b.w, b.h);
  ctx.fillStyle = gradient;
  ctx.fill();
  ctx.restore();
}

/** A slanted band of light that crosses the bubble once per `period`. The path must be clipped to already. */
function sheen(ctx: Ctx, b: Box, period: number, alpha: number) {
  if (b.still) return;
  const p = (b.t % period) / 1100;
  if (p >= 1) return;
  const wide = b.s * 1.6;
  const x = b.left - wide * 2 + (b.w + wide * 4) * (p * p * (3 - 2 * p));
  ctx.fillStyle = `rgba(255,255,255,${alpha})`;
  ctx.beginPath();
  ctx.moveTo(x, b.top + b.h * 1.4);
  ctx.lineTo(x + wide, b.top + b.h * 1.4);
  ctx.lineTo(x + wide + b.h * 0.6, b.top);
  ctx.lineTo(x + b.h * 0.6, b.top);
  ctx.fill();
}

function petal(ctx: Ctx, x: number, y: number, r: number, turn: number) {
  ctx.moveTo(x + Math.cos(turn) * r, y + Math.sin(turn) * r);
  ctx.ellipse(x, y, r, r * 0.55, turn, 0, TAU);
}

function blossom(ctx: Ctx, x: number, y: number, r: number, turn: number) {
  ctx.fillStyle = "#f59ab8";
  ctx.beginPath();
  for (let i = 0; i < 5; i++) {
    const a = turn + (i / 5) * TAU;
    petal(ctx, x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62, r * 0.55, a);
  }
  ctx.fill();
  ctx.fillStyle = "#ffe08a";
  ctx.beginPath();
  dot(ctx, x, y, r * 0.26);
  ctx.fill();
}

/** A four-pointed twinkle. */
function twinkle(ctx: Ctx, x: number, y: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.quadraticCurveTo(x, y, x, y + r);
  ctx.quadraticCurveTo(x, y, x - r, y);
  ctx.quadraticCurveTo(x, y, x, y - r);
  ctx.fill();
}

/** The two lumpy passes of a cloud: every lump `grow` wider for the outline underneath. */
function cloudPath(ctx: Ctx, b: Box, grow: number) {
  const { left, top, w, h, s } = b;
  const r = s * 0.62;
  ctx.beginPath();
  ctx.rect(left, top, w, h);
  const across = Math.max(2, Math.round((w - r) / (s * 1.05)));
  for (let i = 0; i <= across; i++) {
    const x = left + r * 0.35 + ((w - r * 0.7) * i) / across;
    dot(ctx, x, top + s * 0.18, r * (0.92 + 0.3 * hash1(i, 3)) + grow);
    dot(ctx, x, top + h - s * 0.18, r * (0.86 + 0.24 * hash1(i, 9)) + grow);
  }
  const down = Math.max(1, Math.round(h / (s * 1.1)));
  for (let i = 0; i <= down; i++) {
    const y = top + s * 0.18 + ((h - s * 0.36) * i) / down;
    dot(ctx, left + s * 0.14, y, r * (0.9 + 0.25 * hash1(i, 5)) + grow);
    dot(ctx, left + w - s * 0.14, y, r * (0.9 + 0.25 * hash1(i, 7)) + grow);
  }
  const sway = b.still ? 0 : Math.sin(b.t / 700) * s * 0.07;
  dot(ctx, b.root + (b.x - b.root) * 0.4 + sway, top + h + s * 0.72, s * 0.26 + grow);
  dot(ctx, b.x - sway, top + h + s * 1.12, s * 0.15 + grow);
}

/** A comic burst: teeth in and out all the way round the box, and one long one at the speaker. */
function burstPath(ctx: Ctx, b: Box) {
  const { left, top, w, h, s } = b;
  const step = s * 0.95;
  const across = Math.max(3, Math.round(w / step));
  const down = Math.max(2, Math.round(h / step));
  const reach = (i: number, seed: number) => s * (0.42 + 0.34 * hash1(i, seed));
  const tail = Math.min(across - 1, Math.max(0, Math.floor(((b.root - left) / w) * across)));
  ctx.beginPath();
  ctx.moveTo(left, top);
  for (let i = 0; i < across; i++) {
    ctx.lineTo(left + (w * (i + 0.5)) / across, top - reach(i, 1));
    ctx.lineTo(left + (w * (i + 1)) / across, top);
  }
  for (let i = 0; i < down; i++) {
    ctx.lineTo(left + w + reach(i, 2), top + (h * (i + 0.5)) / down);
    ctx.lineTo(left + w, top + (h * (i + 1)) / down);
  }
  for (let i = across - 1; i >= 0; i--) {
    if (i === tail) ctx.lineTo(b.x, top + h + s * 1.15);
    else ctx.lineTo(left + (w * (i + 0.5)) / across, top + h + reach(i, 3) * 0.8);
    ctx.lineTo(left + (w * i) / across, top + h);
  }
  for (let i = down - 1; i >= 0; i--) {
    ctx.lineTo(left - reach(i, 4), top + (h * (i + 0.5)) / down);
    ctx.lineTo(left, top + (h * i) / down);
  }
  ctx.closePath();
}

/** Square-stepped corners and tail on a grid of `p`, `grow` wider all round. */
function pixelPath(ctx: Ctx, b: Box, p: number, grow: number) {
  const { left, top, w, h, root } = b;
  ctx.beginPath();
  ctx.rect(left - grow, top + p * 2 - grow, w + grow * 2, h - p * 4 + grow * 2);
  ctx.rect(left + p - grow, top + p - grow, w - p * 2 + grow * 2, h - p * 2 + grow * 2);
  ctx.rect(left + p * 2 - grow, top - grow, w - p * 4 + grow * 2, h + grow * 2);
  const bottom = top + h;
  ctx.rect(root - p * 1.5 - grow, bottom - p, p * 3 + grow * 2, p * 2 + grow);
  ctx.rect(root - p * 0.5 - grow, bottom, p + grow * 2, p * 2 + grow);
}

/** Lines of water from `y`, `amp` high: the top edge of the sea in the wave bubble. */
function swell(ctx: Ctx, b: Box, y: number, amp: number, phase: number) {
  const steps = Math.max(8, Math.round(b.w / (b.s * 0.7)));
  ctx.beginPath();
  for (let i = 0; i <= steps; i++) {
    const x = b.left + (b.w * i) / steps;
    const at = y + Math.sin((x - b.left) / (b.s * 1.15) + phase) * amp;
    if (i === 0) ctx.moveTo(x, at);
    else ctx.lineTo(x, at);
  }
}
function closeBelow(ctx: Ctx, b: Box) {
  ctx.lineTo(b.left + b.w, b.top + b.h * 2);
  ctx.lineTo(b.left, b.top + b.h * 2);
  ctx.closePath();
}

/** One curtain of northern light: a band that hangs and sways across the bubble. */
function curtain(ctx: Ctx, b: Box, y: number, tall: number, phase: number, colour: string) {
  const steps = 14;
  ctx.fillStyle = colour;
  ctx.beginPath();
  for (let i = 0; i <= steps; i++) {
    const k = i / steps;
    const at = y + (Math.sin(k * 5 + phase) + 0.5 * Math.sin(k * 11 - phase * 1.4)) * b.h * 0.1;
    if (i === 0) ctx.moveTo(b.left, at);
    else ctx.lineTo(b.left + b.w * k, at);
  }
  for (let i = steps; i >= 0; i--) {
    const k = i / steps;
    const at = y + tall * (0.75 + 0.35 * Math.sin(k * 7 + phase * 0.8));
    ctx.lineTo(b.left + b.w * k, at + Math.sin(k * 5 + phase) * b.h * 0.1);
  }
  ctx.fill();
}

// ---------------------------------------------------------------------------------------------
// The styles

export const BUBBLE_STYLES: Record<LobbyChatBubble, Style> = {
  classic: {
    ...BUBBLE_PALETTE.classic,
    paint(ctx, { left, top, w, h, s, x, typing }) {
      ctx.fillStyle = "#fff";
      ctx.strokeStyle = "rgba(0,0,0,0.25)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(left, top, w, h, typing ? h / 2 : s * 0.8);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x - s * 0.4, top + h - 0.5);
      ctx.lineTo(x, top + h + s * 0.5);
      ctx.lineTo(x + s * 0.4, top + h - 0.5);
      ctx.closePath();
      ctx.fill();
    },
  },

  dark: {
    ...BUBBLE_PALETTE.dark,
    paint(ctx, b) {
      balloon(ctx, b, 0.8);
      ctx.fillStyle = BUBBLE_PALETTE.dark.paper[0]!;
      ctx.fill();
      ctx.strokeStyle = BUBBLE_PALETTE.dark.edge;
      ctx.lineWidth = b.s * 0.09;
      ctx.stroke();
    },
  },

  tint: {
    ...BUBBLE_PALETTE.tint,
    paint(ctx, b) {
      const { paper, edge } = tintOf(b.colour);
      balloon(ctx, b, 0.95);
      ctx.fillStyle = paper;
      ctx.fill();
      ctx.strokeStyle = edge;
      ctx.lineWidth = b.s * 0.14;
      ctx.stroke();
    },
  },

  sticky: {
    ...BUBBLE_PALETTE.sticky,
    padY: 0.65,
    head: 0.15,
    out: 0.3,
    paint(ctx, b) {
      const { left, top, w, h, s, root, x } = b;
      const fold = s * 0.75;
      const note = (dx: number, dy: number) => {
        ctx.beginPath();
        ctx.moveTo(left + dx, top + dy);
        ctx.lineTo(left + w + dx, top + dy);
        ctx.lineTo(left + w + dx, top + h - fold + dy);
        ctx.lineTo(left + w - fold + dx, top + h + dy);
        ctx.lineTo(root + s * 0.4 + dx, top + h + dy);
        ctx.lineTo(x + dx, top + h + s * 0.55 + dy);
        ctx.lineTo(root - s * 0.4 + dx, top + h + dy);
        ctx.lineTo(left + dx, top + h + dy);
        ctx.closePath();
      };
      note(s * 0.12, s * 0.14);
      ctx.fillStyle = "rgba(44,30,82,0.22)";
      ctx.fill();
      note(0, 0);
      ctx.fillStyle = BUBBLE_PALETTE.sticky.paper[0]!;
      ctx.fill();
      // The glued strip along the top is a touch darker, the corner turns up.
      ctx.fillStyle = BUBBLE_PALETTE.sticky.trim[0]!;
      ctx.fillRect(left, top, w, s * 0.34);
      ctx.beginPath();
      ctx.moveTo(left + w, top + h - fold);
      ctx.lineTo(left + w - fold, top + h - fold * 0.92);
      ctx.lineTo(left + w - fold, top + h);
      ctx.fillStyle = BUBBLE_PALETTE.sticky.edge;
      ctx.fill();
      // A push pin.
      const px = left + w / 2;
      ctx.fillStyle = "rgba(44,30,82,0.25)";
      ctx.beginPath();
      dot(ctx, px + s * 0.1, top + s * 0.2, s * 0.27);
      ctx.fill();
      ctx.fillStyle = BUBBLE_PALETTE.sticky.trim[1]!;
      ctx.beginPath();
      dot(ctx, px, top + s * 0.04, s * 0.29);
      ctx.fill();
      ctx.fillStyle = BUBBLE_PALETTE.sticky.trim[2]!;
      ctx.beginPath();
      dot(ctx, px - s * 0.08, top - s * 0.05, s * 0.1);
      ctx.fill();
    },
  },

  wood: {
    ...BUBBLE_PALETTE.wood,
    padX: 1.05,
    padY: 0.4,
    lead: 1.5,
    out: 0.15,
    paint(ctx, b) {
      const { left, top, w, h, s, root, x } = b;
      // The post it is nailed to: a stake down to the speaker.
      ctx.beginPath();
      ctx.moveTo(root - s * 0.32, top + h - s * 0.1);
      ctx.lineTo(root + s * 0.32, top + h - s * 0.1);
      ctx.lineTo(root + (x - root) * 0.5 + s * 0.3, top + h + s * 0.25);
      ctx.lineTo(x, top + h + s * 0.6);
      ctx.lineTo(root + (x - root) * 0.5 - s * 0.3, top + h + s * 0.25);
      ctx.closePath();
      ctx.fillStyle = BUBBLE_PALETTE.wood.trim[0]!;
      ctx.strokeStyle = BUBBLE_PALETTE.wood.edge;
      ctx.lineWidth = s * 0.12;
      ctx.fill();
      ctx.stroke();
      // One board per line of text, ends a little uneven.
      const boards = Math.max(1, b.lines.length);
      const seam = (i: number) => (i <= 0 ? top : i >= boards ? top + h : b.textTop + (i * 1.5 - 0.22) * s);
      for (let i = 0; i < boards; i++) {
        const inset = s * 0.16 * hash1(i, 21);
        ctx.beginPath();
        ctx.roundRect(left + inset, seam(i), w - inset - s * 0.16 * hash1(i, 22), seam(i + 1) - seam(i), s * 0.14);
        ctx.fillStyle = i % 2 === 0 ? BUBBLE_PALETTE.wood.paper[0]! : BUBBLE_PALETTE.wood.paper[1]!;
        ctx.fill();
        ctx.stroke();
      }
      // Grain: long lazy lines, thin enough to read over.
      ctx.strokeStyle = BUBBLE_PALETTE.wood.paper[2]!;
      ctx.lineWidth = s * 0.06;
      ctx.beginPath();
      for (let i = 0; i < boards; i++) {
        const y = lerp(seam(i), seam(i + 1), 0.2);
        const under = lerp(seam(i), seam(i + 1), 0.84);
        ctx.moveTo(left + s * 0.9, y);
        ctx.quadraticCurveTo(left + w * 0.5, y + s * 0.18 * (hash1(i, 6) - 0.5), left + w - s * 0.9, y);
        ctx.moveTo(left + s * 1.3, under);
        ctx.quadraticCurveTo(left + w * 0.6, under + s * 0.1, left + w - s * 0.7, under - s * 0.03);
      }
      ctx.stroke();
      ctx.fillStyle = BUBBLE_PALETTE.wood.trim[1]!;
      ctx.beginPath();
      for (let i = 0; i < boards; i++) {
        const y = (seam(i) + seam(i + 1)) / 2;
        dot(ctx, left + s * 0.5, y, s * 0.13);
        dot(ctx, left + w - s * 0.5, y, s * 0.13);
      }
      ctx.fill();
    },
  },

  cloud: {
    ...BUBBLE_PALETTE.cloud,
    padX: 0.55,
    padY: 0.4,
    out: 0.75,
    live: true,
    paint(ctx, b) {
      cloudPath(ctx, b, b.s * 0.12);
      ctx.fillStyle = BUBBLE_PALETTE.cloud.edge;
      ctx.fill();
      cloudPath(ctx, b, 0);
      ctx.fillStyle = "#fff";
      ctx.fill();
    },
  },

  comic: {
    ...BUBBLE_PALETTE.comic,
    padX: 0.6,
    padY: 0.5,
    out: 0.8,
    weight: 700,
    paint(ctx, b) {
      const { left, top, w, h, s } = b;
      ctx.save();
      ctx.lineJoin = "miter";
      ctx.translate(s * 0.2, s * 0.2);
      burstPath(ctx, b);
      ctx.fillStyle = BUBBLE_PALETTE.comic.trim[0]!;
      ctx.fill();
      ctx.translate(-s * 0.2, -s * 0.2);
      burstPath(ctx, b);
      ctx.fillStyle = "#fff";
      ctx.fill();
      ctx.strokeStyle = BUBBLE_PALETTE.comic.edge;
      ctx.lineWidth = s * 0.2;
      ctx.stroke();
      ctx.restore();
      // Print dots in the far corner, smaller toward the words.
      ctx.fillStyle = BUBBLE_PALETTE.comic.paper[1]!;
      ctx.beginPath();
      const step = s * 0.42;
      for (let i = 0; i < 6; i++)
        for (let j = 0; j < 3; j++) {
          const r = s * 0.17 * (1 - (i + j * 1.4) / 8);
          const x = left + w - i * step;
          const y = top + h - j * step - s * 0.05;
          if (r > 0 && x > left && y > top) dot(ctx, x, y, r);
        }
      ctx.fill();
    },
  },

  blueprint: {
    ...BUBBLE_PALETTE.blueprint,
    padX: 0.95,
    padY: 0.75,
    paint(ctx, b) {
      const { left, top, w, h, s } = b;
      balloon(ctx, b, 0.12);
      ctx.fillStyle = BUBBLE_PALETTE.blueprint.paper[0]!;
      ctx.fill();
      ctx.lineWidth = s * 0.05;
      ctx.strokeStyle = BUBBLE_PALETTE.blueprint.paper[1]!;
      const grid = s * 0.75;
      ctx.beginPath();
      for (let x = left + grid; x < left + w; x += grid) {
        ctx.moveTo(x, top);
        ctx.lineTo(x, top + h);
      }
      for (let y = top + grid; y < top + h; y += grid) {
        ctx.moveTo(left, y);
        ctx.lineTo(left + w, y);
      }
      ctx.stroke();
      balloon(ctx, b, 0.12);
      ctx.strokeStyle = BUBBLE_PALETTE.blueprint.edge;
      ctx.lineWidth = s * 0.1;
      ctx.stroke();
      // The drawing's inner frame, crossing at the corners like a drafter's lines.
      const d = s * 0.32;
      const over = s * 0.16;
      ctx.strokeStyle = BUBBLE_PALETTE.blueprint.trim[0]!;
      ctx.lineWidth = s * 0.06;
      ctx.beginPath();
      ctx.moveTo(left + d - over, top + d);
      ctx.lineTo(left + w - d + over, top + d);
      ctx.moveTo(left + d - over, top + h - d);
      ctx.lineTo(left + w - d + over, top + h - d);
      ctx.moveTo(left + d, top + d - over);
      ctx.lineTo(left + d, top + h - d + over);
      ctx.moveTo(left + w - d, top + d - over);
      ctx.lineTo(left + w - d, top + h - d + over);
      ctx.stroke();
    },
  },

  pixel: {
    ...BUBBLE_PALETTE.pixel,
    padX: 0.85,
    padY: 0.65,
    out: 0.25,
    mono: true,
    weight: 600,
    paint(ctx, b) {
      const p = b.s * 0.24;
      pixelPath(ctx, b, p, p);
      ctx.fillStyle = BUBBLE_PALETTE.pixel.edge;
      ctx.fill();
      pixelPath(ctx, b, p, 0);
      ctx.fillStyle = "#fff";
      ctx.fill();
      // The shaded inner edge of an old game's text box.
      ctx.fillStyle = BUBBLE_PALETTE.pixel.trim[0]!;
      ctx.beginPath();
      ctx.rect(b.left + p * 2, b.top + b.h - p, b.w - p * 4, p);
      ctx.rect(b.left + b.w - p, b.top + p * 2, p, b.h - p * 4);
      ctx.rect(b.left + b.w - p * 2, b.top + b.h - p * 2, p, p);
      ctx.fill();
    },
  },

  terminal: {
    ...BUBBLE_PALETTE.terminal,
    padX: 0.75,
    padY: 0.5,
    head: 0.95,
    mono: true,
    live: true,
    paint(ctx, b) {
      const { left, top, w, s } = b;
      balloon(ctx, b, 0.35);
      ctx.fillStyle = BUBBLE_PALETTE.terminal.paper[0]!;
      ctx.fill();
      ctx.beginPath();
      ctx.roundRect(left, top, w, s * 0.95, [s * 0.35, s * 0.35, 0, 0]);
      ctx.fillStyle = BUBBLE_PALETTE.terminal.trim[0]!;
      ctx.fill();
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle =
          i === 0
            ? BUBBLE_PALETTE.terminal.trim[1]!
            : i === 1
              ? BUBBLE_PALETTE.terminal.trim[2]!
              : BUBBLE_PALETTE.terminal.trim[3]!;
        ctx.beginPath();
        dot(ctx, left + s * (0.6 + i * 0.6), top + s * 0.48, s * 0.18);
        ctx.fill();
      }
      balloon(ctx, b, 0.35);
      ctx.strokeStyle = BUBBLE_PALETTE.terminal.edge;
      ctx.lineWidth = s * 0.1;
      ctx.stroke();
      // The cursor waits after the last word.
      if (!b.typing && (b.still || b.t % 1060 < 620)) {
        ctx.fillStyle = BUBBLE_PALETTE.terminal.ink;
        const y = b.textTop + (b.lines.length - 1) * s * LINE;
        ctx.fillRect(b.textLeft + b.last + s * 0.14, y - s * 0.02, s * 0.42, s * 0.95);
      }
    },
  },

  steel: {
    ...BUBBLE_PALETTE.steel,
    padX: 1.1,
    padY: 0.6,
    live: true,
    paint(ctx, b) {
      const { left, top, w, h, s } = b;
      ctx.save();
      balloon(ctx, b, 0.3);
      ctx.clip();
      ctx.beginPath();
      ctx.rect(left, top, w, h * 2);
      fillUnit(
        ctx,
        b,
        unitGradient(
          ctx,
          "steel",
          [
            [0.34, BUBBLE_PALETTE.steel.paper[0]!],
            [0.34, BUBBLE_PALETTE.steel.paper[1]!],
            [0.68, BUBBLE_PALETTE.steel.paper[1]!],
            [0.68, BUBBLE_PALETTE.steel.paper[2]!],
          ],
          0.35,
          1,
        ),
      );
      // Brushed.
      ctx.strokeStyle = "rgba(255,255,255,0.28)";
      ctx.lineWidth = s * 0.05;
      ctx.beginPath();
      for (let y = top + s * 0.2, i = 0; y < top + h; y += s * 0.28, i++) {
        const from = left + w * 0.7 * hash1(i, 31);
        ctx.moveTo(from, y);
        ctx.lineTo(from + w * (0.2 + 0.4 * hash1(i, 32)), y);
      }
      ctx.stroke();
      sheen(ctx, b, 5200, 0.45);
      ctx.restore();
      balloon(ctx, b, 0.3);
      ctx.strokeStyle = BUBBLE_PALETTE.steel.edge;
      ctx.lineWidth = s * 0.14;
      ctx.stroke();
      // A bolt in every corner.
      for (let i = 0; i < 4; i++) {
        const x = i % 2 === 0 ? left + s * 0.48 : left + w - s * 0.48;
        const y = i < 2 ? top + s * 0.48 : top + h - s * 0.48;
        ctx.fillStyle = BUBBLE_PALETTE.steel.edge;
        ctx.beginPath();
        dot(ctx, x, y, s * 0.24);
        ctx.fill();
        ctx.fillStyle = BUBBLE_PALETTE.steel.trim[0]!;
        ctx.beginPath();
        dot(ctx, x - s * 0.03, y - s * 0.03, s * 0.17);
        ctx.fill();
        ctx.strokeStyle = BUBBLE_PALETTE.steel.edge;
        ctx.lineWidth = s * 0.07;
        const a = hash1(i, 40) * Math.PI;
        ctx.beginPath();
        ctx.moveTo(x - Math.cos(a) * s * 0.14, y - Math.sin(a) * s * 0.14);
        ctx.lineTo(x + Math.cos(a) * s * 0.14, y + Math.sin(a) * s * 0.14);
        ctx.stroke();
      }
    },
  },

  neon: {
    ...BUBBLE_PALETTE.neon,
    padX: 0.95,
    padY: 0.7,
    out: 0.3,
    live: true,
    paint(ctx, b) {
      const { s } = b;
      // A steady hum, with a short stutter now and then like a tired tube.
      const beat = b.t % 4600;
      const stutter = !b.still && beat < 260 && beat % 90 < 42;
      const hum = b.still ? 1 : 0.88 + 0.12 * noise1(b.t / 160, 4);
      const lit = stutter ? 0.35 : hum;
      ctx.save();
      ctx.lineJoin = "round";
      balloon(ctx, b, 0.75, 0.42, 0.6);
      ctx.fillStyle = BUBBLE_PALETTE.neon.paper[0]!;
      ctx.fill();
      const before = ctx.globalAlpha;
      ctx.strokeStyle = BUBBLE_PALETTE.neon.trim[0]!;
      ctx.globalAlpha = before * 0.16 * lit;
      ctx.lineWidth = s * 0.75;
      ctx.stroke();
      ctx.globalAlpha = before * 0.32 * lit;
      ctx.lineWidth = s * 0.44;
      ctx.stroke();
      ctx.globalAlpha = before;
      ctx.lineWidth = s * 0.2;
      ctx.strokeStyle = stutter ? "#a02c78" : BUBBLE_PALETTE.neon.edge;
      ctx.stroke();
      ctx.globalAlpha = before * lit;
      ctx.lineWidth = s * 0.07;
      ctx.strokeStyle = BUBBLE_PALETTE.neon.trim[2]!;
      ctx.stroke();
      // A second, blue tube inside, broken where the clips hold it.
      const d = s * 0.36;
      ctx.strokeStyle = BUBBLE_PALETTE.neon.trim[1]!;
      ctx.lineWidth = s * 0.09;
      ctx.globalAlpha = before * hum;
      ctx.beginPath();
      ctx.moveTo(b.left + s * 0.9, b.top + d);
      ctx.lineTo(b.left + b.w - s * 0.9, b.top + d);
      ctx.moveTo(b.left + s * 0.9, b.top + b.h - d);
      ctx.lineTo(b.left + b.w - s * 0.9, b.top + b.h - d);
      ctx.stroke();
      ctx.restore();
    },
  },

  wave: {
    ...BUBBLE_PALETTE.wave,
    padX: 0.8,
    padY: 0.6,
    live: true,
    paint(ctx, b) {
      const { left, top, h, s } = b;
      const roll = b.t / 620;
      ctx.save();
      balloon(ctx, b, 0.85, 0.5);
      ctx.fillStyle = BUBBLE_PALETTE.wave.paper[0]!;
      ctx.fill();
      ctx.clip();
      const sea = top + h - Math.min(h * 0.55, s * 1.35);
      swell(ctx, b, sea, s * 0.2, roll);
      closeBelow(ctx, b);
      ctx.fillStyle = BUBBLE_PALETTE.wave.paper[1]!;
      ctx.fill();
      swell(ctx, b, sea + s * 0.55, s * 0.17, -roll * 0.8 + 2);
      closeBelow(ctx, b);
      ctx.fillStyle = BUBBLE_PALETTE.wave.paper[2]!;
      ctx.fill();
      swell(ctx, b, sea, s * 0.2, roll);
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = s * 0.14;
      ctx.stroke();
      // Air on its way up.
      ctx.fillStyle = "rgba(255,255,255,0.75)";
      ctx.beginPath();
      for (let i = 0; i < 5; i++) {
        const p = b.still ? hash1(i, 11) : (b.t / 2600 + hash1(i, 12)) % 1;
        const x = left + b.w * (0.08 + 0.84 * hash1(i, 13)) + Math.sin(p * 9 + i) * s * 0.1;
        dot(ctx, x, top + h + s * 0.2 - p * (top + h - sea), s * (0.06 + 0.07 * hash1(i, 14)));
      }
      ctx.fill();
      ctx.restore();
      balloon(ctx, b, 0.85, 0.5);
      ctx.strokeStyle = BUBBLE_PALETTE.wave.edge;
      ctx.lineWidth = s * 0.13;
      ctx.stroke();
    },
  },

  sakura: {
    ...BUBBLE_PALETTE.sakura,
    padX: 0.9,
    padY: 0.65,
    out: 0.35,
    live: true,
    paint(ctx, b) {
      const { left, top, w, h, s } = b;
      ctx.save();
      balloon(ctx, b, 0.9);
      ctx.fillStyle = BUBBLE_PALETTE.sakura.paper[0]!;
      ctx.fill();
      ctx.clip();
      ctx.fillStyle = BUBBLE_PALETTE.sakura.paper[1]!;
      ctx.beginPath();
      const n = Math.min(12, 4 + Math.round((w * h) / (s * s * 16)));
      for (let i = 0; i < n; i++) {
        const p = b.still ? hash1(i, 51) : (b.t / (4200 + 1800 * hash1(i, 52)) + hash1(i, 51)) % 1;
        const x = left + w * hash1(i, 53) + Math.sin(p * 7 + i * 2) * s * 0.5 - p * s;
        petal(ctx, x, top - s * 0.3 + p * (h + s * 0.6), s * 0.24, p * 6 + i);
      }
      ctx.fill();
      ctx.restore();
      balloon(ctx, b, 0.9);
      ctx.strokeStyle = BUBBLE_PALETTE.sakura.edge;
      ctx.lineWidth = s * 0.13;
      ctx.stroke();
      // A twig with blossoms over the top corner.
      ctx.strokeStyle = BUBBLE_PALETTE.sakura.trim[2]!;
      ctx.lineWidth = s * 0.14;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(left + w - s * 1.9, top - s * 0.12);
      ctx.quadraticCurveTo(left + w - s * 0.9, top - s * 0.05, left + w - s * 0.02, top + s * 0.75);
      ctx.stroke();
      ctx.lineCap = "butt";
      const nod = b.still ? 0 : Math.sin(b.t / 900) * 0.12;
      blossom(ctx, left + w - s * 0.45, top + s * 0.12, s * 0.46, nod);
      blossom(ctx, left + w - s * 1.35, top - s * 0.08, s * 0.33, 0.6 - nod);
      blossom(ctx, left + s * 0.2, top + h - s * 0.22, s * 0.32, 0.3 + nod);
    },
  },

  aurora: {
    ...BUBBLE_PALETTE.aurora,
    padX: 0.95,
    padY: 0.7,
    live: true,
    paint(ctx, b) {
      const { left, top, w, h, s } = b;
      const drift = b.t / 1300;
      ctx.save();
      balloon(ctx, b, 0.9);
      ctx.fillStyle = BUBBLE_PALETTE.aurora.paper[0]!;
      ctx.fill();
      ctx.clip();
      curtain(ctx, b, top + h * 0.12, h * 0.5, drift, BUBBLE_PALETTE.aurora.paper[2]!);
      curtain(ctx, b, top + h * 0.34, h * 0.34, -drift * 0.8 + 2, BUBBLE_PALETTE.aurora.paper[1]!);
      curtain(ctx, b, top + h * 0.6, h * 0.22, drift * 1.2 + 4, BUBBLE_PALETTE.aurora.paper[3]!);
      ctx.fillStyle = BUBBLE_PALETTE.aurora.trim[1]!;
      for (let i = 0; i < 7; i++) {
        const glow = b.still ? 0.7 : 0.35 + 0.65 * Math.abs(Math.sin(b.t / 900 + i * 1.9));
        const y = hash1(i, 62) < 0.5 ? top + s * 0.32 : top + h - s * 0.32;
        ctx.globalAlpha = glow;
        ctx.beginPath();
        dot(ctx, left + s * 0.6 + (w - s * 1.2) * ((i + hash1(i, 61) * 0.8) / 7), y, s * 0.07);
        ctx.fill();
      }
      ctx.restore();
      balloon(ctx, b, 0.9);
      // The rim carries the light round: green to violet and back.
      ctx.strokeStyle = BUBBLE_PALETTE.aurora.trim[2]!;
      ctx.lineWidth = s * 0.3;
      ctx.stroke();
      ctx.lineWidth = s * 0.17;
      ctx.strokeStyle = BUBBLE_PALETTE.aurora.edge;
      ctx.stroke();
      if (typeof ctx.setLineDash === "function") {
        const round = (w + h) * 2;
        ctx.strokeStyle = BUBBLE_PALETTE.aurora.trim[0]!;
        ctx.setLineDash([round * 0.3, round * 0.2]);
        ctx.lineDashOffset = -(b.t / 6000) * round * 0.5;
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.lineDashOffset = 0;
      }
    },
  },

  gold: {
    ...BUBBLE_PALETTE.gold,
    padX: 1.15,
    padY: 0.8,
    out: 0.2,
    live: true,
    paint(ctx, b) {
      const { left, top, w, h, s } = b;
      ctx.save();
      balloon(ctx, b, 0.5, 0.5);
      ctx.clip();
      ctx.beginPath();
      ctx.rect(left, top, w, h * 2);
      fillUnit(
        ctx,
        b,
        unitGradient(
          ctx,
          "gold",
          [
            [0.3, BUBBLE_PALETTE.gold.paper[0]!],
            [0.3, BUBBLE_PALETTE.gold.paper[1]!],
            [0.52, BUBBLE_PALETTE.gold.paper[1]!],
            [0.52, BUBBLE_PALETTE.gold.paper[0]!],
            [0.66, BUBBLE_PALETTE.gold.paper[0]!],
            [0.66, BUBBLE_PALETTE.gold.paper[2]!],
          ],
          0.6,
          1,
        ),
      );
      // Leaf never lies flat: a few creases.
      ctx.strokeStyle = "rgba(255,250,220,0.55)";
      ctx.lineWidth = s * 0.06;
      ctx.beginPath();
      for (let i = 0; i < 7; i++) {
        const x = left + w * hash1(i, 71);
        const y = top + h * hash1(i, 72);
        ctx.moveTo(x, y);
        ctx.lineTo(x + s * (0.6 + hash1(i, 73)), y + s * (hash1(i, 74) - 0.5));
        ctx.lineTo(x + s * (1.2 + hash1(i, 75)), y + s * (hash1(i, 76) - 0.2));
      }
      ctx.stroke();
      sheen(ctx, b, 3600, 0.6);
      ctx.restore();
      balloon(ctx, b, 0.5, 0.5);
      ctx.strokeStyle = BUBBLE_PALETTE.gold.edge;
      ctx.lineWidth = s * 0.18;
      ctx.stroke();
      // An engraved frame with a curl in each corner.
      const d = s * 0.36;
      const c = s * 0.75;
      ctx.lineWidth = s * 0.08;
      ctx.strokeStyle = BUBBLE_PALETTE.gold.trim[0]!;
      ctx.beginPath();
      ctx.moveTo(left + d + c, top + d);
      ctx.lineTo(left + w - d - c, top + d);
      ctx.moveTo(left + d + c, top + h - d);
      ctx.lineTo(left + w - d - c, top + h - d);
      for (let i = 0; i < 4; i++) {
        const sx = i % 2 === 0 ? 1 : -1;
        const sy = i < 2 ? 1 : -1;
        const x = sx > 0 ? left + d : left + w - d;
        const y = sy > 0 ? top + d : top + h - d;
        ctx.moveTo(x + sx * c, y);
        ctx.quadraticCurveTo(x, y, x, y + sy * c * 0.7);
        ctx.quadraticCurveTo(x + sx * c * 0.1, y + sy * c, x + sx * c * 0.35, y + sy * c * 0.7);
      }
      ctx.stroke();
      if (b.still) return;
      ctx.fillStyle = BUBBLE_PALETTE.gold.trim[1]!;
      for (let i = 0; i < 3; i++) {
        const p = (b.t / 1900 + i / 3) % 1;
        const cycle = Math.floor(b.t / 1900 + i / 3) + i * 17;
        const size = Math.sin(Math.min(1, p / 0.45) * Math.PI) * s * 0.42;
        if (size > 0.05)
          twinkle(ctx, left + w * hash1(cycle, 81), hash1(cycle, 82) < 0.5 ? top + s * 0.05 : top + h - s * 0.05, size);
      }
    },
  },
};

/** The styles that move, whose swatch is worth redrawing. */
export const isLiveBubble = (style: LobbyChatBubble): boolean => BUBBLE_STYLES[style].live === true;

// ---------------------------------------------------------------------------------------------
// Layout

/** `text` in at most four lines no wider than `maxWidth` where words allow. */
export function wrapLines(ctx: Ctx, text: string, maxWidth: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > maxWidth) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines.slice(0, 4);
}

type Layout = { font: string; until: number; lines: string[]; widest: number; last: number };
/** Measured lines by text: a bubble shows for seconds, its words need measuring about once. */
const layouts = new Map<string, Layout>();
/** Measured again this often, because the same family can swap in its real face once it has loaded. */
const LAYOUT_MS = 1_000;

function layoutOf(ctx: Ctx, text: string, font: string, size: number, now: number): Layout {
  const known = layouts.get(text);
  if (known && known.font === font && now < known.until && known.until - now <= LAYOUT_MS) return known;
  const lines = wrapLines(ctx, text, size * 14);
  const widths = lines.map((line) => ctx.measureText(line).width);
  const fresh = { font, until: now + LAYOUT_MS, lines, widest: Math.max(0, ...widths), last: widths.at(-1) ?? 0 };
  if (layouts.size > 100) layouts.clear();
  layouts.set(text, fresh);
  return fresh;
}

export type BubbleScene = {
  /** The text size in room units (`screenUnits(12)`). */
  size: number;
  /** The room's width: a bubble stays inside it. */
  width: number;
  font: string;
  now: number;
  reducedMotion: boolean;
};

const NO_LINES: readonly string[] = [];
const box: Box = {
  left: 0,
  top: 0,
  w: 0,
  h: 0,
  s: 1,
  x: 0,
  root: 0,
  t: 0,
  still: false,
  colour: "#888888",
  lines: NO_LINES,
  last: 0,
  typing: false,
  textLeft: 0,
  textTop: 0,
};

/**
 * One bubble in `style`, its tail pointing at `x` and everything above `bottom`. `text` null is the
 * typing bubble: three dots that bob one after another (all still, full strength, with reduced motion).
 */
export function drawChatBubble(
  ctx: Ctx,
  scene: BubbleScene,
  style: LobbyChatBubble,
  colour: string,
  text: string | null,
  x: number,
  bottom: number,
): void {
  const def = BUBBLE_STYLES[style];
  const { size: s, now } = scene;
  const { padX = 0.7, padY = 0.5, head = 0, out = 0, lead = LINE } = def;
  const font = canvasFont(def.mono ? MONO : scene.font, s, def.weight ?? 400);
  ctx.font = font;
  const b = box;
  b.typing = text === null;
  b.s = s;
  b.x = x;
  b.colour = colour;
  b.still = scene.reducedMotion;
  b.t = scene.reducedMotion ? 0 : now;
  if (text === null) {
    b.lines = NO_LINES;
    b.last = 0;
    b.w = s * Math.max(3.4, 2 + padX * 2);
    b.h = s * (Math.max(1.9, 0.9 + padY * 2) + head);
  } else {
    const layout = layoutOf(ctx, text, font, s, now);
    b.lines = layout.lines;
    b.last = layout.last;
    b.w = layout.widest + padX * 2 * s + (style === "terminal" ? s * 0.6 : 0);
    b.h = layout.lines.length * s * lead + (padY * 2 + head) * s;
  }
  const edge = 4 + out * s;
  b.left = Math.min(Math.max(x - b.w / 2, edge), scene.width - b.w - edge);
  b.top = bottom - b.h - s * (0.6 + out * 0.7);
  const reach = Math.min(s * 1.4, b.w / 2);
  b.root = Math.min(Math.max(x, b.left + reach), b.left + b.w - reach);
  b.textLeft = b.left + padX * s;
  // The plain bubble sets its words where it always did; the framed ones centre them in the frame.
  b.textTop = b.top + (padY + head + (style === "classic" ? 0 : (lead - 1.05) / 2)) * s;
  def.paint(ctx, b);

  ctx.fillStyle = def.ink;
  if (text === null) {
    const strength = ctx.globalAlpha;
    for (let i = 0; i < 3; i++) {
      const phase = scene.reducedMotion ? 0 : Math.max(0, Math.sin(now / 180 - i * 0.9));
      ctx.globalAlpha = strength * (scene.reducedMotion ? 1 : 0.45 + 0.55 * phase);
      const cx = b.left + b.w / 2 + (i - 1) * s * 0.8;
      const cy = b.top + head * s + (b.h - head * s) / 2 - phase * s * 0.18;
      ctx.beginPath();
      if (style === "pixel") ctx.rect(cx - s * 0.2, cy - s * 0.2, s * 0.4, s * 0.4);
      else ctx.arc(cx, cy, s * 0.22, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = strength;
    return;
  }
  ctx.font = font;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  for (let i = 0; i < b.lines.length; i++) ctx.fillText(b.lines[i]!, b.textLeft, b.textTop + i * s * lead);
}
