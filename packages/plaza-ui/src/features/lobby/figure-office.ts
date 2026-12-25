import type {
  LobbyBeard,
  LobbyBrows,
  LobbyCheeks,
  LobbyEyes,
  LobbyFacing,
  LobbyGlasses,
  LobbyHair,
  LobbyHat,
  LobbyMouth,
} from "@plaza/contracts";
import {
  braid,
  brow,
  combLines,
  fillHair,
  hang,
  inHeadUnits,
  inkLine,
  knot,
  openEye,
  smileArc,
  tail,
  tie,
  type Extra,
  type Face,
  type Hair,
  type HairStyle,
} from "./figure-head";
import { alpha, lighten, lum, shade } from "./figure-kit";
import type { HeadMotion } from "./figure-more-looks";
import { drawParadiseMark } from "./paradise-mark";
import { crownDome, frame, hatBand, hatBrim, lensX, pom, sidePeak } from "./figure-wear";
import { box, dot, line, oval } from "./figure-wear-packs";

/**
 * The v2.48 head parts: the people of an Indonesian office. Hijabs in the styles worn there (also under a cap and a
 * hard hat), songkok, thinning and greying hair, coily and long cuts, everyday beards and faces; then a few
 * showpieces. Spread into the tables of `figure-draw.ts` and `figure-head.ts` like `figure-more-looks.ts`, whose
 * rules hold here too: `figure-head.ts` imports this file back, so nothing is called at load time.
 */

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const SIDES = [-1, 1] as const;
const GOLD = "#e8b53c";

const turned = (facing: LobbyFacing): -1 | 0 | 1 => (facing === "left" ? -1 : facing === "right" ? 1 : 0);

// ---------------------------------------------------------------------------------------------
// Hijabs

/** The clothes' colour of the head being painted, for the hijab that goes with them (set by `figure-draw.ts`). */
export const wearing = { cloth: "#3c64b1", square: false };

type Scarf = {
  fill: string;
  /** How far down it falls, in head radii below the head's centre (the head sprite ends at 1.8). */
  drop: number;
  /** Half its width at the foot, and how much it stands off the crown. */
  wide: number;
  lift?: number;
  /** The face opening's half width and height. */
  open?: readonly [number, number];
  /** The inner cap showing at the brow. */
  inner?: string | null;
};

/** The scarf's outline from the crown to its hem, without the face. */
function scarfPath(c: Ctx, r: number, s: Scarf) {
  const w = s.wide;
  const top = 1.46 + (s.lift ?? 0);
  c.moveTo(-r * 1.14, r * 0.2);
  c.bezierCurveTo(-r * 1.28, -r * top, r * 1.28, -r * top, r * 1.14, r * 0.2);
  c.bezierCurveTo(r * 1.14, r * 0.7, r * w, r * 0.86, r * w, r * (s.drop - 0.14));
  c.quadraticCurveTo(r * w * 0.6, r * (s.drop + 0.06), 0, r * (s.drop + 0.08));
  c.quadraticCurveTo(-r * w * 0.6, r * (s.drop + 0.06), -r * w, r * (s.drop - 0.14));
  c.bezierCurveTo(-r * w, r * 0.86, -r * 1.14, r * 0.7, -r * 1.14, r * 0.2);
  c.closePath();
}

/** Where the face looks out, a little toward the way it faces. */
const faceX = (r: number, facing: LobbyFacing) => turned(facing) * r * 0.2;

/** Cloth round the head with the face left open; `inside` prints and folds it, clipped to the cloth. */
function scarf(c: Ctx, r: number, facing: LobbyFacing, s: Scarf, inside?: (fx: number) => void) {
  const fx = faceX(r, facing);
  const [ow, oh] = s.open ?? [0.78, 0.86];
  const trace = () => {
    c.beginPath();
    scarfPath(c, r, s);
    if (facing !== "up") {
      c.moveTo(fx + r * ow, r * 0.08);
      c.ellipse(fx, r * 0.08, r * ow, r * oh, 0, 0, TAU, true);
    }
  };
  if (s.inner && facing !== "up") {
    // The inner cap, a band over the brow under the scarf's edge.
    c.strokeStyle = s.inner;
    c.lineWidth = r * 0.2;
    c.beginPath();
    c.ellipse(fx, r * 0.08, r * (ow - 0.02), r * (oh - 0.02), 0, Math.PI * 1.14, Math.PI * 1.86);
    c.stroke();
  }
  c.fillStyle = s.fill;
  if (wearing.square) {
    // A blob head's corners stand out past a round scarf: cloth over them first.
    c.beginPath();
    c.roundRect(-r * 1.05, -r * 1.05, r * 2.1, r * 2.1, r * 0.64);
    if (facing !== "up") {
      c.moveTo(fx + r * ow, r * 0.08);
      c.ellipse(fx, r * 0.08, r * ow, r * oh, 0, 0, TAU, true);
    }
    c.fill("evenodd");
  }
  trace();
  c.fill("evenodd");
  if (!inside) return;
  c.save();
  trace();
  c.clip("evenodd");
  inside(fx);
  c.restore();
}

/** Soft folds: tapered wedges of shade (from, control, to, in head radii). */
function folds(c: Ctx, r: number, colour: string, wide: number, ...curves: readonly (readonly number[])[]) {
  c.fillStyle = colour;
  c.beginPath();
  for (const [x0, y0, cx, cy, x1, y1] of curves as readonly [number, number, number, number, number, number][]) {
    c.moveTo(x0 * r, y0 * r);
    c.quadraticCurveTo((cx - wide) * r, (cy - wide * 0.4) * r, x1 * r, y1 * r);
    c.quadraticCurveTo((cx + wide) * r, (cy + wide * 0.4) * r, x0 * r, y0 * r);
  }
  c.fill();
}

const foldTone = (fill: string) => shade(fill, lum(fill) > 0.6 ? -0.13 : -0.2);

/** Folds under the chin, or down the back. */
function drape(c: Ctx, r: number, facing: LobbyFacing, fill: string, drop: number) {
  const tone = foldTone(fill);
  if (facing === "up") {
    folds(
      c,
      r,
      tone,
      0.07,
      [-0.5, -0.1, -0.72, 0.6, -0.6, drop],
      [0, 0, 0.06, 0.6, 0, drop],
      [0.5, -0.1, 0.72, 0.6, 0.6, drop],
    );
    return;
  }
  const x = turned(facing) * 0.2;
  folds(c, r, tone, 0.09, [x - 0.74, 0.5, x - 0.2, 1.12, x + 0.5, 0.96], [x + 0.8, 0.6, x + 0.3, 1.34, x - 0.5, 1.26]);
}

const PASHMINA = "#c98f86";
const HARD_HAT = "#f6b81f";

type OfficeHat = Extract<
  LobbyHat,
  | "pashmina"
  | "hijab-match"
  | "hijab-print"
  | "bergo"
  | "hijab-syari"
  | "hijab-sport"
  | "hijab-turban"
  | "hijab-cap"
  | "hijab-helmet"
  | "songkok"
  | "songkok-gold"
  | "company-cap"
  | "ikat-sunda"
  | "welding-mask"
  | "gatotkaca-crown"
>;

/** Coverings that hide all the hair and the ears. */
export const OFFICE_HIJABS: readonly LobbyHat[] = [
  "pashmina",
  "hijab-match",
  "hijab-print",
  "bergo",
  "hijab-syari",
  "hijab-sport",
  "hijab-turban",
  "hijab-cap",
  "hijab-helmet",
];
/** Hats that sit over the crown. */
export const OFFICE_COVERS: readonly LobbyHat[] = [
  "songkok",
  "songkok-gold",
  "company-cap",
  "welding-mask",
  "gatotkaca-crown",
];

