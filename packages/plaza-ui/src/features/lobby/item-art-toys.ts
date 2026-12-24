/**
 * The art of the 2.46 toys (item-toys.ts plays them), like item-art.ts: plain canvas 2D in the flat
 * cel look, each still in a 24-unit box centred on (0, 0). The loose parts a toy moves on its own
 * (a ball, a bubble, a tube) are painters of their own, also in that box unless they say otherwise.
 */

import { C, cel, E, P, RR } from "./item-art";
import { drawParadiseMark } from "./paradise-mark";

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

/** Where the walkie talkie's lamp, its key and its microphone are, in its own 24-unit box. */
export const HT = { lamp: [2.5, -4.7], key: [-5, 0.6], mic: [0, 3] } as const;
/** A yard walkie talkie: a stub aerial, a knob, the green window, the grille, the orange talk key on its side. */
export function paintHt(ctx: Ctx, pressed = false) {
  // The aerial and the channel knob.
  cel(ctx, RR(-4.3, -12, 2.5, 8, 1.2), "#2a2e35", 0.8);
  cel(ctx, RR(-4.7, -6.2, 3.3, 1.8, 0.6), "#3b424c", 0.5);
  cel(ctx, RR(1.1, -7.6, 3.2, 2.6, 0.7), "#3b424c", 0.7);
  // The talk key, in when it is held.
  cel(ctx, RR(pressed ? -5.4 : -6.1, -1.6, 2.2, 5, 0.9), "#f08a24", 0.6);
  cel(ctx, RR(-5, -5.6, 10, 17, 2.2), "#363c45", 2.2, () => {
    ctx.fillStyle = "#23272e";
    ctx.beginPath();
    ctx.roundRect(-3.6, -3.4, 7.2, 4, 0.8);
    ctx.fill();
    ctx.fillStyle = "#9fe6a0";
    ctx.beginPath();
    ctx.roundRect(-3, -2.9, 6, 3, 0.5);
    ctx.fill();
    ctx.fillStyle = "#24552f";
    ctx.fillRect(-2.4, -2.2, 2.4, 0.8);
    ctx.fillRect(0.9, -2.2, 1.4, 0.8);
    ctx.fillRect(-2.4, -0.9, 3.6, 0.6);
    ctx.fillStyle = "#1b1e23";
    for (let i = 0; i < 4; i++) ctx.fillRect(-2.9, 2.3 + i * 1.5, 5.8, 0.75);
    ctx.fillStyle = "#e8b23a";
    ctx.fillRect(-2.9, 9, 5.8, 0.9);
  });
  line(ctx, 0.6, "rgba(255,255,255,0.3)", -3.4, -4.7, 1, -4.7);
}

// ---------------------------------------------------------------------------------------------
// Balls. Each fills its box: radius 10.
// ---------------------------------------------------------------------------------------------

