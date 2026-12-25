import type { LobbyFacing, LobbyGlasses, LobbyHair, LobbyHat, LobbyOutfit } from "@plaza/contracts";
import type { Sleeve, Torso } from "./figure-draw";
import { hang, knot, tie, type HairStyle } from "./figure-head";
import { ball, celShade, lighten, shade } from "./figure-kit";
import { LIVE_NEW_GLASSES, LIVE_NEW_HAIR, LIVE_NEW_HATS, LIVE_TEMPLES } from "./figure-livelooks";
import { pashminaTail } from "./figure-office";
import { band, body, clipped, nape, patch, poly } from "./figure-outfits-packs";
import { hitOf, NO_CUE, type Cue } from "./live-cues";
import { note } from "./live-bits";
import { REST, type Leap } from "./jump";
import { crownDome, frame, hatBand, hatBrim, lensX, pom } from "./figure-wear";
import { box, coverBack, dot, line, oval, star4 } from "./figure-wear-packs";

/**
 * The v2.46 looks: outfits, hats, glasses and hair, spread into the tables of `figure-draw.ts` and
 * `figure-head.ts`, in the same cel look and on the same kits as `figure-more.ts` (which this mirrors;
 * the new shoes and pants are drawn in `figure-draw.ts` with the live legs).
 *
 * `LIVE_HEAD` holds the few moving parts of hats and glasses (a propeller, a screen, a drizzle). They
 * are drawn each frame over the head sprite in the same head space; under reduced motion and in still
 * thumbnails the clock is 0 and they show one settled pose.
 */

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const SIDES = [-1, 1] as const;
const CREAM = "#f4f1ea";
const INK = "#1f1d24";
const GOLD = "#e0a526";

/** Screen sign the head faces: -1 left, 1 right, 0 toward or away from us. */
const turned = (facing: LobbyFacing): -1 | 0 | 1 => (facing === "left" ? -1 : facing === "right" ? 1 : 0);

// ---------------------------------------------------------------------------------------------
// Outfits

type LookOutfit = Extract<
  LobbyOutfit,
  | "batik-parang"
  | "batik-mega"
  | "beskap"
  | "kebaya-encim"
  | "site-vest"
  | "blazer"
  | "ninja"
  | "frog-suit"
  | "pilot-suit"
>;

const FROG = "#69b74c";
const SITE_SHIRT = "#33507d";

export const LOOK46_SLEEVES: Record<LookOutfit, Sleeve> = {
  "batik-parang": { cover: 0.5, fill: "cloth", cuff: "dark" },
  "batik-mega": { cover: 0.88, fill: "cloth", cuff: "dark" },
  beskap: { cover: 0.88, fill: "#24222c", cuff: GOLD },
  "kebaya-encim": { cover: 0.88, fill: "lace", cuff: "cloth" },
  "site-vest": { cover: 0.88, fill: SITE_SHIRT, cuff: "#263d61" },
  blazer: { cover: 0.88, fill: "cloth", cuff: "#fbfaf6" },
  ninja: { cover: 0.88, fill: "#2b2d3a", cuff: "#565b70" },
  "frog-suit": { cover: 0.88, fill: FROG, cuff: null },
  "pilot-suit": { cover: 0.88, fill: "#eef1f6", cuff: "cloth" },
};

/** Parang: broad slanting bands, each edged pale and holding a row of leaning blades. */
function parang(ctx: Ctx, t: Torso) {
  body(ctx, t, t.colour);
  clipped(ctx, t, 0, () => {
    const pale = lighten(t.colour, 0.72);
    const mid = shade(t.colour, -0.18);
    ctx.save();
    ctx.translate(0, t.y + t.h * 0.5);
    ctx.rotate(-0.72);
    for (let i = -2; i <= 2; i++) {
      const y = i * 5.4;
      patch(ctx, -18, y - 0.4, 36, 0.8, pale, 0);
      patch(ctx, -18, y + 2, 36, 1.6, mid, 0);
      for (let x = -16; x < 17; x += 4.2) oval(ctx, x + (i % 2 ? 2 : 0), y + 2.8, 1.5, 0.95, pale, 0.7);
    }
    ctx.restore();
  });
}

/** Megamendung: heaped clouds, each a stack of ever paler scallops. */
function clouds(ctx: Ctx, t: Torso) {
  body(ctx, t, t.colour);
  clipped(ctx, t, 0, () => {
    const cloud = (x: number, y: number, s: number) => {
      for (const [k, fill] of [
        [1, shade(t.colour, -0.2)],
        [0.76, lighten(t.colour, 0.34)],
        [0.5, lighten(t.colour, 0.66)],
        [0.24, "#ffffff"],
      ] as const) {
        ctx.fillStyle = fill;
        ctx.beginPath();
        for (const [dx, dy, r] of [
          [-3.2, 0.4, 2.2],
          [0, -1, 2.9],
          [3.2, 0.4, 2.2],
        ] as const) {
          ctx.moveTo(x + dx * s * k + r * s * k, y + dy * s * k);
          ctx.arc(x + dx * s * k, y + dy * s * k, r * s * k, 0, TAU);
        }
        ctx.fill();
      }
    };
    cloud(-6.4, t.y + t.h * 0.42, 0.9);
    cloud(6.8, t.y + t.h * 0.36, 0.86);
    cloud(-1.2, t.y + t.h * 0.86, 1);
    cloud(9.6, t.y + t.h * 0.94, 0.8);
    cloud(-10.6, t.y + t.h * 0.98, 0.8);
  });
}

/** A shirt front over a print: a plain placket, buttons and a pointed collar. */
function shirtFront(ctx: Ctx, t: Torso, collar: string) {
  patch(ctx, -0.9, t.y + 2, 1.8, t.h - 2.4, collar, 0);
  for (let i = 0; i < 3; i++) dot(ctx, 0, t.y + t.h * (0.42 + i * 0.21), 0.75, CREAM);
  for (const s of SIDES)
    poly(ctx, collar, s * 0.4, t.y + 2.8, s * 1.2, t.y - 0.6, s * 6, t.y - 0.4, s * 3.6, t.y + 4.6);
}

const JARIK = "#8a5426";
/** The jarik cloth showing round the hips under a jacket. */
function jarik(ctx: Ctx, t: Torso) {
  const y = t.y + t.h - 3.4;
  patch(ctx, t.x + 0.4, y, t.w - 0.8, 4.8, JARIK, 1.6);
  for (let x = t.x + 2.2; x < t.x + t.w - 1; x += 3.2) oval(ctx, x, y + 2.4, 0.6, 1.3, "#efcf94", 0.6);
}

/** A flower with four round petals, for embroidery. */
function stitched(ctx: Ctx, x: number, y: number, s: number, fill: string) {
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + 0.78;
    dot(ctx, x + Math.cos(a) * s * 0.7, y + Math.sin(a) * s * 0.7, s * 0.62, fill);
  }
  dot(ctx, x, y, s * 0.5, "#ffd166");
}

function siteStrips(ctx: Ctx, t: Torso, fill: string) {
  const y = t.y + t.h * 0.56;
  patch(ctx, t.x + 0.6, y, t.w - 1.2, 2.6, fill, 0);
  patch(ctx, t.x + 0.6, y + 0.8, t.w - 1.2, 1, "#eef3f8", 0);
}