/** A black velvet songkok: straight sides, a flat top seen a little from above. */
function songkok(c: Ctx, r: number, facing: LobbyFacing, trim: boolean) {
  const velvet = "#24232d";
  c.fillStyle = velvet;
  c.beginPath();
  c.moveTo(-r * 0.98, -r * 0.4);
  c.quadraticCurveTo(-r * 0.98, -r * 0.86, -r * 0.84, -r * 1.24);
  c.quadraticCurveTo(0, -r * 1.42, r * 0.84, -r * 1.24);
  c.quadraticCurveTo(r * 0.98, -r * 0.86, r * 0.98, -r * 0.4);
  c.quadraticCurveTo(0, -r * 0.6, -r * 0.98, -r * 0.4);
  c.fill();
  oval(c, 0, -r * 1.25, r * 0.84, r * 0.15, "#3d3b4a");
  // The fold of the velvet, off centre as it is worn.
  const x = turned(facing) * r * 0.24;
  folds(c, r, "#3d3b4a", 0.05, [x / r - 0.42, -1.12, x / r - 0.5, -0.84, x / r - 0.46, -0.56]);
  if (!trim) return;
  // Gold thread round the foot: a band of small diamonds between two lines.
  c.strokeStyle = GOLD;
  c.lineWidth = r * 0.05;
  for (const dy of [0, 0.26]) {
    c.beginPath();
    c.moveTo(-r * 0.97, -r * (0.46 + dy));
    c.quadraticCurveTo(0, -r * (0.66 + dy), r * 0.97, -r * (0.46 + dy));
    c.stroke();
  }
  c.fillStyle = GOLD;
  for (let i = -4; i <= 4; i++) {
    const cx = i * r * 0.21;
    const cy = -r * (0.69 - 0.0032 * i * i * 1.6);
    c.beginPath();
    c.moveTo(cx, cy - r * 0.085);
    c.lineTo(cx + r * 0.075, cy);
    c.lineTo(cx, cy + r * 0.085);
    c.lineTo(cx - r * 0.075, cy);
    c.fill();
  }
}

