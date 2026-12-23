/**
 * The art of the 2.46 toys (item-toys.ts plays them), like item-art.ts: plain canvas 2D in the flat
 * cel look, each still in a 24-unit box centred on (0, 0). The loose parts a toy moves on its own
 * (a ball, a bubble, a tube) are painters of their own, also in that box unless they say otherwise.
 */

import { C, cel, E, P, RR } from "./item-art";

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

const circle = (ctx: Ctx, x: number, y: number, r: number, fill: string) => {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
};
const line = (ctx: Ctx, width: number, color: string, ...p: number[]) => {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(p[0]!, p[1]!);
  for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i]!, p[i + 1]!);
  ctx.stroke();
};
const arc = (ctx: Ctx, x: number, y: number, r: number, width: number, color: string, from: number, to: number) => {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.arc(x, y, r, from, to);
  ctx.stroke();
};
/** Clips to `shape` until the matching `restore`. */
const within = (ctx: Ctx, shape: (c: Ctx) => void) => {
  ctx.save();
  ctx.beginPath();
  shape(ctx);
  ctx.clip();
};
/** Paints `part` moved and scaled. */
const at = (ctx: Ctx, x: number, y: number, k: number, part: () => void) => {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(k, k);
  part();
  ctx.restore();
};

// ---------------------------------------------------------------------------------------------
// Balls. Each fills its box: radius 10.
// ---------------------------------------------------------------------------------------------

export const JUGGLE_COLOURS = ["#ef4632", "#ffc72c", "#3a8aec", "#3fae62", "#f04e8f"] as const;
/** A stitched beanbag ball. */
export function paintBeanbag(ctx: Ctx, i: number) {
  cel(ctx, C(0, 0, 10), JUGGLE_COLOURS[i % 5]!, 2.8, () => {
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    ctx.beginPath();
    ctx.moveTo(-10, -3);
    ctx.quadraticCurveTo(0, 2, 10, -3);
    ctx.lineTo(10, 1.4);
    ctx.quadraticCurveTo(0, 6.4, -10, 1.4);
    ctx.fill();
  });
}
/** A glossy hard ball for the lato-lato: one colour, a small flat window. */
export function paintHardBall(ctx: Ctx, colour: string) {
  cel(ctx, C(0, 0, 10), colour, 3);
  arc(ctx, 0, 0, 6.4, 1.8, "rgba(255,255,255,0.75)", Math.PI * 1.08, Math.PI * 1.4);
}
/** A rubber bouncy ball with a swirl. */
export function paintBouncy(ctx: Ctx) {
  cel(ctx, C(0, 0, 10), "#3cc9cf", 2.8, () => {
    for (const [r, colour] of [
      [8.4, "#ffe08a"],
      [4.4, "#f04e8f"],
    ] as const) {
      ctx.fillStyle = colour;
      ctx.beginPath();
      ctx.moveTo(-r, -r * 0.5);
      ctx.bezierCurveTo(-r * 0.2, -r * 1.4, r * 1.3, -r * 0.4, r * 0.5, r * 0.7);
      ctx.bezierCurveTo(r * 0.5, -r * 0.1, -r * 0.3, -r * 0.3, -r, -r * 0.5);
      ctx.fill();
    }
  });
}
/** The bekel's rubber ball, two colours. */
export function paintBekelBall(ctx: Ctx) {
  cel(ctx, C(0, 0, 10), "#e8513e", 2.8, () => {
    ctx.fillStyle = "#ffd23f";
    ctx.beginPath();
    ctx.ellipse(0, 0, 10.4, 3.6, -0.5, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "#3fae62";
    ctx.beginPath();
    ctx.ellipse(0, 0, 10.4, 1.2, -0.5, 0, TAU);
    ctx.fill();
  });
}
/** A woven rattan takraw ball. */
export function paintTakraw(ctx: Ctx) {
  cel(ctx, C(0, 0, 10), "#8a5a26", 2.4, () => {
    within(ctx, C(0, 0, 10));
    for (const a of [0.2, 0.2 + TAU / 3, 0.2 + (TAU * 2) / 3]) {
      ctx.save();
      ctx.rotate(a);
      for (const y of [-5.6, 0, 5.6]) {
        ctx.strokeStyle = "#f0c56a";
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.ellipse(0, y - 6, 11.5, 6 + y * 0.2, 0, 0.15, Math.PI - 0.15);
        ctx.stroke();
      }
      ctx.restore();
    }
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU + 0.5;
      circle(ctx, Math.cos(a) * 5.4, Math.sin(a) * 5.4, 1.2, "#5f3a14");
    }
    ctx.restore();
  });
}
/** The kendama's ball, its hole at the bottom. */
export function paintTama(ctx: Ctx) {
  cel(ctx, C(0, 0, 10), "#ef4632", 2.8, () => {
    ctx.fillStyle = "#fff4dc";
    ctx.fillRect(-11, -1.4, 22, 2.8);
    ctx.fillStyle = "#6f1d12";
    ctx.beginPath();
    ctx.ellipse(0, 8.4, 2.6, 1.3, 0, 0, TAU);
    ctx.fill();
  });
}
/** A steel ball (Newton's cradle). */
export function paintSteel(ctx: Ctx) {
  cel(ctx, C(0, 0, 10), "#c9d2de", 3.4);
  arc(ctx, 0, 0, 6, 2.2, "rgba(255,255,255,0.9)", Math.PI * 1.05, Math.PI * 1.42);
}
/** A lit poi head: a white core in its colour. The glow round it is the toy's. */
export function paintPoiHead(ctx: Ctx, colour: string) {
  circle(ctx, 0, 0, 10, colour);
  circle(ctx, -0.8, -0.8, 6.2, "#ffffff");
}
export const POI_COLOURS = ["#3ce0d0", "#ff5fb4"] as const;