export const LOOK46_OUTFITS: Record<LookOutfit, (ctx: Ctx, t: Torso) => void> = {
  "batik-parang"(ctx, t) {
    parang(ctx, t);
    shirtFront(ctx, t, t.dark);
  },
  "batik-mega"(ctx, t) {
    clouds(ctx, t);
    shirtFront(ctx, t, t.dark);
  },
  beskap(ctx, t) {
    // A Javanese jacket: black, buttoned off centre, a standing gold-edged collar, a chain and jarik.
    jarik(ctx, t);
    const coat = "#2a2833";
    ctx.fillStyle = coat;
    ctx.beginPath();
    ctx.roundRect(t.x, t.y, t.w, t.h - 1.6, [7.4, 7.4, 2, 2]);
    ctx.fill();
    band(ctx, t.light, 1.1, -3.4, t.y + 1.4, 3, t.y + 5, 2.6, t.y + t.h - 2.4);
    for (let i = 0; i < 4; i++) dot(ctx, 4.9 - i * 0.1, t.y + 4.4 + i * 2.2, 0.8, "#ffd447");
    patch(ctx, -5, t.y - 1.2, 10, 3.2, coat, 1.4);
    patch(ctx, -5, t.y + 1.2, 10, 1, "#ffd447", 0.5);
    // The keris chain, looped from the button to the pocket.
    ctx.strokeStyle = "#ffd447";
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(1.6, t.y + 7);
    ctx.quadraticCurveTo(-3, t.y + 11.4, -7, t.y + 7.2);
    ctx.stroke();
    stitched(ctx, -6.4, t.y + 5.6, 1.1, "#f4f1ea");
  },
  "kebaya-encim"(ctx, t) {
    // Pale voile with a scalloped, flower-embroidered edge down the front and round the hem.
    const cloth = lighten(t.colour, 0.72);
    ctx.fillStyle = cloth;
    ctx.beginPath();
    ctx.moveTo(-7.4, t.y + t.h - 2);
    ctx.lineTo(0, t.y + t.h + 3.4);
    ctx.lineTo(7.4, t.y + t.h - 2);
    ctx.fill();
    body(ctx, t, cloth);
    poly(ctx, t.bare, -3.6, t.y, 0, t.y + 6, 3.6, t.y);
    for (const s of SIDES) {
      band(ctx, t.colour, 2, s * 4, t.y + 0.4, 0, t.y + 6.4, 0, t.y + t.h);
      for (let i = 0; i < 4; i++) dot(ctx, s * (1.4 + i * 2.4), t.y + t.h + 1.6 - i * 1.2, 1.3, t.colour);
      stitched(ctx, s * 5.4, t.y + 5.2, 1.5, t.colour);
      stitched(ctx, s * 7, t.y + t.h - 3, 1.7, t.colour);
      stitched(ctx, s * 3.2, t.y + t.h - 1.6, 1.4, t.dark);
      oval(ctx, s * 5.2, t.y + 8.4, 1.4, 0.7, "#4fae7d", s * 0.7);
    }
    for (let i = 0; i < 3; i++) dot(ctx, 0, t.y + 7.2 + i * 2.6, 0.9, "#ffd447");
  },
  "site-vest"(ctx, t) {
    // An orange mesh vest over a work shirt: reflective braces and band, a zip, a radio pocket, pens.
    body(ctx, t, SITE_SHIRT);
    const vest = "#ff7a26";
    clipped(ctx, t, 0, () => {
      poly(
        ctx,
        vest,
        t.x - 1,
        t.y + 1.4,
        -3.6,
        t.y - 1,
        0,
        t.y + 6.4,
        3.6,
        t.y - 1,
        t.x + t.w + 1,
        t.y + 1.4,
        t.x + t.w + 1,
        t.y + t.h + 1,
        t.x - 1,
        t.y + t.h + 1,
      );
      siteStrips(ctx, t, "#c9d2dc");
      for (const s of SIDES) patch(ctx, s * 6.2 - 1.2, t.y, 2.4, t.h * 0.56, "#e4eaf0", 0);
    });
    for (const s of SIDES) poly(ctx, SITE_SHIRT, 0, t.y + 5, s * 1, t.y - 0.6, s * 4.8, t.y - 0.4, s * 3, t.y + 3.6);
    band(ctx, "#7a3208", 1, 0, t.y + 6.4, 0, t.y + t.h - 0.6);
    patch(ctx, 2.8, t.y + t.h - 4, 5, 3, celShade(vest, 0.26), 0.7);
    for (const [x, c] of [
      [4, "#2f6ce0"],
      [5.6, "#1f1d24"],
    ] as const)
      patch(ctx, x, t.y + t.h - 5.4, 0.9, 2.4, c, 0.4);
  },
  blazer(ctx, t) {
    // Open over a white tee: notched lapels, one button, a pocket square.
    body(ctx, t, "#fbfaf6");
    nape(ctx, t, "#dcd6c8", 0.42);
    clipped(ctx, t, 0, () => {
      for (const s of SIDES)
        poly(
          ctx,
          t.colour,
          s * 11,
          t.y - 1,
          s * 3.4,
          t.y - 1,
          s * 0.6,
          t.y + 9,
          s * 2.6,
          t.y + t.h + 1,
          s * 11,
          t.y + t.h + 1,
        );
    });
    for (const s of SIDES) {
      poly(ctx, t.dark, s * 3.2, t.y, s * 6.8, t.y + 0.6, s * 6, t.y + 3, s * 7.2, t.y + 3.8, s * 0.7, t.y + 9.2);
      patch(ctx, s < 0 ? -8.6 : 4.2, t.y + t.h - 4, 4.4, 1.2, t.dark, 0.6);
    }
    dot(ctx, 1.1, t.y + 9.8, 0.8, GOLD);
    poly(ctx, "#ff8f6b", 5, t.y + 5.6, 6, t.y + 3.9, 7, t.y + 5, 8, t.y + 4.2, 8.2, t.y + 5.8);
  },
  ninja(ctx, t) {
    const suit = "#2b2d3a";
    body(ctx, t, suit);
    // Crossed fronts over mesh, a red sash with its knot, wrapped cords.
    poly(ctx, "#565b70", -4.2, t.y, 0, t.y + 5, 4.2, t.y);
    band(ctx, "#454a5e", 2.4, -5.2, t.y + 0.2, 4.6, t.y + t.h * 0.62);
    band(ctx, "#454a5e", 2.4, 5.2, t.y + 0.2, 0.4, t.y + 4.4);
    patch(ctx, t.x + 0.4, t.y + t.h * 0.62, t.w - 0.8, 3, t.colour, 1.2);
    patch(ctx, -2, t.y + t.h * 0.6, 3.8, 3.5, lighten(t.colour, 0.2), 1.2);
    poly(ctx, t.colour, -0.8, t.y + t.h * 0.8, 1.8, t.y + t.h * 0.8, 3.8, t.y + t.h + 2, 1.6, t.y + t.h + 1.2);
    poly(ctx, t.dark, -1.4, t.y + t.h * 0.8, 0.4, t.y + t.h * 0.8, -0.8, t.y + t.h + 2, -2.8, t.y + t.h + 1.4);
  },
  "frog-suit"(ctx, t) {
    // A soft one-piece: a pale belly, a zip and two round pockets.
    body(ctx, t, FROG, 0.8);
    oval(ctx, 0, t.y + t.h * 0.6, 6.6, t.h * 0.52, "#e9f3b8");
    band(ctx, "#a9b96a", 0.9, 0, t.y + 1, 0, t.y + t.h * 0.7);
    dot(ctx, 0, t.y + t.h * 0.72, 1, "#ffd166");
    for (const s of SIDES) {
      oval(ctx, s * 8, t.y + t.h * 0.74, 1.9, 2.2, celShade(FROG, 0.26));
      dot(ctx, s * 7.6, t.y + 3.6, 1, shade(FROG, -0.14));
      dot(ctx, s * 8.8, t.y + 5.8, 0.7, shade(FROG, -0.14));
    }
  },
  "pilot-suit"(ctx, t) {
    // A robot pilot's plugsuit: white shell, colour side panels, black seams and a lit core.
    body(ctx, t, "#eef1f6");
    clipped(ctx, t, 0, () => {
      for (const s of SIDES) {
        poly(
          ctx,
          t.colour,
          s * 11,
          t.y - 1,
          s * 6.2,
          t.y - 1,
          s * 7.4,
          t.y + 6,
          s * 4.6,
          t.y + t.h + 1,
          s * 11,
          t.y + t.h + 1,
        );
        band(ctx, INK, 0.9, s * 6.2, t.y - 1, s * 7.2, t.y + 6, s * 4.6, t.y + t.h);
      }
    });
    patch(ctx, -5.4, t.y - 0.6, 10.8, 3, INK, 1.4);
    oval(ctx, 0, t.y + 6.4, 4.2, 3.4, INK);
    oval(ctx, 0, t.y + 6.4, 2.8, 2.1, "#23c8e8");
    oval(ctx, -0.7, t.y + 5.8, 1.2, 0.8, "#c9f6ff");
    patch(ctx, -3.6, t.y + t.h - 2.8, 7.2, 1.4, INK, 0.7);
  },
};

