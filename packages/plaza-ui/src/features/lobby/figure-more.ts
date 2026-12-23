import type { LobbyFacing, LobbyGlasses, LobbyHair, LobbyHat, LobbyOutfit } from "@plaza/contracts";
import type { Sleeve, Torso } from "./figure-draw";
import { hang, puff, spikes, tail, tie, type HairStyle } from "./figure-head";
import { celShade, lighten, shade } from "./figure-kit";
import { band, body, clipped, hem, nape, patch, poly } from "./figure-outfits-packs";
import { crownDome, frame, hatBand, hatBrim, lensX, pom } from "./figure-wear";
import { box, coverBack, dot, line, oval, star4 } from "./figure-wear-packs";

/**
 * The v2.45 looks: outfits, hats, glasses and hair, spread into the tables of `figure-draw.ts` and
 * `figure-head.ts` (the new shoes and pants are drawn there, with the live legs). Same cel look and
 * the same kits as the pack files. `figure-head.ts` imports this file back, so its helpers are only
 * called inside the draw functions, and hairlines are written out.
 */

type Ctx = CanvasRenderingContext2D;
const SIDES = [-1, 1] as const;
const CREAM = "#f4f1ea";
const INK = "#1f1d24";
const GOLD = "#e0a526";

// ---------------------------------------------------------------------------------------------
// Outfits

type MoreOutfit = Extract<LobbyOutfit, "henley" | "colorblock" | "argyle" | "pajamas" | "bomber" | "sunset-tee">;

export const MORE_SLEEVES: Record<MoreOutfit, Sleeve> = {
  henley: { cover: 0.88, fill: "cloth", cuff: "dark" },
  colorblock: { cover: 0.88, fill: CREAM, cuff: "dark" },
  argyle: { cover: 0.88, fill: "#f1ece0", cuff: "#d9d3c7" },
  pajamas: { cover: 0.88, fill: "cloth", cuff: CREAM },
  bomber: { cover: 0.88, fill: "cloth", cuff: INK },
  "sunset-tee": { cover: 0.5, fill: INK, cuff: null },
};

/** Fine up-and-down stripes, for pyjamas. */
function pinstripes(ctx: Ctx, t: Torso) {
  clipped(ctx, t, 0, () => {
    for (let x = t.x + 1.6; x < t.x + t.w; x += 2.9) patch(ctx, x, t.y, 0.8, t.h, lighten(t.colour, 0.5), 0);
  });
}

function blocks(ctx: Ctx, t: Torso) {
  body(ctx, t, CREAM);
  clipped(ctx, t, 0, () => {
    patch(ctx, t.x, t.y + t.h * 0.42, t.w, t.h * 0.24, GOLD, 0);
    patch(ctx, t.x, t.y + t.h * 0.66, t.w, t.h * 0.4, t.colour, 0);
  });
}

