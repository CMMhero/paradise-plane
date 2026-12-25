import { celShade, lighten, oval, setLite, SIDES, stroke, TAU } from "./figure-pets-kit";
import { ribbon, ribX, ribY, soft } from "./figure-pets-shapes";
import { beating, feathered, veined, type Wing } from "./figure-pets-wings";
import { scaleOf } from "./critter-art";
import { stamp, stamping } from "./critter-stamps";
import { clamp, clamp01, lerp } from "./procedural";

/**
 * The garden's small life, each drawn as its own kind: songbirds, frogs, butterflies, bees and the pond's koi.
 * Where they are and what they do is birds.ts and critters.ts. Light comes from the upper left, as everywhere:
 * a shade step under, the colour over it, and the marks a species is known by.
 */

type Ctx = CanvasRenderingContext2D;
const INK = "#1d1a1c";

// ---------------------------------------------------------------------------------------------
// Songbirds

/** Side on, facing right, in units of the body: breast full before, the back running down into the rump. */
const BODY = [
  1.5, -1.5, 2.7, -0.2, 2.5, 1.5, 1, 2.45, -0.9, 2.1, -2.7, 0.9, -3.9, -0.1, -3.3, -0.95, -1.6, -1.55, 0.2, -2.05,
] as const;
const BREAST = [2.2, -0.5, 2.75, 0.5, 2.3, 1.75, 0.8, 2.4, -0.9, 1.9, -1.5, 1.3, 0.2, 0.9, 1.2, -0.1] as const;
const SKULL = [
  -1.9, 0.2, -1.75, -1.1, -0.7, -1.95, 0.6, -1.9, 1.5, -1, 1.75, 0.1, 1.2, 1.2, 0.1, 1.9, -1.3, 1.7,
] as const;

type Songbird = {
  back: string;
  belly: string;
  /** The breast, where it is another colour than the belly. */
  breast?: string;
  cap: string;
  cheek: string;
  /** A stripe through the eye, a bib under the bill. */
  stripe?: string;
  bib?: string;
  wing: string;
  /** The bar across its shut wing. */
  bar: string;
  tail: string;
  /** The outer feathers of its tail. */
  edge?: string;
  bill: string;
  legs: string;
  long: number;
};
const SPARROW: Songbird = {
  back: "#a5713f",
  belly: "#e9dcc4",
  cap: "#8a4a26",
  cheek: "#f3ebdc",
  stripe: "#2d211b",
  bib: "#2d211b",
  wing: "#7b4c29",
  bar: "#f1e5cd",
  tail: "#5d4431",
  bill: "#3c3430",
  legs: "#c08a72",
  long: 1,
};
const ROBIN: Songbird = {
  back: "#8a7f6c",
  belly: "#efe9dc",
  breast: "#e4682f",
  cap: "#8a7f6c",
  cheek: "#e4682f",
  wing: "#776a55",
  bar: "#a3967f",
  tail: "#6a5d4a",
  bill: "#4a3f38",
  legs: "#8a5a44",
  long: 0.95,
};
const TIT: Songbird = {
  back: "#7fa05a",
  belly: "#f6d548",
  cap: "#3f86d0",
  cheek: "#fbfaf4",
  stripe: "#27406f",
  bib: "#27406f",
  wing: "#3f7cc0",
  bar: "#f7f8f4",
  tail: "#3a70b0",
  bill: "#39404c",
  legs: "#66788e",
  long: 0.95,
};
const MAGPIE_ROBIN: Songbird = {
  back: "#2d3140",
  belly: "#f7f5ee",
  breast: "#2d3140",
  cap: "#2d3140",
  cheek: "#2d3140",
  wing: "#23262f",
  bar: "#fbfaf6",
  tail: "#23262f",
  edge: "#f7f5ee",
  bill: "#22242b",
  legs: "#3c3a40",
  long: 1.45,
};
/** Two sparrows and a robin; a tit and a magpie robin; a tit on its own. */
const SONGBIRDS: readonly Songbird[] = [SPARROW, ROBIN, TIT, SPARROW, MAGPIE_ROBIN, TIT];

const SPREAD: Wing = {
  arm: 1.5,
  fore: 2.1,
  hand: 1.2,
  prim: [6, 5, 0.72],
  sec: [5, 3.3, 0.8],
  thick: 0.72,
  high: 0.62,
  slots: 0.6,
};

export type SongbirdView = {
  /** Up in the air, 0..1; its wings' beat (radians) and how hard; its tail spread to brake; the bank of a turn. */
  air: number;
  beat: number;
  flap: number;
  fan: number;
  bank: number;
  /** The body's slope, nose down positive, and the tail's flick. */
  slope: number;
  flick: number;
  squash: number;
  fluff: number;
  /** Head: turned (-1..1), pecking, stretched up, eye shut. */
  look: number;
  peck: number;
  alert: number;
  shut: boolean;
  legs: number;
  feet: number;
};