export const LOOK46_OUTFIT_BACKS: Record<LookOutfit, (ctx: Ctx, t: Torso) => void> = {
  "batik-parang"(ctx, t) {
    parang(ctx, t);
    nape(ctx, t, t.dark, 0.5);
  },
  "batik-mega"(ctx, t) {
    clouds(ctx, t);
    nape(ctx, t, t.dark, 0.5);
  },
  beskap(ctx, t) {
    jarik(ctx, t);
    ctx.fillStyle = "#2a2833";
    ctx.beginPath();
    ctx.roundRect(t.x, t.y, t.w, t.h - 1.6, [7.4, 7.4, 2, 2]);
    ctx.fill();
    // Cut high at the back for the keris, tucked in its sash.
    patch(ctx, -5, t.y - 0.6, 10, 2.8, "#383544", 1.4);
    patch(ctx, -5, t.y + 1.6, 10, 0.9, "#ffd447", 0.4);
    ctx.save();
    ctx.translate(1.4, t.y + t.h - 3);
    ctx.rotate(0.7);
    patch(ctx, -1.2, -7.4, 2.4, 9, "#8a5426", 1);
    patch(ctx, -2.8, -2.8, 5.6, 1.8, "#ffd447", 0.8);
    ctx.restore();
  },
  "kebaya-encim"(ctx, t) {
    body(ctx, t, lighten(t.colour, 0.72));
    nape(ctx, t, t.colour, 0.44);
    for (let i = -3; i <= 3; i++) dot(ctx, i * 3, t.y + t.h - 0.4, 1.4, t.colour);
    for (const x of [-6, 0, 6]) stitched(ctx, x, t.y + t.h - 3.6, 1.5, t.colour);
  },
  "site-vest"(ctx, t) {
    body(ctx, t, "#ff7a26");
    clipped(ctx, t, 0, () => {
      // The reflective cross-back.
      for (const s of SIDES) band(ctx, "#e4eaf0", 2.4, s * 8, t.y - 1, s * -5, t.y + t.h * 0.62);
      siteStrips(ctx, t, "#c9d2dc");
    });
    nape(ctx, t, SITE_SHIRT, 0.46);
  },
  blazer(ctx, t) {
    body(ctx, t, t.colour);
    nape(ctx, t, t.dark, 0.5);
    band(ctx, t.dark, 0.9, 0, t.y + t.h * 0.56, 0, t.y + t.h - 0.4);
  },
  ninja(ctx, t) {
    body(ctx, t, "#2b2d3a");
    nape(ctx, t, "#454a5e", 0.5);
    patch(ctx, t.x + 0.4, t.y + t.h * 0.62, t.w - 0.8, 3, t.colour, 1.2);
  },
  "frog-suit"(ctx, t) {
    body(ctx, t, FROG, 0.8);
    for (const [x, y, r] of [
      [-4, 0.4, 1.8],
      [3.6, 0.32, 1.3],
      [1, 0.7, 2],
      [-7, 0.76, 1.2],
    ] as const)
      dot(ctx, x, t.y + t.h * y, r, shade(FROG, -0.13));
  },
  "pilot-suit"(ctx, t) {
    body(ctx, t, "#eef1f6");
    clipped(ctx, t, 0, () => {
      for (const s of SIDES) patch(ctx, s < 0 ? -11 : 7, t.y - 1, 4, t.h + 2, t.colour, 0);
    });
    patch(ctx, -5.4, t.y - 0.6, 10.8, 3, INK, 1.4);
    for (let i = 0; i < 4; i++) patch(ctx, -2, t.y + 3.6 + i * 2.5, 4, 1.7, i % 2 ? "#23c8e8" : INK, 0.7);
  },
};
// ---------------------------------------------------------------------------------------------
// Hats

type LookHat = Extract<
  LobbyHat,
  | "site-helmet"
  | "udeng"
  | "headlamp"
  | "laurel"
  | "bee-antennae"
  | "astro-bubble"
  | "shark-hood"
  | "rain-cloud"
  | "siger"
>;

/** Hats that sit over the crown (hair above the brim is left out). */
export const LOOK46_COVERS: readonly LobbyHat[] = ["site-helmet", "udeng", "shark-hood", "siger"];
export const LOOK46_HIDES_HAIR: readonly LobbyHat[] = ["shark-hood"];
export const LOOK46_HIDES_EARS: readonly LobbyHat[] = ["shark-hood", "site-helmet"];

const SHARK = "#6f8fae";