export const MORE_OUTFITS: Record<MoreOutfit, (ctx: Ctx, t: Torso) => void> = {
  henley(ctx, t) {
    body(ctx, t, t.colour);
    // A round neck with a short buttoned placket.
    nape(ctx, t, t.dark, 0.5);
    patch(ctx, -1.7, t.y + 2, 3.4, t.h * 0.42, lighten(t.colour, 0.22), 1);
    for (let i = 0; i < 3; i++) dot(ctx, 0, t.y + 3.8 + i * 1.9, 0.55, t.dark);
  },
  colorblock(ctx, t) {
    blocks(ctx, t);
    nape(ctx, t, t.dark, 0.5);
  },
  argyle(ctx, t) {
    // A knitted vest over a white shirt: diamonds down the front, crossed by thin lines.
    body(ctx, t, t.colour);
    clipped(ctx, t, 0, () => {
      const pale = lighten(t.colour, 0.5);
      for (const [x, y] of [
        [-5.4, 0.62],
        [0, 0.62],
        [5.4, 0.62],
        [-2.7, 1.02],
        [2.7, 1.02],
      ] as const) {
        const cy = t.y + t.h * y;
        poly(ctx, x === 0 || y > 1 ? t.dark : pale, x, cy - 3.1, x + 2.3, cy, x, cy + 3.1, x - 2.3, cy);
      }
      for (const s of SIDES) band(ctx, CREAM, 0.4, s * -8, t.y + 4, s * 5, t.y + t.h);
    });
    poly(ctx, "#fbfaf6", -4, t.y, 0, t.y + 5.6, 4, t.y);
    band(ctx, t.dark, 1, -4.2, t.y + 0.4, 0, t.y + 6, 4.2, t.y + 0.4);
    hem(ctx, t, t.dark, 1.8);
  },
  pajamas(ctx, t) {
    body(ctx, t, t.colour);
    pinstripes(ctx, t);
    patch(ctx, -0.6, t.y + 3, 1.2, t.h - 3, CREAM, 0.5);
    for (let i = 0; i < 3; i++) dot(ctx, 0, t.y + t.h * (0.42 + i * 0.22), 0.95, t.dark);
    // A soft notched collar and a breast pocket.
    for (const s of SIDES) poly(ctx, CREAM, 0, t.y + 5, s * 5.4, t.y + 0.4, s * 5.8, t.y + 3.6, s * 2.6, t.y + 4.8);
    patch(ctx, 3, t.y + t.h * 0.46, 4, 3.4, lighten(t.colour, 0.16), 0.8);
  },
  bomber(ctx, t) {
    body(ctx, t, t.colour);
    // A white tee in the open front, a zip either side, ribbed collar and hem, slanted pockets.
    poly(ctx, CREAM, -2.6, t.y, -2, t.y + t.h, 2, t.y + t.h, 2.6, t.y);
    for (const s of SIDES) {
      band(ctx, "#c9ced6", 0.7, s * 2.6, t.y + 1, s * 2, t.y + t.h - 1.6);
      band(ctx, t.dark, 1.2, s * 5, t.y + t.h * 0.82, s * 7.2, t.y + t.h * 0.56);
      patch(ctx, s < 0 ? -5.4 : 2.4, t.y + 0.2, 3, 2.6, INK, 1.1);
    }
    patch(ctx, t.x + 0.8, t.y + t.h - 2.4, t.w / 2 - 2.6, 2.2, INK, 1);
    patch(ctx, 1.8, t.y + t.h - 2.4, t.w / 2 - 2.6, 2.2, INK, 1);
  },
  "sunset-tee"(ctx, t) {
    body(ctx, t, INK);
    nape(ctx, t, "#37323f", 0.5);
    // A big sun going down behind bars.
    const cy = t.y + t.h * 0.6;
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, cy, 4.3, 0, Math.PI * 2);
    ctx.clip();
    for (const [i, fill] of ["#ffd166", "#ff9f45", "#ff6b5e", "#d6478f"].entries())
      patch(ctx, -5, cy - 4.3 + i * 2.2, 10, 2.3, fill, 0);
    for (const [y, h] of [
      [0.6, 0.45],
      [1.9, 0.6],
      [3.1, 0.8],
    ] as const)
      patch(ctx, -5, cy + y, 10, h, INK, 0);
    ctx.restore();
  },
};

export const MORE_OUTFIT_BACKS: Record<MoreOutfit, (ctx: Ctx, t: Torso) => void> = {
  henley(ctx, t) {
    body(ctx, t, t.colour);
    nape(ctx, t, t.dark, 0.5);
  },
  colorblock(ctx, t) {
    blocks(ctx, t);
    nape(ctx, t, t.dark, 0.5);
  },
  argyle(ctx, t) {
    body(ctx, t, t.colour);
    nape(ctx, t, "#fbfaf6", 0.5);
    hem(ctx, t, t.dark, 1.8);
  },
  pajamas(ctx, t) {
    body(ctx, t, t.colour);
    pinstripes(ctx, t);
    nape(ctx, t, CREAM, 0.56);
  },
  bomber(ctx, t) {
    body(ctx, t, t.colour);
    nape(ctx, t, INK, 0.52);
    hem(ctx, t, INK, 2.4);
  },
  "sunset-tee"(ctx, t) {
    body(ctx, t, INK);
    nape(ctx, t, "#37323f", 0.5);
  },
};