export const OFFICE_HATS: Record<OfficeHat, (c: Ctx, r: number, side: number, facing: LobbyFacing) => void> = {
  pashmina(c, r, _side, facing) {
    // A long soft shawl: one end crosses under the chin and over the far shoulder (its loose tail is live).
    scarf(c, r, facing, { fill: PASHMINA, drop: 1.36, wide: 1.26, inner: "#7d4f4a" }, () => {
      drape(c, r, facing, PASHMINA, 1.3);
      const x = turned(facing) * 0.2;
      if (facing !== "up")
        folds(
          c,
          r,
          lighten(PASHMINA, 0.2),
          0.05,
          [x - 0.62, -0.9, x + 0.1, -1.26, x + 0.72, -0.84],
          [x - 0.86, 0.74, x, 1.0, x + 0.7, 0.8],
        );
    });
  },
  "hijab-match"(c, r, _side, facing) {
    // Goes with whatever is worn: a tone off the clothes' colour.
    const fill = lum(wearing.cloth) > 0.45 ? shade(wearing.cloth, -0.1) : lighten(wearing.cloth, 0.22);
    scarf(c, r, facing, { fill, drop: 1.26, wide: 1.22, inner: shade(fill, -0.3) }, () =>
      drape(c, r, facing, fill, 1.2),
    );
    if (facing === "up") return;
    dot(c, faceX(r, facing) + r * 0.12, r * 1.02, r * 0.07, "#fff4d0");
  },
  "hijab-print"(c, r, _side, facing) {
    // A square of printed voile, pinned at the side: small flowers, a plain border.
    const fill = "#f1dfd3";
    scarf(c, r, facing, { fill, drop: 1.36, wide: 1.26, inner: "#a4534f" }, () => {
      for (let row = 0; row < 8; row++)
        for (let i = -4; i <= 4; i++) {
          const x = (i + (row % 2) * 0.5) * r * 0.34;
          const y = -r * 1.2 + row * r * 0.33;
          for (let k = 0; k < 4; k++)
            dot(
              c,
              x + Math.cos(k * 1.571 + 0.6) * r * 0.05,
              y + Math.sin(k * 1.571 + 0.6) * r * 0.05,
              r * 0.042,
              (row + i) % 3 ? "#c4615c" : "#5b8a72",
            );
          dot(c, x, y, r * 0.028, "#f6c667");
        }
      drape(c, r, facing, alphaTone(fill), 1.3);
      c.strokeStyle = "#a4534f";
      c.lineWidth = r * 0.09;
      c.beginPath();
      c.moveTo(-r * 1.26, r * 1.16);
      c.quadraticCurveTo(0, r * 1.44, r * 1.26, r * 1.16);
      c.stroke();
    });
    if (facing === "up") return;
    pom(c, faceX(r, facing) + r * 0.62, r * 0.78, r * 0.09, GOLD);
  },
  bergo(c, r, side, facing) {
    // A ready-made jersey hijab with a soft visor, for a quick trip out of the house.
    const fill = "#4d6f8f";
    scarf(c, r, facing, { fill, drop: 1.32, wide: 1.24, open: [0.8, 0.86] }, () => {
      drape(c, r, facing, fill, 1.26);
    });
    if (facing === "up") return;
    const fx = faceX(r, facing);
    // The visor: a padded rim standing over the brow.
    c.fillStyle = shade(fill, -0.16);
    c.beginPath();
    c.moveTo(fx - r * 0.76, -r * 0.26);
    c.quadraticCurveTo(fx - side * 0, -r * 1.24, fx + r * 0.76, -r * 0.26);
    c.quadraticCurveTo(fx + side * 0, -r * 0.78, fx - r * 0.76, -r * 0.26);
    c.fill();
  },
  "hijab-syari"(c, r, _side, facing) {
    // Long and plain, falling over the shoulders and the chest.
    const fill = "#5f6f52";
    scarf(c, r, facing, { fill, drop: 1.68, wide: 1.5, inner: "#3f4a37" }, () => {
      drape(c, r, facing, fill, 1.66);
      const x = turned(facing) * 0.2;
      if (facing !== "up")
        folds(
          c,
          r,
          foldTone(fill),
          0.08,
          [x - 0.5, 1.02, x - 0.76, 1.4, x - 0.84, 1.7],
          [x + 0.56, 1.04, x + 0.8, 1.4, x + 0.8, 1.7],
          [x, 1.1, x + 0.06, 1.4, x, 1.72],
        );
    });
  },
  "hijab-sport"(c, r, _side, facing) {
    // Close-fitting stretch cloth, tucked into the collar, a mesh panel over each ear.
    const fill = "#2b3345";
    scarf(c, r, facing, { fill, drop: 1.06, wide: 0.86, lift: -0.08, open: [0.8, 0.86] }, () => {
      const s = turned(facing);
      const panel = "#46526b";
      const at = s === 0 ? [-1, 1] : [-s * 0.72];
      for (const x of at) oval(c, x * r, r * 0.12, r * 0.22, r * 0.42, panel);
      // Seams running back from the brow, and a reflective tick at the temple.
      if (facing === "up") {
        folds(c, r, panel, 0.05, [-0.42, -1.1, -0.6, -0.1, -0.3, 1], [0.42, -1.1, 0.6, -0.1, 0.3, 1]);
        return;
      }
      const x = turned(facing) * r * 0.2;
      line(c, "#35d0c0", r * 0.09, x - r * 0.76, -r * 0.5, x - r * 0.56, -r * 0.76);
    });
  },
  "hijab-turban"(c, r, _side, facing) {
    // Wrapped up and back into a turban, a covered neck below.
    const fill = "#8a3b52";
    scarf(c, r, facing, { fill, drop: 1.08, wide: 0.84, open: [0.82, 0.88] });
    crownDome(c, r, -r * 0.34, 1.14, 1.04, fill);
    const tone = foldTone(fill);
    const light = lighten(fill, 0.14);
    const x = turned(facing) * 0.24;
    if (facing === "up") {
      folds(c, r, tone, 0.1, [-1.0, -0.5, 0, -0.9, 1.0, -0.5], [-0.86, -0.84, 0, -1.3, 0.86, -0.84]);
      return;
    }
    folds(c, r, tone, 0.1, [-1.06, -0.42, x - 0.4, -0.56, x, -0.94], [1.06, -0.42, x + 0.4, -0.56, x, -0.94]);
    folds(c, r, light, 0.08, [-0.96, -0.74, x - 0.4, -0.92, x, -1.1], [0.96, -0.74, x + 0.4, -0.92, x, -1.1]);
    // The knot the ends cross in.
    oval(c, x * r, -r * 0.98, r * 0.22, r * 0.27, tone);
    oval(c, x * r - r * 0.03, -r * 1.01, r * 0.18, r * 0.22, light);
  },
  "hijab-cap"(c, r, side, facing) {
    // A sports cap over a jersey hijab.
    const fill = "#e4d8c6";
    const cap = "#33507d";
    scarf(c, r, facing, { fill, drop: 1.24, wide: 1.18 }, () => drape(c, r, facing, fill, 1.2));
    crownDome(c, r, -r * 0.4, 1.16, 0.96, cap);
    if (facing === "down") {
      hatBrim(c, r, -r * 0.44, 1.0, 0.2, cap);
      drawParadiseMark(c, 0, -r * 0.92, r * 0.42, "#ffffff");
    } else if (facing !== "up") sidePeak(c, r, side, -r * 0.54, cap);
    pom(c, 0, -r * 1.36, r * 0.08, shade(cap, -0.12));
  },
  "hijab-helmet"(c, r, _side, facing) {
    // The yard's rule and one's own: a hard hat over a hijab, strapped under the chin.
    const fill = "#7a4f86";
    scarf(c, r, facing, { fill, drop: 1.22, wide: 1.16 }, () => drape(c, r, facing, fill, 1.18));
    const s = turned(facing);
    if (facing !== "up")
      line(
        c,
        "#39404e",
        r * 0.09,
        faceX(r, facing) - r * 0.74,
        -r * 0.3,
        faceX(r, facing) - r * 0.5,
        r * 0.82,
        faceX(r, facing) + r * 0.5,
        r * 0.82,
        faceX(r, facing) + r * 0.74,
        -r * 0.3,
      );
    if (s === 0) hatBrim(c, r, -r * 0.46, 1.28, facing === "down" ? 0.24 : 0.16, HARD_HAT);
    else sidePeak(c, r, s, -r * 0.56, HARD_HAT, 1.56);
    crownDome(c, r, -r * 0.44, 1.14, 0.98, HARD_HAT);
    box(c, -r * 0.1 + s * r * 0.12, -r * 1.42, r * 0.2, r * 0.84, r * 0.1, lighten(HARD_HAT, 0.4));
    if (facing === "down") {
      dot(c, 0, -r * 0.8, r * 0.24, "#ffffff");
      drawParadiseMark(c, 0, -r * 0.8, r * 0.28, "#ed1c24");
    }
  },
  songkok(c, r, _side, facing) {
    songkok(c, r, facing, false);
  },
  "songkok-gold"(c, r, _side, facing) {
    songkok(c, r, facing, true);
  },
  "company-cap"(c, r, side, facing) {
    const cap = "#c5202b";
    crownDome(c, r, -r * 0.36, 1.09, 0.98, cap);
    // Panel seams, then the mark on the front.
    folds(
      c,
      r,
      shade(cap, -0.12),
      0.03,
      [-0.44, -1.18, -0.6, -0.8, -0.62, -0.42],
      [0.44, -1.18, 0.6, -0.8, 0.62, -0.42],
    );
    if (facing === "down") {
      drawParadiseMark(c, 0, -r * 0.88, r * 0.5, "#ffffff");
      hatBrim(c, r, -r * 0.42, 0.98, 0.21, "#2a2c36");
    } else if (facing !== "up") sidePeak(c, r, side, -r * 0.52, "#2a2c36");
    else box(c, -r * 0.24, -r * 0.62, r * 0.48, r * 0.18, r * 0.09, "#2a2c36");
    pom(c, 0, -r * 1.34, r * 0.09, "#2a2c36");
  },
  "ikat-sunda"(c, r, side, facing) {
    // Totopong: a folded batik cloth tied round the head, its corner standing up over the brow.
    const base = "#5a3a22";
    const pale = "#e6c07a";
    hatBand(c, r, -r * 0.86, 0.44, 1.04, base);
    for (let i = -4; i <= 4; i++) {
      oval(c, i * r * 0.23, -r * 0.64, r * 0.045, r * 0.09, pale, 0.6);
      oval(c, i * r * 0.23 + r * 0.1, -r * 0.74, r * 0.03, r * 0.05, pale, -0.6);
    }
    const s = turned(facing);
    if (facing === "up") {
      for (const e of SIDES) folds(c, r, base, 0.12, [0, -0.62, e * 0.34, -0.3, e * 0.44, 0.06]);
      pom(c, 0, -r * 0.62, r * 0.15, shade(base, 0.1));
      return;
    }
    const x = s * r * 0.4;
    c.fillStyle = base;
    c.beginPath();
    c.moveTo(x - r * 0.52, -r * 0.8);
    c.quadraticCurveTo(x - r * 0.2, -r * 1.12, x + r * 0.04, -r * 1.56);
    c.quadraticCurveTo(x + r * 0.26, -r * 1.12, x + r * 0.54, -r * 0.8);
    c.fill();
    c.strokeStyle = pale;
    c.lineWidth = r * 0.05;
    c.beginPath();
    c.moveTo(x - r * 0.34, -r * 0.88);
    c.quadraticCurveTo(x - r * 0.08, -r * 1.12, x + r * 0.04, -r * 1.4);
    c.quadraticCurveTo(x + r * 0.18, -r * 1.12, x + r * 0.36, -r * 0.88);
    c.stroke();
    if (s !== 0)
      for (const k of [0, 1])
        folds(c, r, k ? base : shade(base, 0.1), 0.08, [
          -side * 0.98,
          -0.62,
          -side * 1.3,
          -0.44 + k * 0.2,
          -side * 1.4,
          -0.1 + k * 0.2,
        ]);
  },
  "welding-mask"(c, r, side, facing) {
    // Tipped up on its headgear: the shell over the crown, the dark glass catching the light.
    const shell = "#2f3643";
    hatBand(c, r, -r * 0.6, 0.18, 1.06, "#565f70");
    const s = turned(facing);
    if (facing === "up") {
      crownDome(c, r, -r * 0.62, 1.0, 0.84, shell);
      return;
    }
    // Its hollow side, down over the crown.
    crownDome(c, r, -r * 0.54, 0.94, 0.7, "#1b1f28");
    c.fillStyle = shell;
    c.beginPath();
    const x = s * r * 0.34;
    c.moveTo(x - r * 0.98, -r * 0.72);
    c.quadraticCurveTo(x - r * 1.06, -r * 1.7, x - r * 0.56, -r * 1.94);
    c.quadraticCurveTo(x, -r * 2.1, x + r * 0.56, -r * 1.94);
    c.quadraticCurveTo(x + r * 1.06, -r * 1.7, x + r * 0.98, -r * 0.72);
    c.quadraticCurveTo(x, -r * 0.94, x - r * 0.98, -r * 0.72);
    c.fill();
    box(c, x - r * 0.6, -r * 1.62, r * 1.2, r * 0.56, r * 0.1, "#141821");
    box(c, x - r * 0.52, -r * 1.55, r * 1.04, r * 0.42, r * 0.06, "#2f7d5b");
    c.fillStyle = "#9ff0c4";
    c.beginPath();
    c.moveTo(x - r * 0.4, -r * 1.2);
    c.lineTo(x - r * 0.16, -r * 1.5);
    c.lineTo(x + r * 0.02, -r * 1.5);
    c.lineTo(x - r * 0.22, -r * 1.2);
    c.fill();
    for (const e of s === 0 ? SIDES : [-side]) dot(c, e * r * 1.02, -r * 0.5, r * 0.14, "#f08a24");
  },
  "gatotkaca-crown"(c, r, _side, facing) {
    // The wayang knight's crown: a gold band, a high gelung curling back, garuda wings and red stones.
    const s = turned(facing);
    const deep = "#b57a12";
    const gelung = (dy: number, fill: string) => {
      c.fillStyle = fill;
      c.beginPath();
      const back = s === 0 ? 0 : -s;
      c.moveTo(-r * 0.5, -r * 0.84 + dy);
      c.bezierCurveTo(
        -r * 0.7 + back * r * 0.2,
        -r * 1.6 + dy,
        -r * 0.2 + back * r * 0.5,
        -r * 2.2 + dy,
        back * r * 0.9,
        -r * 2.36 + dy,
      );
      c.bezierCurveTo(
        r * 0.5 + back * r * 0.4,
        -r * 2.0 + dy,
        r * 0.66 + back * r * 0.1,
        -r * 1.5 + dy,
        r * 0.5,
        -r * 0.84 + dy,
      );
      c.fill();
    };
    gelung(0, "#2b2430");
    folds(c, r, GOLD, 0.07, [-0.36, -1.1, 0, -1.3, 0.36, -1.1], [-0.36, -1.5, 0, -1.7, 0.36, -1.5]);
    // Wings either side, feather by feather.
    if (facing !== "up")
      for (const e of s === 0 ? SIDES : [-s])
        for (let i = 0; i < 3; i++) {
          c.fillStyle = i % 2 ? deep : GOLD;
          c.beginPath();
          c.moveTo(e * r * 0.78, -r * (0.62 + i * 0.14));
          c.quadraticCurveTo(
            e * r * (1.36 - i * 0.12),
            -r * (0.7 + i * 0.3),
            e * r * (1.5 - i * 0.16),
            -r * (1.1 + i * 0.34),
          );
          c.quadraticCurveTo(e * r * (1.02 - i * 0.06), -r * (1.0 + i * 0.26), e * r * 0.72, -r * (0.8 + i * 0.16));
          c.fill();
        }
    hatBand(c, r, -r * 0.86, 0.36, 1.05, GOLD);
    hatBand(c, r, -r * 0.62, 0.12, 1.05, deep);
    if (facing === "up") return;
    const x = s * r * 0.4;
    // Five points along the brow, the middle one a stone.
    for (let i = -2; i <= 2; i++) {
      const px = x + i * r * 0.34;
      if (Math.abs(px) > r * 0.95) continue;
      const h = 0.5 - Math.abs(i) * 0.1;
      c.fillStyle = i % 2 ? "#f6d06a" : GOLD;
      c.beginPath();
      c.moveTo(px - r * 0.17, -r * 0.76);
      c.quadraticCurveTo(px - r * 0.12, -r * (0.8 + h * 0.6), px, -r * (0.84 + h));
      c.quadraticCurveTo(px + r * 0.12, -r * (0.8 + h * 0.6), px + r * 0.17, -r * 0.76);
      c.fill();
      dot(c, px, -r * 0.72, r * (i === 0 ? 0.11 : 0.06), i === 0 ? "#d3213a" : "#2fa3c4");
    }
    dot(c, x - r * 0.03, -r * 0.75, r * 0.035, "#ffd9d9");
  },
};