export const JUGGLE_COLOURS = ["#ef4632", "#ffc72c", "#3a8aec", "#3fae62", "#f04e8f"] as const;
const JUGGLE_LIGHTS = ["#ff7a62", "#ffe06b", "#6db0ff", "#66cd86", "#ff86b8"] as const;
/** The panel's two edges, bent as they wrap the ball: `up` -1 the top seam, 1 the lower. */
const seam = (ctx: Ctx, up: number) => {
  ctx.moveTo(-10, up < 0 ? -4 : 1.6);
  ctx.quadraticCurveTo(0, up < 0 ? 0.6 : 7.6, 10, up < 0 ? -4 : 1.6);
};
/** A leather juggling ball: a pale panel sewn between two coloured ones, filled soft. */
export function paintBeanbag(ctx: Ctx, i: number) {
  cel(ctx, C(0, 0, 10), JUGGLE_COLOURS[i % 5]!, 2.6, () => {
    within(ctx, C(0, 0, 10));
    ctx.fillStyle = JUGGLE_LIGHTS[i % 5]!;
    ctx.beginPath();
    ctx.ellipse(-2.4, -6.8, 5.6, 2.6, -0.35, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "#fff4dc";
    ctx.beginPath();
    ctx.moveTo(-10, -4);
    ctx.quadraticCurveTo(0, 0.6, 10, -4);
    ctx.lineTo(10, 1.6);
    ctx.quadraticCurveTo(0, 7.6, -10, 1.6);
    ctx.fill();
    // The seams sink in, stitches across them.
    ctx.strokeStyle = "rgba(60,30,40,0.5)";
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    seam(ctx, -1);
    seam(ctx, 1);
    ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,255,0.95)";
    ctx.lineWidth = 0.75;
    ctx.lineCap = "round";
    ctx.beginPath();
    for (let k = -4; k <= 4; k++) {
      const x = k * 2.1;
      const bend = 1 - (x / 10) ** 2;
      const top = -4 + bend * 2.3;
      const low = 1.6 + bend * 3;
      ctx.moveTo(x - 0.4, top - 1.3);
      ctx.lineTo(x + 0.2, top - 0.3);
      ctx.moveTo(x - 0.2, low + 0.4);
      ctx.lineTo(x + 0.4, low + 1.4);
    }
    ctx.stroke();
    ctx.restore();
  });
}
/** Light on something polished: a curved window at the upper left and a thin return low on the right. */
const polish = (ctx: Ctx, r: number, w: number) => {
  arc(ctx, 0, 0, r, w, "rgba(255,255,255,0.88)", Math.PI * 1.08, Math.PI * 1.36);
  arc(ctx, 0, 0, r + 1.4, w * 0.45, "rgba(255,255,255,0.42)", Math.PI * 0.12, Math.PI * 0.36);
};
/** A lato-lato ball: clear coloured acrylic, a paler heart to it, and the plug its cord is tied in. */
export function paintHardBall(ctx: Ctx, colour: string) {
  cel(ctx, C(0, 0, 10), colour, 2.6, () => {
    circle(ctx, 1.6, 2, 6.6, "rgba(255,255,255,0.2)");
    circle(ctx, 2.6, 3.2, 3.6, "rgba(255,255,255,0.26)");
    circle(ctx, 0, -9.2, 2, "#fff4dc");
  });
  polish(ctx, 6.8, 1.9);
}
/** One ribbon of colour folded through the rubber. */
const ribbon = (ctx: Ctx, fill: string, k: number, lift: number) => {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(-11, 2 + lift);
  ctx.bezierCurveTo(-5, -9 * k + lift, 2, 9 * k + lift, 11, -4 + lift);
  ctx.lineTo(11, -0.6 + lift);
  ctx.bezierCurveTo(3, 12 * k + lift, -5, -4.4 * k + lift, -11, 5.4 + lift);
  ctx.fill();
};
/** A rubber bouncy ball: clear teal with ribbons of colour and glitter cast in it. */
export function paintBouncy(ctx: Ctx) {
  cel(ctx, C(0, 0, 10), "#1fb9c4", 2.6, () => {
    within(ctx, C(0, 0, 10));
    circle(ctx, -1.6, -2, 8, "#46d6db");
    ribbon(ctx, "#ffd95a", 1, -2.6);
    ribbon(ctx, "#f04e8f", 0.9, 1.4);
    ribbon(ctx, "#7a4fe0", 0.8, 5.6);
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4;
      const r = 2.4 + ((i * 29) % 50) / 9;
      circle(ctx, Math.cos(a) * r, Math.sin(a) * r, i % 3 ? 0.36 : 0.6, "rgba(255,255,255,0.9)");
    }
    ctx.restore();
  });
  polish(ctx, 7.4, 1.9);
  circle(ctx, -0.8, -7.8, 0.8, "rgba(255,255,255,0.88)");
}
/** The bekel's rubber ball: slices of colour meeting at a pole, moulded ribs between them. */
export function paintBekelBall(ctx: Ctx) {
  cel(ctx, C(0, 0, 10), "#e8453a", 2.6, () => {
    within(ctx, C(0, 0, 10));
    ctx.rotate(-0.5);
    for (const [colour, from, to] of BEKEL_SLICES) {
      ctx.fillStyle = colour;
      ctx.beginPath();
      ctx.moveTo(0, -10.4);
      ctx.bezierCurveTo(from * 1.34, -8, from * 1.34, 8, 0, 10.4);
      ctx.bezierCurveTo(to * 1.34, 8, to * 1.34, -8, 0, -10.4);
      ctx.fill();
    }
    ctx.strokeStyle = "rgba(255,255,255,0.75)";
    ctx.lineWidth = 0.5;
    ctx.beginPath();
    for (const x of [-7.6, -2.6, 2.6, 7.6]) {
      ctx.moveTo(0, -10.4);
      ctx.bezierCurveTo(x * 1.34, -8, x * 1.34, 8, 0, 10.4);
    }
    ctx.stroke();
    circle(ctx, 0, -9.4, 2, "#fff4dc");
    ctx.restore();
  });
  polish(ctx, 7.2, 1.6);
}
const BEKEL_SLICES = [
  ["#ffc93a", -7.6, -2.6],
  ["#3fae62", -2.6, 2.6],
  ["#3a8aec", 2.6, 7.6],
] as const;
/**
 * The weave of a sepak takraw ball: six bands round its great circles, which leaves its twelve
 * pentagon holes. For each band, how its ellipse is turned and how open it is.
 */