// ---------------------------------------------------------------------------------------------
// Bubble wrap and pop-it: sixteen cells, 4 by 4, 5 units apart
// ---------------------------------------------------------------------------------------------

export const WRAP_CELLS = 16;
export const WRAP_GAP = 5.2;
/** Cell `i` along the snake the thumb takes: left to right, then back. */
export const wrapCell = (i: number): [number, number] => {
  const row = i >> 2;
  const col = row % 2 ? 3 - (i & 3) : i & 3;
  return [(col - 1.5) * WRAP_GAP, (row - 1.5) * WRAP_GAP];
};
const RAINBOW = ["#f0553e", "#ffb92e", "#3fae62", "#3a8aec"] as const;
export const wrapRow = (i: number): number => i >> 2;
export const popItColour = (row: number): string => RAINBOW[row % 4]!;

export function paintWrapSheet(ctx: Ctx, silicone: boolean) {
  if (silicone) {
    const sheet = RR(-11.4, -11.4, 22.8, 22.8, 5);
    cel(ctx, sheet, "#f6e9ff", 1.2, () => {
      within(ctx, sheet);
      for (let row = 0; row < 4; row++) {
        ctx.fillStyle = RAINBOW[row]!;
        ctx.fillRect(-12, -11.4 + row * 5.7, 24, 5.8);
      }
      ctx.restore();
    });
    return;
  }
  cel(ctx, RR(-11.4, -11.4, 22.8, 22.8, 1.6), "rgba(206,232,246,0.92)", 0.8);
  line(ctx, 0.5, "rgba(255,255,255,0.9)", -10.4, -10.6, 9, -10.6);
}
/** One full bubble in its own box (radius 10): a dome with a lit window and a shaded foot. */
export function paintBlister(ctx: Ctx, colour: string | null) {
  cel(ctx, C(0, 0, 10), colour ?? "#eaf7ff", 3.4);
  arc(ctx, 0, 0, 6.2, 2.2, "rgba(255,255,255,0.95)", Math.PI * 1.05, Math.PI * 1.45);
}
/** And popped: a crumpled ring for the wrap, a dent for the silicone. */
export function paintPopped(ctx: Ctx, colour: string | null) {
  if (colour) {
    circle(ctx, 0, 0, 9.4, "rgba(30,20,52,0.28)");
    arc(ctx, 0, 0.6, 7, 2, "rgba(255,255,255,0.35)", 0.25, Math.PI * 0.75);
    return;
  }
  circle(ctx, 0, 0, 9, "rgba(140,185,212,0.75)");
  line(ctx, 1.3, "rgba(240,250,255,0.95)", -6, -2, -1, 1, -4, 5);
  line(ctx, 1.3, "rgba(240,250,255,0.95)", 1, -6, 2, -1, 6.4, 1.6);
  arc(ctx, 0, 0, 8.4, 1.2, "rgba(96,150,184,0.8)", 0.1, Math.PI * 0.9);
}
function paintWrapStill(ctx: Ctx, silicone: boolean) {
  paintWrapSheet(ctx, silicone);
  for (let i = 0; i < WRAP_CELLS; i++) {
    const [x, y] = wrapCell(i);
    const colour = silicone ? RAINBOW[wrapRow(i)]! : null;
    at(ctx, x, y, 0.21, () => (i === 5 || i === 10 ? paintPopped(ctx, colour) : paintBlister(ctx, colour)));
  }
}

