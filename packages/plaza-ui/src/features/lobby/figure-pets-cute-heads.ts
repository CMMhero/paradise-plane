import type { Head } from "./figure-pets-heads";

/** The heads of the cute lot (`figure-pets-cute.ts`, `figure-pets-cuddly.ts`), by the rules of `figure-pets-head-table.ts`. */
const rows = {
  // A short soft muzzle low in a round of wool, huge dark eyes with lashes, a mouth that always looks pleased.
  alpaca: {
    turn: 48,
    skull: [0.86, 0.86, 0.82],
    lumps: [
      [0.7, 0, -0.34, 0.42, 0.42, 0.36, "belly"],
      [0.78, 0, -0.2, 0.38, 0.32, 0.24, "belly"],
    ],
    eye: { round: 47, up: 6, r: 0.25, kind: "dark", iris: "#7a4a34", lashes: "outer" },
    cheek: [62, -22],
    nose: { f: 1.14, u: -0.2, w: 0.13, h: 0.09, kind: "split", tone: "accent" },
    mouth: { line: [1.13, 0, -0.27, 1.1, 0.08, -0.42, 0.98, 0.26, -0.42], gape: [1.02, -0.46, 0.17], tone: "accent" },
    ears: [0.46, -0.16, 0.62],
  },
  // The happiest face there is: a long flat snout with a black nose at the end, turned up at the corners.
  quokka: {
    turn: 50,
    skull: [1, 0.92, 0.78],
    lumps: [
      [0.4, 0.5, -0.34, 0.4, 0.34, 0.3, "belly"],
      [0.94, 0, -0.32, 0.56, 0.36, 0.24, "belly"],
      [0.98, 0, -0.14, 0.52, 0.3, 0.2, "body"],
    ],
    eye: { round: 43, up: 12, r: 0.19, kind: "dark", iris: "#5a3a2a" },
    cheek: [62, -10],
    nose: { f: 1.48, u: -0.06, w: 0.17, h: 0.13, kind: "pad", tone: "#33272a" },
    mouth: {
      line: [1.44, 0, -0.26, 1.28, 0.12, -0.46, 0.92, 0.36, -0.46, 0.7, 0.46, -0.24],
      gape: [1.16, -0.44, 0.22],
    },
    ears: [0.82, -0.3, 0.42],
  },
  // A small pale face, all eyes and a dark dot of a nose, under two sails.
  fennec: {
    turn: 42,
    skull: [0.88, 0.98, 0.78],
    tufts: 0.17,
    lumps: [
      [0.84, 0, -0.38, 0.36, 0.24, 0.17, "belly"],
      [0.88, 0, -0.24, 0.4, 0.19, 0.15, "belly"],
    ],
    patches: [
      [64, -26, 0.46, 0.34, 0, "belly"],
      [24, 34, 0.13, 0.09, -16, "belly"],
    ],
    eye: { round: 31, up: 2, r: 0.225, kind: "dark", iris: "#6e4326" },
    cheek: [58, -20],
    nose: { f: 1.27, u: -0.2, w: 0.1, h: 0.09, kind: "button", tone: "#2b2529" },
    mouth: { line: [1.24, 0, -0.32, 1.12, 0.1, -0.44, 0.92, 0.24, -0.4], gape: [1.04, -0.44, 0.14] },
    ears: [0.62, -0.1, 0.4],
  },
  // A snowball with two wells of ink in it, and whisker pads like a puppy's.
  "seal-pup": {
    turn: 34,
    skull: [0.96, 1.06, 0.9],
    lumps: [[0.76, 0.17, -0.3, 0.3, 0.29, 0.23, "belly"]],
    patches: [[26, 38, 0.1, 0.07, -14, "dark"]],
    eye: { round: 33, up: 3, r: 0.265, kind: "dark", iris: "#5b6b8c" },
    cheek: [58, -20],
    nose: { f: 1.03, u: -0.1, w: 0.15, h: 0.11, kind: "pad", tone: "#2f2b36" },
    mouth: { line: [1.04, 0, -0.2, 1.02, 0.1, -0.4, 0.9, 0.3, -0.38], gape: [0.98, -0.42, 0.16] },
    whiskers: "accent",
  },
  // A bear's face drawn out long and low: a broad straight nose, small eyes, little ears set back.
  "polar-bear": {
    turn: 42,
    skull: [0.92, 0.98, 0.84],
    lumps: [
      [0.76, 0, -0.34, 0.5, 0.42, 0.28, "belly"],
      [0.82, 0, -0.18, 0.5, 0.34, 0.24, "belly"],
    ],
    eye: { round: 32, up: 9, r: 0.155, kind: "bead" },
    cheek: [54, -14],
    nose: { f: 1.28, u: -0.08, w: 0.2, h: 0.15, kind: "pad", tone: "#2c2a35" },
    mouth: { line: [1.27, 0, -0.24, 1.2, 0.1, -0.42, 0.98, 0.32, -0.42], gape: [1.08, -0.44, 0.2], tone: "#5a5566" },
    ears: [0.7, -0.18, 0.56],
  },
  // A teddy bear's: a tiny muzzle deep in fur, black shoe-button eyes close to it.
  pomeranian: {
    turn: 38,
    skull: [0.84, 0.96, 0.82],
    lumps: [
      [0.44, 0.52, -0.4, 0.34, 0.36, 0.32, "belly"],
      [0.88, 0, -0.38, 0.36, 0.3, 0.21, "belly"],
      [0.94, 0, -0.24, 0.34, 0.22, 0.16, "belly"],
    ],
    patches: [[24, 34, 0.12, 0.08, -16, "belly"]],
    eye: { round: 28, up: 2, r: 0.195, kind: "bead" },
    cheek: [52, -20],
    nose: { f: 1.27, u: -0.18, w: 0.13, h: 0.11, kind: "button", tone: "#2b2932" },
    mouth: { line: [1.24, 0, -0.3, 1.14, 0.1, -0.45, 0.96, 0.27, -0.42], gape: [1.06, -0.46, 0.17] },
    ears: [0.62, -0.08, 0.58],
  },
  // Nose first: a long straight snout, soulful brown eyes, two tan dots over them.
  dachshund: {
    turn: 56,
    skull: [0.86, 0.76, 0.76],
    lumps: [
      [0.92, 0, -0.38, 0.6, 0.28, 0.18, "belly"],
      [0.94, 0, -0.2, 0.68, 0.26, 0.2, "body"],
    ],
    patches: [[30, 36, 0.12, 0.09, -10, "belly"]],
    eye: { round: 40, up: 6, r: 0.2, kind: "dark", iris: "#8a5230" },
    nose: { f: 1.58, u: -0.12, w: 0.15, h: 0.13, kind: "button", tone: "#231f27" },
    mouth: { line: [1.54, 0, -0.34, 1.3, 0.12, -0.46, 0.86, 0.28, -0.42, 0.62, 0.4, -0.26], gape: [1.14, -0.46, 0.18] },
    ears: [0.68, -0.2, 0.36],
  },
  // Rounder than its upright cousin, with chubby cheeks and a blaze.
  "lop-rabbit": {
    turn: 42,
    skull: [0.94, 0.98, 0.88],
    lumps: [
      [0.44, 0.58, -0.4, 0.38, 0.36, 0.34, "body"],
      [0.7, 0, -0.46, 0.26, 0.26, 0.2, "belly"],
      [0.78, 0.17, -0.28, 0.3, 0.29, 0.24, "belly"],
    ],
    patches: [[0, 16, 0.15, 0.62, 0, "belly"]],
    eye: { round: 37, up: 4, r: 0.225, kind: "dark", iris: "#7a4a34" },
    cheek: [62, -22],
    nose: { f: 1.09, u: -0.12, w: 0.1, h: 0.1, kind: "split", tone: "#ef7f98" },
    mouth: { line: [1.08, 0, -0.19, 1.06, 0.04, -0.32, 0.94, 0.22, -0.38], gape: [0.98, -0.4, 0.14] },
    teeth: [1.02, -0.36],
    ears: [0.78, -0.14, 0.56],
    whiskers: "#cfc6ba",
  },
  // A blunt little nose with whiskers as long as its body, night eyes wide apart.
  chinchilla: {
    turn: 40,
    skull: [0.94, 0.94, 0.84],
    lumps: [
      [0.4, 0.56, -0.38, 0.38, 0.34, 0.32, "belly"],
      [0.78, 0, -0.3, 0.34, 0.33, 0.24, "belly"],
    ],
    eye: { round: 43, up: 6, r: 0.24, kind: "dark", iris: "#4a3a58" },
    cheek: [62, -16],
    nose: { f: 1.12, u: -0.16, w: 0.1, h: 0.08, kind: "split", tone: "#e8839a" },
    mouth: { line: [1.12, 0, -0.24, 1.06, 0.08, -0.36, 0.94, 0.22, -0.34], gape: [1, -0.38, 0.13] },
    ears: [0.68, -0.2, 0.56],
    whiskers: "#ffffff",
  },
  // A builder: broad cheeks, a great flat nose, small keen eyes; the orange teeth are the drawer's.
  beaver: {
    turn: 42,
    skull: [0.98, 1.04, 0.84],
    lumps: [
      [0.44, 0.54, -0.36, 0.4, 0.38, 0.32, "body"],
      [0.82, 0.18, -0.26, 0.36, 0.33, 0.27, "belly"],
    ],
    eye: { round: 37, up: 14, r: 0.165, kind: "bead" },
    cheek: [58, -8],
    nose: { f: 1.16, u: -0.02, w: 0.22, h: 0.15, kind: "pad", tone: "#33272a" },
    ears: [0.82, -0.2, 0.46],
    whiskers: "#4a3830",
  },
  // A sharp little snout and a pair of dark goggles, made for looking into the sun.
  meerkat: {
    turn: 46,
    skull: [0.88, 0.86, 0.86],
    lumps: [
      [0.8, 0, -0.32, 0.5, 0.27, 0.2, "belly"],
      [0.84, 0, -0.18, 0.5, 0.22, 0.17, "body"],
    ],
    patches: [
      [34, 4, 0.33, 0.27, 12, "dark"],
      [70, -34, 0.34, 0.2, 0, "belly"],
    ],
    eye: { round: 34, up: 4, r: 0.19, kind: "round", iris: "#b8702e" },
    nose: { f: 1.36, u: -0.16, w: 0.12, h: 0.1, kind: "button", tone: "#2b2529" },
    mouth: { line: [1.32, 0, -0.3, 1.14, 0.1, -0.42, 0.88, 0.28, -0.38], gape: [1.06, -0.42, 0.15] },
    ears: [0.94, -0.16, 0.06],
  },
  // Sleek, with a pale dab under each small eye; the bill is the drawer's.
  platypus: {
    turn: 50,
    skull: [0.98, 0.94, 0.76],
    patches: [
      [44, -14, 0.24, 0.14, 0, "belly"],
      [0, -46, 0.7, 0.34, 0, "belly"],
    ],
    eye: { round: 46, up: 14, r: 0.17, kind: "bead" },
    cheek: [66, -14],
  },
  // A clown's white mask in a black hood, a sad brow, red round the eye.
  puffin: {
    turn: 54,
    skull: [0.94, 0.94, 0.92],
    patches: [
      [52, -4, 0.62, 0.6, 8, "belly"],
      [0, -14, 0.2, 0.5, 0, "belly"],
    ],
    eye: { round: 44, up: 8, r: 0.155, kind: "bead", rim: "accent" },
    cheek: [68, -22],
  },
  // A long soft nose, shy bead eyes, and a cap of scales pulled down to its brows.
  pangolin: {
    turn: 52,
    skull: [0.9, 0.78, 0.74],
    tone: "belly",
    lumps: [[0.82, 0, -0.24, 0.66, 0.34, 0.29, "belly"]],
    patches: [
      [0, 62, 0.95, 0.5, 0, "body"],
      [64, 42, 0.5, 0.36, 0, "body"],
    ],
    eye: { round: 40, up: 2, r: 0.185, kind: "bead" },
    cheek: [56, -22],
    nose: { f: 1.48, u: -0.2, w: 0.14, h: 0.11, kind: "button", tone: "#5a3f3c" },
    mouth: { line: [1.4, 0, -0.36, 1.2, 0.1, -0.46, 0.94, 0.24, -0.42], gape: [1.14, -0.44, 0.12] },
    ears: [0.76, -0.24, 0.1],
  },
} satisfies Record<string, Head>;
export const CUTE_HEADS: Record<keyof typeof rows, Head> = rows;