/** Songbird `i` with the middle of its body at the origin and its perch `legs` below, facing right. */
export function drawSongbird(c: Ctx, i: number, v: SongbirdView): void {
  const b = SONGBIRDS[i % SONGBIRDS.length]!;
  const { air, peck } = v;
  const small = scaleOf(c) < 1.6;
  setLite(small);
  c.lineCap = "round";
  c.lineJoin = "round";
  // Legs: shin back to the heel, foot forward, three toes round the perch. Tucked in flight, thrown out to land.
  if (air < 0.55 || v.feet > 0.1) {
    const out = air * v.feet * 1.7;
    c.strokeStyle = b.legs;
    c.lineWidth = 0.55;
    c.beginPath();
    for (const s of SIDES) {
      const x = 0.1 + s * 0.8;
      const fx = x + 0.3 + out;
      const fy = v.legs - out * 0.5 + s * 0.22;
      c.moveTo(x - 0.35, 1.5);
      c.lineTo(x - 0.75 + out * 0.6, lerp(1.6, fy, 0.55));
      c.lineTo(fx, fy);
      c.moveTo(fx - 0.5, fy + 0.02);
      c.lineTo(fx + 0.72, fy + 0.06);
    }
    c.stroke();
  }
  c.save();
  c.rotate(v.slope);
  const puff = 1 + v.fluff * 0.14;
  const flat = lerp(1, 0.8, air) * (1 - v.squash * 0.07) * puff;

  const beat = beating(1, v.beat, v.flap);
  if (v.flap < 1) beat.up = lerp(-0.12, beat.up, clamp01(v.flap * 1.4));
  const spread = (far: boolean) => {
    c.save();
    c.translate(far ? 0.9 : 0.5, far ? -1.1 : -0.7);
    // The far one shows a little ahead and higher; a turn tips both.
    c.rotate((far ? 0.16 : -0.1) + v.bank * 0.3);
    c.scale(air * (far ? 0.9 : 1), air * (far ? 0.92 : 1) * (1 + v.bank * (far ? 0.2 : -0.2)));
    const tone = far ? celShade(b.wing, 0.22) : b.wing;
    feathered(c, SPREAD, beat, celShade(tone, 0.12), tone, far ? celShade(b.back, 0.2) : b.bar, tone);
    c.restore();
  };
  if (air > 0.05) spread(true);

  // The tail: long flat feathers out of the rump, shut to a blade or fanned to brake.
  c.save();
  c.translate(-3, -0.3);
  c.rotate(-0.06 + v.flick * 0.3 * (1 - air));
  const fan = 0.05 + v.fan * 0.3;
  const long = 4 * b.long;
  for (let n = small ? 2 : 0; n < 3; n++) {
    for (const s of n === 2 ? [0] : SIDES) {
      c.save();
      c.rotate(s * fan * (2 - n));
      c.fillStyle = n === 0 && b.edge ? b.edge : n === 2 ? b.tail : celShade(b.tail, 0.16);
      c.beginPath();
      c.moveTo(0.8, -0.65);
      c.quadraticCurveTo(-long * 0.5, -0.75, -long + 0.25, -0.62);
      c.quadraticCurveTo(-long - 0.25, 0, -long + 0.1, 0.55);
      c.quadraticCurveTo(-long * 0.5, 0.7, 0.8, 0.75);
      c.fill();
      c.restore();
    }
  }
  c.restore();

  // Body: shade, coat, breast. The neck runs up into the head wherever that is.
  const hx = lerp(2.05 - v.fluff * 0.2, 2.9, air) + peck * 1.5;
  const hy = lerp(-2.75 - v.alert * 1.3 + v.squash * 0.5 + v.fluff * 0.5, -0.95, air) + peck * 2.9;
  const neck = (fill: string, w: number, dy: number) => {
    c.strokeStyle = fill;
    c.lineWidth = w;
    c.beginPath();
    c.moveTo(0.9, -0.2 + dy);
    c.quadraticCurveTo(lerp(1.5, hx, 0.5), lerp(-1, hy, 0.5) + dy, hx - 0.2, hy + 0.3 + dy);
    c.stroke();
  };
  const dark = celShade(b.back, 0.24);
  if (!small) soft(c, celShade(b.belly, 0.2), BODY, 0, 0.12, 1.02 * puff, 1.03 * flat);
  neck(b.breast ? celShade(b.breast, 0.16) : dark, 3.1, 0.1);
  soft(c, b.back, BODY, -0.08, -0.1, 0.98 * puff, 0.96 * flat);
  neck(b.back, 2.9, -0.1);
  soft(c, b.belly, BREAST, -0.05, -0.02, puff, 0.98 * flat);
  if (b.breast) {
    // A bib of colour from the throat down over the breast.
    c.fillStyle = b.breast;
    c.beginPath();
    c.moveTo(hx - 0.7, hy + 0.6);
    c.quadraticCurveTo(0.7, 0, 0.9, 1.1 * flat);
    c.quadraticCurveTo(1.7, 1.75 * flat, 2.45, 0.9 * flat);
    c.quadraticCurveTo(3, -0.3, hx + 1.1, hy + 0.9);
    c.closePath();
    c.fill();
  }
  if (!small && b === SPARROW) {
    // Streaks down the back.
    c.strokeStyle = "#5a3a22";
    c.lineWidth = 0.34;
    c.beginPath();
    for (let n = 0; n < 4; n++) {
      c.moveTo(0.5 - n * 0.75, -1.75 + n * 0.16);
      c.lineTo(-0.3 - n * 0.75, -1.4 + n * 0.2);
    }
    c.stroke();
  }

  // The shut wing: shoulder, a pale bar, long feathers laid one over the next to a point past the rump.
  if (air < 0.95) {
    c.save();
    c.globalAlpha *= 1 - air;
    c.translate(0.9, -0.75 + v.fluff * 0.2);
    c.rotate(0.13 - v.fluff * 0.06);
    for (let n = small ? 2 : 0; n < 3; n++) {
      c.fillStyle = n === 2 ? b.wing : celShade(b.wing, 0.3 - n * 0.14);
      c.beginPath();
      const l = 5.7 - n * 0.75;
      const d = 1.65 - n * 0.42;
      c.moveTo(0, -0.7);
      c.bezierCurveTo(-1.8, -1.25, -l * 0.7, -0.5, -l, 0.35 + d * 0.12);
      c.bezierCurveTo(-l * 0.7, d + 0.25, -1.2, d + 0.7, 0.05, d * 0.72);
      c.closePath();
      c.fill();
    }
    if (!small) {
      c.strokeStyle = b.bar;
      c.lineWidth = 0.5;
      c.beginPath();
      c.moveTo(-1.55, -0.75);
      c.quadraticCurveTo(-1.95, 0.3, -1.3, 1.25);
      c.stroke();
      c.strokeStyle = celShade(b.wing, 0.34);
      c.lineWidth = 0.26;
      c.beginPath();
      c.moveTo(-2.1, 0.15);
      c.lineTo(-4.5, 0.4);
      c.moveTo(-2, 0.75);
      c.lineTo(-4, 0.8);
      c.stroke();
    }
    c.restore();
  } else if (air > 0.05) c.globalAlpha *= 1;
  if (air > 0.05) spread(false);

  // The head keeps level whatever the body does.
  c.translate(hx, hy);
  c.rotate(-v.slope * 0.8 + peck * 0.55);
  c.scale(puff * 0.98, puff * 0.98);
  const turned = 1 - Math.abs(v.look) * 0.5;
  const gone = v.look < -0.55;
  bill(c, b, turned, peck);
  if (!small) soft(c, celShade(b.cap, 0.24), SKULL, 0, 0.08, 1.03);
  soft(c, b.cap, SKULL, -0.06, -0.08, 0.98);
  if (!gone) {
    const x = v.look * 0.35;
    // Cheek, bib, the stripe through the eye.
    c.fillStyle = b.cheek;
    c.beginPath();
    c.moveTo(1.5 * turned + x * 0.4, -0.05);
    c.bezierCurveTo(1 * turned, 0.95, 0.4, 1.7, -0.7, 1.5);
    c.bezierCurveTo(-1.6, 1.15, -1.45, 0.1, -0.7, -0.15);
    c.bezierCurveTo(0.1, -0.45, 0.9, -0.5, 1.5 * turned + x * 0.4, -0.05);
    c.fill();
    if (b.cheek === "#e4682f") oval(c, 0.95 * turned, -0.75, 0.85, 0.75, b.cheek);
    if (b.bib) {
      c.fillStyle = b.bib;
      c.beginPath();
      c.moveTo(1.7 * turned, 0.35);
      c.quadraticCurveTo(1.5, 1.7, 0.4, 1.95);
      c.quadraticCurveTo(0.5, 1.1, 0.95 * turned, 0.4);
      c.closePath();
      c.fill();
    }
    if (b.stripe) stroke(c, b.stripe, 0.62, 1.5 * turned, -0.28, -0.2 + x, -0.42, -1.65, -0.05);
    const ex = 0.62 * turned + x * 0.6;
    if (v.shut) stroke(c, INK, 0.35, ex - 0.45, -0.4, ex + 0.45, -0.4);
    else {
      if (!small) oval(c, ex, -0.42, 0.72, 0.72, lighten(b.stripe ?? b.cap, 0.16));
      oval(c, ex, -0.42, 0.55, 0.57, INK);
      oval(c, ex + 0.17, -0.63, 0.19, 0.19, "#ffffff");
    }
  }
  c.restore();
  setLite(false);
}