/** A print's fold shows through it: a see-through shade. */
function alphaTone(fill: string): string {
  return shade(fill, -0.06);
}

/** The pashmina's loose end: over the shoulder, trailing a beat behind the walk. */
export function pashminaTail(c: Ctx, r: number, facing: LobbyFacing, _dx: number, m: HeadMotion) {
  const breeze = m.t ? Math.sin(m.t / 900 + m.seed) * 0.05 : 0;
  const s = turned(facing);
  const walk = Math.min(1, m.stride);
  const sway = breeze + (s === 0 ? Math.sin(m.phase - 0.8) * 0.16 * walk : 0);
  const trail = s === 0 ? 0 : -s * (0.12 + 0.34 * walk + Math.sin(m.phase * 2 - 0.9) * 0.08 * walk);
  // From the far shoulder in front, down the middle of the back from behind.
  const x = facing === "up" ? 0.34 : s === 0 ? 0.62 : -s * 0.3;
  const w = 0.24;
  const foot = 1.98;
  const end = x + sway * 1.6 + trail;
  c.fillStyle = PASHMINA;
  c.beginPath();
  c.moveTo((x - w) * r, r * 0.98);
  c.bezierCurveTo((x - w) * r, r * 1.3, (end - w * 1.2) * r, r * 1.6, (end - w * 1.15) * r, r * foot);
  c.lineTo((end + w * 1.15) * r, r * foot);
  c.bezierCurveTo((end + w * 1.2) * r, r * 1.6, (x + w) * r, r * 1.3, (x + w) * r, r * 0.98);
  c.quadraticCurveTo(x * r, r * 0.86, (x - w) * r, r * 0.98);
  c.fill();
  folds(c, r, foldTone(PASHMINA), 0.05, [x + 0.08, 1.04, (x + end) / 2 + 0.12, 1.5, end + 0.12, foot]);
  // A short fringe.
  c.fillStyle = shade(PASHMINA, -0.12);
  for (let i = -2; i <= 2; i++) c.fillRect((end + i * 0.11 - 0.025) * r, foot * r - 0.2, r * 0.05, r * 0.13);
}

// ---------------------------------------------------------------------------------------------
// Glasses

type OfficeGlasses = Extract<LobbyGlasses, "half-rim" | "clear-frame" | "reading" | "oversize">;

export const OFFICE_GLASSES: Record<OfficeGlasses, (c: Ctx, r: number, dx: number) => void> = {
  "half-rim"(c, r, dx) {
    for (const s of SIDES) {
      const x = lensX(r, dx, s);
      box(c, x - r * 0.3, -r * 0.2, r * 0.6, r * 0.42, r * 0.13, "rgba(222,238,250,0.42)");
      c.strokeStyle = "#2a2f3a";
      c.lineWidth = 1.5;
      c.lineCap = "round";
      c.beginPath();
      c.moveTo(x - r * 0.31, 0);
      c.quadraticCurveTo(x - r * 0.33, -r * 0.21, x - r * 0.18, -r * 0.21);
      c.lineTo(x + r * 0.18, -r * 0.21);
      c.quadraticCurveTo(x + r * 0.33, -r * 0.21, x + r * 0.31, 0);
      c.stroke();
      c.lineCap = "butt";
    }
    frame(c, r, dx, "#2a2f3a");
  },
  "clear-frame"(c, r, dx) {
    for (const s of SIDES) {
      const x = lensX(r, dx, s);
      c.beginPath();
      c.roundRect(x - r * 0.31, -r * 0.24, r * 0.62, r * 0.52, r * 0.2);
      c.fillStyle = "rgba(235,244,250,0.22)";
      c.fill();
      c.strokeStyle = "rgba(176,196,210,0.95)";
      c.lineWidth = 1.4;
      c.stroke();
      c.strokeStyle = "rgba(255,255,255,0.95)";
      c.lineWidth = 0.45;
      c.stroke();
    }
    frame(c, r, dx, "#b0c4d2");
  },
  reading(c, r, dx) {
    // Low on the nose, so the eyes look over them, on a beaded chain.
    const y = r * 0.2;
    for (const s of SIDES) {
      const x = lensX(r, dx, s) * 0.86;
      c.beginPath();
      c.ellipse(x, y, r * 0.24, r * 0.15, 0, 0, TAU);
      c.fillStyle = "rgba(222,238,250,0.5)";
      c.fill();
      c.strokeStyle = "#8c5a2b";
      c.lineWidth = 1.2;
      c.stroke();
      for (let i = 0; i < 4; i++) dot(c, x + s * r * (0.28 + i * 0.045), y + r * (0.04 + i * 0.13), r * 0.034, GOLD);
    }
    line(c, "#8c5a2b", 1.1, dx * 1.15 - r * 0.12, y - r * 0.03, dx * 1.15 + r * 0.12, y - r * 0.03);
  },
  oversize(c, r, dx) {
    // Big round sunglasses, tortoiseshell, paler toward the cheek.
    for (const s of SIDES) {
      const x = lensX(r, dx, s) * 1.03;
      dot(c, x, r * 0.04, r * 0.4, "#6b3f22");
      dot(c, x, r * 0.04, r * 0.32, "#3b2a2a");
      c.save();
      c.beginPath();
      c.arc(x, r * 0.04, r * 0.32, 0, TAU);
      c.clip();
      c.fillStyle = "#7a5048";
      c.fillRect(x - r, r * 0.1, r * 2, r);
      c.restore();
      line(c, "rgba(255,255,255,0.75)", r * 0.07, x - r * 0.18, 0, x - r * 0.04, -r * 0.16);
      dot(c, x + s * r * 0.3, -r * 0.16, r * 0.05, "#c98a4a");
    }
    frame(c, r, dx, "#6b3f22");
  },
};