// ---------------------------------------------------------------------------------------------
// Hats

type MoreHat = Extract<LobbyHat, "big-bow" | "sombrero" | "deerstalker" | "cupcake" | "panda-hat" | "sprout">;

/** Hats that sit over the crown (hair that would stick up through them is left out). */
export const MORE_COVERS: readonly LobbyHat[] = ["sombrero", "deerstalker", "cupcake", "panda-hat"];

export const MORE_HATS: Record<MoreHat, (ctx: Ctx, r: number, side: number, facing: LobbyFacing) => void> = {
  "big-bow"(ctx, r, side, facing) {
    const x = facing === "left" || facing === "right" ? -side * r * 0.3 : 0;
    const y = -r * 1.02;
    const fill = "#e5486d";
    for (const s of SIDES) {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.bezierCurveTo(x + s * r * 0.35, y - r * 0.75, x + s * r * 1.05, y - r * 0.6, x + s * r * 0.92, y);
      ctx.bezierCurveTo(x + s * r * 1.0, y + r * 0.42, x + s * r * 0.4, y + r * 0.42, x, y);
      ctx.fill();
      // The fold in each loop.
      oval(ctx, x + s * r * 0.5, y - r * 0.06, r * 0.26, r * 0.12, celShade(fill, 0.3), s * -0.35);
    }
    pom(ctx, x, y, r * 0.2, lighten(fill, 0.16));
  },
  sombrero(ctx, r, _side, facing) {
    const straw = "#e3b75c";
    hatBrim(ctx, r, -r * 0.46, 1.72, 0.34, straw);
    // A bright rick-rack round the brim.
    if (facing !== "up")
      for (let i = -4; i <= 4; i++)
        dot(ctx, i * r * 0.34, -r * (0.24 + 0.012 * i * i), r * 0.085, i % 2 === 0 ? "#d9462f" : "#2f9e6e");
    crownDome(ctx, r, -r * 0.5, 0.78, 1.0, straw);
    hatBand(ctx, r, -r * 0.74, 0.24, 0.82, "#d9462f");
    for (let i = -2; i <= 2; i++) dot(ctx, i * r * 0.3, -r * 0.62, r * 0.07, CREAM);
  },
  deerstalker(ctx, r, _side, facing) {
    const tweed = "#8a7350";
    const dark = shade(tweed, -0.2);
    const toward = facing === "down" || facing === "up";
    // Peaks front and back.
    if (toward) hatBrim(ctx, r, -r * 0.42, 0.96, 0.2, dark);
    else for (const s of SIDES) box(ctx, s > 0 ? r * 0.4 : -r * 1.42, -r * 0.5, r * 1.02, r * 0.2, r * 0.1, dark);
    crownDome(ctx, r, -r * 0.42, 1.1, 0.94, tweed);
    // The check, and the flaps tied up in a bow on top.
    for (const k of [-0.5, 0, 0.5])
      line(ctx, dark, 0.7, k * r, -r * 0.5, k * r * 0.72, -r * (1.3 - Math.abs(k) * 0.35));
    line(ctx, dark, 0.7, -r * 0.98, -r * 0.8, r * 0.98, -r * 0.8);
    for (const s of SIDES) oval(ctx, s * r * 0.3, -r * 1.42, r * 0.28, r * 0.14, lighten(tweed, 0.18), s * -0.3);
    pom(ctx, 0, -r * 1.4, r * 0.1, dark);
  },
  cupcake(ctx, r) {
    // A paper case for the band, swirled icing, sprinkles and a cherry.
    ctx.fillStyle = "#d98a5b";
    ctx.beginPath();
    ctx.moveTo(-r * 0.98, -r * 0.86);
    ctx.lineTo(r * 0.98, -r * 0.86);
    ctx.lineTo(r * 0.84, -r * 0.4);
    ctx.lineTo(-r * 0.84, -r * 0.4);
    ctx.fill();
    for (let i = -3; i <= 3; i++) line(ctx, "#b56a3f", 0.8, i * r * 0.27, -r * 0.84, i * r * 0.23, -r * 0.44);
    const icing = "#f7b6cf";
    for (const [y, w, h] of [
      [0.98, 1.08, 0.27],
      [1.3, 0.8, 0.25],
      [1.58, 0.48, 0.2],
    ] as const) {
      oval(ctx, 0, -r * (y - 0.06), r * w, r * h, celShade(icing, 0.2));
      oval(ctx, 0, -r * y, r * w, r * h, icing);
    }
    for (const [x, y, c] of [
      [-0.7, 1.0, "#38bdf8"],
      [-0.2, 0.92, "#ffd166"],
      [0.42, 1.02, "#3fb68b"],
      [0.8, 0.94, "#e5486d"],
      [-0.42, 1.32, "#e5486d"],
      [0.3, 1.34, "#38bdf8"],
    ] as const)
      box(ctx, x * r - 0.9, -y * r, 1.8, 0.8, 0.4, c);
    pom(ctx, 0, -r * 1.84, r * 0.17, "#d3213a");
  },
  "panda-hat"(ctx, r, side, facing) {
    if (facing === "up") coverBack(ctx, r, side, facing, "#fbfaf6");
    for (const s of SIDES) pom(ctx, s * r * 0.8, -r * 1.12, r * 0.32, INK);
    crownDome(ctx, r, -r * 0.26, 1.14, 1.08, "#fbfaf6");
    if (facing === "up") return;
    const x = facing === "down" ? 0 : side * r * 0.3;
    for (const s of SIDES) {
      oval(ctx, x + s * r * 0.4, -r * 0.8, r * 0.19, r * 0.23, INK, s * 0.4);
      dot(ctx, x + s * r * 0.37, -r * 0.83, r * 0.07, "#ffffff");
    }
    oval(ctx, x, -r * 0.6, r * 0.1, r * 0.07, INK);
    hatBand(ctx, r, -r * 0.4, 0.18, 1.14, "#e6e1d6");
  },
  sprout(ctx, r) {
    // A seedling growing from the crown.
    line(ctx, "#4e8a3a", 1.5, 0, -r * 0.92, r * 0.04, -r * 1.42);
    for (const s of SIDES) {
      ctx.fillStyle = s < 0 ? "#7cc452" : "#63ad3e";
      ctx.beginPath();
      ctx.moveTo(r * 0.04, -r * 1.4);
      ctx.quadraticCurveTo(s * r * 0.28, -r * 1.95, s * r * 0.86, -r * 1.76);
      ctx.quadraticCurveTo(s * r * 0.62, -r * 1.3, r * 0.04, -r * 1.4);
      ctx.fill();
      line(ctx, "#4e8a3a", 0.6, r * 0.04, -r * 1.42, s * r * 0.58, -r * 1.66);
    }
  },
};