/** Two halves to a point: a finch's short cone or a fine pick. */
function bill(c: Ctx, b: Songbird, turned: number, open: number) {
  const x0 = 1.25 * turned;
  const l = (b === SPARROW ? 1.5 : 1.75) * (0.55 + 0.45 * turned);
  const h = b === SPARROW ? 0.62 : 0.42;
  c.fillStyle = celShade(b.bill, 0.25);
  c.beginPath();
  c.moveTo(x0, 0.1);
  c.lineTo(x0 + l * 0.92, 0.28 + open * 0.18);
  c.lineTo(x0, h + 0.25);
  c.fill();
  c.fillStyle = b.bill;
  c.beginPath();
  c.moveTo(x0, -h * 0.75);
  c.quadraticCurveTo(x0 + l * 0.6, -h * 0.55, x0 + l, 0.25);
  c.lineTo(x0, 0.32);
  c.fill();
}

// ---------------------------------------------------------------------------------------------
// Butterflies

type WingShape = { fore: string; hind: string; rim: string; spot: string };
/** A monarch, a pink swallowtail, a morpho, a brimstone. */
const BUTTERFLIES: readonly WingShape[] = [
  { fore: "#f28c28", hind: "#f5a444", rim: "#2b1d18", spot: "#fff4e2" },
  { fore: "#ee86ae", hind: "#f6adc8", rim: "#7a2c50", spot: "#fff0f6" },
  { fore: "#3f8df0", hind: "#69adf8", rim: "#17294f", spot: "#e6f4ff" },
  { fore: "#f6e04e", hind: "#f9ea84", rim: "#a98a1e", spot: "#f08a30" },
];