// ---------------------------------------------------------------------------------------------
// Hair

type OfficeHair = Extract<
  LobbyHair,
  | "receding"
  | "balding"
  | "comb-over"
  | "side-fade"
  | "mini-afro"
  | "box-braids"
  | "man-bun"
  | "claw-clip"
  | "low-ponytail"
  | "long-layers"
  | "c-curl"
  | "french-braid"
  | "sanggul"
  | "jasmine-braid"
>;

/** A mirrored hairline from half of one (local copy, see the head of `figure-head-packs.ts`). */
function mirror(...half: number[]): number[] {
  const out = half.slice();
  for (let i = half.length - 4; i >= 0; i -= 2) out.push(-half[i]!, half[i + 1]!);
  return out;
}
/** A piece laid over the skull cap, seen from every side (local copy of `overCap`). */
function over(draw: (c: Ctx, h: Hair) => void): Pick<HairStyle, "front" | "back" | "overFromBehind"> {
  return {
    front: draw,
    overFromBehind: true,
    back(c, h) {
      if (h.facing === "up") draw(c, h);
    },
  };
}
const FADE = mirror(0.95, -0.12, 0.8, -0.44, 0.42, -0.6, 0, -0.62);
const SWEPT = mirror(0.96, 0.04, 0.82, -0.34, 0.55, -0.54, 0.26, -0.62, 0, -0.62);

/** A jasmine bud. */
const melati = (c: Ctx, x: number, y: number, s: number) => {
  for (let i = 0; i < 5; i++)
    dot(c, x + Math.cos(i * 1.257) * s * 0.7, y + Math.sin(i * 1.257) * s * 0.7, s * 0.52, "#fffdf4");
  dot(c, x, y, s * 0.4, "#f6d775");
};