export const LOOK46_HATS: Record<LookHat, (ctx: Ctx, r: number, side: number, facing: LobbyFacing) => void> = {
  "site-helmet"(ctx, r, _side, facing) {
    // A white helmet with a chin strap and ear defenders clipped to its sides.
    const shell = "#f7f8fa";
    const s = turned(facing);
    const muff = "#e5533d";
    if (s === 0) {
      for (const e of SIDES) {
        line(ctx, "#596274", 1.4, e * r * 1.02, -r * 0.5, e * r * 1.08, -r * 0.1);
        box(ctx, e * r * 1.08 - r * 0.2, -r * 0.24, r * 0.4, r * 0.62, r * 0.18, muff);
        box(ctx, e * r * 1.02 - r * 0.09, -r * 0.18, r * 0.18, r * 0.5, r * 0.08, INK);
      }
      hatBrim(ctx, r, -r * 0.44, 1.2, facing === "down" ? 0.22 : 0.15, "#dfe4ea");
    } else {
      // The peak reaches forward only.
      ctx.fillStyle = "#cdd4dc";
      ctx.beginPath();
      ctx.moveTo(-s * r * 1.04, -r * 0.5);
      ctx.lineTo(s * r * 0.9, -r * 0.56);
      ctx.quadraticCurveTo(s * r * 1.5, -r * 0.46, s * r * 1.42, -r * 0.3);
      ctx.quadraticCurveTo(s * r * 0.8, -r * 0.34, -s * r * 1.04, -r * 0.34);
      ctx.fill();
    }
    crownDome(ctx, r, -r * 0.44, 1.05, 0.96, shell);
    for (const k of [-0.34, 0, 0.34])
      box(ctx, k * r - r * 0.07 + s * r * 0.1, -r * 1.34, r * 0.14, r * 0.74, r * 0.07, "#dfe4ea");
    if (facing === "down") {
      box(ctx, -r * 0.26, -r * 0.74, r * 0.52, r * 0.24, r * 0.06, "#2f6ce0");
      dot(ctx, 0, -r * 0.62, r * 0.07, "#ffd447");
    }
    if (s !== 0) {
      line(ctx, "#596274", 1.5, -s * r * 0.62, -r * 0.5, -s * r * 0.62, r * 0.02);
      ball(ctx, -s * r * 0.62, r * 0.1, r * 0.32, r * 0.38, muff, null);
      ball(ctx, -s * r * 0.62, r * 0.1, r * 0.17, r * 0.22, "#ff8a6b", null);
    }
  },
  udeng(ctx, r, _side, facing) {
    // The Balinese headcloth: a folded batik band rising to a fan at the front, open on top.
    const base = "#7d2b3a";
    const deep = shade(base, -0.14);
    const s = turned(facing);
    if (facing === "up") {
      hatBand(ctx, r, -r * 0.84, 0.46, 1.06, base);
      // The knot at the nape and its two tails.
      for (const e of SIDES) poly(ctx, deep, 0, -r * 0.6, e * r * 0.5, -r * 0.14, e * r * 0.18, r * 0.02);
      pom(ctx, 0, -r * 0.58, r * 0.17, base);
    } else {
      const x = s * r * 0.42;
      ctx.fillStyle = base;
      ctx.beginPath();
      ctx.moveTo(-r * 1.06, -r * 0.4);
      ctx.quadraticCurveTo(-r * 1.02, -r * 0.92, x - r * 0.5, -r * 0.94);
      ctx.quadraticCurveTo(x - r * 0.5, -r * 1.5, x - r * 0.12, -r * 1.72);
      ctx.quadraticCurveTo(x + r * 0.1, -r * 1.42, x + r * 0.5, -r * 1.46);
      ctx.quadraticCurveTo(x + r * 0.36, -r * 1.1, x + r * 0.5, -r * 0.92);
      ctx.quadraticCurveTo(r * 1.02, -r * 0.9, r * 1.06, -r * 0.4);
      ctx.quadraticCurveTo(0, -r * 0.6, -r * 1.06, -r * 0.4);
      ctx.fill();
      poly(ctx, deep, x - r * 0.1, -r * 0.6, x - r * 0.08, -r * 1.62, x + r * 0.2, -r * 1.36, x + r * 0.34, -r * 0.62);
      line(ctx, GOLD, 1.1, -r * 0.98, -r * 0.5, -r * 0.4, -r * 0.62, r * 0.4, -r * 0.62, r * 0.98, -r * 0.5);
    }
    for (const k of [-0.76, -0.4, 0.56, 0.84]) stitched(ctx, k * r, -r * 0.72, r * 0.075, "#f3dca4");
  },
  headlamp(ctx, r, side, facing) {
    const strap = "#2f3543";
    hatBand(ctx, r, -r * 0.84, 0.32, 1.07, strap);
    hatBand(ctx, r, -r * 0.73, 0.1, 1.07, "#ffb02e");
    if (facing === "up") {
      box(ctx, -r * 0.3, -r * 0.88, r * 0.6, r * 0.4, r * 0.1, "#1f2430");
      dot(ctx, r * 0.16, -r * 0.68, r * 0.06, "#ff4d4d");
      return;
    }
    const x = turned(facing) === 0 ? 0 : side * r * 0.74;
    const w = turned(facing) === 0 ? 0.34 : 0.24;
    box(ctx, x - r * w, -r * 0.98, r * w * 2, r * 0.58, r * 0.18, "#ffb02e");
    oval(ctx, x + side * (turned(facing) === 0 ? 0 : r * 0.1), -r * 0.69, r * w * 0.72, r * 0.2, "#fffbe0");
  },
  laurel(ctx, r, _side, facing) {
    // Two sprays of gold leaves round the brow, open over the forehead.
    const back = facing === "up";
    for (const s of SIDES) {
      for (let i = 0; i < 6; i++) {
        const k = i / 5;
        const a = Math.PI * 1.5 + s * (back ? 0.12 + k * 1.24 : 0.34 + k * 1.1);
        const x = Math.cos(a) * r * 1.05;
        const y = Math.sin(a) * r * 0.98 + r * 0.1;
        oval(ctx, x + s * r * 0.1, y - r * 0.12, r * 0.22, r * 0.1, "#f2c22e", a + Math.PI / 2 - s * 0.75);
        oval(ctx, x - s * r * 0.06, y + r * 0.06, r * 0.21, r * 0.09, "#cf9516", a + Math.PI / 2 + s * 0.55);
      }
    }
    if (back) {
      for (const s of SIDES) oval(ctx, s * r * 0.14, -r * 0.9, r * 0.18, r * 0.09, "#d8343f", s * 0.5);
    }
  },
  "bee-antennae"(ctx, r) {
    // The band; the springy feelers are live.
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.08, r * 1.04, 0, Math.PI * 1.14, Math.PI * 1.86);
    ctx.stroke();
    ctx.strokeStyle = "#ffc93c";
    ctx.lineWidth = 2.4;
    for (const a of [1.3, 1.44, 1.56, 1.7]) {
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.08, r * 1.04, 0, Math.PI * a, Math.PI * (a + 0.05));
      ctx.stroke();
    }
    ctx.lineCap = "butt";
  },
  "astro-bubble"(ctx, r, side, facing) {
    // A clear bubble on a metal collar: a hard pale rim, two flat reflections, an aerial.
    line(ctx, "#8a93a3", 1.4, r * 0.86, -r * 1.02, r * 1.08, -r * 1.5);
    pom(ctx, r * 1.1, -r * 1.56, r * 0.13, "#ff5a4d");
    ctx.fillStyle = "rgba(196,232,255,0.1)";
    ctx.beginPath();
    ctx.arc(0, -r * 0.08, r * 1.36, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = "rgba(240,250,255,0.9)";
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(0, -r * 0.08, r * 1.33, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,255,0.85)";
    ctx.lineCap = "round";
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(0, -r * 0.08, r * 1.12, Math.PI * 1.12, Math.PI * 1.34);
    ctx.stroke();
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, -r * 0.08, r * 1.12, Math.PI * 1.4, Math.PI * 1.45);
    ctx.stroke();
    ctx.lineCap = "butt";
    box(ctx, -r * 0.94, r * 0.98, r * 1.88, r * 0.34, r * 0.16, "#d3dae4");
    box(ctx, -r * 0.94, r * 1.16, r * 1.88, r * 0.16, r * 0.08, "#a8b2c0");
    if (facing !== "up") dot(ctx, side * r * 0.5, r * 1.12, r * 0.08, "#ff7a26");
  },
  "shark-hood"(ctx, r, side, facing) {
    const s = turned(facing);
    coverBack(ctx, r, side, facing, SHARK);
    // The fin: straight on it is a blade, side on it sweeps back.
    ctx.fillStyle = shade(SHARK, -0.08);
    ctx.beginPath();
    if (s === 0) {
      ctx.moveTo(-r * 0.26, -r * 1.12);
      ctx.quadraticCurveTo(-r * 0.06, -r * 1.7, 0, -r * 1.86);
      ctx.quadraticCurveTo(r * 0.06, -r * 1.7, r * 0.26, -r * 1.12);
    } else {
      ctx.moveTo(s * r * 0.34, -r * 1.16);
      ctx.quadraticCurveTo(-s * r * 0.1, -r * 1.76, -s * r * 0.72, -r * 1.86);
      ctx.quadraticCurveTo(-s * r * 0.44, -r * 1.4, -s * r * 0.5, -r * 1.02);
    }
    ctx.fill();
    crownDome(ctx, r, -r * 0.12, 1.16, 1.14, SHARK);
    for (const e of SIDES) if (s === 0 || e === -s) oval(ctx, e * r * 0.98, r * 0.12, r * 0.3, r * 0.56, SHARK);
    if (facing === "up") return;
    const x = s * r * 0.26;
    // The mouth is the hood's opening: a pale lip and a row of teeth over the brow.
    oval(ctx, x, -r * 0.4, r * 0.96, r * 0.24, "#e8eef4");
    for (let i = -3; i <= 3; i++) {
      const tx = x + i * r * 0.25;
      poly(ctx, "#ffffff", tx - r * 0.12, -r * 0.42, tx, -r * 0.08 - Math.abs(i) * r * 0.03, tx + r * 0.12, -r * 0.42);
    }
    for (const e of SIDES) {
      dot(ctx, x + e * r * 0.6, -r * 0.82, r * 0.14, "#ffffff");
      dot(ctx, x + e * r * 0.58, -r * 0.81, r * 0.085, INK);
      poly(ctx, SHARK, x + e * r * 0.36, -r * 0.94, x + e * r * 0.8, -r * 1.06, x + e * r * 0.8, -r * 0.88);
    }
    for (let i = 0; i < 2; i++)
      line(
        ctx,
        shade(SHARK, -0.18),
        0.9,
        x + i * r * 0.12 - r * 0.06,
        -r * 0.68,
        x + i * r * 0.12 - r * 0.06,
        -r * 0.6,
      );
  },
  "rain-cloud"(ctx, r) {
    // A small dark cloud keeping station over the head; its rain is live.
    const y = -r * 1.78;
    const puffs = (fill: string, dy: number, k: number) => {
      ctx.fillStyle = fill;
      ctx.beginPath();
      for (const [dx, dyy, s] of [
        [-0.66, 0.06, 0.32],
        [-0.26, -0.18, 0.42],
        [0.26, -0.1, 0.38],
        [0.68, 0.08, 0.3],
        [0, 0.1, 0.36],
      ] as const) {
        ctx.moveTo((dx + s * k) * r, y + dyy * r + dy);
        ctx.arc(dx * r, y + dyy * r + dy, s * k * r, 0, TAU);
      }
      ctx.fill();
    };
    puffs("#7688a3", r * 0.07, 1);
    puffs("#a9b8cc", -r * 0.03, 0.9);
  },
  siger(ctx, r, _side, facing) {
    // Lampung's bridal crown: seven gold spires over a jewelled band.
    const gold = "#f0b92a";
    const deep = "#c98b14";
    const back = facing === "up";
    for (let i = -3; i <= 3; i++) {
      const x = i * r * 0.32;
      const tall = r * (1.96 - Math.abs(i) * 0.15);
      const w = r * 0.2;
      ctx.fillStyle = i % 2 === 0 ? gold : lighten(gold, 0.22);
      ctx.beginPath();
      ctx.moveTo(x - w, -r * 0.66);
      ctx.quadraticCurveTo(x - w * 1.1, -tall * 0.72, x * 1.12, -tall);
      ctx.quadraticCurveTo(x + w * 1.1, -tall * 0.72, x + w, -r * 0.66);
      ctx.fill();
      dot(ctx, x * 1.12, -tall, r * 0.08, "#fff0b8");
      if (!back) oval(ctx, x * 1.04, -r * 1.12, r * 0.07, r * 0.13, i % 2 === 0 ? "#d8343f" : "#2fa36b");
    }
    hatBand(ctx, r, -r * 0.82, 0.38, 1.08, deep);
    hatBand(ctx, r, -r * 0.8, 0.22, 1.08, gold);
    for (let i = -3; i <= 3; i++) dot(ctx, i * r * 0.3, -r * 0.69, r * 0.07, back ? deep : "#d8343f");
    if (back) return;
    // Little drops along the brow.
    for (let i = -4; i <= 4; i++) dot(ctx, i * r * 0.23, -r * 0.38 + Math.abs(i) * r * 0.012, r * 0.06, gold);
  },
};