/** Butterfly `i` from above, its head up the screen; `open` 0 shut .. 1 flat, `air` 0 settled .. 1 flying. */
export function drawWings(c: Ctx, i: number, open: number, t: number): void {
  const w = BUTTERFLIES[i % BUTTERFLIES.length]!;
  const small = scaleOf(c) < 1.7;
  c.lineCap = "round";
  for (const s of SIDES) {
    c.save();
    // Shut, the wings stand over its back: the near one shows edge on, the far one behind.
    c.scale(s * (0.14 + 0.86 * open), 1);
    c.rotate((1 - open) * -0.22);
    const lit = s < 0 ? 0 : 0.14;
    // Hind wing: round, with a tail on the swallowtail; then the long fore wing over it.
    for (let pass = 0; pass < 2; pass++) {
      const k = pass ? 0.8 : 1;
      c.fillStyle = pass ? celShade(w.hind, lit + 0.02) : w.rim;
      c.beginPath();
      c.moveTo(0.25, 0.1);
      c.bezierCurveTo(1.9 * k, 0.1, 3.5 * k, 0.5 * k, 3.1 * k, 1.9 * k);
      if (i % 4 === 1 && !pass) c.lineTo(2.6, 4.1);
      c.bezierCurveTo(2.7 * k, 3.1 * k, 1.3 * k, 3.3 * k, 0.25, 1.4);
      c.closePath();
      c.fill();
    }
    for (let pass = 0; pass < 2; pass++) {
      const k = pass ? 0.8 : 1;
      c.fillStyle = pass ? celShade(w.fore, lit) : w.rim;
      c.beginPath();
      c.moveTo(0.2, -0.9);
      c.bezierCurveTo(1.2 * k, -2.6 * k, 3.3 * k, -3.9 * k, 4.5 * k, -3.3 * k);
      c.bezierCurveTo(4.9 * k, -2.5 * k, 4 * k, -0.5 * k, 2.7 * k, 0.35 * k);
      c.bezierCurveTo(1.7 * k, 0.65 * k, 0.8, 0.5, 0.2, 0.3);
      c.closePath();
      c.fill();
    }
    if (!small) {
      // Veins from the root, and pale spots along the rim.
      c.strokeStyle = w.rim;
      c.lineWidth = 0.18;
      c.beginPath();
      c.moveTo(0.4, -0.6);
      c.quadraticCurveTo(2, -1.9, 3.5, -2.3);
      c.moveTo(0.4, -0.4);
      c.quadraticCurveTo(1.8, -1, 3, -0.9);
      c.moveTo(0.4, 0.5);
      c.quadraticCurveTo(1.5, 1, 2.3, 1.7);
      c.stroke();
      for (const [x, y, r] of [
        [3.95, -2.9, 0.26],
        [4, -2.05, 0.24],
        [3.45, -1.15, 0.22],
        [2.75, 1.35, 0.24],
        [2.25, 2.3, 0.22],
      ] as const)
        oval(c, x, y, r, r, w.spot);
    }
    c.restore();
  }
  // Head, thorax and a slim body in rings; the feelers end in a knob.
  oval(c, 0, 0.95, 0.42, 1.65, "#2f231d");
  oval(c, 0, -0.75, 0.62, 0.95, "#4a372d");
  oval(c, 0, -1.9, 0.5, 0.48, "#2f231d");
  const twitch = t > 0 ? Math.sin(t / 340 + i) * 0.18 : 0;
  c.strokeStyle = "#2f231d";
  c.lineWidth = 0.2;
  c.beginPath();
  for (const s of SIDES) {
    c.moveTo(s * 0.2, -2.2);
    c.quadraticCurveTo(s * 0.5, -3.2, s * (1.25 + twitch), -3.9);
  }
  c.stroke();
  for (const s of SIDES) oval(c, s * (1.25 + twitch), -3.95, 0.24, 0.24, "#2f231d");
}

// ---------------------------------------------------------------------------------------------
// Bees

const ABDOMEN = [-0.2, -1.5, 0.9, -1.1, 1.15, 0.2, 0.5, 1.35, -1.2, 1.35, -2.6, 0.65, -3.1, 0, -2.2, -1] as const;