export const OFFICE_HAIR: Record<OfficeHair, HairStyle> = {
  receding: {
    // High at the temples, a short forelock left between them.
    line: mirror(0.96, 0, 0.88, -0.36, 0.72, -0.74, 0.46, -0.84, 0.3, -0.6, 0, -0.52),
    nape: 0.45,
    vol: 0.05,
    texture: "slick",
  },
  balding: {
    // A bare crown over a horseshoe of short hair.
    line: mirror(0.98, 0.1, 0.94, -0.3, 0.9, -0.34),
    nape: 0.45,
    vol: 0,
    texture: "buzz",
    profile: [2, -3, -0.1, -3, -0.24, -0.5, -0.3, 0.02, -0.4, 0.22, -0.62, 0.3, -0.86, 0.45, -1.05, 0.5],
    ...over((c, h) => {
      const skinTop = h.skin;
      inHeadUnits(c, h, (view) => {
        // The scalp: over the top, down to the fringe behind the ears.
        c.beginPath();
        if (view === "front") {
          c.moveTo(-0.95, -0.34);
          c.bezierCurveTo(-0.86, -1.26, 0.86, -1.26, 0.95, -0.34);
          c.quadraticCurveTo(0.86, -0.3, 0.84, -0.06);
          c.lineTo(-0.84, -0.06);
          c.quadraticCurveTo(-0.86, -0.3, -0.95, -0.34);
          c.closePath();
        } else if (view === "side") {
          c.moveTo(0.97, -0.2);
          c.bezierCurveTo(0.92, -1.24, -0.62, -1.38, -0.93, -0.46);
          c.quadraticCurveTo(-0.62, -0.5, -0.34, -0.36);
          c.quadraticCurveTo(-0.22, -0.28, -0.2, -0.08);
        } else {
          c.ellipse(0, -0.56, 0.7, 0.5, 0, 0, TAU);
        }
        c.fillStyle = skinTop;
        c.fill();
      });
    }),
  },
  "comb-over": {
    // Long on one side and carried across.
    line: [0.96, 0.02, 0.88, -0.4, 0.7, -0.62, 0.3, -0.66, -0.2, -0.54, -0.62, -0.4, -0.88, -0.16, -0.97, 0.06],
    nape: 0.46,
    vol: 0.05,
    texture: "slick",
    part: 0.66,
    ...over((c, h) => {
      inHeadUnits(c, h, (view) => {
        if (view === "back") return;
        const s = view === "side" ? 1 : -1;
        c.beginPath();
        c.moveTo(-s * 0.74, -0.68);
        c.bezierCurveTo(-s * 0.5, -1.24, s * 0.7, -1.24, s * 0.98, -0.42);
        c.quadraticCurveTo(s * 0.72, -0.66, s * 0.3, -0.64);
        c.quadraticCurveTo(-s * 0.3, -0.6, -s * 0.74, -0.68);
        fillHair(c, h);
        combLines(c, h, [-s * 0.6, -0.74, 0, -1.06, s * 0.7, -0.62], [-s * 0.5, -0.86, s * 0.1, -1.16, s * 0.84, -0.7]);
      });
    }),
  },
  "side-fade": {
    // A neat office cut: skin faded at the sides, parted, the top brushed over.
    line: FADE,
    nape: 0.42,
    vol: 0.01,
    texture: "buzz",
    thin: true,
    ...over((c, h) => {
      inHeadUnits(c, h, (view) => {
        c.beginPath();
        if (view === "side") {
          c.moveTo(-0.9, -0.36);
          c.bezierCurveTo(-1.02, -1.0, -0.4, -1.26, 0.2, -1.26);
          c.bezierCurveTo(0.8, -1.3, 1.12, -0.98, 0.94, -0.52);
          c.quadraticCurveTo(0.3, -0.72, -0.9, -0.36);
        } else if (view === "back") {
          c.moveTo(-0.9, -0.42);
          c.bezierCurveTo(-0.96, -1.06, -0.5, -1.26, 0, -1.26);
          c.bezierCurveTo(0.5, -1.26, 0.96, -1.06, 0.9, -0.42);
          c.quadraticCurveTo(0, -0.02, -0.9, -0.42);
        } else {
          c.moveTo(-0.82, -0.62);
          c.bezierCurveTo(-0.92, -1.0, -0.6, -1.2, -0.3, -1.18);
          c.bezierCurveTo(0.3, -1.38, 1.04, -1.16, 0.94, -0.46);
          c.quadraticCurveTo(0.7, -0.62, 0.4, -0.52);
          c.quadraticCurveTo(-0.1, -0.5, -0.5, -0.74);
          c.quadraticCurveTo(-0.62, -0.7, -0.82, -0.62);
        }
        fillHair(c, h);
        if (view === "front")
          combLines(c, h, [-0.4, -0.84, 0.1, -0.98, 0.6, -0.62], [-0.3, -1.04, 0.36, -1.14, 0.84, -0.7]);
        else if (view === "side")
          combLines(c, h, [0.8, -0.68, 0.4, -1.06, -0.3, -1.06], [0.5, -0.72, 0, -0.92, -0.66, -0.72]);
      });
    }),
  },
  "mini-afro": {
    line: mirror(0.95, 0.06, 0.86, -0.24, 0.72, -0.42, 0.42, -0.5, 0, -0.52),
    nape: 0.55,
    vol: 0.18,
    texture: "coily",
  },
  "box-braids": {
    // Many thin plaits, parted in the middle and falling past the shoulders.
    line: mirror(0.92, 0.3, 0.84, -0.14, 0.62, -0.42, 0.3, -0.58, 0.04, -0.7, 0, -0.7),
    nape: 0.7,
    vol: 0.08,
    texture: "rows",
    overFromBehind: true,
    back(c, h) {
      const { r } = h;
      const from = h.facing === "up" ? [-0.92, 0.92] : h.sideways ? [-1.02, 0.1] : [-1.1, 1.1];
      const n = h.sideways ? 7 : 11;
      for (let i = 0; i < n; i++) {
        const k = from[0]! + ((from[1]! - from[0]!) * i) / (n - 1);
        const x = (h.sideways ? k * h.side : k) * r;
        const y0 = h.facing === "up" ? -r * 0.1 : r * 0.05;
        const len = r * (1.42 - Math.abs(i - (n - 1) / 2) * 0.03) - y0;
        for (let j = 0; j < 7; j++) {
          c.fillStyle = (i + j) % 2 ? h.fill : h.tone;
          c.beginPath();
          c.ellipse(x + (j % 2 ? 0.35 : -0.35), y0 + (len * (j + 0.5)) / 7, r * 0.1, len / 11, 0, 0, TAU);
          c.fill();
        }
        if (i % 4 === 1) dot(c, x, y0 + len * 0.86, r * 0.075, GOLD);
      }
    },
  },
  "man-bun": {
    line: SWEPT,
    nape: 0.42,
    vol: 0.03,
    texture: "slick",
    top(c, h) {
      const { r } = h;
      const x = h.sideways ? -h.side * r * 0.66 : 0;
      const y = h.facing === "up" ? -r * 0.72 : -r * (h.sideways ? 0.98 : 1.08);
      knot(c, h, x, y, r * 0.32);
      tie(c, x + (h.sideways ? h.side * r * 0.2 : 0), y + r * 0.26, r * 0.34, h.sideways ? -h.side * 0.7 : 0);
    },
  },
  "claw-clip": {
    // Twisted up at the back and caught in a clip, the ends fanning over it.
    line: SWEPT,
    nape: 0.42,
    vol: 0.06,
    texture: "straight",
    part: 0.2,
    overFromBehind: true,
    back(c, h) {
      const { r } = h;
      const up = h.facing === "up";
      const x = up ? 0 : h.sideways ? -h.side * r * 0.94 : 0;
      const y = up ? -r * 0.36 : h.sideways ? -r * 0.42 : -r * 0.9;
      c.fillStyle = h.fill;
      for (let i = -2; i <= 2; i++) {
        c.beginPath();
        c.moveTo(x - r * 0.16, y - r * 0.1);
        const a = -Math.PI / 2 + i * 0.36 + (h.sideways ? -h.side * 0.5 : 0);
        c.quadraticCurveTo(
          x + Math.cos(a - 0.3) * r * 0.42,
          y + Math.sin(a - 0.3) * r * 0.42,
          x + Math.cos(a) * r * 0.54,
          y + Math.sin(a) * r * 0.54,
        );
        c.quadraticCurveTo(x + Math.cos(a + 0.3) * r * 0.4, y + Math.sin(a + 0.3) * r * 0.4, x + r * 0.16, y - r * 0.1);
        c.fill();
      }
      knot(c, h, x, y + r * 0.1, r * 0.36);
      if (h.facing === "down") return;
      // The clip's two jaws.
      const clip = "#b9793f";
      for (const e of SIDES) {
        for (let i = 0; i < 4; i++)
          line(
            c,
            clip,
            r * 0.08,
            x + e * r * 0.06,
            y - r * 0.16 + i * r * 0.14,
            x + e * r * 0.26,
            y - r * 0.1 + i * r * 0.14,
          );
      }
      line(c, shade(clip, -0.16), r * 0.12, x, y - r * 0.22, x, y + r * 0.36);
    },
  },
  "low-ponytail": {
    line: SWEPT,
    nape: 0.55,
    vol: 0.05,
    texture: "straight",
    part: -0.24,
    overFromBehind: true,
    back(c, h) {
      const { r } = h;
      if (h.facing === "up") {
        tail(c, h, 0, r * 0.46, r * 1.24, r * 0.34, 0);
        tie(c, 0, r * 0.5, r * 0.34, 0);
      } else if (h.sideways) {
        tail(c, h, -h.side * r * 0.84, r * 0.34, r * 1.24, r * 0.32, h.side * 0.18);
        tie(c, -h.side * r * 0.84, r * 0.4, r * 0.3, h.side * 0.18);
      } else {
        // Brought forward over one shoulder.
        tail(c, h, r * 0.86, r * 0.56, r * 1.0, r * 0.3, 0.1);
        tie(c, r * 0.86, r * 0.62, r * 0.28, 0.1);
      }
    },
  },
  "long-layers": {
    // Past the shoulders, side parted, the front locks curving in to the jaw.
    line: [
      0.88, 0.9, 0.86, 0.3, 0.8, -0.1, 0.6, -0.42, 0.34, -0.66, 0.1, -0.5, -0.3, -0.36, -0.66, -0.1, -0.82, 0.3, -0.86,
      0.9,
    ],
    nape: 1.1,
    vol: 0.11,
    texture: "straight",
    part: 0.34,
    overFromBehind: true,
    back(c, h) {
      hang(c, h, h.facing === "up" ? 1.74 : 1.66, 1.16, "points");
    },
  },
  "c-curl": {
    // Shoulder length, every end turned under.
    line: mirror(0.88, 0.62, 0.84, 0.04, 0.7, -0.26, 0.42, -0.46, 0.14, -0.6, 0, -0.54),
    nape: 0.95,
    vol: 0.11,
    texture: "straight",
    part: 0,
    overFromBehind: true,
    back(c, h) {
      const { r } = h;
      hang(c, h, 1.04, 1.16, "soft");
      c.fillStyle = h.tone;
      const at = h.facing === "up" ? [-0.74, 0, 0.74] : h.sideways ? [-h.side * 0.9] : [-0.92, 0.92];
      for (const x of at) {
        // The roll at the ends.
        c.beginPath();
        c.ellipse(x * r, r * 1.02, r * 0.34, r * 0.18, 0, 0, TAU);
        c.fill();
      }
    },
  },
  "french-braid": {
    // Gathered from the crown into one plait down the back.
    line: SWEPT,
    nape: 0.55,
    vol: 0.05,
    texture: "straight",
    overFromBehind: true,
    back(c, h) {
      const { r } = h;
      if (h.facing === "up") braid(c, h, 0, -r * 0.7, r * 2.2, r * 0.56);
      else if (h.sideways) braid(c, h, -h.side * r * 0.96, 0, r * 1.5, r * 0.42);
      else braid(c, h, -r * 0.84, r * 0.52, r * 1.0, r * 0.38);
    },
  },
  sanggul: {
    // The big Javanese bun at the nape, a comb and jasmine tucked round it.
    line: mirror(0.97, 0.16, 0.9, -0.26, 0.66, -0.5, 0.3, -0.62, 0, -0.66),
    nape: 0.6,
    vol: 0.12,
    texture: "slick",
    overFromBehind: true,
    back(c, h) {
      const { r } = h;
      if (h.facing === "down") {
        for (const s of SIDES) knot(c, h, s * r * 0.72, r * 0.42, r * 0.46);
        for (const s of SIDES) melati(c, s * r * 1.16, r * 0.3, r * 0.09);
        return;
      }
      const x = h.sideways ? -h.side * r * 1.0 : 0;
      const y = r * 0.26;
      knot(c, h, x, y, r * (h.sideways ? 0.52 : 0.66));
      const n = 9;
      for (let i = 0; i < n; i++) {
        const a = Math.PI * (1.02 + (i / (n - 1)) * 0.96);
        const k = h.sideways ? 0.5 : 0.64;
        melati(c, x + Math.cos(a) * r * k, y + Math.sin(a) * r * k, r * 0.085);
      }
      line(c, GOLD, r * 0.1, x - r * 0.24, y - r * 0.02, x + r * 0.24, y - r * 0.02);
      for (let i = -2; i <= 2; i++) line(c, GOLD, r * 0.04, x + i * r * 0.1, y, x + i * r * 0.1, y + r * 0.2);
    },
  },
  "jasmine-braid": {
    // A bride's plait: thick, over the shoulder, strung with jasmine and tipped with gold.
    line: [0.95, 0.1, 0.86, -0.26, 0.6, -0.5, 0.3, -0.64, 0, -0.58, -0.4, -0.44, -0.74, -0.2, -0.92, 0.2],
    nape: 0.7,
    vol: 0.11,
    texture: "straight",
    part: 0.26,
    overFromBehind: true,
    back(c, h) {
      const { r } = h;
      const x = h.facing === "up" ? 0 : h.sideways ? -h.side * r * 0.9 : -r * 0.94;
      const y0 = h.facing === "up" ? -r * 0.3 : r * 0.12;
      const len = r * 1.62 - y0;
      braid(c, h, x, y0, len, r * 0.6);
      for (let i = 0; i < 7; i++) melati(c, x + (i % 2 ? 1 : -1) * r * 0.2, y0 + (len * (i + 0.4)) / 7, r * 0.09);
      pom(c, x, y0 + len + r * 0.06, r * 0.1, GOLD);
    },
    front(c, h) {
      if (h.capped) return;
      const { r } = h;
      // A garland over the crown.
      for (let i = 0; i <= 8; i++) {
        const a = Math.PI * (1.14 + (i / 8) * 0.72);
        melati(c, Math.cos(a) * r * 1.02, Math.sin(a) * r * 1.04, r * 0.095);
      }
    },
  },
};