// ---------------------------------------------------------------------------------------------
// The kendama's ken, the diabolo, the cradle's frame, the angklung, the popper
// ---------------------------------------------------------------------------------------------

/** The ken upright: spike at (0, -10.6), big cup at the left, small at the right (y -3.4), grip at (0, 4). */
export function paintKen(ctx: Ctx) {
  cel(ctx, RR(-1.5, -3, 3, 13, 1.4), "#d6a565", 0.9);
  cel(ctx, P(-1.3, -3, 1.3, -3, 0.35, -10.8, -0.35, -10.8), "#e8c08a", 0.5);
  cel(ctx, P(-6.6, -6.4, -6.6, -0.6, -2.4, -2, 2.4, -2, 5.8, -1.2, 5.8, -5.8, 2.4, -4.8, -2.4, -4.8), "#c98d4c", 1);
  ctx.fillStyle = "#9a6431";
  ctx.beginPath();
  ctx.ellipse(-6.5, -3.5, 0.9, 2.8, 0, 0, TAU);
  ctx.ellipse(5.7, -3.5, 0.8, 2.2, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = "#3cb2e6";
  ctx.fillRect(-1.5, 6.6, 3, 1.4);
}
/** The diabolo side on: two cups and an axle. `flash` turns the stripe. */
export function paintDiabolo(ctx: Ctx, turn = 0) {
  cel(ctx, RR(-1.8, -1.5, 3.6, 3, 0.8), "#9aa2ae", 0.6);
  for (const side of [-1, 1] as const) {
    cel(
      ctx,
      P(side * 1.2, -1.8, side * 9.6, -7.4, side * 10.6, 0, side * 9.6, 7.4, side * 1.2, 1.8),
      side < 0 ? "#f0553e" : "#3a8aec",
      1.6,
      () => {
        const y = Math.sin(turn) * 5.4;
        if (Math.cos(turn) > 0) line(ctx, 1.6, "rgba(255,244,220,0.95)", side * 2.4, y * 0.3, side * 9.6, y);
      },
    );
  }
}
/** A diabolo stick: string at (0, -9), grip at (0, 7). */
export function paintStick(ctx: Ctx) {
  line(ctx, 1.5, "#e8c08a", 0, -8.6, 0, 3);
  line(ctx, 2.6, "#2f3a4d", 0, 3, 0, 9);
}
/** The cradle's frame, wires left out; the balls hang at y 4.6 from the rail at y -9. */
export const CRADLE = { rail: -9, ball: 4.4, r: 1.75, gap: 3.5 } as const;
export function paintCradleFrame(ctx: Ctx) {
  cel(ctx, RR(-11.4, 8.2, 22.8, 3, 1), "#3a2c26", 0.7);
  for (const x of [-10.2, 10.2]) line(ctx, 1.1, "#aeb8c6", x, 8.4, x, -9);
  line(ctx, 1.3, "#aeb8c6", -10.2, -9, 10.2, -9);
}
/** The angklung's bamboo frame; its three tubes swing (`paintTube`). */
export function paintAngklungFrame(ctx: Ctx) {
  line(ctx, 1.4, "#a8742c", -10, -10.5, -10, 10.5);
  line(ctx, 1.4, "#a8742c", 10, -4, 10, 10.5);
  line(ctx, 1.2, "#c08a3c", -10, -8.6, 10, -2.6);
  cel(ctx, RR(-11.2, 7.6, 22.4, 3, 1.2), "#c99444", 0.9);
  for (const x of [-10, 10]) line(ctx, 1.8, "#e0513e", x - 0.6, 8.6, x + 0.6, 8.6);
}
/** Tube `i` (0 long .. 2 short), hanging from (0, 0). */
export const TUBES = [
  { x: -5.4, y: -7, h: 14 },
  { x: 0.4, y: -5.2, h: 12 },
  { x: 5.8, y: -3.6, h: 10 },
] as const;
export function paintTube(ctx: Ctx, i: number) {
  const { h } = TUBES[i]!;
  cel(ctx, RR(-1.7, 0, 3.4, h, 1.2), "#e8bd62", 1);
  ctx.fillStyle = "#8a5a20";
  ctx.fillRect(-1.7, h * 0.52, 3.4, 0.8);
  line(ctx, 0.8, "#a8742c", 0, -1, 0, 0.6);
}
/** The popper: mouth at (0, -8), cord at (0, 9). `open` once it has gone off. */
export function paintPopper(ctx: Ctx, open = false) {
  const cone = P(-6, -7, 6, -7, 1.6, 7.6, -1.6, 7.6);
  cel(ctx, cone, "#8a5cf0", 1.6, () => {
    within(ctx, cone);
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = i % 2 ? "#ffd23f" : "#f04e8f";
      ctx.beginPath();
      ctx.moveTo(-8, -4 + i * 4.6);
      ctx.lineTo(8, -7 + i * 4.6);
      ctx.lineTo(8, -5 + i * 4.6);
      ctx.lineTo(-8, -2 + i * 4.6);
      ctx.fill();
    }
    ctx.restore();
  });
  ctx.fillStyle = open ? "#3b2670" : "#ffd23f";
  ctx.beginPath();
  ctx.ellipse(0, -7, 6, 1.8, 0, 0, TAU);
  ctx.fill();
  line(ctx, 0.7, "#f6f3ea", 0, 7.4, 0.6, open ? 8.6 : 11);
  if (!open) circle(ctx, 0.6, 11, 0.9, "#f04e8f");
}