/** A bumblebee facing right, hanging in the air on a blur of wings. `beat` is the clock, 0 at rest. */
export function drawBumble(c: Ctx, t: number, i: number, drift: number): void {
  const small = scaleOf(c) < 1.7;
  c.lineCap = "round";
  const buzz = t > 0 ? Math.sin(t / 17 + i) : 0.3;
  const wing = (fill: string, x: number, k: number) => {
    c.save();
    c.translate(x, -1);
    veined(c, 0.95 + buzz * 0.4, 3.6 * k, 1.35 * k, fill, "rgba(110,130,160,0.55)");
    veined(c, 0.35 + buzz * 0.3, 2.5 * k, 1 * k, fill, "rgba(110,130,160,0.45)");
    c.restore();
  };
  wing("rgba(205,226,244,0.6)", 1.1, 0.92);
  if (!small) {
    // Legs trailing.
    c.strokeStyle = "#2a2320";
    c.lineWidth = 0.32;
    c.beginPath();
    for (const x of [-0.6, 0.3, 1.1]) {
      c.moveTo(x, 0.9);
      c.quadraticCurveTo(x - 0.1, 1.8, x - 0.6 - drift * 0.5, 2.2);
    }
    c.stroke();
  }
  // Abdomen: gold, two dark bands, a pale tip.
  soft(c, "#c8901f", ABDOMEN, -0.4, 0.15, 1, 0.98);
  c.save();
  soft(c, "#f5bd2c", ABDOMEN, -0.45, -0.05, 0.96, 0.9);
  c.clip();
  c.fillStyle = "#2a2320";
  c.beginPath();
  c.ellipse(-0.75, 0, 0.42, 1.7, 0.12, 0, TAU);
  c.ellipse(-2, 0, 0.36, 1.4, 0.16, 0, TAU);
  c.fill();
  c.fillStyle = "#fbf3dc";
  c.fillRect(-4, -2, 1.05, 4);
  c.restore();
  // The furry chest in a ruff of gold, the head low before it.
  oval(c, 1, -0.1, 1.25, 1.28, "#d99c22");
  oval(c, 0.92, -0.25, 1.12, 1.08, "#fbd257");
  oval(c, 2.15, 0.2, 0.85, 0.88, "#2a2320");
  oval(c, 2.4, 0.02, 0.32, 0.42, "#5b4a44");
  oval(c, 2.48, -0.12, 0.13, 0.15, "#ffffff");
  c.strokeStyle = "#2a2320";
  c.lineWidth = 0.26;
  c.beginPath();
  c.moveTo(2.4, -0.5);
  c.quadraticCurveTo(2.7, -1.4, 3.4, -1.3);
  c.moveTo(2.6, -0.4);
  c.quadraticCurveTo(3.1, -1, 3.7, -0.7);
  c.stroke();
  wing("rgba(232,243,255,0.86)", 0.7, 1);
}

// ---------------------------------------------------------------------------------------------
// Frogs

export type FrogView = {
  /** Which way it looks, -1..1; pressed down (1) or drawn out (-1); its legs trailing in a leap; throat blown up. */
  face: number;
  squash: number;
  stretch: number;
  throat: number;
  shut: boolean;
  t: number;
};
const FROG = "#57b04a";
const FROG_DARK = "#2f7a3c";
const FROG_BELLY = "#e6f3bd";
/** Three quarters on: a low wide head running into a humped back. */
const FROG_BODY = [
  -4.1, -0.5, -3.9, -2.2, -2.5, -3.5, -0.5, -3.9, 1.7, -4.2, 3.5, -3.5, 4.5, -2.2, 4.2, -0.9, 2.6, -0.1, -1, 0.1, -3,
  0.2,
] as const;
/** Stretched out in the air, nose to the right. */
const FROG_LONG = [
  -4.4, 0.2, -3.4, -1.2, -1, -1.9, 1.6, -2.1, 3.6, -1.6, 4.9, -0.4, 4.4, 0.7, 2.4, 1.3, -0.6, 1.5, -3.2, 1.1,
] as const;