// ---------------------------------------------------------------------------------------------
// Glasses

type MoreGlasses = Extract<LobbyGlasses, "rimless" | "hexagon" | "butterfly-frames" | "ski-goggles" | "masquerade">;

export const MORE_GLASSES: Record<MoreGlasses, (ctx: Ctx, r: number, dx: number) => void> = {
  rimless(ctx, r, dx) {
    for (const s of SIDES) {
      const x = lensX(r, dx, s);
      box(ctx, x - r * 0.29, -r * 0.18, r * 0.58, r * 0.42, r * 0.15, "rgba(214,236,250,0.5)");
      line(ctx, "rgba(255,255,255,0.95)", 0.8, x - r * 0.14, r * 0.08, x + r * 0.06, -r * 0.1);
    }
    frame(ctx, r, dx, "#aab2bd");
  },
  hexagon(ctx, r, dx) {
    for (const s of SIDES) {
      const x = lensX(r, dx, s);
      ctx.beginPath();
      for (let i = 0; i < 6; i++)
        ctx.lineTo(x + Math.cos((i * Math.PI) / 3) * r * 0.33, r * 0.02 + Math.sin((i * Math.PI) / 3) * r * 0.31);
      ctx.closePath();
      ctx.fillStyle = "rgba(255,226,150,0.35)";
      ctx.fill();
      ctx.strokeStyle = "#c98f1b";
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
    frame(ctx, r, dx, "#c98f1b");
  },
  "butterfly-frames"(ctx, r, dx) {
    for (const s of SIDES) {
      const x = lensX(r, dx, s);
      // An upper and a lower wing each side, with a spot.
      oval(ctx, x + s * r * 0.08, -r * 0.1, r * 0.38, r * 0.26, "#7c4fd6", s * -0.4);
      oval(ctx, x, r * 0.18, r * 0.27, r * 0.19, "#b48cf2", s * 0.4);
      dot(ctx, x + s * r * 0.24, -r * 0.18, r * 0.08, "#ffd166");
      oval(ctx, x - s * r * 0.02, 0, r * 0.18, r * 0.16, "#241a3a");
      dot(ctx, x - r * 0.07, -r * 0.06, r * 0.05, "rgba(255,255,255,0.9)");
    }
    frame(ctx, r, dx, "#4b2f8a");
  },
  "ski-goggles"(ctx, r, dx) {
    const x = dx * 1.15;
    line(ctx, "#d3213a", r * 0.22, -r * 0.94, -r * 0.04, r * 0.94, -r * 0.04);
    box(ctx, x - r * 0.84, -r * 0.4, r * 1.68, r * 0.78, r * 0.32, "#f4f1ea");
    box(ctx, x - r * 0.72, -r * 0.3, r * 1.44, r * 0.58, r * 0.24, "#ff8a3d");
    box(ctx, x - r * 0.72, -r * 0.3, r * 1.44, r * 0.27, r * 0.2, "#ffc24d");
    line(ctx, "rgba(255,255,255,0.85)", r * 0.09, x - r * 0.46, r * 0.02, x - r * 0.26, -r * 0.18);
  },
  masquerade(ctx, r, dx) {
    const x = dx * 1.15;
    ctx.fillStyle = "#5b1f6b";
    ctx.beginPath();
    ctx.moveTo(x, -r * 0.2);
    ctx.quadraticCurveTo(x + r * 0.5, -r * 0.5, x + r * 1.02, -r * 0.46);
    ctx.quadraticCurveTo(x + r * 0.92, r * 0.3, x + r * 0.42, r * 0.32);
    ctx.quadraticCurveTo(x + r * 0.14, r * 0.3, x, r * 0.12);
    ctx.quadraticCurveTo(x - r * 0.14, r * 0.3, x - r * 0.42, r * 0.32);
    ctx.quadraticCurveTo(x - r * 0.92, r * 0.3, x - r * 1.02, -r * 0.46);
    ctx.quadraticCurveTo(x - r * 0.5, -r * 0.5, x, -r * 0.2);
    ctx.fill();
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 0.9;
    ctx.stroke();
    for (const s of SIDES) {
      const e = lensX(r, dx, s);
      oval(ctx, e, r * 0.02, r * 0.23, r * 0.15, "#fbfaf6", s * -0.2);
      dot(ctx, e, r * 0.03, r * 0.1, "#1a0f0a");
    }
    star4(ctx, x, -r * 0.18, r * 0.1, "#ffd166");
  },
};

// ---------------------------------------------------------------------------------------------
// Hair

type MoreHair = Extract<LobbyHair, "two-block" | "butterfly-cut" | "high-pigtails" | "hero-spikes" | "soft-perm">;

export const MORE_HAIR: Record<MoreHair, HairStyle> = {
  "two-block": {
    // A full fringe parted in the middle over short sides.
    line: [
      0.97, -0.02, 0.9, -0.2, 0.7, -0.16, 0.42, -0.26, 0.14, -0.56, 0, -0.62, -0.14, -0.56, -0.42, -0.26, -0.7, -0.16,
      -0.9, -0.2, -0.97, -0.02,
    ],
    nape: 0.4,
    vol: 0.12,
    texture: "straight",
    part: 0,
  },
  "butterfly-cut": {
    // Long, with short layers flicking out at the cheeks.
    line: [
      0.88, 0.7, 0.84, 0.2, 0.74, -0.14, 0.46, -0.44, 0.16, -0.62, 0, -0.66, -0.16, -0.62, -0.46, -0.44, -0.74, -0.14,
      -0.84, 0.2, -0.88, 0.7,
    ],
    nape: 1.1,
    vol: 0.12,
    texture: "wavy",
    part: 0,
    overFromBehind: true,
    back(c, h) {
      hang(c, h, h.facing === "up" ? 1.8 : 1.6, 1.16, "wavy");
      if (h.facing === "up") return;
      c.fillStyle = h.fill;
      for (const s of SIDES) {
        c.beginPath();
        c.moveTo(s * h.r * 0.86, h.r * 0.1);
        c.quadraticCurveTo(s * h.r * 1.2, h.r * 0.6, s * h.r * 1.5, h.r * 0.62);
        c.quadraticCurveTo(s * h.r * 1.2, h.r * 0.98, s * h.r * 0.8, h.r * 0.9);
        c.fill();
      }
    },
  },
  "high-pigtails": {
    line: [
      0.96, 0.04, 0.84, -0.26, 0.6, -0.3, 0.3, -0.36, 0, -0.32, -0.3, -0.36, -0.6, -0.3, -0.84, -0.26, -0.96, 0.04,
    ],
    nape: 0.55,
    vol: 0.06,
    texture: "straight",
    overFromBehind: true,
    back(c, h) {
      const { r } = h;
      for (const s of SIDES) {
        tail(c, h, s * r * 0.86, -r * 0.82, r * 1.75, r * 0.5, s * -0.42);
        tie(c, s * r * 0.86, -r * 0.8, r * 0.42, s * 0.7);
      }
    },
  },
  "hero-spikes": {
    // Tall swept spikes, an anime lead's.
    line: [
      0.96, 0, 0.8, -0.3, 0.62, -0.08, 0.44, -0.46, 0.2, -0.12, 0.02, -0.5, -0.22, -0.16, -0.44, -0.5, -0.64, -0.1,
      -0.82, -0.32, -0.96, 0,
    ],
    nape: 0.6,
    vol: 0.12,
    texture: "straight",
    sharp: true,
    top(c, h) {
      spikes(c, h, [-2.95, -2.45, -2.0, -1.57, -1.1, -0.65, -0.2], 1.78, 0.8);
    },
  },
  "soft-perm": {
    line: [
      0.97, 0.1, 0.88, -0.14, 0.7, -0.2, 0.48, -0.16, 0.24, -0.26, 0, -0.2, -0.24, -0.26, -0.48, -0.16, -0.7, -0.2,
      -0.88, -0.14, -0.97, 0.1,
    ],
    nape: 0.62,
    vol: 0.13,
    texture: "curly",
    back(c, h) {
      puff(c, h, -h.r * 0.24, 0.94, 0.24, [-2.95, -2.5, -2.05, -1.57, -1.1, -0.64, -0.2]);
    },
  },
};
