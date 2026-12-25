import type { LobbyExtra, LobbyOutfit } from "@plaza/contracts";
import type { Sleeve, Torso } from "./figure-draw";
import { ball, lighten, lum, shade } from "./figure-kit";
import { band, body, clipped, hem, nape, patch, poly } from "./figure-outfits-packs";
import { drawParadiseMark, MARK_RED } from "./paradise-mark";
import { dot, line, oval } from "./figure-wear-packs";
import { hitOf } from "./live-cues";
import {
  bodyAnchors,
  CHEST,
  cueOf,
  handSlot,
  TOP,
  type Layers,
  type Motion,
  type View,
  type Worn,
} from "./figure-worn";

/**
 * The v2.48 clothes and things worn: office shirts, batik from more regions, kebaya and koko for every day, long
 * modest dresses, yard wear, and two showpieces. Same torso box and kits as `figure-more-looks.ts`; the new pants and
 * shoes are drawn in `figure-draw.ts` with the live legs. Colours follow the person's own (`t.colour`) wherever a
 * real garment comes in many.
 */

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const SIDES = [-1, 1] as const;
const CREAM = "#f4f1ea";
const GOLD = "#e8b53c";
const INK = "#22242e";

type OfficeOutfit = Extract<
  LobbyOutfit,
  | "office-shirt"
  | "batik-kawung"
  | "batik-truntum"
  | "batik-papua"
  | "koko-modern"
  | "kebaya-kutubaru"
  | "gamis"
  | "tunic"
  | "long-cardigan"
  | "zip-hoodie"
  | "shirt-dress"
  | "turtle-blazer"
  | "yard-coverall"
  | "welding-jacket"
  | "songket"
  | "gatotkaca"
>;

/** Outfits with their own skirt: how far it falls below the hem of the torso, standing. The legs take the cloth's colour. */
export const GOWN_DROP: Partial<Record<LobbyOutfit, number>> = { gamis: 8.2, "shirt-dress": 5.2, tunic: 3.4 };
/** Gowns worn instead of pants (a tunic goes over them). */
export const GOWNS: ReadonlySet<LobbyOutfit> = new Set(["gamis", "shirt-dress"]);

export const OFFICE_SLEEVES: Record<OfficeOutfit, Sleeve> = {
  "office-shirt": { cover: 0.62, fill: "cloth", cuff: "dark" },
  "batik-kawung": { cover: 0.5, fill: "cloth", cuff: "dark" },
  "batik-truntum": { cover: 0.88, fill: "cloth", cuff: "dark" },
  "batik-papua": { cover: 0.5, fill: "cloth", cuff: GOLD },
  "koko-modern": { cover: 0.88, fill: "cloth", cuff: "dark" },
  "kebaya-kutubaru": { cover: 0.88, fill: "cloth", cuff: "lace" },
  gamis: { cover: 0.88, fill: "cloth", cuff: "lace" },
  tunic: { cover: 0.88, fill: "cloth", cuff: "dark" },
  "long-cardigan": { cover: 0.88, fill: "cloth", cuff: "dark" },
  "zip-hoodie": { cover: 0.88, fill: "cloth", cuff: "dark" },
  "shirt-dress": { cover: 0.62, fill: "cloth", cuff: CREAM },
  "turtle-blazer": { cover: 0.88, fill: "#3b4254", cuff: "cloth" },
  "yard-coverall": { cover: 0.88, fill: "#27406b", cuff: "#e4eaf0" },
  "welding-jacket": { cover: 0.88, fill: "#a5672f", cuff: "#6b3f1a" },
  songket: { cover: 0.88, fill: "cloth", cuff: GOLD },
  gatotkaca: { cover: 0.88, fill: "#262330", cuff: GOLD },
};

/** Is this the seated torso (a little shorter: `figure-draw.ts` SEATED_H)? */
const sitting = (t: Torso) => t.h < 13;

/** A skirt falling from the ribs, the torso's shoulders on top: one piece of cloth. */
function gown(ctx: Ctx, t: Torso, fill: string, drop: number, flare: number, inside?: (foot: number) => void) {
  // Sitting, the cloth lies over the lap, which is drawn with the legs.
  const foot = t.y + t.h + (sitting(t) ? 0.6 : drop);
  const out = sitting(t) ? 1 : flare;
  const trace = () => {
    ctx.beginPath();
    ctx.moveTo(t.x + 1, t.y + 6);
    ctx.quadraticCurveTo(t.x + 0.8, t.y, t.x + 7, t.y);
    ctx.lineTo(t.x + t.w - 7, t.y);
    ctx.quadraticCurveTo(t.x + t.w - 0.8, t.y, t.x + t.w - 1, t.y + 6);
    ctx.quadraticCurveTo(t.x + t.w - 0.6, t.y + t.h * 0.72, t.x + t.w + out, foot - 1.4);
    ctx.quadraticCurveTo(t.x + t.w + out - 0.4, foot, t.x + t.w + out - 2, foot);
    ctx.quadraticCurveTo(0, foot + 1.8, t.x - out + 2, foot);
    ctx.quadraticCurveTo(t.x - out + 0.4, foot, t.x - out, foot - 1.4);
    ctx.quadraticCurveTo(t.x + 0.6, t.y + t.h * 0.72, t.x + 1, t.y + 6);
    ctx.closePath();
  };
  ctx.fillStyle = fill;
  ctx.strokeStyle = t.line;
  ctx.lineWidth = 0.6;
  trace();
  ctx.fill();
  ctx.stroke();
  ctx.save();
  trace();
  ctx.clip();
  // Soft folds opening toward the hem.
  ctx.fillStyle = shade(fill, lum(fill) > 0.6 ? -0.09 : -0.14);
  ctx.beginPath();
  for (const k of [-0.62, -0.18, 0.3, 0.7]) {
    const x = k * (t.w / 2 + out);
    ctx.moveTo(k * t.w * 0.4, t.y + t.h * 0.72);
    ctx.quadraticCurveTo(x - 1.1, foot - 3, x - 1, foot + 2);
    ctx.lineTo(x + 1, foot + 2);
    ctx.quadraticCurveTo(x + 0.4, foot - 4, k * t.w * 0.4, t.y + t.h * 0.72);
  }
  ctx.fill();
  inside?.(foot);
  ctx.restore();
}