/** A tree frog sitting on (or leaping off) the origin. */
export function drawTreeFrog(c: Ctx, v: FrogView): void {
  const small = scaleOf(c) < 1.6;
  const m = v.face < 0 ? -1 : 1;
  const { squash, stretch } = v;
  c.lineCap = "round";
  c.lineJoin = "round";
  c.save();
  c.scale(m, 1);
  if (stretch > 0.45) leaping(c, v, small);
  else {
    const h = 1 - squash * 0.24;
    const w = 1 + squash * 0.1;
    // The far feet, then the far thigh.
    toes(c, 3.2, -0.5, 0.9, celShade(FROG, 0.3));
    c.save();
    c.scale(w, h);
    soft(c, celShade(FROG, 0.24), FROG_BODY, 0, 0.12, 0.98, 1.02);
    soft(c, FROG, FROG_BODY, -0.1, -0.12, 0.96, 0.96);
    // The pale throat, swelling as it calls, and the long mouth over it.
    const puff = v.throat;
    c.fillStyle = FROG_BELLY;
    c.beginPath();
    c.moveTo(-0.2, -1.1);
    c.quadraticCurveTo(2, -0.95, 4.2, -1.55);
    c.quadraticCurveTo(4.3 + puff * 0.8, -0.3 + puff * 0.7, 2.6, 0 + puff * 0.8);
    c.quadraticCurveTo(0.6, 0.35 + puff * 0.6, -0.2, -1.1);
    c.fill();
    if (puff > 0.3) oval(c, 2.6, -0.5 + puff * 0.2, 0.7 * puff, 0.4 * puff, "rgba(255,255,255,0.55)");
    c.strokeStyle = FROG_DARK;
    c.lineWidth = 0.36;
    c.beginPath();
    c.moveTo(0.2, -1.35);
    c.quadraticCurveTo(2.2, -0.75, 4.25, -1.75);
    c.stroke();
    if (!small) {
      // A gold line down its side, spots over the back, a nostril.
      c.strokeStyle = "#d6e27a";
      c.lineWidth = 0.4;
      c.beginPath();
      c.moveTo(0.1, -2.7);
      c.quadraticCurveTo(-1.9, -2.9, -3.5, -1.2);
      c.stroke();
      for (const [x, y, r] of [
        [-0.7, -3.2, 0.34],
        [-2.1, -2.75, 0.4],
        [-1.4, -2.1, 0.28],
        [-3, -1.75, 0.3],
      ] as const)
        oval(c, x, y, r * 1.2, r * 0.8, FROG_DARK);
      oval(c, 3.95, -2.5, 0.17, 0.13, FROG_DARK);
    }
    c.restore();
    // The near hind leg folded in a z beside it: thigh over shin, long toes before.
    soft(c, celShade(FROG, 0.22), THIGH, -2.3, -1.15 * h, 2.1, 1.35);
    soft(c, FROG, THIGH, -2.38, -1.3 * h, 1.92, 1.18);
    if (!small) for (const x of [-3.2, -2.3, -1.5]) stroke(c, FROG_DARK, 0.4, x, -2.05 * h, x + 0.35, -1.25 * h);
    stroke(c, celShade(FROG, 0.12), 0.95, -3.9, -0.35, -1.5, -0.1);
    toes(c, -1.4, 0.15, 1.15, celShade(FROG, 0.05));
    // The near arm, propped under the chest, turned out.
    stroke(c, celShade(FROG, 0.1), 0.95, 1.1, -1.1 * h, 0.7, -0.35, 1.5, 0.1);
    toes(c, 1.7, 0.2, 0.95, celShade(FROG, 0.05));
    eyes(c, 1.05, -3.75 * h, 3.15, -3.95 * h, v, small);
  }
  c.restore();
}
const THIGH = [-1, 0.1, -0.7, -0.8, 0.1, -0.95, 0.9, -0.35, 1, 0.5, 0.2, 0.75, -0.7, 0.75] as const;

/** Toes spread from the ankle, each with its round pad. */
function toes(c: Ctx, x: number, y: number, k: number, fill: string) {
  c.strokeStyle = fill;
  c.lineWidth = 0.42 * k;
  c.beginPath();
  for (const [dx, dy] of TOES) {
    c.moveTo(x, y);
    c.lineTo(x + dx * k, y + dy * k);
  }
  c.stroke();
  c.fillStyle = fill;
  c.beginPath();
  for (const [dx, dy] of TOES) {
    c.moveTo(x + dx * k + 0.32 * k, y + dy * k);
    c.arc(x + dx * k, y + dy * k, 0.32 * k, 0, TAU);
  }
  c.fill();
}
const TOES = [
  [-0.55, 0.42],
  [0.35, 0.52],
  [1.15, 0.36],
  [1.5, -0.12],
] as const;

/** Two gold eyes on top of the head, a flat pupil in each. */
function eyes(c: Ctx, x0: number, y0: number, x1: number, y1: number, v: FrogView, small: boolean) {
  for (const [x, y, k] of [
    [x1, y1, 0.92],
    [x0, y0, 1],
  ] as const) {
    oval(c, x, y + 0.12, 1.22 * k, 1.16 * k, celShade(FROG, 0.24));
    oval(c, x - 0.05, y - 0.02, 1.12 * k, 1.05 * k, FROG);
    if (v.shut) {
      stroke(c, FROG_DARK, 0.34, x - 0.75 * k, y + 0.1, x, y + 0.4, x + 0.8 * k, y + 0.1);
      continue;
    }
    oval(c, x + 0.16, y + 0.02, 0.82 * k, 0.82 * k, INK);
    oval(c, x + 0.16, y + 0.02, 0.68 * k, 0.68 * k, "#f0c23a");
    oval(c, x + 0.24, y + 0.06, 0.54 * k, 0.34 * k, INK);
    if (!small) oval(c, x + 0.38, y - 0.28, 0.19, 0.19, "#ffffff");
  }
}