const WEAVE = ((): readonly (readonly [number, number])[] => {
  const g = (1 + Math.sqrt(5)) / 2;
  const len = Math.hypot(1, g);
  // The icosahedron's axes, turned off square so the hole facing us sits a little off centre.
  return (
    [
      [0, 1, g],
      [0, -1, g],
      [1, g, 0],
      [-1, g, 0],
      [g, 0, 1],
      [-g, 0, 1],
    ] as const
  ).map(([ax, ay, az]) => {
    const [x, y, z] = [ax / len, ay / len, az / len];
    const y1 = y * Math.cos(0.4) - z * Math.sin(0.4);
    const z1 = y * Math.sin(0.4) + z * Math.cos(0.4);
    const x2 = x * Math.cos(0.1) + z1 * Math.sin(0.1);
    const z2 = -x * Math.sin(0.1) + z1 * Math.cos(0.1);
    const k = z2 < 0 ? -1 : 1;
    return [Math.atan2(y1 * k, x2 * k) - Math.PI / 2, Math.abs(z2)] as const;
  });
})();
const WEAVE_COATS = [
  ["#9a6424", 3.1],
  ["#efc068", 2.4],
  ["#c98f3c", 0.45],
] as const;
/** A woven rattan takraw ball. */
export function paintTakraw(ctx: Ctx) {
  cel(ctx, C(0, 0, 10), "#5f3a14", 2.4, () => {
    within(ctx, C(0, 0, 10));
    ctx.lineCap = "butt";
    // Band by band, each over the last: its dark edge, the cane, the split down its middle.
    for (const [turn, open] of WEAVE)
      for (const [colour, width] of WEAVE_COATS) {
        ctx.strokeStyle = colour;
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.ellipse(0, 0, 9.4, 9.4 * open, turn, -0.16, Math.PI + 0.16);
        ctx.stroke();
      }
    ctx.restore();
  });
}
/** The kendama's ball: lacquered beech, two painted rings, its hole at the bottom. */
export function paintTama(ctx: Ctx) {
  cel(ctx, C(0, 0, 10), "#e63b2e", 2.6, () => {
    within(ctx, C(0, 0, 10));
    ctx.fillStyle = "#ff6a54";
    ctx.beginPath();
    ctx.ellipse(-2, -5.6, 6, 3, -0.3, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = "#fff4dc";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(0, -2, 10.6, 3, 0, 0, Math.PI);
    ctx.stroke();
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.ellipse(0, 1, 10.4, 3, 0, 0, Math.PI);
    ctx.stroke();
    ctx.fillStyle = "#e8c08a";
    ctx.beginPath();
    ctx.ellipse(0, 8.3, 3.1, 1.5, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "#4a160d";
    ctx.beginPath();
    ctx.ellipse(0, 8.5, 2.3, 1.05, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  });
  polish(ctx, 7.2, 1.7);
}
/** A steel ball (Newton's cradle): chrome, so it is mostly what it mirrors: sky, a dark horizon, the desk. */
export function paintSteel(ctx: Ctx) {
  cel(ctx, C(0, 0, 10), "#dfe7f0", 2.2, () => {
    within(ctx, C(0, 0, 10));
    circle(ctx, -1, -4.6, 6.6, "#f6f9fc");
    ctx.fillStyle = "#56627a";
    ctx.beginPath();
    ctx.moveTo(-10, 0.4);
    ctx.quadraticCurveTo(0, 4.6, 10, -0.4);
    ctx.lineTo(10, 3.4);
    ctx.quadraticCurveTo(0, 8, -10, 3.2);
    ctx.fill();
    ctx.fillStyle = "#b4a68f";
    ctx.beginPath();
    ctx.ellipse(0.6, 8.6, 6, 2, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  });
  arc(ctx, 0, 0, 7, 2, "#ffffff", Math.PI * 1.06, Math.PI * 1.36);
}
/** A lit poi head: a frosted ball, its lamp white hot inside, a net of ribs round it. The glow is the toy's. */
export function paintPoiHead(ctx: Ctx, colour: string) {
  circle(ctx, 0, 0, 10, colour);
  circle(ctx, -0.4, -0.4, 7.8, "rgba(255,255,255,0.45)");
  circle(ctx, -0.6, -0.6, 5.4, "#ffffff");
  ctx.strokeStyle = colour;
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  ctx.ellipse(0, 0, 3.6, 9.4, 0, 0, TAU);
  ctx.ellipse(0, 0, 9.4, 3.6, 0, 0, TAU);
  ctx.stroke();
  arc(ctx, 0, 0, 8.2, 1.2, "rgba(255,255,255,0.95)", Math.PI * 1.1, Math.PI * 1.4);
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

const IT_SHEET = RR(-11.4, -11.4, 22.8, 22.8, 4.6);
const IT_WELL = RR(-10.5, -10.5, 21, 21, 3.8);
const FILM = (c: Ctx) => {
  // Cut from the roll: two straight sides, two snipped by hand.
  c.moveTo(-11.4, -11);
  for (let i = 0; i <= 8; i++) c.lineTo(-11.4 + i * 2.85, i % 2 ? -11.5 : -10.9);
  c.lineTo(11.4, 11);
  for (let i = 8; i >= 0; i--) c.lineTo(-11.4 + i * 2.85, i % 2 ? 11.5 : 10.9);
  c.closePath();
};
export function paintWrapSheet(ctx: Ctx, silicone: boolean) {
  if (silicone) {
    // A thick soft tray: a raised rim, the four colours sunk inside it.
    cel(ctx, IT_SHEET, "#f3e6ff", 1.3);
    within(ctx, IT_WELL);
    for (let row = 0; row < 4; row++) {
      ctx.fillStyle = RAINBOW[row]!;
      ctx.fillRect(-12, -10.5 + row * 5.25, 24, 5.3);
    }
    ctx.fillStyle = "rgba(44,30,82,0.22)";
    ctx.fillRect(-12, -10.5, 24, 0.7);
    ctx.fillRect(-10.5, -10.5, 0.7, 21);
    ctx.restore();
    arc(ctx, -7, -7, 3.9, 0.6, "#ffffff", Math.PI * 1.05, Math.PI * 1.45);
    line(ctx, 0.6, "#ffffff", -6, -10.95, 5, -10.95);
    return;
  }
  cel(ctx, FILM, "rgba(188,220,240,0.9)", 0.7, () => {
    // Where the two films are welded, cell from cell.
    ctx.strokeStyle = "rgba(255,255,255,0.6)";
    ctx.lineWidth = 0.4;
    ctx.beginPath();
    for (let i = -1; i <= 1; i++) {
      ctx.moveTo(i * WRAP_GAP, -10.8);
      ctx.lineTo(i * WRAP_GAP, 10.8);
      ctx.moveTo(-11.2, i * WRAP_GAP);
      ctx.lineTo(11.2, i * WRAP_GAP);
    }
    ctx.stroke();
  });
  line(ctx, 0.5, "rgba(255,255,255,0.95)", -10.8, -9.8, -10.8, 6);
}
/** One full bubble in its own box (radius 10): a rolled foot, a dome of air, a window of light and its return. */
export function paintBlister(ctx: Ctx, colour: string | null) {
  circle(ctx, 0.5, 0.8, 10, colour ? "rgba(30,20,52,0.28)" : "rgba(92,142,176,0.55)");
  cel(ctx, C(0, 0, 9.4), colour ?? "#d6ecf8", 2.8, () => {
    circle(ctx, -1.6, -1.8, 6.6, colour ? "rgba(255,255,255,0.24)" : "rgba(255,255,255,0.65)");
  });
  polish(ctx, 6, 2);
}
/** And popped: a crumpled skin for the wrap, a dent for the silicone. */
export function paintPopped(ctx: Ctx, colour: string | null) {
  if (colour) {
    circle(ctx, 0, 0, 9.4, "rgba(30,20,52,0.34)");
    circle(ctx, 0.8, 1, 7.6, colour);
    circle(ctx, 0.8, 1, 7.6, "rgba(30,20,52,0.16)");
    arc(ctx, 0.4, 0.6, 7, 1.7, "rgba(255,255,255,0.45)", 0.25, Math.PI * 0.75);
    return;
  }
  circle(ctx, 0, 0, 9, "rgba(150,192,218,0.85)");
  ctx.fillStyle = "rgba(108,158,190,0.75)";
  ctx.beginPath();
  ctx.moveTo(-7, -2);
  ctx.lineTo(-1, 1);
  ctx.lineTo(-5, 6);
  ctx.moveTo(2, -7);
  ctx.lineTo(3, -0.6);
  ctx.lineTo(7.4, 1);
  ctx.fill();
  line(ctx, 1.2, "rgba(245,252,255,0.95)", -6.4, -2.6, -0.6, 0.6, -4.4, 5.4);
  line(ctx, 1.2, "rgba(245,252,255,0.95)", 1.4, -6.4, 2.4, -1, 7, 0.4);
  line(ctx, 1, "rgba(245,252,255,0.95)", 0, 1.2, 3, 5.6);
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

/** Turned from one piece of beech: a waist, a shoulder, a flared foot with its small cup. */
const KEN_BODY = (c: Ctx) => {
  c.moveTo(-1.5, -5);
  c.lineTo(1.5, -5);
  c.bezierCurveTo(1.9, -1, 1.1, 0.4, 1.3, 3);
  c.bezierCurveTo(1.5, 6, 1.5, 7, 2.5, 9.6);
  c.quadraticCurveTo(0, 11, -2.5, 9.6);
  c.bezierCurveTo(-1.5, 7, -1.5, 6, -1.3, 3);
  c.bezierCurveTo(-1.1, 0.4, -1.9, -1, -1.5, -5);
  c.closePath();
};
/** The crossbar: a deep bowl at each end, waisted where the body goes through. */
const KEN_CUPS = (c: Ctx) => {
  c.moveTo(-6.9, -6.7);
  c.bezierCurveTo(-4.6, -6.4, -4, -4.9, -2.2, -4.8);
  c.lineTo(2.2, -4.8);
  c.bezierCurveTo(3.6, -4.9, 4.2, -5.8, 6, -6);
  c.lineTo(6, -1);
  c.bezierCurveTo(4.2, -1.2, 3.6, -2.1, 2.2, -2.2);
  c.lineTo(-2.2, -2.2);
  c.bezierCurveTo(-4, -2.1, -4.6, -0.6, -6.9, -0.3);
  c.closePath();
};
/** The ken upright: spike at (0, -10.6), big cup at the left, small at the right (y -3.4), grip at (0, 4). */
export function paintKen(ctx: Ctx) {
  cel(ctx, KEN_BODY, "#dcae6c", 0.9, () => {
    line(ctx, 0.35, "#b98546", -0.5, -1, -0.3, 8.6);
    line(ctx, 0.35, "#b98546", 0.6, 1, 0.8, 8);
    ctx.fillStyle = "#3a8aec";
    ctx.fillRect(-2, 5.6, 4, 1.2);
    ctx.fillStyle = "#fff4dc";
    ctx.fillRect(-2, 7.1, 4, 0.5);
  });
  cel(ctx, P(-1.3, -4, 1.3, -4, 0.35, -10.8, -0.35, -10.8), "#eccb95", 0.6);
  cel(ctx, KEN_CUPS, "#c98d4c", 1.1, () => {
    line(ctx, 0.4, "#a56b31", -5, -4.4, 4.6, -4.2);
    line(ctx, 0.4, "#e5b77c", -5.4, -5.4, -3.4, -4.3);
  });
  // The bowls' mouths: a pale rim, the hollow.
  for (const [x, ry] of [
    [-6.8, 3.2],
    [6, 2.5],
  ] as const) {
    ctx.fillStyle = "#eccb95";
    ctx.beginPath();
    ctx.ellipse(x, -3.5, 1.05, ry, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "#85532a";
    ctx.beginPath();
    ctx.ellipse(x - 0.05, -3.5, 0.65, ry * 0.76, 0, 0, TAU);
    ctx.fill();
  }
}
const cupShape = (side: -1 | 1) => (c: Ctx) => {
  c.moveTo(side * 1, -1.7);
  c.bezierCurveTo(side * 3.4, -2, side * 4.6, -6.6, side * 8.6, -7.6);
  c.bezierCurveTo(side * 10.9, -4, side * 10.9, 4, side * 8.6, 7.6);
  c.bezierCurveTo(side * 4.6, 6.6, side * 3.4, 2, side * 1, 1.7);
  c.closePath();
};
const CUPS = [cupShape(-1), cupShape(1)] as const;
/** The diabolo, turned a little so one cup's mouth shows: two rubber bowls on a steel axle. `turn` rolls the stripe. */
export function paintDiabolo(ctx: Ctx, turn = 0) {
  const y = Math.sin(turn) * 5.6;
  for (const side of [-1, 1] as const)
    cel(ctx, CUPS[side < 0 ? 0 : 1], side < 0 ? "#f0553e" : "#3a8aec", 1.8, () => {
      if (Math.cos(turn) > 0)
        line(ctx, 1.3, "rgba(255,244,220,0.95)", side * 2.4, y * 0.3, side * 5, y * 0.75, side * 8, y);
    });
  // The right bowl's mouth: rim, hollow, and the axle's nut inside.
  ctx.fillStyle = "#7fb6ff";
  ctx.beginPath();
  ctx.ellipse(8.9, 0, 2.3, 7.6, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = "#1f55a8";
  ctx.beginPath();
  ctx.ellipse(9.1, 0, 1.7, 6.6, 0, 0, TAU);
  ctx.fill();
  circle(ctx, 8.7, 0, 1, "#cfd6e0");
  cel(ctx, RR(-1.7, -1.7, 3.4, 3.4, 0.8), "#b9c2cf", 0.7);
}
/** A diabolo stick: string at (0, -9), grip at (0, 7). */
export function paintStick(ctx: Ctx) {
  line(ctx, 1.5, "#c99a5c", 0, -8, 0, 3);
  line(ctx, 0.5, "#f0d2a0", -0.35, -7.6, -0.35, 2.4);
  line(ctx, 1.9, "#b9c2cf", 0, -8.9, 0, -7.9);
  line(ctx, 2.7, "#2f3a4d", 0, 3, 0, 9.2);
  for (let i = 0; i < 4; i++) line(ctx, 0.5, "#f0553e", -1.1, 4 + i * 1.5, 1.1, 3.4 + i * 1.5);
}
/** The cradle's frame, wires left out; the balls hang at y 4.6 from the rail at y -9. */
export const CRADLE = { rail: -9, ball: 4.4, r: 1.75, gap: 3.5 } as const;
export function paintCradleFrame(ctx: Ctx) {
  // The far hoop of chrome tube, then a lacquered base with its plate, then the near hoop.
  ctx.lineJoin = "round";
  line(ctx, 0.8, "#8792a3", -9.2, 7.6, -9.2, -10, 9.2, -10, 9.2, 7.6);
  cel(ctx, [RR(-11.6, 8.4, 23.2, 2.9, 0.8), P(-10.6, 7, 10.6, 7, 11.4, 9, -11.4, 9)], "#4a2f28", 0.8, () => {
    ctx.fillStyle = "#6e463b";
    ctx.beginPath();
    P(-10.6, 7, 10.6, 7, 11.4, 8.4, -11.4, 8.4)(ctx);
    ctx.fill();
    ctx.fillStyle = "#e8b53c";
    ctx.fillRect(-2.6, 9, 5.2, 1.6);
    drawParadiseMark(ctx, 0, 9.8, 1.2, "#7a4a12");
  });
  line(ctx, 1.4, "#9fabbb", -10.2, 8, -10.2, -9, 10.2, -9, 10.2, 8);
  line(ctx, 0.5, "#ffffff", -10.5, 7, -10.5, -9.2, 9.6, -9.3);
  ctx.lineJoin = "miter";
}
/** A length of bamboo from (x, y) to (tx, ty): the cane, light down one side, a swollen joint every so often. */
function cane(ctx: Ctx, w: number, x: number, y: number, tx: number, ty: number, joints: number) {
  line(ctx, w, "#b98532", x, y, tx, ty);
  line(ctx, w * 0.35, "#eccb7a", x - w * 0.18, y, tx - w * 0.18, ty);
  for (let i = 1; i <= joints; i++) {
    const k = i / (joints + 1);
    const jx = x + (tx - x) * k;
    const jy = y + (ty - y) * k;
    circle(ctx, jx, jy, w * 0.62, "#8a5a20");
    circle(ctx, jx - w * 0.12, jy - w * 0.12, w * 0.4, "#d9ab55");
  }
}
/** The angklung's bamboo frame, lashed with red rattan; its three tubes swing (`paintTube`). */
export function paintAngklungFrame(ctx: Ctx) {
  cane(ctx, 1.4, -10, -10.8, -10, 9, 3);
  cane(ctx, 1.4, 10, -4.6, 10, 9, 2);
  cane(ctx, 1.2, -10.6, -8.8, 10.6, -2.5, 3);
  cane(ctx, 1, -10, 3.2, 10, 3.2, 0);
  // The foot: one fat tube, open at both ends, the slots its tubes knock in.
  cel(ctx, RR(-11.6, 7.4, 23.2, 3.4, 1.6), "#cf9a45", 1, () => {
    ctx.fillStyle = "#7a4c18";
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.ellipse(TUBES[i]!.x, 8.3, 2.3, 0.55, 0, 0, TAU);
      ctx.fill();
    }
    line(ctx, 0.5, "#f2d490", -10.4, 9.4, 10, 9.4);
  });
  ctx.fillStyle = "#7a4c18";
  ctx.beginPath();
  ctx.ellipse(-11.2, 9.1, 0.55, 1.2, 0, 0, TAU);
  ctx.fill();
  for (const [x, y] of [
    [-10, 8.2],
    [10, 8.2],
    [-10, -8.6],
    [10, -2.7],
  ] as const)
    for (let i = -1; i <= 1; i++)
      line(ctx, 0.6, i ? "#b93427" : "#f0604b", x - 1.1, y + i * 0.65 + 0.2, x + 1.1, y + i * 0.65 - 0.2);
}
/** Tube `i` (0 long .. 2 short), hanging from (0, 0). */
export const TUBES = [
  { x: -5.4, y: -7, h: 14 },
  { x: 0.4, y: -5.2, h: 12 },
  { x: 5.8, y: -3.6, h: 10 },
] as const;
/** Tuned by cutting: the upper half is pared to a tongue, the lower left whole to ring. */
const TUBE_SHAPES = TUBES.map(({ h }) => (c: Ctx) => {
  c.moveTo(-1.9, 0.8);
  c.quadraticCurveTo(-1.9, 0, -1.1, 0);
  c.lineTo(0.1, 0);
  c.quadraticCurveTo(0.7, 0, 0.6, 1);
  c.lineTo(0.5, h * 0.4);
  c.quadraticCurveTo(0.6, h * 0.52, 1.9, h * 0.54);
  c.lineTo(1.9, h - 0.6);
  c.quadraticCurveTo(0, h + 0.5, -1.9, h - 0.6);
  c.closePath();
});
export function paintTube(ctx: Ctx, i: number) {
  const { h } = TUBES[i]!;
  cel(ctx, TUBE_SHAPES[i]!, "#e9bf62", 1, () => {
    ctx.fillStyle = "#f8dd98";
    ctx.fillRect(-1.3, 0.6, 0.6, h - 1.6);
    // The hollow where the tongue ends, and the joint.
    ctx.fillStyle = "#8a5a20";
    ctx.beginPath();
    ctx.ellipse(1, h * 0.55, 1, 0.55, 0.2, 0, TAU);
    ctx.fill();
    ctx.fillRect(-1.9, h * 0.72, 3.8, 0.45);
    ctx.fillStyle = "#c9943c";
    ctx.fillRect(-1.9, h * 0.72 + 0.45, 3.8, 0.4);
  });
  line(ctx, 0.7, "#e0513e", -0.6, -1.2, -0.6, 0.9);
}
const CONE = P(-6.2, -7, 6.2, -7, 1.6, 7.8, -1.6, 7.8);
/** The popper: mouth at (0, -8), cord at (0, 9). `open` once it has gone off. */
export function paintPopper(ctx: Ctx, open = false) {
  cel(ctx, CONE, "#8a5cf0", 1.6, () => {
    within(ctx, CONE);
    // Foil wound round the card on the slant, each turn with a bright edge.
    for (let i = 0; i < 4; i++) {
      const y = -5.4 + i * 4.2;
      ctx.fillStyle = i % 2 ? "#ffd23f" : "#f04e8f";
      ctx.beginPath();
      ctx.moveTo(-8, y);
      ctx.quadraticCurveTo(0, y + 1.6, 8, y - 3);
      ctx.lineTo(8, y - 0.8);
      ctx.quadraticCurveTo(0, y + 3.8, -8, y + 2.2);
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.7)";
      ctx.lineWidth = 0.35;
      ctx.beginPath();
      ctx.moveTo(-8, y);
      ctx.quadraticCurveTo(0, y + 1.6, 8, y - 3);
      ctx.stroke();
    }
    ctx.restore();
  });
  cel(ctx, RR(-2, 6.6, 4, 2, 0.6), "#e8b53c", 0.5);
  // A gold rim, and the paper lid with its star, or the empty tube.
  ctx.fillStyle = "#e8b53c";
  ctx.beginPath();
  ctx.ellipse(0, -7, 6.7, 2.2, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = open ? "#33205f" : "#fff4dc";
  ctx.beginPath();
  ctx.ellipse(0, -7.15, 5.7, 1.65, 0, 0, TAU);
  ctx.fill();
  if (open) {
    // Torn paper standing round the mouth.
    ctx.fillStyle = "#fff4dc";
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const x = -5 + i * 2;
      const y = -7.1 - Math.sqrt(1 - (x / 6) ** 2) * 1.5;
      ctx.moveTo(x - 0.8, y + 0.3);
      ctx.lineTo(x + (i % 2 ? 0.5 : -0.4), y - 1.7);
      ctx.lineTo(x + 0.8, y + 0.3);
    }
    ctx.fill();
  } else {
    ctx.fillStyle = "#f04e8f";
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU - Math.PI / 2;
      const r = i % 2 ? 1.2 : 2.8;
      const x = Math.cos(a) * r * 1.2;
      const y = -7.15 + Math.sin(a) * r * 0.42;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.fill();
  }
  line(ctx, 0.7, "#e6d6ae", 0, 8.4, 0.6, open ? 9 : 10.6);
  if (!open) arc(ctx, 0.6, 11.4, 0.8, 0.6, "#f04e8f", 0, TAU);
}

const BLOB = (c: Ctx) => {
  c.moveTo(-10.4, 7.6);
  c.bezierCurveTo(-11.4, 5.6, -9.4, 5, -8.9, 2.6);
  c.bezierCurveTo(-8, -3.4, -5.4, -7.2, -0.6, -7.2);
  c.bezierCurveTo(5, -7.2, 7.8, -3.2, 8.7, 2.4);
  c.bezierCurveTo(9.2, 5, 11.4, 5.4, 10.6, 7.6);
  c.bezierCurveTo(9.8, 9.6, 6.6, 8.6, 4.8, 9);
  c.bezierCurveTo(2.4, 9.6, 1, 8.6, -1.4, 8.9);
  c.bezierCurveTo(-4.6, 9.4, -9.4, 9.8, -10.4, 7.6);
  c.closePath();
};
/** Slime in one blob, sitting on (0, 8): see-through, bubbles caught in it, a wet shine and a sleepy face. */
export function paintSlime(ctx: Ctx) {
  cel(ctx, BLOB, SLIME, 2.2, () => {
    ctx.fillStyle = "#9df08a";
    ctx.beginPath();
    ctx.ellipse(-1.8, -1.8, 5.4, 4.4, -0.4, 0, TAU);
    ctx.fill();
    for (const [x, y, r] of [
      [6, 3.6, 0.9],
      [4.4, 6, 0.55],
      [-6.6, 4.6, 0.75],
      [5.2, -1.6, 0.5],
    ] as const) {
      circle(ctx, x, y, r, "#d2ffc0");
      circle(ctx, x + r * 0.25, y + r * 0.25, r * 0.6, "#83e378");
    }
    slimeFace(ctx, -0.2, 1, 1);
  });
  line(ctx, 1.5, "rgba(255,255,255,0.92)", -6, -1.6, -4.2, -4.6);
  circle(ctx, -2.4, -5.7, 0.7, "rgba(255,255,255,0.92)");
  arc(ctx, 6.4, 6, 2.6, 0.6, "rgba(255,255,255,0.6)", 0.1, 1.1);
}
export const SLIME = "#5fd45c";
export function slimeFace(ctx: Ctx, x: number, y: number, k: number) {
  for (const s of [-1, 1] as const) {
    circle(ctx, x + s * 3 * k, y, 1.35 * k, "#1c4727");
    circle(ctx, x + s * 3 * k - 0.4 * k, y - 0.5 * k, 0.45 * k, "#ffffff");
    ctx.fillStyle = "rgba(255,120,130,0.5)";
    ctx.beginPath();
    ctx.ellipse(x + s * 5 * k, y + 1.8 * k, 1.1 * k, 0.6 * k, 0, 0, TAU);
    ctx.fill();
  }
  arc(ctx, x, y + 1 * k, 1.7 * k, 0.9 * k, "#1c4727", 0.3, Math.PI - 0.3);
}

/** A brass bekel seed: a little spool with a bead on each end, about 5 units across. */
export function paintSeed(ctx: Ctx) {
  cel(ctx, RR(-1.7, -0.75, 3.4, 1.5, 0.5), "#c98f1c", 0.4);
  cel(ctx, [E(-1.8, 0, 1, 1.75), E(1.8, 0, 1, 1.75)], "#efb832", 0.55);
  circle(ctx, -2.4, 0, 0.55, "#ffe18a");
  circle(ctx, 2.6, 0, 0.55, "#d9a026");
  line(ctx, 0.35, "#fff3c4", -2, -1, -1.6, -1.2);
}

// ---------------------------------------------------------------------------------------------
// Stills
// ---------------------------------------------------------------------------------------------

/** Cotton string that shows on a light tile and a dark one. */
const STRING = "#cdb98a";
/** A curl of paper streamer. */
const streamer = (ctx: Ctx, colour: string, x: number, y: number, way: number) => {
  ctx.strokeStyle = colour;
  ctx.lineWidth = 0.9;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.bezierCurveTo(x + way * 3, y - 1.4, x - way, y - 3, x + way * 2, y - 4);
  ctx.bezierCurveTo(x + way * 4, y - 4.8, x + way, y - 6, x + way * 3.4, y - 6.6);
  ctx.stroke();
};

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
    line(ctx, 0.9, STRING, -5.4, 5, 0, -8, 5.4, 5);
    arc(ctx, 0, -9.4, 1.8, 1.4, "#e0a014", 0, TAU);
    arc(ctx, -0.1, -9.5, 1.8, 0.8, "#ffdc6b", 0, TAU);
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
    line(ctx, 0.7, STRING, -10.4, -9.2, 0, 2.6, 10.4, -9.2);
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
    ctx.strokeStyle = STRING;
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(3.4, -3);
    ctx.quadraticCurveTo(-9, -6, -6, 3);
    ctx.stroke();
    at(ctx, -5.8, 5.4, 0.48, () => paintTama(ctx));
  },
  "newtons-cradle"(ctx) {
    ctx.save();
    ctx.translate(-0.7, 0);
    ctx.scale(0.92, 0.92);
    paintCradleFrame(ctx);
    for (let i = 0; i < 5; i++) {
      const x = (i - 2) * CRADLE.gap;
      const a = i === 4 ? 0.42 : 0;
      const len = CRADLE.ball - CRADLE.rail;
      const bx = x + Math.sin(a) * len;
      const by = CRADLE.rail + Math.cos(a) * len;
      line(ctx, 0.45, "#8d97a6", x, CRADLE.rail, bx, by);
      at(ctx, bx, by, CRADLE.r / 10, () => paintSteel(ctx));
    }
    ctx.restore();
  },
  "walkie-talkie"(ctx) {
    ctx.save();
    ctx.rotate(0.12);
    paintHt(ctx);
    ctx.restore();
  },
  "party-popper"(ctx) {
    ctx.save();
    ctx.rotate(0.5);
    ctx.translate(0, 2);
    paintPopper(ctx);
    ctx.restore();
    streamer(ctx, "#f04e8f", 0.6, -5.4, -1);
    streamer(ctx, "#ffb92e", 7.6, -3.6, 1);
    for (const [x, y, colour, a] of [
      [6.2, -10.4, "#3cb2e6", 0.4],
      [2.2, -9.2, "#3fae62", -0.5],
      [10.6, -1.4, "#8a5cf0", 0.9],
      [9.4, -8, "#f04e8f", 0.2],
    ] as const) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(a);
      ctx.fillStyle = colour;
      ctx.fillRect(-0.9, -0.6, 1.8, 1.2);
      ctx.restore();
    }
  },
};