/** A pointed collar in two wings with a band behind the neck. */
function collar(ctx: Ctx, t: Torso, fill: string, w = 5.4, drop = 4.8) {
  for (const s of SIDES)
    poly(ctx, fill, s * 0.5, t.y + drop * 0.62, s * 1.2, t.y - 0.5, s * w, t.y - 0.4, s * w * 0.66, t.y + drop);
}

function buttons(ctx: Ctx, t: Torso, fill: string, from: number, n: number, x = 0) {
  for (let i = 0; i < n; i++) dot(ctx, x, t.y + t.h * (from + i * 0.2), 0.72, fill);
}

/** Kawung: palm fruit cut open, four ovals round a dot, row on row. */
function kawung(ctx: Ctx, t: Torso) {
  body(ctx, t, t.colour);
  const pale = lighten(t.colour, 0.72);
  clipped(ctx, t, 0, () => {
    for (let row = 0; row < 4; row++)
      for (let i = -3; i <= 3; i++) {
        const x = i * 4.6 + (row % 2) * 2.3;
        const y = t.y + 1.4 + row * 4;
        for (let k = 0; k < 4; k++) {
          const a = k * 1.571 + 0.785;
          oval(ctx, x + Math.cos(a) * 1.35, y + Math.sin(a) * 1.35, 1.25, 0.72, pale, a);
        }
        dot(ctx, x, y, 0.42, GOLD);
      }
  });
}

/** Truntum: a night of tiny stars, the wedding cloth of Solo. */
function truntum(ctx: Ctx, t: Torso) {
  const ground = shade(t.colour, -0.16);
  body(ctx, t, ground);
  clipped(ctx, t, 0, () => {
    for (let row = 0; row < 5; row++)
      for (let i = -3; i <= 3; i++) {
        const x = i * 3.9 + (row % 2) * 1.95;
        const y = t.y + 1 + row * 3.1;
        const big = (row + i) % 2 === 0;
        ctx.strokeStyle = big ? "#f5d896" : lighten(t.colour, 0.6);
        ctx.lineWidth = big ? 0.55 : 0.4;
        ctx.beginPath();
        for (let k = 0; k < 4; k++) {
          const a = (k * Math.PI) / 4;
          const s = big ? 1.35 : 0.8;
          ctx.moveTo(x - Math.cos(a) * s, y - Math.sin(a) * s);
          ctx.lineTo(x + Math.cos(a) * s, y + Math.sin(a) * s);
        }
        ctx.stroke();
      }
  });
}

/** Papua: birds of paradise over tifa bands. */
function papua(ctx: Ctx, t: Torso, birds: readonly (readonly [number, number, 1 | -1])[]) {
  body(ctx, t, t.colour);
  clipped(ctx, t, 0, () => {
    const y = t.y + t.h - 3.6;
    patch(ctx, t.x, y, t.w, 4, shade(t.colour, -0.3), 0);
    for (let x = t.x + 1; x < t.x + t.w; x += 3.4) poly(ctx, GOLD, x, y + 3.2, x + 1.5, y + 0.8, x + 3, y + 3.2);
    for (const [x, at, d] of birds) {
      const by = t.y + t.h * at;
      // The plume, a fan of long feathers, then the body and head.
      for (const [k, c] of [
        [0.9, "#ffd76a"],
        [0.45, "#ff9d4d"],
        [0, "#fff0c2"],
      ] as const) {
        ctx.fillStyle = c;
        ctx.beginPath();
        ctx.moveTo(x, by);
        ctx.quadraticCurveTo(x - d * 3, by - 1.6 + k * 1.4, x - d * 5.4, by + 0.6 + k * 3);
        ctx.quadraticCurveTo(x - d * 2.4, by + 1.6 + k * 1.6, x, by);
        ctx.fill();
      }
      oval(ctx, x + d * 0.6, by - 0.4, 1.7, 1, "#6b2f1a", d * -0.5);
      dot(ctx, x + d * 2, by - 1.5, 0.95, "#2f9e6e");
      poly(ctx, "#d9e2ea", x + d * 2.7, by - 1.9, x + d * 4, by - 1.4, x + d * 2.7, by - 1.1);
    }
  });
}

/** Songket: gold thread woven into the cloth, a diamond ground over a row of bamboo shoots. */
function songket(ctx: Ctx, t: Torso) {
  body(ctx, t, t.colour);
  clipped(ctx, t, 0, () => {
    for (let row = 0; row < 4; row++)
      for (let i = -3; i <= 3; i++) {
        const x = i * 4.4 + (row % 2) * 2.2;
        const y = t.y + 1.2 + row * 2.9;
        poly(ctx, GOLD, x, y - 1.5, x + 1.5, y, x, y + 1.5, x - 1.5, y);
        poly(ctx, t.colour, x, y - 0.8, x + 0.8, y, x, y + 0.8, x - 0.8, y);
        dot(ctx, x, y, 0.35, "#fff0c2");
      }
    const y = t.y + t.h - 3;
    patch(ctx, t.x, y - 0.8, t.w, 0.7, "#fff0c2", 0);
    patch(ctx, t.x, y, t.w, 4, GOLD, 0);
    for (let x = t.x; x < t.x + t.w; x += 2.6)
      poly(ctx, shade(t.colour, -0.1), x, y + 3.2, x + 1.3, y + 0.6, x + 2.6, y + 3.2);
  });
}

