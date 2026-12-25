import type { Head } from "./figure-pets-heads";

/** The heads of the legends and the wonders, a row each (see `figure-pets-head-table.ts` for the rules). */
const rows = {
  // Finer than a pony: a slim muzzle, long lashes, violet eyes.
  unicorn: {
    turn: 57,
    skull: [0.84, 0.72, 0.84],
    lumps: [
      [0.64, 0, -0.22, 0.6, 0.4, 0.4, "body"],
      [1.08, 0, -0.4, 0.38, 0.34, 0.3, "belly"],
    ],
    eye: { round: 48, up: 4, r: 0.25, kind: "dark", iris: "#a88af0", lashes: "outer" },
    cheek: [56, -24],
    nose: { f: 1.4, u: -0.32, w: 0.13, h: 0.055, kind: "nostrils", tone: "#d994b4" },
    mouth: { line: [1.42, 0, -0.54, 1.18, 0.22, -0.6, 0.94, 0.32, -0.48], gape: [1.2, -0.6, 0.16] },
    ears: [0.42, -0.14, 0.62],
  },
  // A broad brave head, a star on the brow, sky-blue eyes.
  pegasus: {
    turn: 58,
    skull: [0.86, 0.76, 0.84],
    lumps: [
      [0.68, 0, -0.2, 0.64, 0.45, 0.46, "body"],
      [1.2, 0, -0.36, 0.36, 0.4, 0.36, "belly"],
    ],
    patches: [[0, 34, 0.18, 0.2, 0, "dark"]],
    eye: { round: 50, up: 7, r: 0.215, kind: "round", iris: "#58a8f0" },
    cheek: [58, -20],
    nose: { f: 1.48, u: -0.28, w: 0.17, h: 0.065, kind: "nostrils", tone: "#7a86a8" },
    mouth: { line: [1.52, 0, -0.52, 1.24, 0.28, -0.6, 1, 0.36, -0.5], gape: [1.26, -0.62, 0.18] },
    ears: [0.44, -0.12, 0.6],
  },
  // A box of a jaw, small gold eyes under two bumps, a grin with too many corners.
  "t-rex": {
    turn: 52,
    skull: [0.92, 0.84, 0.78],
    lumps: [
      [0.8, 0, -0.06, 0.86, 0.52, 0.42, "body"],
      [0.46, 0.38, 0.42, 0.28, 0.2, 0.2, "dark"],
    ],
    eye: { round: 42, up: 16, r: 0.2, kind: "slit", iris: "#ffcf3f" },
    cheek: [58, -14],
    nose: { f: 1.56, u: 0.06, w: 0.17, h: 0.06, kind: "nostrils", tone: "#2f3a30" },
  },
  // A beak, wide cheeks with a point to them, mild round eyes.
  triceratops: {
    turn: 56,
    skull: [0.92, 0.82, 0.76],
    lumps: [
      [0.16, 0.66, -0.3, 0.3, 0.26, 0.24, "belly"],
      [0.72, 0, -0.24, 0.58, 0.46, 0.4, "body"],
      [1.2, 0, -0.3, 0.3, 0.24, 0.32, "#d9b27a"],
    ],
    eye: { round: 48, up: 6, r: 0.205, kind: "round", iris: "#7a4a22" },
    cheek: [58, -24],
    nose: { f: 1.16, u: -0.02, w: 0.16, h: 0.055, kind: "nostrils", tone: "#4a3a34" },
    mouth: { line: [1.44, 0, -0.5, 1.12, 0.26, -0.5, 0.74, 0.44, -0.44, 0.5, 0.52, -0.3], gape: [1.14, -0.54, 0.2] },
  },
  // Wide as it is tall: a blunt snout, a heavy chin, big green eyes with a ring round them.
  kaiju: {
    turn: 40,
    skull: [0.94, 1.06, 0.9],
    lumps: [
      [0.68, 0, -0.56, 0.5, 0.6, 0.3, "belly"],
      [0.76, 0, -0.18, 0.48, 0.52, 0.36, "body"],
    ],
    patches: [[0, 52, 0.42, 0.14, 0, "dark"]],
    eye: { round: 33, up: 10, r: 0.225, kind: "slit", iris: "#9be36a", rim: "dark" },
    cheek: [54, -18],
    nose: { f: 1.2, u: -0.06, w: 0.2, h: 0.055, kind: "nostrils", tone: "#352a44" },
    mouth: { line: [1.22, 0, -0.42, 1.06, 0.36, -0.46, 0.72, 0.6, -0.36, 0.5, 0.72, -0.16], gape: [1.04, -0.5, 0.32] },
  },
  // An eagle's, kinder than it looks.
  griffin: {
    turn: 50,
    skull: [0.98, 0.9, 0.9],
    tone: "belly",
    patches: [[34, 14, 0.34, 0.12, -20, "accent"]],
    eye: { round: 40, up: 6, r: 0.215, kind: "round", iris: "#f2a52e" },
    cheek: [58, -22],
  },
  // Long and fine, with red drawn round the eyes and a flame on the brow.
  "nine-tailed-fox": {
    turn: 44,
    skull: [0.88, 0.98, 0.8],
    tufts: 0.22,
    lumps: [
      [0.44, 0.52, -0.38, 0.32, 0.3, 0.24, "belly"],
      [0.9, 0, -0.3, 0.52, 0.22, 0.17, "body"],
    ],
    patches: [
      [0, 44, 0.09, 0.22, 0, "accent"],
      [15, 38, 0.05, 0.14, -16, "accent"],
      [50, 10, 0.16, 0.05, -28, "accent"],
      [60, -26, 0.22, 0.045, 14, "accent"],
      [60, -36, 0.2, 0.045, 4, "accent"],
    ],
    eye: { round: 30, up: 0, r: 0.215, kind: "almond", iris: "#f2b84a", slant: 0.18 },
    nose: { f: 1.42, u: -0.26, w: 0.09, h: 0.08, kind: "button", tone: "#4a3a52" },
    mouth: { line: [1.38, 0, -0.38, 1.16, 0.12, -0.46, 0.82, 0.28, -0.44], gape: [1.06, -0.46, 0.15] },
    ears: [0.62, -0.1, 0.52],
  },
  // White-faced, brows of gold over a steady red-brown eye.
  garuda: {
    turn: 54,
    skull: [1, 0.86, 0.94],
    tone: "belly",
    patches: [[52, 28, 0.32, 0.08, 6, "#d99a2c"]],
    eye: { round: 48, up: 8, r: 0.2, kind: "round", iris: "#b0452a" },
  },
  // Enormous lashed eyes with fur for brows, all colour and no muzzle.
  barongsai: {
    turn: 30,
    skull: [0.9, 1.08, 0.86],
    patches: [
      [64, 0, 0.3, 0.3, 0, "accent"],
      [64, 0, 0.19, 0.19, 0, "belly"],
      [64, 0, 0.09, 0.09, 0, "body"],
      [0, 14, 0.12, 0.5, 0, "accent"],
    ],
    eye: { round: 26, up: 8, r: 0.31, kind: "round", iris: "#fff8e6", lid: 0 },
  },
  butterfly: {
    turn: 38,
    skull: [0.94, 1.02, 0.96],
    tone: "belly",
    eye: { round: 34, up: 4, r: 0.31, kind: "dark", iris: "#7a5ad0" },
    cheek: [58, -22],
    mouth: { line: [0.98, 0, -0.38, 0.92, 0.14, -0.44, 0.88, 0.22, -0.36], gape: [0.94, -0.42, 0.14] },
  },
  fireflies: {
    turn: 40,
    skull: [0.96, 1, 0.92],
    eye: { round: 38, up: 6, r: 0.33, kind: "bead", rim: "belly" },
    cheek: [60, -26],
    mouth: { line: [0.98, 0, -0.34, 0.92, 0.16, -0.42, 0.86, 0.26, -0.32], gape: [0.94, -0.42, 0.16] },
  },
  // Black, with a white cheek either side.
  ladybug: {
    turn: 42,
    skull: [0.94, 1, 0.9],
    tone: "dark",
    patches: [[50, 22, 0.3, 0.26, 0, "belly"]],
    eye: { round: 34, up: 2, r: 0.24, kind: "bead", rim: "#ffffff" },
    cheek: [54, -26],
    mouth: { line: [0.98, 0, -0.32, 0.94, 0.14, -0.42, 0.86, 0.26, -0.34], gape: [0.94, -0.42, 0.16], tone: "#ffffff" },
  },
} as const satisfies Record<string, Head>;

export const LEGEND_HEADS: { readonly [K in keyof typeof rows]: Head } = rows;