/** Slime in one blob, sitting on (0, 8): two sleepy eyes. */
export function paintSlime(ctx: Ctx) {
  const blob = (c: Ctx) => {
    c.moveTo(-9.6, 8);
    c.bezierCurveTo(-11, 1, -7, -6.4, -0.6, -6.6);
    c.bezierCurveTo(6.6, -6.8, 11, 1, 9.6, 8);
    c.quadraticCurveTo(0, 9.8, -9.6, 8);
    c.closePath();
  };
  cel(ctx, blob, SLIME, 2.4, () => slimeFace(ctx, 0, 1, 1));
}
export const SLIME = "#6fdc6a";
export function slimeFace(ctx: Ctx, x: number, y: number, k: number) {
  circle(ctx, x - 3 * k, y, 1.25 * k, "#1f4d2a");
  circle(ctx, x + 3 * k, y, 1.25 * k, "#1f4d2a");
  arc(ctx, x, y + 1 * k, 1.7 * k, 0.9 * k, "#1f4d2a", 0.3, Math.PI - 0.3);
}

/** A brass bekel seed: a little spool, about 5 units across. */
export function paintSeed(ctx: Ctx) {
  cel(ctx, [E(-1.5, 0, 1, 1.6), E(1.5, 0, 1, 1.6), RR(-1.5, -0.7, 3, 1.4, 0.5)], "#e0a526", 0.6);
}

// ---------------------------------------------------------------------------------------------
// Stills
// ---------------------------------------------------------------------------------------------