const DENIM_NAVY = "#27406b";
/** Reflective tape: a bright band with a silver line through it. */
function tape(ctx: Ctx, t: Torso, at: number) {
  patch(ctx, t.x + 0.4, t.y + t.h * at, t.w - 0.8, 2.5, "#ffd21f", 0);
  patch(ctx, t.x + 0.4, t.y + t.h * at + 0.75, t.w - 0.8, 1, "#f2f6fa", 0);
}

const HIDE = "#a5672f";
/** Split leather: a few scorch marks and a yoke seam. */
function hide(ctx: Ctx, t: Torso) {
  body(ctx, t, HIDE);
  clipped(ctx, t, 0, () => {
    patch(ctx, t.x, t.y, t.w, 4.6, shade(HIDE, 0.08), 0);
    ctx.strokeStyle = "#e8c08a";
    ctx.lineWidth = 0.5;
    ctx.setLineDash?.([1.2, 0.9]);
    ctx.beginPath();
    ctx.moveTo(t.x, t.y + 5);
    ctx.lineTo(t.x + t.w, t.y + 5);
    ctx.stroke();
    ctx.setLineDash?.([]);
    for (const [x, y, r] of [
      [-6.4, 0.62, 0.9],
      [5.2, 0.82, 1.1],
      [-3.4, 0.86, 0.6],
      [7.4, 0.5, 0.5],
    ] as const)
      dot(ctx, x, t.y + t.h * y, r, "#6b3f1a");
  });
}

/** The knight's chest: black antakusuma with a gold star and gold-edged plates. */
function knight(ctx: Ctx, t: Torso, back: boolean) {
  const suit = "#262330";
  body(ctx, t, suit);
  clipped(ctx, t, 0, () => {
    for (const s of SIDES) {
      ctx.fillStyle = GOLD;
      ctx.beginPath();
      ctx.moveTo(s * 11, t.y - 1);
      ctx.quadraticCurveTo(s * 5, t.y + 1, s * 3.4, t.y + 6);
      ctx.quadraticCurveTo(s * 6, t.y + 5, s * 11, t.y + 7.4);
      ctx.fill();
      ctx.fillStyle = "#b57a12";
      ctx.beginPath();
      ctx.moveTo(s * 11, t.y + 1.4);
      ctx.quadraticCurveTo(s * 7, t.y + 2.2, s * 5.4, t.y + 4.6);
      ctx.quadraticCurveTo(s * 7.4, t.y + 4.4, s * 11, t.y + 5.8);
      ctx.fill();
    }
    const y = t.y + t.h - 3.6;
    patch(ctx, t.x, y, t.w, 4, "#8a1f2c", 0);
    patch(ctx, t.x, y, t.w, 0.9, GOLD, 0);
    for (let x = t.x + 1.4; x < t.x + t.w; x += 3) dot(ctx, x, y + 2.3, 0.7, GOLD);
  });
  if (back) return;
  const cy = t.y + t.h * 0.46;
  ctx.fillStyle = "#ffd766";
  ctx.beginPath();
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8 - Math.PI / 2;
    const r = i % 2 ? 1.7 : 3.9;
    ctx.lineTo(Math.cos(a) * r, cy + Math.sin(a) * r);
  }
  ctx.fill();
  dot(ctx, 0, cy, 1.5, "#d3213a");
  dot(ctx, -0.4, cy - 0.4, 0.45, "#ffb3ad");
}

/** A coat's two open fronts over whatever is under it, `gap` apart at the hem. */
function fronts(ctx: Ctx, t: Torso, fill: string, neck: number, gap: number, foot = t.h + 1) {
  for (const s of SIDES)
    poly(
      ctx,
      fill,
      s * 11,
      t.y - 1,
      s * neck,
      t.y - 1,
      s * gap,
      t.y + t.h * 0.5,
      s * (gap + 0.3),
      t.y + foot,
      s * 11,
      t.y + foot,
    );
}