// ---------------------------------------------------------------------------------------------
// Faces

type OfficeEyes = Extract<LobbyEyes, "monolid" | "gentle" | "crinkle" | "bold-lash" | "determined">;
export const OFFICE_EYES: Record<
  OfficeEyes,
  (c: Ctx, fc: Face, x: number, y: number, s: number, side: number) => void
> = {
  monolid(c, fc, x, y, s, side) {
    // A long eye under one smooth lid.
    openEye(c, fc, x, y, s, side, { w: 1.55, top: 0.95, bot: 0.8, lift: 0.25, iris: 0.92, lid: 0.7, lash: 0 });
  },
  gentle(c, fc, x, y, s, side) {
    // Turned down a little at the outer corner.
    openEye(c, fc, x, y, s, side, { w: 1.4, top: 1.25, bot: 1.05, lift: -0.55, iris: 1, lid: 0.5, lash: 0 });
  },
  crinkle(c, fc, x, y, s, side) {
    // Smiling eyes, with the lines years of it leave.
    c.strokeStyle = fc.ink;
    c.lineWidth = 1.35;
    c.lineCap = "round";
    c.beginPath();
    c.moveTo(x - s * 1.25, y + s * 0.35);
    c.quadraticCurveTo(x, y - s * 1.35, x + s * 1.25, y + s * 0.35);
    c.stroke();
    c.lineCap = "butt";
    const tone = alpha(shade(fc.head, fc.deep ? 0.3 : -0.34), 0.9);
    for (const dy of [-0.35, 0.25, 0.8])
      inkLine(c, tone, 0.5, x + side * s * 1.75, y + s * dy * 0.7, x + side * s * 2.5, y + s * dy * 1.25);
  },
  "bold-lash"(c, fc, x, y, s, side) {
    openEye(c, fc, x, y, s, side, { w: 1.45, top: 1.5, bot: 1.2, lift: 0.3, iris: 1.05, lid: 1.15, lash: 1 });
    for (const k of [0, 1])
      inkLine(
        c,
        fc.deep ? "#1a0f0a" : fc.ink,
        0.7,
        x + side * s * (0.9 + k * 0.45),
        y - s * (1.15 - k * 0.45),
        x + side * s * (1.45 + k * 0.5),
        y - s * (1.85 - k * 0.6),
      );
  },
  determined(c, fc, x, y, s, side) {
    // Set under a straight upper lid that drops toward the nose.
    openEye(c, fc, x, y + s * 0.1, s, side, { w: 1.35, top: 1.15, bot: 1.1, lift: 0.5, iris: 1, lid: 0.5, lash: 0 });
    inkLine(c, fc.deep ? "#1a0f0a" : fc.ink, 1.2, x - side * s * 1.3, y - s * 0.78, x + side * s * 1.45, y - s * 1.12);
  },
};

type OfficeMouth = Extract<LobbyMouth, "soft-smile" | "dimples" | "lipstick" | "big-laugh">;
export const OFFICE_MOUTHS: Record<OfficeMouth, (c: Ctx, fc: Face, x: number, y: number, w: number) => void> = {
  "soft-smile"(c, fc, x, y, w) {
    // A closed smile with the shade of the lower lip.
    smileArc(c, fc, x, y - w * 0.05, w * 0.82, 1.2);
    c.strokeStyle = alpha(shade(fc.head, fc.deep ? 0.22 : -0.26), 0.5);
    c.lineWidth = 0.8;
    c.lineCap = "round";
    c.beginPath();
    c.arc(x, y + w * 0.44, w * 0.3, 0.5, Math.PI - 0.5);
    c.stroke();
    c.lineCap = "butt";
  },
  dimples(c, fc, x, y, w) {
    smileArc(c, fc, x, y, w);
    const tone = alpha(shade(fc.head, fc.deep ? 0.26 : -0.32), 0.95);
    for (const s of SIDES) {
      c.strokeStyle = tone;
      c.lineWidth = 0.85;
      c.lineCap = "round";
      c.beginPath();
      c.arc(x + s * w * 1.25, y - w * 0.05, w * 0.32, s > 0 ? -0.9 : Math.PI - 0.7, s > 0 ? 0.7 : Math.PI + 0.9);
      c.stroke();
      c.lineCap = "butt";
    }
  },
  lipstick(c, _fc, x, y, w) {
    const red = "#c22a3e";
    c.fillStyle = red;
    c.beginPath();
    c.moveTo(x - w * 0.85, y - w * 0.12);
    c.quadraticCurveTo(x - w * 0.36, y - w * 0.5, x, y - w * 0.24);
    c.quadraticCurveTo(x + w * 0.36, y - w * 0.5, x + w * 0.85, y - w * 0.12);
    c.quadraticCurveTo(x, y + w * 0.86, x - w * 0.85, y - w * 0.12);
    c.fill();
    c.strokeStyle = shade(red, -0.24);
    c.lineWidth = 0.7;
    c.beginPath();
    c.moveTo(x - w * 0.8, y - w * 0.1);
    c.quadraticCurveTo(x, y + w * 0.24, x + w * 0.8, y - w * 0.1);
    c.stroke();
    oval(c, x - w * 0.22, y + w * 0.3, w * 0.2, w * 0.08, "#e9808c");
  },
  "big-laugh"(c, _fc, x, y, w) {
    c.fillStyle = "#6b1d2a";
    c.beginPath();
    c.moveTo(x - w * 1.12, y - w * 0.42);
    c.quadraticCurveTo(x, y - w * 0.2, x + w * 1.12, y - w * 0.42);
    c.bezierCurveTo(x + w * 1.0, y + w * 1.16, x - w * 1.0, y + w * 1.16, x - w * 1.12, y - w * 0.42);
    c.fill();
    c.save();
    c.clip();
    c.fillStyle = "#fdfbf7";
    c.fillRect(x - w * 1.2, y - w * 0.5, w * 2.4, w * 0.44);
    oval(c, x, y + w * 0.76, w * 0.62, w * 0.38, "#f2788f");
    c.restore();
  },
};