/** The still art by item id: the panel, the packs and the showcase draw these. */
export const TOY_ART: Record<string, (ctx: Ctx) => void> = {
  "juggling-balls"(ctx) {
    for (const [i, x, y] of [
      [0, -5.4, 4.6],
      [1, 5.4, 4.6],
      [2, 0, -4.4],
    ] as const)
      at(ctx, x, y, 0.56, () => paintBeanbag(ctx, i));
  },
  "bubble-wrap": (ctx) => paintWrapStill(ctx, false),
  "pop-it": (ctx) => paintWrapStill(ctx, true),
  "bouncy-ball": (ctx) => at(ctx, 0, 0, 0.92, () => paintBouncy(ctx)),
  "bekel-ball"(ctx) {
    at(ctx, -2.6, -3, 0.72, () => paintBekelBall(ctx));
    for (const [x, y, a] of [
      [-7, 8, 0.3],
      [0.4, 8.8, -0.2],
      [7, 7, 0.5],
      [8, 1, -0.6],
    ] as const) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(a);
      paintSeed(ctx);
      ctx.restore();
    }
  },
  "lato-lato"(ctx) {
    line(ctx, 0.9, "#f1ede2", -5.4, 5, 0, -8, 5.4, 5);
    arc(ctx, 0, -9.2, 1.8, 1.2, "#ffd23f", 0, TAU);
    at(ctx, -5.4, 5.4, 0.52, () => paintHardBall(ctx, "#ef4632"));
    at(ctx, 5.4, 5.4, 0.52, () => paintHardBall(ctx, "#3a8aec"));
  },
  "takraw-ball": (ctx) => at(ctx, 0, 0, 0.98, () => paintTakraw(ctx)),
  diabolo(ctx) {
    ctx.save();
    ctx.translate(-7, -3);
    ctx.rotate(-0.5);
    at(ctx, 0, 0, 0.8, () => paintStick(ctx));
    ctx.restore();
    ctx.save();
    ctx.translate(7, -3);
    ctx.rotate(0.5);
    at(ctx, 0, 0, 0.8, () => paintStick(ctx));
    ctx.restore();
    line(ctx, 0.6, "#f1ede2", -10.4, -9.2, 0, 2, 10.4, -9.2);
    at(ctx, 0, 4.4, 0.86, () => paintDiabolo(ctx));
  },
  "glow-poi"(ctx) {
    line(ctx, 0.8, "#8d97a6", -1, -10, -6, 4);
    line(ctx, 0.8, "#8d97a6", 1, -10, 6, 2);
    circle(ctx, -6, 5, 6.6, "rgba(60,224,208,0.3)");
    circle(ctx, 6, 3, 6.6, "rgba(255,95,180,0.3)");
    at(ctx, -6, 5, 0.46, () => paintPoiHead(ctx, POI_COLOURS[0]));
    at(ctx, 6, 3, 0.46, () => paintPoiHead(ctx, POI_COLOURS[1]));
  },
  slime: (ctx) => at(ctx, 0, -1, 1, () => paintSlime(ctx)),
  angklung(ctx) {
    paintAngklungFrame(ctx);
    for (let i = 0; i < 3; i++) at(ctx, TUBES[i]!.x, TUBES[i]!.y, 1, () => paintTube(ctx, i));
  },
  kendama(ctx) {
    ctx.save();
    ctx.translate(2.6, 0);
    ctx.rotate(0.3);
    paintKen(ctx);
    ctx.restore();
    ctx.strokeStyle = "#f1ede2";
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.moveTo(3.4, -3);
    ctx.quadraticCurveTo(-9, -6, -6, 3);
    ctx.stroke();
    at(ctx, -5.8, 5.4, 0.48, () => paintTama(ctx));
  },
  "newtons-cradle"(ctx) {
    paintCradleFrame(ctx);
    for (let i = 0; i < 5; i++) {
      const x = (i - 2) * CRADLE.gap;
      const a = i === 4 ? 0.55 : 0;
      const len = CRADLE.ball - CRADLE.rail;
      const bx = x + Math.sin(a) * len;
      const by = CRADLE.rail + Math.cos(a) * len;
      line(ctx, 0.45, "#8d97a6", x, CRADLE.rail, bx, by);
      at(ctx, bx, by, CRADLE.r / 10, () => paintSteel(ctx));
    }
  },
  "party-popper"(ctx) {
    ctx.save();
    ctx.rotate(0.5);
    ctx.translate(0, 2);
    paintPopper(ctx);
    ctx.restore();
    for (const [x, y, colour] of [
      [8.6, -9.4, "#3cb2e6"],
      [2, -10.4, "#f04e8f"],
      [10.4, -3.6, "#3fae62"],
    ] as const)
      circle(ctx, x, y, 1, colour);
  },
};