export const OFFICE_OUTFITS: Record<OfficeOutfit, (ctx: Ctx, t: Torso) => void> = {
  "office-shirt"(ctx, t) {
    // Sleeves rolled, tucked in over a belt, a pen in the pocket.
    body(ctx, t, t.colour);
    patch(ctx, -0.8, t.y + 2, 1.6, t.h - 4, shade(t.colour, -0.1), 0);
    buttons(ctx, t, CREAM, 0.34, 3);
    collar(ctx, t, lighten(t.colour, 0.24));
    patch(ctx, 3, t.y + 5, 4.2, 3.6, shade(t.colour, -0.12), 0.7);
    patch(ctx, 5.4, t.y + 3.8, 0.9, 2.6, "#2456c8", 0.4);
    clipped(ctx, t, 0, () => {
      patch(ctx, t.x, t.y + t.h - 2.2, t.w, 2.4, "#4a2f1c", 0);
      patch(ctx, -1.6, t.y + t.h - 2.4, 3.2, 2.6, GOLD, 0.5);
      patch(ctx, -0.7, t.y + t.h - 1.8, 1.4, 1.4, "#4a2f1c", 0.2);
    });
  },
  "batik-kawung"(ctx, t) {
    kawung(ctx, t);
    patch(ctx, -0.9, t.y + 2, 1.8, t.h - 2.2, t.dark, 0);
    buttons(ctx, t, CREAM, 0.4, 3);
    collar(ctx, t, t.dark, 6, 4.8);
  },
  "batik-truntum"(ctx, t) {
    truntum(ctx, t);
    patch(ctx, -0.9, t.y + 2, 1.8, t.h - 2.2, t.dark, 0);
    buttons(ctx, t, "#f5d896", 0.4, 3);
    collar(ctx, t, t.dark, 6, 4.8);
  },
  "batik-papua"(ctx, t) {
    papua(ctx, t, [
      [-3.6, 0.5, -1],
      [4, 0.42, 1],
    ]);
    patch(ctx, -0.8, t.y + 2, 1.6, t.h - 5.6, t.dark, 0);
    buttons(ctx, t, GOLD, 0.34, 2);
    collar(ctx, t, t.dark, 6, 4.6);
  },
  "koko-modern"(ctx, t) {
    // A band collar, a short placket and embroidery down one side.
    body(ctx, t, t.colour);
    const pale = lighten(t.colour, 0.5);
    patch(ctx, -4.6, t.y - 0.6, 9.2, 2.8, t.dark, 1.3);
    patch(ctx, -1.1, t.y + 1.6, 2.2, t.h * 0.52, t.dark, 0.8);
    buttons(ctx, t, CREAM, 0.26, 3);
    for (let i = 0; i < 4; i++) {
      const y = t.y + 3 + i * 3;
      poly(ctx, pale, 4.6, y - 1.3, 5.9, y, 4.6, y + 1.3, 3.3, y);
      dot(ctx, 4.6, y, 0.5, t.dark);
    }
    patch(ctx, 2.6, t.y + 1.4, 0.5, t.h - 1.8, pale, 0);
    patch(ctx, 6.2, t.y + 1.4, 0.5, t.h - 1.8, pale, 0);
  },
  "kebaya-kutubaru"(ctx, t) {
    // Two fronts joined by a panel across the chest, a stagen under it, flowers scattered on the cloth.
    const cloth = t.colour;
    ctx.fillStyle = cloth;
    ctx.beginPath();
    ctx.moveTo(-8, t.y + t.h - 2);
    ctx.quadraticCurveTo(-5, t.y + t.h + 2.8, -1, t.y + t.h + 3.2);
    ctx.lineTo(1, t.y + t.h + 3.2);
    ctx.quadraticCurveTo(5, t.y + t.h + 2.8, 8, t.y + t.h - 2);
    ctx.fill();
    body(ctx, t, cloth);
    poly(ctx, t.bare, -3.4, t.y, 0, t.y + 4.6, 3.4, t.y);
    patch(ctx, -2.7, t.y + 3.8, 5.4, 4.6, lighten(cloth, 0.34), 0.6);
    patch(ctx, -2.1, t.y + 8.4, 4.2, t.h - 6, "#7a2f3a", 0.4);
    for (let i = 0; i < 3; i++) patch(ctx, -2.1, t.y + 9.4 + i * 1.7, 4.2, 0.45, GOLD, 0);
    for (const s of SIDES) {
      band(ctx, lighten(cloth, 0.5), 1.1, s * 3.8, t.y + 0.4, s * 2.6, t.y + 5, s * 2.5, t.y + t.h + 1.6);
      for (const [x, y] of [
        [5.2, 4.4],
        [7.2, 8.2],
        [4.9, 11],
      ] as const) {
        for (let k = 0; k < 5; k++)
          dot(ctx, s * x + Math.cos(k * 1.257) * 0.85, t.y + y + Math.sin(k * 1.257) * 0.85, 0.6, lighten(cloth, 0.62));
        dot(ctx, s * x, t.y + y, 0.5, GOLD);
      }
    }
    dot(ctx, 0, t.y + 5.2, 0.9, GOLD);
    dot(ctx, 0, t.y + 7.1, 0.7, GOLD);
  },
  gamis(ctx, t) {
    // A long plain dress to the ankle with a band of embroidery at the yoke and the hem.
    const pale = lighten(t.colour, 0.55);
    gown(ctx, t, t.colour, GOWN_DROP.gamis!, 2.8, (foot) => {
      ctx.strokeStyle = pale;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(-16, foot - 2.6);
      ctx.quadraticCurveTo(0, foot - 1, 16, foot - 2.6);
      ctx.stroke();
      for (let x = -13; x <= 13; x += 2.6) dot(ctx, x, foot - 3.9 + (1 - (x / 13) ** 2) * 1.2, 0.5, pale);
    });
    nape(ctx, t, t.dark, 0.42);
    patch(ctx, -1.5, t.y + 2.4, 3, 6.6, pale, 1.2);
    for (let i = 0; i < 3; i++) dot(ctx, 0, t.y + 4 + i * 1.9, 0.55, t.dark);
    patch(ctx, t.x + 1.6, t.y + t.h * 0.64, t.w - 3.2, 1.3, shade(t.colour, -0.2), 0.6);
  },
  tunic(ctx, t) {
    // A long blouse over trousers: a hidden placket, side slits, a soft tie.
    gown(ctx, t, t.colour, GOWN_DROP.tunic!, 0.8, (foot) => {
      for (const s of SIDES)
        poly(
          ctx,
          shade(t.colour, -0.26),
          s * (t.w / 2 - 0.4),
          foot - 4.4,
          s * (t.w / 2 - 1.8),
          foot + 2,
          s * (t.w / 2 + 2),
          foot + 2,
        );
    });
    nape(ctx, t, shade(t.colour, -0.2), 0.42);
    patch(ctx, -0.6, t.y + 2.6, 1.2, sitting(t) ? t.h - 3 : t.h + 0.4, shade(t.colour, -0.13), 0);
    const pale = lighten(t.colour, 0.42);
    band(ctx, pale, 1.2, -0.4, t.y + 3.4, -2.2, t.y + 8);
    band(ctx, pale, 1.2, 0.4, t.y + 3.4, 1.8, t.y + 9);
    for (const s of SIDES) oval(ctx, s * 1.6, t.y + 3, 1.7, 0.95, pale, s * -0.4);
  },
  "long-cardigan"(ctx, t) {
    // Knit to the hip and past it, open over a white top.
    body(ctx, t, "#fbf8f1");
    nape(ctx, t, "#ddd6c8", 0.42);
    const foot = sitting(t) ? t.h : t.h + 4.6;
    ctx.fillStyle = t.colour;
    for (const s of SIDES) {
      ctx.beginPath();
      ctx.moveTo(s * 3.4, t.y - 0.4);
      ctx.lineTo(s * (t.w / 2 - 3.4), t.y);
      ctx.quadraticCurveTo(s * (t.w / 2), t.y + 0.4, s * (t.w / 2 + 0.2), t.y + 5);
      ctx.lineTo(s * (t.w / 2 + 0.8), t.y + foot - 1);
      ctx.quadraticCurveTo(s * (t.w / 2 + 0.6), t.y + foot, s * (t.w / 2 - 1), t.y + foot);
      ctx.lineTo(s * 2.8, t.y + foot);
      ctx.quadraticCurveTo(s * 1.6, t.y + t.h * 0.5, s * 3.4, t.y - 0.4);
      ctx.fill();
      band(ctx, shade(t.colour, -0.16), 1.5, s * 3.6, t.y + 0.4, s * 2.4, t.y + t.h * 0.5, s * 3.3, t.y + foot - 0.8);
      patch(ctx, s < 0 ? -8.2 : 4, t.y + t.h * 0.62, 4.2, 3.8, shade(t.colour, -0.16), 0.8);
      patch(ctx, s < 0 ? -8.2 : 4, t.y + t.h * 0.62, 4.2, 0.9, lighten(t.colour, 0.2), 0.4);
    }
  },
  "zip-hoodie"(ctx, t) {
    // Half unzipped over a tee, the hood lying behind the neck.
    body(ctx, t, CREAM);
    clipped(ctx, t, 0, () => {
      fronts(ctx, t, t.colour, 3.6, 0.4);
      patch(ctx, t.x, t.y + t.h - 2.2, t.w, 2.6, t.dark, 0);
    });
    for (const s of SIDES) {
      ctx.fillStyle = shade(t.colour, -0.14);
      ctx.beginPath();
      ctx.moveTo(s * 1.6, t.y + 4.6);
      ctx.quadraticCurveTo(s * 2.4, t.y + 0.6, s * 4.2, t.y - 0.8);
      ctx.quadraticCurveTo(s * 7.8, t.y - 0.6, s * 7.2, t.y + 2.2);
      ctx.quadraticCurveTo(s * 5, t.y + 4.4, s * 1.6, t.y + 4.6);
      ctx.fill();
      band(ctx, CREAM, 0.8, s * 2.6, t.y + 3.6, s * 2.8, t.y + 7.4);
      poly(
        ctx,
        shade(t.colour, -0.18),
        s * 2.2,
        t.y + t.h * 0.58,
        s * 6,
        t.y + t.h * 0.58,
        s * 8.4,
        t.y + t.h - 2.4,
        s * 2.2,
        t.y + t.h - 2.4,
      );
    }
    band(ctx, "#c9d0d8", 0.8, 0, t.y + t.h * 0.46, 0, t.y + t.h - 0.6);
    patch(ctx, -0.8, t.y + t.h * 0.44, 1.6, 2.2, "#eef2f6", 0.6);
  },
  "shirt-dress"(ctx, t) {
    // A collared dress to the knee, buttoned through and belted.
    gown(ctx, t, t.colour, GOWN_DROP["shirt-dress"]!, 2.6, (foot) => {
      patch(ctx, -0.9, t.y + 2, 1.8, foot - t.y, shade(t.colour, -0.13), 0);
      for (let y = t.y + 5; y < foot - 1; y += 2.8) dot(ctx, 0, y, 0.62, CREAM);
    });
    collar(ctx, t, CREAM, 5.6, 4.6);
    patch(ctx, t.x + 1.2, t.y + t.h * 0.6, t.w - 2.4, 2, shade(t.colour, -0.34), 0.8);
    patch(ctx, -1.5, t.y + t.h * 0.6 - 0.3, 3, 2.6, GOLD, 0.7);
  },
  "turtle-blazer"(ctx, t) {
    // A charcoal blazer over a roll neck in the person's colour.
    body(ctx, t, t.colour);
    patch(ctx, -4.6, t.y - 1, 9.2, 3.6, shade(t.colour, -0.12), 1.6);
    const wool = "#3b4254";
    clipped(ctx, t, 0, () => fronts(ctx, t, wool, 5, 1.2));
    for (const s of SIDES) {
      poly(ctx, "#4d566c", s * 4.8, t.y, s * 7.8, t.y + 0.8, s * 6.8, t.y + 3.2, s * 7.8, t.y + 4, s * 1.4, t.y + 9);
      patch(ctx, s < 0 ? -8.4 : 4, t.y + t.h - 4, 4.4, 1.1, "#2b3040", 0.5);
    }
    dot(ctx, 1.9, t.y + 9.8, 0.75, GOLD);
    dot(ctx, 6.6, t.y + 6.4, 0.85, MARK_RED);
  },
  "yard-coverall"(ctx, t) {
    // Navy hi-vis coverall: two bands of tape, braces of it, a zip, the company mark.
    body(ctx, t, DENIM_NAVY);
    clipped(ctx, t, 0, () => {
      for (const s of SIDES) {
        patch(ctx, s * 6 - 1.2, t.y, 2.4, t.h * 0.5, "#ffd21f", 0);
        patch(ctx, s * 6 - 0.45, t.y, 0.9, t.h * 0.5, "#f2f6fa", 0);
      }
      tape(ctx, t, 0.46);
      tape(ctx, t, 0.76);
    });
    band(ctx, "#9fb0c8", 0.9, 0, t.y + 3, 0, t.y + t.h - 0.6);
    collar(ctx, t, "#34528a", 5.4, 4);
    patch(ctx, 1.6, t.y + 3.2, 3, 2.6, "#ffffff", 0.5);
    drawParadiseMark(ctx, 3.1, t.y + 4.5, 1.9, MARK_RED);
  },
  "welding-jacket"(ctx, t) {
    hide(ctx, t);
    // Snaps down one side, a stand-up collar, a chalk pocket.
    poly(ctx, shade(HIDE, -0.12), 1.6, t.y + 1, 3.4, t.y + 1, 3.4, t.y + t.h, 1.6, t.y + t.h);
    for (let i = 0; i < 4; i++) dot(ctx, 2.5, t.y + 3.4 + i * 2.8, 0.75, "#e3e7ec");
    for (const s of SIDES) poly(ctx, "#6b3f1a", 0, t.y + 2.6, s * 1, t.y - 1, s * 5.6, t.y - 0.8, s * 4, t.y + 2.8);
    patch(ctx, -8, t.y + 6, 4.6, 4.2, shade(HIDE, -0.16), 0.8);
    patch(ctx, -6.6, t.y + 4.2, 1.1, 3, "#f4f7fa", 0.4);
    patch(ctx, -5, t.y + 4.8, 1.1, 2.6, "#ffd21f", 0.4);
  },
  songket(ctx, t) {
    songket(ctx, t);
    // A teluk belanga neck: round, slit and stitched in gold.
    patch(ctx, -4.4, t.y - 0.6, 8.8, 2.4, GOLD, 1.2);
    patch(ctx, -1.1, t.y + 1.2, 2.2, 6, shade(t.colour, -0.18), 0.8);
    for (const s of SIDES) band(ctx, GOLD, 0.6, s * 1.3, t.y + 1.6, s * 1.3, t.y + 7);
    for (let i = 0; i < 2; i++) dot(ctx, 0, t.y + 3.2 + i * 2.2, 0.75, "#fff0c2");
  },
  gatotkaca(ctx, t) {
    knight(ctx, t, false);
    patch(ctx, -4.4, t.y - 0.6, 8.8, 2.6, GOLD, 1.2);
  },
};