// ---------------------------------------------------------------------------------------------
// Glasses

type LookGlasses = Extract<LobbyGlasses, "safety-specs" | "bamboo" | "thin-gold" | "equaliser">;

export const LOOK46_GLASSES: Record<LookGlasses, (ctx: Ctx, r: number, dx: number) => void> = {
  "safety-specs"(ctx, r, dx) {
    // One clear wrap lens on a yellow brow bar with side shields.
    const x = dx * 1.15;
    const w = r * (dx === 0 ? 0.8 : 0.7);
    ctx.fillStyle = "rgba(208,238,252,0.5)";
    ctx.beginPath();
    ctx.moveTo(x - w, -r * 0.18);
    ctx.lineTo(x + w, -r * 0.18);
    ctx.quadraticCurveTo(x + w * 0.98, r * 0.3, x + w * 0.46, r * 0.28);
    ctx.quadraticCurveTo(x + r * 0.12, r * 0.26, x, r * 0.08);
    ctx.quadraticCurveTo(x - r * 0.12, r * 0.26, x - w * 0.46, r * 0.28);
    ctx.quadraticCurveTo(x - w * 0.98, r * 0.3, x - w, -r * 0.18);
    ctx.fill();
    box(ctx, x - w, -r * 0.26, w * 2, r * 0.13, r * 0.06, "#ffb02e");
    for (const s of SIDES)
      line(
        ctx,
        "rgba(255,255,255,0.95)",
        1,
        x + s * r * 0.36 - r * 0.08,
        r * 0.1,
        x + s * r * 0.36 + r * 0.06,
        -r * 0.06,
      );
  },
  bamboo(ctx, r, dx) {
    const cane = "#c9984b";
    for (const s of SIDES) {
      const x = lensX(r, dx, s);
      box(ctx, x - r * 0.32, -r * 0.22, r * 0.64, r * 0.5, r * 0.2, cane);
      box(ctx, x - r * 0.23, -r * 0.13, r * 0.46, r * 0.33, r * 0.14, "#3c3428");
      line(ctx, "#6f6450", 1, x - r * 0.1, r * 0.08, x + r * 0.02, -r * 0.06);
      for (const k of [-0.2, 0.2]) line(ctx, "#8a6226", 0.7, x + k * r, -r * 0.22, x + k * r, -r * 0.14);
    }
    frame(ctx, r, dx, cane);
  },
  "thin-gold"(ctx, r, dx) {
    for (const s of SIDES) {
      const x = lensX(r, dx, s);
      ctx.fillStyle = "rgba(255,255,255,0.22)";
      ctx.strokeStyle = "#d9a21f";
      ctx.lineWidth = 0.95;
      ctx.beginPath();
      ctx.ellipse(x, r * 0.04, r * 0.29, r * 0.27, 0, 0, TAU);
      ctx.fill();
      ctx.stroke();
    }
    frame(ctx, r, dx, "#d9a21f");
  },
  equaliser(ctx, r, dx) {
    // A wide dark screen; its bars are live.
    const x = dx * 1.15;
    const w = r * (dx === 0 ? 0.82 : 0.7);
    box(ctx, x - w, -r * 0.27, w * 2, r * 0.56, r * 0.18, "#4b3fd1");
    box(ctx, x - w + r * 0.07, -r * 0.2, w * 2 - r * 0.14, r * 0.42, r * 0.12, "#120f26");
  },
};