/** Off the pad: drawn out long, arms reaching, the hind legs straight behind it. */
function leaping(c: Ctx, v: FrogView, small: boolean) {
  const k = v.stretch;
  for (const near of [false, true]) {
    const fill = near ? FROG : celShade(FROG, 0.28);
    const dy = near ? 0.7 : -0.5;
    // Thigh, shin and the long foot, one line from hip to toes.
    stroke(c, fill, 1.6, -3, dy, -5.6 - k * 1.2, dy * 1.8 + 1);
    stroke(c, fill, 1.05, -5.6 - k * 1.2, dy * 1.8 + 1, -8 - k * 2, dy * 2 + 0.4);
    c.save();
    c.translate(-8 - k * 2, dy * 2 + 0.4);
    c.rotate(Math.PI * 0.94);
    toes(c, 0, 0, 1.2, fill);
    c.restore();
    if (!near) stroke(c, fill, 0.9, 2.2, 0.3, 4.6, 1.6 + dy);
  }
  soft(c, celShade(FROG, 0.24), FROG_LONG, 0, 0.15, 1);
  soft(c, FROG, FROG_LONG, -0.05, -0.12, 0.97, 0.94);
  c.fillStyle = FROG_BELLY;
  c.beginPath();
  c.moveTo(4.5, 0.2);
  c.quadraticCurveTo(1.5, 0.35, -3, 0.6);
  c.quadraticCurveTo(-0.5, 1.6, 2.4, 1.15);
  c.quadraticCurveTo(4.2, 0.9, 4.5, 0.2);
  c.fill();
  if (!small) stroke(c, "#d6e27a", 0.4, 2, -1, -0.8, -0.9, -3.4, -0.1);
  stroke(c, FROG, 0.95, 1.6, 0.8, 3.4, 2.1);
  toes(c, 3.5, 2.2, 0.9, FROG);
  eyes(c, 2.1, -1.9, 3.5, -1.75, v, small);
}

// ---------------------------------------------------------------------------------------------
// Koi

/** The fish's half width along its length, nose (0) to the root of the tail (1). */
const KOI = (k: number): number => 0.03 + 0.118 * Math.sin(Math.min(1, k * 1.06 + 0.06) ** 0.72 * Math.PI) + 0.022 * k;
const KOI_SHADE = (k: number): number => KOI(k) * 1.04;
type KoiMark = readonly [from: number, to: number, wide: number, side: number];
/** Kohaku, tancho, asagi gold, showa, ogon: the ground, the patches, a third colour in small spots. */
const KOIS: readonly { ground: string; mark: string; third: string | null; marks: readonly KoiMark[] }[] = [
  {
    ground: "#fbf5ea",
    mark: "#e8512a",
    third: null,
    marks: [
      [0.04, 0.24, 0.8, 0.1],
      [0.36, 0.6, 0.95, -0.12],
      [0.72, 0.88, 0.8, 0.1],
    ],
  },
  { ground: "#fbf5ea", mark: "#df3a2a", third: "#2b2a33", marks: [[0.05, 0.19, 0.62, 0]] },
  {
    ground: "#f4a02c",
    mark: "#fbe3a8",
    third: null,
    marks: [
      [0.3, 0.52, 0.5, 0.3],
      [0.62, 0.8, 0.5, -0.3],
    ],
  },
  {
    ground: "#f6f0e4",
    mark: "#e8692c",
    third: "#2b2a33",
    marks: [
      [0.02, 0.3, 0.9, -0.2],
      [0.5, 0.78, 0.9, 0.2],
    ],
  },
  {
    ground: "#ef7a2a",
    mark: "#fff1d8",
    third: null,
    marks: [
      [0.08, 0.2, 0.5, 0],
      [0.44, 0.58, 0.6, 0.2],
    ],
  },
] as const;
const SX = new Float32Array(12);
const SY = new Float32Array(12);

/**
 * Koi `i` from above, `len` long, its nose at the head of `angle`: a body that bends in a wave from the shoulders
 * back, scales over it, fins like leaves of silk and a tail that streams after.
 */
export function drawPondKoi(
  c: Ctx,
  i: number,
  x: number,
  y: number,
  angle: number,
  len: number,
  phase: number,
  still: boolean,
  alpha: number,
): void {
  const small = scaleOf(c) < 1.5;
  c.save();
  c.translate(x, y);
  // Its shadow on the pond's floor.
  c.globalAlpha = alpha * 0.16;
  c.save();
  c.translate(2.4, 3.4);
  c.rotate(angle);
  oval(c, -len * 0.05, 0, len * 0.42, len * 0.11, "#0d2338");
  c.restore();
  c.globalAlpha = alpha;
  c.rotate(angle);
  // The light comes from the upper left of the pond, whichever way it swims.
  const lit = Math.cos(angle) - Math.sin(angle) >= 0 ? 1 : -1;
  if (stamping(c)) {
    const beat = still ? 0 : ((Math.round((phase / TAU) * 18) % 18) + 18) % 18;
    const box = { x: -len * 0.74, y: -len * 0.36, w: len * 1.34, h: len * 0.72 };
    stamp(c, `koi ${i} ${len} ${still ? "still" : beat} ${lit}`, box, (g) =>
      koiBody(g, i, len, (beat / 18) * TAU, still, lit, small),
    );
  } else koiBody(c, i, len, phase, still, lit, small);
  c.restore();
}