type OfficeBrows = Extract<LobbyBrows, "natural" | "salt">;
export const OFFICE_BROWS: Record<OfficeBrows, (c: Ctx, fc: Face, x: number, y: number, side: number) => void> = {
  natural(c, fc, x, y, side) {
    // Fuller at the nose, thinning to a point past the arch.
    brow(c, fc, x, y - 0.1, side, 0.42, 1.9, 0.8, 0.1);
  },
  salt(c, fc, x, y, side) {
    // Greying: the brow with pale hairs through it.
    brow(c, fc, x, y, side, 0.4, 2, 0.5, 0.1);
    for (const k of [-0.1, 0.02, 0.13])
      inkLine(c, "#dcd8d2", 0.55, x + side * fc.r * k, y + 0.8, x + side * fc.r * (k + 0.04), y - 0.3);
  },
};

type OfficeCheeks = Extract<LobbyCheeks, "vitiligo" | "smile-lines">;
export const OFFICE_CHEEKS: Record<OfficeCheeks, Extra> = {
  vitiligo: {
    under(c, fc, x, y, side) {
      c.fillStyle = lighten(fc.head, fc.deep ? 0.42 : 0.5);
      c.beginPath();
      if (side < 0) {
        c.ellipse(x - fc.r * 0.08, y + fc.r * 0.02, fc.r * 0.2, fc.r * 0.15, 0.4, 0, TAU);
        c.ellipse(x + fc.r * 0.1, y + fc.r * 0.16, fc.r * 0.1, fc.r * 0.08, 0, 0, TAU);
      } else {
        c.ellipse(x + fc.r * 0.02, fc.r * 0.62, fc.r * 0.15, fc.r * 0.11, -0.5, 0, TAU);
        c.ellipse(x - fc.r * 0.16, fc.r * 0.72, fc.r * 0.07, fc.r * 0.06, 0, 0, TAU);
      }
      c.fill();
    },
  },
  "smile-lines": {
    under(c, fc, _x, _y, side) {
      const tone = alpha(shade(fc.head, fc.deep ? 0.2 : -0.26), 0.85);
      c.strokeStyle = tone;
      c.lineWidth = 0.75;
      c.lineCap = "round";
      c.beginPath();
      const nx = fc.dx * 1.15 + side * fc.r * 0.2;
      c.moveTo(nx, fc.r * 0.24);
      c.quadraticCurveTo(nx + side * fc.r * 0.17, fc.r * 0.34, nx + side * fc.r * 0.17, fc.r * 0.52);
      c.stroke();
      c.lineCap = "butt";
    },
  },
};

type OfficeBeard = Extract<LobbyBeard, "sunnah" | "chin-beard" | "wispy" | "chevron" | "boxed" | "patchy">;
/** What the beards of `figure-head.ts` are built from, handed over so the shapes stay in one place. */
export type BeardKit = {
  jaw: (c: Ctx, fc: Face, depth: number, top: number, inner: number) => void;
  moustache: (c: Ctx, fc: Face, x: number, w: number, h: number, curl: number, droop: number) => void;
};
export const officeBeards = (kit: BeardKit): Record<OfficeBeard, (c: Ctx, fc: Face) => void> => ({
  sunnah(c, fc) {
    // A full beard with the upper lip kept clear.
    kit.jaw(c, fc, 0.34, 0.1, 0.3);
    const x = fc.dx * 1.15;
    const r = fc.r;
    c.fillStyle = shade(fc.hair, lum(fc.hair) > 0.5 ? -0.12 : 0.09);
    c.beginPath();
    for (const k of [-0.26, 0.02, 0.28]) {
      c.moveTo(x + k * r, r * 0.86);
      c.quadraticCurveTo(x + (k + 0.05) * r, r * 1.06, x + k * r * 0.7, r * 1.26);
      c.quadraticCurveTo(x + (k - 0.04) * r, r * 1.04, x + k * r, r * 0.86);
    }
    c.fill();
  },
  "chin-beard"(c, fc) {
    // The chin alone, no moustache.
    const x = fc.dx * 1.15;
    const r = fc.r;
    c.fillStyle = fc.hair;
    c.beginPath();
    c.moveTo(x - r * 0.3, r * 0.76);
    c.quadraticCurveTo(x, r * 0.66, x + r * 0.3, r * 0.76);
    c.bezierCurveTo(x + r * 0.32, r * 1.02, x + r * 0.12, r * 1.18, x, r * 1.2);
    c.bezierCurveTo(x - r * 0.12, r * 1.18, x - r * 0.32, r * 1.02, x - r * 0.3, r * 0.76);
    c.fill();
  },
  wispy(c, fc) {
    // A few soft hairs on the lip and the chin.
    const x = fc.dx * 1.15;
    const r = fc.r;
    const tone = alpha(fc.hair, 0.75);
    for (const s of SIDES)
      for (let i = 0; i < 4; i++)
        inkLine(
          c,
          tone,
          0.6,
          x + s * r * (0.08 + i * 0.075),
          r * (0.3 + i * 0.012),
          x + s * r * (0.13 + i * 0.085),
          r * (0.4 + i * 0.02),
        );
    for (let i = -2; i <= 2; i++)
      inkLine(c, tone, 0.6, x + i * r * 0.07, r * 0.8, x + i * r * 0.05, r * (1.02 - Math.abs(i) * 0.04));
  },
  chevron(c, fc) {
    // Thick and straight-sided, covering the lip.
    const x = fc.dx * 1.15;
    const r = fc.r;
    c.fillStyle = fc.hair;
    c.beginPath();
    c.moveTo(x, r * 0.25);
    c.quadraticCurveTo(x + r * 0.3, r * 0.24, x + r * 0.44, r * 0.5);
    c.quadraticCurveTo(x + r * 0.2, r * 0.44, x, r * 0.47);
    c.quadraticCurveTo(x - r * 0.2, r * 0.44, x - r * 0.44, r * 0.5);
    c.quadraticCurveTo(x - r * 0.3, r * 0.24, x, r * 0.25);
    c.fill();
  },
  boxed(c, fc) {
    // Trimmed close with a clean edge along the cheek.
    kit.jaw(c, fc, 0.02, 0.2, 0.24);
    kit.moustache(c, fc, fc.dx * 1.15, 0.36, 0.09, 0, 0.09);
  },
  patchy(c, fc) {
    // Three days without a razor, thicker on the chin.
    const r = fc.r;
    const x = fc.dx * 1.15;
    c.save();
    c.beginPath();
    c.arc(0, 0, r * 0.99, 0, TAU);
    c.clip();
    // A shadow of it, then the hairs: dense on the chin, thin along the jaw.
    c.fillStyle = alpha(fc.hair, 0.16);
    c.beginPath();
    c.ellipse(x, r * 0.94, r * 0.5, r * 0.26, 0, 0, TAU);
    c.fill();
    c.fillStyle = alpha(fc.hair, 0.62);
    for (let i = 0; i < 44; i++) {
      const a = 0.16 * Math.PI + ((i * 0.618) % 1) * Math.PI * 0.68;
      const k = 0.72 + ((i * 0.377) % 1) * 0.24;
      const near = Math.abs(a - Math.PI / 2);
      if (near > 0.5 && i % 3 === 0) continue;
      c.fillRect(x * 0.6 + Math.cos(a) * r * k, Math.sin(a) * r * k, 0.7, 0.7);
    }
    for (const s of SIDES)
      for (let i = 0; i < 4; i++) c.fillRect(x + s * r * (0.1 + i * 0.08), r * (0.34 + (i % 2) * 0.04), 0.7, 0.7);
    c.restore();
  },
});