/** The arm of a pair of glasses, back over the ear, in each kind's colour; missing kinds have none (a strap or a monocle). */
export const TEMPLES: Partial<Record<LobbyGlasses, string>> = {
  ...LIVE_TEMPLES,
  "half-rim": "#2a2f3a",
  "clear-frame": "#b0c4d2",
  oversize: "#6b3f22",
  round: "#1f2937",
  shades: "#111827",
  square: "#1f2937",
  cateye: "#8b1e4f",
  aviator: "#c9a227",
  half: "#7c2d12",
  heart: "#c81e5a",
  star: "#b45309",
  nerd: "#111827",
  tinted: "#e0a526",
  wraparound: "#111827",
  threed: "#fbfaf6",
  swirl: "#1f2937",
  shutter: "#f43f8e",
  pixel: "#0b0b10",
  visor: "#7fb9d6",
  oval: "#8a6a3a",
  browline: "#2b1d16",
  "flower-frames": "#16a34a",
  "sport-shades": "#111827",
  "crystal-specs": "#7c3aed",
  "smart-glasses": "#15151b",
  "smart-shades": "#15151b",
  "smart-sand": "#b08a62",
  "led-visor": "#475569",
  rimless: "#aab2bd",
  hexagon: "#c98f1b",
  "butterfly-frames": "#4b2f8a",
  "safety-specs": "#ffb02e",
  bamboo: "#c9984b",
  "thin-gold": "#d9a21f",
  equaliser: "#4b3fd1",
};

// ---------------------------------------------------------------------------------------------
// Moving parts of hats and glasses

export type HeadMotion = {
  t: number;
  seed: number;
  stride: number;
  phase: number;
  jump?: Leap;
  cue?: Cue;
  coat?: string;
};
export type LiveHead = (ctx: Ctx, r: number, facing: LobbyFacing, dx: number, m: HeadMotion) => void;

/** An LED cell row's happy face: arcs at rest, a blink and a glance from the clock. */
const ledFace: LiveHead = (ctx, r, facing, dx, m) => {
  if (facing === "up") return;
  const cx = dx * 1.15;
  const y0 = -r * 0.115;
  const beat = m.t ? (m.t / 1000 + m.seed * 0.3) % 6 : 0;
  // 0 happy arcs, 1 open eyes, 2 a scan line.
  const mode = beat < 3 ? 0 : beat < 5 ? 1 : 2;
  const cell = r * 0.11;
  const scan = Math.floor(((beat - 5) * 13) % 13);
  box(ctx, cx - r * 0.7, -r * 0.16, r * 1.4, r * 0.35, r * 0.1, "#0b1020");
  ctx.fillStyle = "#37e0f7";
  const shut = mode === 1 && beat > 4 && beat < 4.14;
  const cue = m.cue ?? NO_CUE;
  if (cue.talk > 0.3 || cue.run > 0.3) {
    // Talking, the voice as a wave; running, arrows the way they go.
    const step = Math.floor(m.t / 90);
    const s = facing === "left" ? -1 : 1;
    for (let col = 0; col < 13; col++)
      for (let row = 0; row < 3; row++) {
        const on =
          cue.talk > 0.3
            ? Math.abs(row - 1) <= Math.round(Math.abs(Math.sin(step * 1.7 + col * 1.3)))
            : (((s * col - step + (row === 1 ? 0 : 1)) % 4) + 4) % 4 === 0;
        if (on) ctx.fillRect(cx - r * 0.71 + col * cell, y0 + row * cell, r * 0.085, r * 0.085);
      }
    return;
  }
  for (let col = 0; col < 13; col++) {
    const eye = col < 6 ? col : col - 7;
    for (let row = 0; row < 3; row++) {
      const on =
        mode === 2
          ? col === scan || col === scan - 1
          : col === 6
            ? false
            : mode === 0
              ? (row === 0 && (eye === 2 || eye === 3)) || (row === 1 && (eye === 1 || eye === 4))
              : shut
                ? row === 1 && eye > 0 && eye < 5
                : (eye === 2 || eye === 3) && row < 3;
      if (on) ctx.fillRect(cx - r * 0.71 + col * cell, y0 + row * cell, r * 0.085, r * 0.085);
    }
  }
};

/** A zigzag, from the cloud down, in head radii. */
const BOLT = [
  [0.1, 0],
  [-0.22, 0.42],
  [0, 0.42],
  [-0.14, 0.86],
  [0.3, 0.3],
  [0.08, 0.3],
  [0.26, 0],
] as const;
const BEAM = [
  [1, 0.2],
  [0.7, 0.26],
] as const;
const LIVE_HATS: Partial<Record<LobbyHat, LiveHead>> = {
  ...LIVE_NEW_HATS,
  pashmina: (ctx, r, facing, dx, m) => pashminaTail(ctx, r, facing, dx, m),
  propeller(ctx, r, _f, _dx, m) {
    // Free-wheeling at rest, whirring on the move: the blades foreshorten as they turn.
    // A jump spins it up until it carries them.
    const j = m.jump ?? REST;
    const cue = m.cue ?? NO_CUE;
    const whir = Math.min(1, j.wind + j.fly + j.land * 0.6 + cue.run * 0.7);
    const a = m.t ? m.t / 340 + m.phase * 2.2 + (whir > 0 ? m.t / 34 : 0) : 0.5;
    const y = -r * 1.58;
    for (const [k, fill] of [
      [0, "#e5533d"],
      [Math.PI, "#38a3d8"],
    ] as const) {
      const x = Math.cos(a + k);
      const near = Math.sin(a + k);
      const w = Math.abs(x) * r * 0.48 + r * 0.06;
      oval(
        ctx,
        x * r * 0.46,
        y + near * r * 0.06,
        w,
        r * (0.12 + Math.abs(near) * 0.03),
        near > 0 ? fill : shade(fill, -0.12),
      );
    }
    if (m.stride > 0.4 || whir > 0.3)
      oval(ctx, 0, y, r * (0.96 + whir * 0.14), r * (0.14 + whir * 0.04), "rgba(255,255,255,0.32)");
    pom(ctx, 0, y, 1.5, "#2b3445");
  },
  "bee-antennae"(ctx, r, facing, _dx, m) {
    const s = facing === "left" ? -1 : facing === "right" ? 1 : 0;
    for (const e of SIDES) {
      // Each feeler's ball trails its root: a slow stir, and a bounce on the stride.
      const stir = m.t ? Math.sin(m.t / 430 + e + m.seed) * 0.05 : 0;
      const bounce = Math.sin(m.phase * 2 - 0.9 + e * 0.3) * 0.12 * m.stride;
      const x0 = e * r * 0.36;
      const y0 = -r * 0.98;
      const x1 = e * r * (0.64 + stir) - s * m.stride * r * 0.2;
      const y1 = -r * (1.66 + bounce + stir * 0.5);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.5;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.quadraticCurveTo(x0 * 1.05, y1 + r * 0.16, x1, y1);
      ctx.stroke();
      ctx.lineCap = "butt";
      pom(ctx, x1, y1, r * 0.17, "#ffc93c");
    }
  },
  headlamp(ctx, r, facing, _dx, m) {
    if (facing === "up") return;
    const s = facing === "left" ? -1 : facing === "right" ? 1 : 0;
    const glow = m.t ? 0.9 + 0.1 * Math.sin(m.t / 230) : 1;
    const { dark } = m.cue ?? NO_CUE;
    if (dark > 0.02) {
      // In the dark a long beam: ahead of them side on, a pool of light toward us.
      const base = ctx.globalAlpha;
      for (const [k, a] of BEAM) {
        ctx.globalAlpha = base * dark * a * glow;
        ctx.fillStyle = "#fff2b0";
        ctx.beginPath();
        if (s === 0) ctx.arc(0, -r * 0.69, r * 0.75 * k, 0, TAU);
        else {
          ctx.moveTo(s * r * 0.9, -r * 0.82);
          ctx.lineTo(s * r * (0.9 + 4.4 * k), -r * (0.7 + 1.1 * k));
          ctx.quadraticCurveTo(s * r * (1.2 + 4.4 * k), r * 0.3, s * r * (0.9 + 4.4 * k), r * 1.5 * k);
          ctx.lineTo(s * r * 0.9, -r * 0.55);
        }
        ctx.fill();
      }
      ctx.globalAlpha = base;
    }
    ctx.fillStyle = `rgba(255,246,190,${0.26 * glow})`;
    ctx.beginPath();
    if (s === 0) ctx.arc(0, -r * 0.69, r * 0.5, 0, TAU);
    else {
      // Side on, its beam: a flat wedge ahead.
      ctx.moveTo(s * r * 0.96, -r * 0.8);
      ctx.lineTo(s * r * 1.9, -r * 1.1);
      ctx.lineTo(s * r * 1.9, -r * 0.2);
      ctx.lineTo(s * r * 0.96, -r * 0.56);
    }
    ctx.fill();
  },
  "rain-cloud"(ctx, r, _f, _dx, m) {
    const cue = m.cue ?? NO_CUE;
    const flash = hitOf(cue, "stop");
    if (flash > 0 && flash < 0.6 && Math.floor(flash * 14) % 2 === 0) {
      // A little thunderstorm of their own.
      ctx.fillStyle = "#ffe45c";
      ctx.beginPath();
      for (const [x, y] of BOLT) ctx.lineTo(x * r, -r * (1.5 - y));
      ctx.fill();
    }
    ctx.fillStyle = "#4aa8ea";
    const n = cue.rain > 0.3 ? 12 : 6;
    for (let i = 0; i < n; i++) {
      const p = m.t ? (m.t / (n > 6 ? 430 : 720) + i * 0.37 + m.seed * 0.1) % 1 : 0.2 + (i % 6) * 0.1;
      const x = (-0.72 + (i % 6) * 0.29 + (i > 5 ? 0.14 : 0)) * r - m.stride * p * r * 0.1;
      // Drops stop at the hair, where a tiny splash opens.
      const floor = -r * (1.12 - Math.abs((i % 6) - 2.5) * 0.09);
      const y = -r * 1.5 + p * p * (floor + r * 1.5) * 1.15;
      if (y < floor) {
        ctx.beginPath();
        ctx.ellipse(x, y, r * 0.045, r * 0.1, 0, 0, TAU);
        ctx.fill();
      } else {
        const q = (p - 0.93) / 0.07;
        for (const e of SIDES) {
          ctx.beginPath();
          ctx.arc(x + e * r * 0.12 * Math.max(0.3, q), floor - r * 0.04, r * 0.035, 0, TAU);
          ctx.fill();
        }
      }
    }
  },
  "astro-bubble"(ctx, r, _f, _dx, m) {
    // The aerial's light.
    if (m.t && Math.floor(m.t / 640 + m.seed) % 3 === 0) {
      ctx.fillStyle = "rgba(255,120,100,0.5)";
      ctx.beginPath();
      ctx.arc(r * 1.1, -r * 1.56, r * 0.24, 0, TAU);
      ctx.fill();
    }
  },
  siger(ctx, r, facing, _dx, m) {
    if (facing === "up" || !m.t) return;
    // One glint wandering from spire to spire.
    const slot = Math.floor(m.t / 900 + m.seed);
    const p = (m.t / 900 + m.seed) % 1;
    const i = ((slot * 5) % 7) - 3;
    star4(ctx, i * r * 0.35, -r * (1.9 - Math.abs(i) * 0.15), r * 0.16 * Math.sin(p * Math.PI), "#fffbe6");
  },
  "star-circlet"(ctx, r, facing, _dx, m) {
    if (facing === "up" || !m.t) return;
    const p = (m.t / 1300 + m.seed * 0.2) % 1;
    star4(ctx, r * 0.14, -r * 1.5, r * 0.13 * Math.sin(p * Math.PI), "#ffffff");
  },
};