export const OFFICE_OUTFIT_BACKS: Record<OfficeOutfit, (ctx: Ctx, t: Torso) => void> = {
  "office-shirt"(ctx, t) {
    body(ctx, t, t.colour);
    nape(ctx, t, lighten(t.colour, 0.24), 0.5);
    clipped(ctx, t, 0, () => {
      patch(ctx, t.x, t.y + 4.4, t.w, 0.6, shade(t.colour, -0.14), 0);
      patch(ctx, t.x, t.y + t.h - 2.2, t.w, 2.4, "#4a2f1c", 0);
    });
  },
  "batik-kawung"(ctx, t) {
    kawung(ctx, t);
    nape(ctx, t, t.dark, 0.5);
  },
  "batik-truntum"(ctx, t) {
    truntum(ctx, t);
    nape(ctx, t, t.dark, 0.5);
  },
  "batik-papua"(ctx, t) {
    papua(ctx, t, [[1.4, 0.44, 1]]);
    nape(ctx, t, t.dark, 0.5);
  },
  "koko-modern"(ctx, t) {
    body(ctx, t, t.colour);
    nape(ctx, t, t.dark, 0.5);
    patch(ctx, -0.3, t.y + 4, 0.6, t.h - 4.6, shade(t.colour, -0.14), 0);
  },
  "kebaya-kutubaru"(ctx, t) {
    body(ctx, t, t.colour);
    nape(ctx, t, lighten(t.colour, 0.5), 0.46);
    for (const [x, y] of [
      [-5.6, 5],
      [5.6, 5],
      [0, 7.6],
      [-6.6, 10.4],
      [6.6, 10.4],
    ] as const) {
      for (let k = 0; k < 5; k++)
        dot(ctx, x + Math.cos(k * 1.257) * 0.85, t.y + y + Math.sin(k * 1.257) * 0.85, 0.6, lighten(t.colour, 0.62));
      dot(ctx, x, t.y + y, 0.5, GOLD);
    }
  },
  gamis(ctx, t) {
    gown(ctx, t, t.colour, GOWN_DROP.gamis!, 2.8, (foot) => {
      ctx.strokeStyle = lighten(t.colour, 0.55);
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(-16, foot - 2.6);
      ctx.quadraticCurveTo(0, foot - 1, 16, foot - 2.6);
      ctx.stroke();
    });
    nape(ctx, t, t.dark, 0.42);
    patch(ctx, t.x + 1.6, t.y + t.h * 0.64, t.w - 3.2, 1.3, shade(t.colour, -0.2), 0.6);
  },
  tunic(ctx, t) {
    gown(ctx, t, t.colour, GOWN_DROP.tunic!, 0.8);
    nape(ctx, t, shade(t.colour, -0.2), 0.42);
  },
  "long-cardigan"(ctx, t) {
    body(ctx, t, t.colour);
    patch(ctx, t.x - 0.6, t.y + t.h * 0.5, t.w + 1.2, sitting(t) ? t.h * 0.5 : t.h * 0.5 + 4.6, t.colour, 1.8);
    nape(ctx, t, shade(t.colour, -0.16), 0.5);
    patch(ctx, -3.4, t.y + t.h * 0.62, 6.8, 1.6, shade(t.colour, -0.16), 0.8);
  },
  "zip-hoodie"(ctx, t) {
    body(ctx, t, t.colour);
    hem(ctx, t, t.dark, 2.4);
    // The hood, down.
    ctx.fillStyle = shade(t.colour, -0.14);
    ctx.beginPath();
    ctx.moveTo(-6.6, t.y - 0.4);
    ctx.quadraticCurveTo(-7, t.y + 6.4, 0, t.y + 7.4);
    ctx.quadraticCurveTo(7, t.y + 6.4, 6.6, t.y - 0.4);
    ctx.fill();
    oval(ctx, 0, t.y + 0.8, 4.8, 2.4, shade(t.colour, -0.32));
  },
  "shirt-dress"(ctx, t) {
    gown(ctx, t, t.colour, GOWN_DROP["shirt-dress"]!, 2.6);
    nape(ctx, t, CREAM, 0.5);
    patch(ctx, t.x + 1.2, t.y + t.h * 0.6, t.w - 2.4, 2, shade(t.colour, -0.34), 0.8);
  },
  "turtle-blazer"(ctx, t) {
    body(ctx, t, "#3b4254");
    patch(ctx, -4.2, t.y - 1, 8.4, 2.4, t.colour, 1.2);
    nape(ctx, { ...t, y: t.y + 1.2 }, "#4d566c", 0.52);
    band(ctx, "#2b3040", 0.9, 0, t.y + t.h * 0.56, 0, t.y + t.h - 0.4);
  },
  "yard-coverall"(ctx, t) {
    body(ctx, t, DENIM_NAVY);
    clipped(ctx, t, 0, () => {
      for (const s of SIDES) {
        patch(ctx, s * 6 - 1.2, t.y, 2.4, t.h * 0.5, "#ffd21f", 0);
        patch(ctx, s * 6 - 0.45, t.y, 0.9, t.h * 0.5, "#f2f6fa", 0);
      }
      tape(ctx, t, 0.46);
      tape(ctx, t, 0.76);
    });
    nape(ctx, t, "#34528a", 0.5);
    drawParadiseMark(ctx, 0, t.y + 5, 3.2, "#ffffff");
  },
  "welding-jacket"(ctx, t) {
    hide(ctx, t);
    nape(ctx, t, "#6b3f1a", 0.5);
  },
  songket(ctx, t) {
    songket(ctx, t);
    nape(ctx, t, GOLD, 0.48);
  },
  gatotkaca(ctx, t) {
    knight(ctx, t, true);
    nape(ctx, t, GOLD, 0.48);
  },
};