/** The fish itself, its nose along x. */
function koiBody(c: Ctx, i: number, len: number, phase: number, still: boolean, lit: 1 | -1, small: boolean): void {
  const look = KOIS[i % KOIS.length]!;
  c.lineCap = "round";
  const n = 12;
  for (let j = 0; j < n; j++) {
    const k = j / (n - 1);
    SX[j] = ribX[j] = len * (0.5 - k * 0.82);
    SY[j] = ribY[j] = still ? 0 : len * 0.1 * k ** 1.6 * Math.sin(phase - k * 4.2);
  }
  const at = (k: number) => Math.min(n - 1, Math.round(k * (n - 1)));
  const silk = look.ground === "#ef7a2a" ? "#ffc48a" : look.ground === "#f4a02c" ? "#ffe0a0" : "#fdf6ec";
  // The tail: two long lobes that trail the last joint of the wave.
  const r = at(1);
  const a = still ? 0 : Math.sin(phase - 5.1) * 0.5;
  c.save();
  c.translate(SX[r]!, SY[r]!);
  c.rotate(-a * 0.7);
  const l = len * 0.34;
  for (const s of SIDES) {
    c.fillStyle = s < 0 ? silk : celShade(silk, 0.12);
    c.beginPath();
    c.moveTo(len * 0.06, 0);
    c.bezierCurveTo(-l * 0.3, s * l * 0.2, -l * 0.6, s * l * 0.62, -l * 1.05, s * l * 0.56 - a * l * 0.5);
    c.bezierCurveTo(-l * 0.86, s * l * 0.24 - a * l * 0.3, -l * 0.72, s * l * 0.1, -l * 0.5, -a * l * 0.1);
    c.closePath();
    c.fill();
  }
  c.restore();
  // Side fins, sculling in turn; a small pair further back.
  const flap = still ? 0.4 : 0.42 + Math.sin(phase * 2) * 0.3;
  for (const [k, size] of [
    [0.27, 1],
    [0.6, 0.6],
  ] as const)
    for (const s of SIDES) {
      const j = at(k);
      c.save();
      c.translate(SX[j]!, SY[j]! + s * KOI(k) * len * 0.8);
      c.rotate(s * (0.75 + flap * 0.5));
      c.fillStyle = s < 0 ? silk : celShade(silk, 0.12);
      c.beginPath();
      c.moveTo(len * 0.05 * size, 0);
      c.bezierCurveTo(
        -len * 0.04 * size,
        -s * len * 0.07 * size,
        -len * 0.18 * size,
        -s * len * 0.08 * size,
        -len * 0.23 * size,
        0,
      );
      c.bezierCurveTo(
        -len * 0.16 * size,
        s * len * 0.05 * size,
        -len * 0.05 * size,
        s * len * 0.05 * size,
        len * 0.05 * size,
        0,
      );
      c.fill();
      c.restore();
    }
  ribbon(c, celShade(look.ground, 0.24), n, (k) => KOI_SHADE(k) * len);
  ribbon(c, look.ground, n, (k) => KOI(k) * len * 0.86, 0, 1, -lit * len * 0.014);
  for (const [from, to, wide, side] of look.marks)
    ribbon(
      c,
      look.mark,
      n,
      (k) => KOI(k) * len * wide * Math.sin(clamp((k - from) / (to - from), 0.06, 0.94) * Math.PI) ** 0.5,
      from,
      to,
      side * len * 0.03,
    );
  if (!small) {
    // Rows of scales, a fin along the back, the third colour.
    c.strokeStyle = celShade(look.ground, 0.16);
    c.lineWidth = len * 0.012;
    c.beginPath();
    for (let j = 3; j < 10; j++)
      for (const s of [-0.5, 0, 0.5]) {
        const w = KOI(j / (n - 1)) * len;
        const px = SX[j]! + (s === 0 ? len * 0.035 : 0);
        c.moveTo(px + len * 0.018, SY[j]! + s * w - w * 0.2);
        c.quadraticCurveTo(px - len * 0.022, SY[j]! + s * w, px + len * 0.018, SY[j]! + s * w + w * 0.2);
      }
    c.stroke();
    if (look.third)
      for (const [k, s] of THIRD)
        oval(c, SX[at(k)]!, SY[at(k)]! + s * len * 0.05, len * 0.036, len * 0.024, look.third, s);
  }
  c.strokeStyle = celShade(silk, 0.06);
  c.lineWidth = len * 0.026;
  c.beginPath();
  c.moveTo(SX[at(0.36)]!, SY[at(0.36)]!);
  c.quadraticCurveTo(SX[at(0.5)]!, SY[at(0.5)]!, SX[at(0.68)]!, SY[at(0.68)]!);
  c.stroke();
  // Eyes either side of the blunt nose, and two whiskers.
  for (const s of SIDES) {
    oval(c, len * 0.385, s * len * 0.082, len * 0.024, len * 0.02, INK);
    if (!small)
      stroke(c, celShade(look.ground, 0.2), len * 0.014, len * 0.47, s * len * 0.035, len * 0.55, s * len * 0.075);
  }
}
const THIRD = [
  [0.45, 0.8],
  [0.55, -0.9],
  [0.7, 0.5],
  [0.3, -0.7],
] as const;