const LIVE_GLASSES: Partial<Record<LobbyGlasses, LiveHead>> = {
  ...LIVE_NEW_GLASSES,
  "led-visor": ledFace,
  equaliser(ctx, r, facing, dx, m) {
    if (facing === "up") return;
    const x = dx * 1.15;
    const w = r * (dx === 0 ? 0.68 : 0.56);
    const n = 9;
    const step = (w * 2) / n;
    const cue = m.cue ?? NO_CUE;
    const loud = Math.max(cue.music, cue.talk);
    if (m.t && cue.music > 0.05) {
      const p = (m.t / 900) % 1;
      const base = ctx.globalAlpha;
      ctx.globalAlpha = base * cue.music * Math.sin(p * Math.PI);
      for (const e of SIDES)
        note(ctx, e * r * (1.1 + p * 0.3), -r * (0.2 + p * 0.9), r * 0.42, e < 0 ? "#ff5d8f" : "#ffd447");
      ctx.globalAlpha = base;
    }
    for (let i = 0; i < n; i++) {
      const t = m.t / 1000;
      const k = m.t
        ? 0.24 +
          0.38 * (0.5 + 0.5 * Math.sin(t * 7.3 + i * 1.7)) +
          0.38 * (0.5 + 0.5 * Math.sin(t * 4.1 + i * 0.9 + m.seed)) +
          loud * 0.5 * Math.abs(Math.sin(t * 11 + i * 2.3))
        : 0.35 + ((i * 5) % 4) * 0.16;
      const h = r * 0.34 * k;
      ctx.fillStyle = k > 0.78 ? "#ff5d8f" : k > 0.5 ? "#ffd447" : "#37e0a0";
      ctx.fillRect(x - w + i * step + step * 0.14, r * 0.17 - h, step * 0.7, h);
    }
  },
};

/** Hair that moves or shines by itself, over the head's sprite and under the hat. */
const LIVE_HAIR: Partial<Record<LobbyHair, LiveHead>> = {
  ...LIVE_NEW_HAIR,
  "aurora-waves"(ctx, r, _f, _dx, m) {
    const { dark, music } = m.cue ?? NO_CUE;
    const lit = Math.max(dark, music * 0.8);
    if (lit < 0.02) return;
    // The colors at its ends light up, and with music they run through each other.
    const base = ctx.globalAlpha;
    const step = music > 0.1 ? m.t / 260 : m.t / 1_400;
    for (const e of SIDES)
      for (let i = 0; i < 4; i++) {
        ctx.globalAlpha = base * lit * (0.24 + 0.14 * Math.sin(m.t / 420 + i * 1.7));
        ctx.fillStyle = AURORA[(((Math.floor(step) + i) % 4) + 4) % 4]!;
        ctx.beginPath();
        ctx.ellipse(e * r * (1.02 - i * 0.06), r * (0.5 + i * 0.32), r * 0.34, r * 0.28, 0, 0, TAU);
        ctx.fill();
      }
    ctx.globalAlpha = base;
  },
};
export const liveHair = (hair: LobbyHair): LiveHead | null => LIVE_HAIR[hair] ?? null;
export const liveHat = (hat: LobbyHat): LiveHead | null => LIVE_HATS[hat] ?? null;
export const liveGlasses = (glasses: LobbyGlasses): LiveHead | null => LIVE_GLASSES[glasses] ?? null;

// ---------------------------------------------------------------------------------------------
// Hair

type LookHair = Extract<LobbyHair, "side-braid" | "bubble-tail" | "curly-mullet" | "loose-bun" | "aurora-waves">;

/** Pastel ends for the aurora hair, root to tip. */
const AURORA = ["#8b7fe0", "#58b8ee", "#5fe0b8", "#ffb3d9"] as const;