// ---------------------------------------------------------------------------------------------
// Things worn and carried

type OfficeExtra = Extract<
  LobbyExtra,
  "watch" | "smart-watch" | "crossbody" | "tumbler" | "laptop" | "id-reel" | "tool-belt" | "brooch"
>;

const box = (x: number, y: number, w: number, h: number) => ({ x, y, w, h });
function slab(c: Ctx, x: number, y: number, w: number, h: number, r: number | number[], fill: string) {
  c.fillStyle = fill;
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fill();
}

/**
 * On the left wrist, across the forearm just above the hand. The hand anchor is drawn mirrored for a person facing
 * left and for the hand on the screen's right (`drawWornHand`), so the forearm's angle is mirrored with it.
 */
function onWrist(paint: (c: Ctx, m: Motion, showing: boolean) => void): Worn {
  return {
    pieces: [
      {
        at: "off",
        over: true,
        live(c, v, m) {
          onArm(c, m, v, paint);
        },
      },
      {
        at: "off",
        live(c, v, m) {
          // Seen from behind or on the far side it goes under the hand, the strap alone.
          if (v === "back" || v === "far") onArm(c, m, v, paint);
        },
      },
    ],
  };
}
function onArm(c: Ctx, m: Motion, v: View, paint: (c: Ctx, m: Motion, showing: boolean) => void) {
  const slot = handSlot(bodyAnchors.facing, "left");
  const angle = bodyAnchors.hands[slot].angle;
  const f = bodyAnchors.facing;
  const flip = (f === "left" ? -1 : 1) * ((f === "down" && slot === 1) || (f === "up" && slot === 0) ? -1 : 1);
  c.save();
  c.rotate(Math.atan2(Math.sin(angle), Math.cos(angle) * flip) - Math.PI / 2);
  // Now +y runs along the forearm to the hand.
  c.translate(0, -3.5);
  paint(c, m, v === "front" || v === "near");
  c.restore();
}

const ON_HIP_FRONT: Layers = [CHEST, CHEST, CHEST, CHEST];

export const OFFICE_WORN: Record<OfficeExtra, Worn> = {
  watch: onWrist((c, _m, showing) => {
    slab(c, -2.6, -0.8, 5.2, 1.7, 0.7, "#6b4423");
    if (!showing) return;
    ball(c, 0, 0, 1.7, 1.7, GOLD, null);
    ball(c, 0, 0, 1.2, 1.2, "#fdfcf8", null);
    line(c, INK, 0.35, 0, 0, 0, -0.8);
    line(c, INK, 0.35, 0, 0, 0.55, 0.2);
  }),
  "smart-watch": onWrist((c, m, showing) => {
    slab(c, -2.6, -0.8, 5.2, 1.7, 0.7, "#2b3040");
    if (!showing) return;
    slab(c, -1.6, -1.9, 3.2, 3.8, 1, "#11141b");
    // The day's ring, filling and starting over.
    const k = m.t ? (m.t / 6000 + m.seed * 0.1) % 1 : 0.7;
    c.lineWidth = 0.55;
    c.strokeStyle = "#1f5c4c";
    c.beginPath();
    c.arc(0, 0, 0.95, 0, TAU);
    c.stroke();
    c.strokeStyle = "#3ff0b0";
    c.beginPath();
    c.arc(0, 0, 0.95, -Math.PI / 2, -Math.PI / 2 + TAU * Math.max(0.08, k));
    c.stroke();
  }),
  crossbody: {
    pieces: [
      {
        at: "torso",
        layer: [CHEST, CHEST, CHEST, CHEST],
        box: box(-13, -3, 26, 20),
        paint(c, v) {
          if (v === "back") line(c, "#c9a06a", 1.1, 6.4, 0, -7.6, 9);
          else if (v === "front") line(c, "#c9a06a", 1.1, 6.4, 0, -7.2, 8);
          else line(c, "#c9a06a", 1.1, 1, 0, v === "near" ? 1 : 4, 8);
        },
      },
      {
        at: "torso",
        layer: [CHEST, CHEST, null, CHEST],
        swing: 0.5,
        pivot: [0, 0],
        box: box(-15, 4, 30, 14),
        paint(c, v) {
          c.save();
          c.translate(v === "back" ? 7.4 : v === "near" ? 1 : -7.4, 0);
          if (v !== "near") c.scale(0.9, 1);
          slab(c, -4.6, 6.6, 9.2, 7, [1.6, 1.6, 2.8, 2.8], "#d9b27c");
          slab(c, -4.6, 6.6, 9.2, 4, [1.6, 1.6, 3.4, 3.4], "#e8c896");
          slab(c, -1, 9.4, 2, 2, 0.8, GOLD);
          c.restore();
        },
      },
    ],
  },
  tumbler: {
    grip: "hold",
    pieces: [
      {
        at: "hand",
        swing: 0.12,
        box: box(-5, -11, 10, 17),
        paint(c) {
          slab(c, -3.2, -6.4, 6.4, 11.6, [1.2, 1.2, 2, 2], "#c5202b");
          slab(c, -3.2, -6.4, 2, 11.6, [1.2, 0, 0, 2], "#e2555c");
          slab(c, -3.6, -8.2, 7.2, 2.4, 1, "#2b2f3a");
          slab(c, -1.2, -9.8, 2.4, 2, 0.8, "#4a5060");
          drawParadiseMark(c, 0.4, -2.8, 3, "#ffffff");
        },
      },
    ],
  },
  laptop: {
    grip: "hug",
    pieces: [
      {
        at: "hand",
        swing: 0.05,
        box: box(-10, -11, 20, 17),
        paint(c, v) {
          c.save();
          if (v === "back") c.scale(0.7, 1);
          c.rotate(v === "front" ? -0.1 : 0.06);
          slab(c, -7.4, -7.6, 14.8, 10.6, 1.4, "#8d98a8");
          slab(c, -7.4, -8.2, 14.8, 10.6, 1.4, "#c3ccd8");
          if (v !== "back") {
            drawParadiseMark(c, 0, -3, 3.4, "#ffffff");
            slab(c, 3.6, -0.8, 2.6, 2.2, 0.6, "#ffd21f");
            dot(c, -5, -5.8, 1, "#2fa36b");
          }
          c.restore();
        },
      },
    ],
  },
  "id-reel": {
    // A badge on a retracting cord, clipped at the hip.
    pieces: [
      {
        at: "torso",
        layer: [CHEST, CHEST, null, null],
        swing: 0.8,
        pivot: [5.4, 8.4],
        live(c, v, m) {
          // Sitting, it lies on the hip.
          if (m.seated) c.translate(0, -5);
          const x = v === "front" ? 5.4 : 3.4;
          line(c, "#8a94a3", 0.6, x, 8.8, x, 12);
          ball(c, x, 8.4, 1.7, 1.7, "#c5202b", null);
          ball(c, x, 8.4, 0.8, 0.8, "#ffffff", null);
          slab(c, x - 2.4, 11.6, 4.8, 6.2, 0.9, "#fdfcf8");
          slab(c, x - 2.4, 11.6, 4.8, 1.7, [0.9, 0.9, 0, 0], "#c5202b");
          dot(c, x, 14.8, 1, "#c99a78");
          line(c, "#9aa7b8", 0.55, x - 1.3, 16.8, x + 1.3, 16.8);
        },
      },
    ],
  },
  "tool-belt": {
    pieces: [
      {
        at: "torso",
        layer: ON_HIP_FRONT,
        bounce: 0.3,
        live(c, v, m) {
          // Sitting, the belt rides up under the lap and the pouches rest on it.
          if (m.seated) {
            slab(c, -9.4, m.h - 3.4, 18.8, 2.2, 1, "#7a4a22");
            if (v === "front") slab(c, -1.6, m.h - 3.7, 3.2, 2.9, 0.7, GOLD);
            return;
          }
          slab(c, -10.6, 10.6, 21.2, 2.6, 1, "#7a4a22");
          if (v === "back") {
            slab(c, 4, 10.8, 5, 5.4, [0.6, 0.6, 1.8, 1.8], "#a86a33");
            return;
          }
          const at = v === "front" ? [-7.4, 5] : [0.4];
          // They jump in the pouches on the run and knock once more at a stop.
          const { run } = cueOf(m);
          const stop = hitOf(cueOf(m), "stop");
          const knock = stop > 0 ? Math.sin(stop * 26) * (1 - stop) : 0;
          at.forEach((x0, i) => {
            const x = x0 + knock * 0.9;
            const up = Math.abs(Math.sin(m.phase + i * 1.5)) * 1.7 * run + Math.abs(knock) * 1.2;
            c.save();
            c.translate(0, -up);
            // A hammer, a rule and a spanner standing in the pouch.
            if (i === 0) {
              line(c, "#d9a55e", 1.1, x, 11, x, 7.8);
              slab(c, x - 1.6, 6.8, 3.4, 1.5, 0.5, "#aab4c2");
              slab(c, x + 1.4, 8.6, 1.3, 3, 0.3, "#ffd21f");
            } else {
              line(c, "#aab4c2", 1.1, x, 11.4, x, 8.6);
              dot(c, x, 8.2, 1.2, "#aab4c2");
              dot(c, x, 7.6, 0.5, "#7a4a22");
            }
            c.restore();
            if (run > 0.3 && up > 1.2)
              for (const s of SIDES) line(c, "#ffd447", 0.8, x + s * 2.4, 5.6, x + s * 3.6, 4.2);
            slab(c, x0 - 2.9, 10.8, 5.8, 5.4, [0.6, 0.6, 1.9, 1.9], "#a86a33");
            slab(c, x0 - 2.9, 10.8, 5.8, 1.7, [0.6, 0.6, 0.8, 0.8], "#8a5426");
          });
          if (v === "front") slab(c, -1.7, 10.2, 3.4, 3.4, 0.7, GOLD);
        },
      },
    ],
  },
  brooch: {
    pieces: [
      {
        at: "torso",
        layer: [TOP, CHEST, CHEST, null],
        box: box(-3, 0, 14, 10),
        paint(c, v) {
          // A frangipani in enamel.
          const x = v === "front" ? 5 : 4;
          for (let k = 0; k < 5; k++) {
            const a = k * 1.257 - 1.571;
            oval(c, x + Math.cos(a) * 1.5, 4.6 + Math.sin(a) * 1.5, 1.45, 0.95, k % 2 ? "#fff6e0" : "#ffe9ef", a);
          }
          dot(c, x, 4.6, 0.95, GOLD);
          dot(c, x - 0.25, 4.35, 0.35, "#fff3c0");
        },
      },
    ],
  },
};