export const LOOK46_HAIR: Record<LookHair, HairStyle> = {
  "side-braid": {
    // Swept across the brow and gathered into one thick plait over the shoulder.
    line: [
      0.95, 0.08, 0.86, -0.2, 0.6, -0.16, 0.3, -0.28, -0.06, -0.5, -0.4, -0.62, -0.72, -0.44, -0.9, -0.2, -0.96, 0.06,
    ],
    nape: 0.6,
    vol: 0.1,
    texture: "straight",
    part: -0.4,
    front(c, h) {
      const x = h.sideways ? -h.side * h.r * 0.52 : h.r * 0.86;
      for (let i = 0; i < 5; i++) {
        const y = h.r * (0.42 + i * 0.25);
        const w = h.r * (0.25 - i * 0.022);
        const off = (i % 2 ? 1 : -1) * h.r * 0.05;
        c.fillStyle = i % 2 ? h.tone : h.fill;
        c.beginPath();
        c.ellipse(x + off, y, w, h.r * 0.17, off * 0.1, 0, TAU);
        c.fill();
      }
      tie(c, x, h.r * 1.62, h.r * 0.3, 0);
      c.fillStyle = h.fill;
      c.beginPath();
      c.moveTo(x - h.r * 0.1, h.r * 1.64);
      c.quadraticCurveTo(x - h.r * 0.2, h.r * 1.84, x, h.r * 1.96);
      c.quadraticCurveTo(x + h.r * 0.2, h.r * 1.84, x + h.r * 0.1, h.r * 1.64);
      c.fill();
    },
    overFromBehind: true,
    back(c, h) {
      if (h.facing !== "up") return;
      c.fillStyle = h.fill;
      c.beginPath();
      c.moveTo(-h.r * 0.7, h.r * 0.4);
      c.quadraticCurveTo(-h.r * 1.1, h.r * 0.9, -h.r * 0.9, h.r * 1.4);
      c.quadraticCurveTo(-h.r * 0.5, h.r * 0.9, h.r * 0.2, h.r * 0.5);
      c.fill();
    },
  },
  "bubble-tail": {
    // A high ponytail tied off into bubbles.
    line: [
      0.96, 0.02, 0.82, -0.36, 0.55, -0.55, 0.26, -0.62, 0, -0.62, -0.26, -0.62, -0.55, -0.55, -0.82, -0.36, -0.96,
      0.02,
    ],
    nape: 0.42,
    vol: 0.07,
    texture: "slick",
    overFromBehind: true,
    back(c, h) {
      const { r } = h;
      const back = h.sideways ? -h.side : 0;
      const x0 = back === 0 ? (h.facing === "up" ? 0 : r * 0.5) : back * r * 0.86;
      const y0 = h.facing === "up" ? -r * 0.5 : -r * 1.02;
      let x = x0;
      let y = y0;
      const dir = back === 0 ? (h.facing === "up" ? 0 : 0.5) : back * 0.7;
      for (let i = 0; i < 4; i++) {
        const rad = r * (0.36 - i * 0.045);
        x += dir * rad * (i === 0 ? 1.1 : 0.5);
        y += i === 0 ? 0 : rad * 1.62;
        knot(c, h, x, y, rad);
        tie(c, x + dir * r * 0.06, y + rad * 0.92, rad * 1.1, dir * -0.2);
      }
      c.fillStyle = h.fill;
      c.beginPath();
      c.ellipse(x, y + r * 0.42, r * 0.12, r * 0.24, 0, 0, TAU);
      c.fill();
    },
  },
  "curly-mullet": {
    // Tight curls on top, a loose curly tail at the nape.
    line: [
      0.96, -0.04, 0.84, -0.24, 0.62, -0.26, 0.4, -0.2, 0.2, -0.3, 0, -0.24, -0.2, -0.3, -0.4, -0.2, -0.62, -0.26,
      -0.84, -0.24, -0.96, -0.04,
    ],
    nape: 0.9,
    vol: 0.14,
    texture: "curly",
    overFromBehind: true,
    back(c, h) {
      const { r } = h;
      c.fillStyle = h.hang;
      c.beginPath();
      const shift = h.sideways ? -h.side * r * 0.42 : 0;
      const wide = h.sideways ? 0.6 : 0.98;
      for (let row = 0; row < 3; row++)
        for (let i = 0; i <= 5; i++) {
          const x = shift + (-1 + (i / 5) * 2) * r * (wide - row * 0.1);
          const y = r * (0.36 + row * 0.3 + (i % 2) * 0.08);
          c.moveTo(x + r * 0.22, y);
          c.arc(x, y, r * 0.22, 0, TAU);
        }
      c.fill();
    },
    top(c, h) {
      const { r } = h;
      c.fillStyle = h.fill;
      c.beginPath();
      for (const a of [3.5, 3.95, 4.4, 4.85, 5.3, 5.75]) {
        const x = Math.cos(a) * r * 1.02;
        const y = Math.sin(a) * r * 1.04;
        c.moveTo(x + r * 0.27, y);
        c.arc(x, y, r * 0.27, 0, TAU);
      }
      c.fill();
    },
  },
  "loose-bun": {
    // A soft low bun with loose strands framing the face.
    line: [
      0.93, 0.3, 0.86, -0.06, 0.66, -0.34, 0.36, -0.52, 0.1, -0.62, -0.1, -0.6, -0.4, -0.46, -0.68, -0.28, -0.86, -0.04,
      -0.93, 0.3,
    ],
    nape: 0.56,
    vol: 0.1,
    texture: "straight",
    part: 0.1,
    overFromBehind: true,
    back(c, h) {
      const { r } = h;
      if (h.facing === "up") knot(c, h, 0, r * 0.34, r * 0.46);
      else if (h.sideways) knot(c, h, -h.side * r * 1.08, r * 0.24, r * 0.4);
      else knot(c, h, r * 0.62, r * 0.78, r * 0.36);
    },
    front(c, h) {
      const { r } = h;
      c.fillStyle = h.fill;
      for (const s of SIDES) {
        if (h.sideways && s === h.side) continue;
        const x = h.sideways ? -h.side * r * 0.3 : s * r * 0.86;
        c.beginPath();
        c.moveTo(x - r * 0.08, -r * 0.2);
        c.quadraticCurveTo(x + s * r * 0.16, r * 0.4, x - s * r * 0.04, r * 0.92);
        c.quadraticCurveTo(x + s * r * 0.02, r * 0.4, x + r * 0.1, -r * 0.2);
        c.fill();
      }
    },
  },
  "aurora-waves": {
    // Long waves that run through the colours of the aurora toward their ends.
    line: [
      0.9, 0.5, 0.84, 0.02, 0.66, -0.24, 0.34, -0.42, 0.06, -0.6, -0.2, -0.56, -0.5, -0.36, -0.76, -0.16, -0.88, 0.1,
      -0.9, 0.5,
    ],
    nape: 1.1,
    vol: 0.14,
    texture: "wavy",
    part: 0.06,
    overFromBehind: true,
    back(c, h) {
      hang(c, h, h.facing === "up" ? 1.72 : 1.66, 1.2, "wavy");
      const { r } = h;
      c.save();
      c.beginPath();
      c.rect(-r * 2, r * 0.5, r * 4, r * 2);
      c.clip();
      AURORA.forEach((fill, i) => {
        c.save();
        c.beginPath();
        // Each colour starts lower, on a wavy line, painted over the hair already there only.
        c.moveTo(-r * 2, r * (0.66 + i * 0.27));
        for (let k = 0; k <= 8; k++)
          c.quadraticCurveTo(
            -r * 2 + (k + 0.5) * r * 0.5,
            r * (0.66 + i * 0.27) + (k % 2 ? -1 : 1) * r * 0.16,
            -r * 2 + (k + 1) * r * 0.5,
            r * (0.66 + i * 0.27),
          );
        c.lineTo(r * 3, r * 3);
        c.lineTo(-r * 2, r * 3);
        c.clip();
        hang(c, { ...h, hang: fill, tone: shade(fill, -0.08) }, h.facing === "up" ? 1.72 : 1.66, 1.2, "wavy");
        c.restore();
      });
      c.restore();
    },
  },
};
