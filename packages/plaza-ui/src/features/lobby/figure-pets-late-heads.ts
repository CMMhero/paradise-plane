import type { Head } from "./figure-pets-heads";

/**
 * The heads of the second lot of companions (`figure-pets-late.ts`), a row each as in
 * `figure-pets-head-table.ts` and by the same rules. They load with their drawers.
 */
const rows = {
  // Broad and plush: thick cheeks of white fur, two pale dots for brows, small dark eyes on the slant.
  shiba: {
    turn: 40,
    skull: [0.92, 1.1, 0.88],
    tufts: 0.2,
    lumps: [
      [0.36, 0.6, -0.38, 0.4, 0.4, 0.34, "belly"],
      [0.8, 0, -0.42, 0.38, 0.4, 0.22, "belly"],
      [0.88, 0, -0.26, 0.42, 0.28, 0.2, "belly"],
    ],
    patches: [[22, 34, 0.11, 0.075, -14, "belly"]],
    eye: { round: 27, up: 4, r: 0.15, kind: "almond", iris: "#5a3620", slant: 0.12 },
    cheek: [54, -20],
    nose: { f: 1.28, u: -0.14, w: 0.14, h: 0.11, kind: "pad", tone: "#2b2932" },
    mouth: { line: [1.27, 0, -0.28, 1.2, 0.08, -0.42, 1.02, 0.28, -0.46, 0.84, 0.44, -0.3], gape: [1.08, -0.46, 0.2] },
    ears: [0.7, -0.08, 0.54],
  },
  // A long slim muzzle under a pile of curls.
  poodle: {
    turn: 54,
    skull: [0.82, 0.76, 0.8],
    lumps: [
      [0.98, 0, -0.34, 0.6, 0.24, 0.17, "belly"],
      [1.02, 0, -0.2, 0.62, 0.22, 0.18, "body"],
    ],
    eye: { round: 40, up: -2, r: 0.2, kind: "dark", iris: "#6b4630" },
    cheek: [58, -20],
    nose: { f: 1.64, u: -0.12, w: 0.13, h: 0.12, kind: "button", tone: "#2b2932" },
    mouth: { line: [1.6, 0, -0.32, 1.34, 0.1, -0.44, 0.94, 0.24, -0.44, 0.7, 0.36, -0.28], gape: [1.2, -0.44, 0.18] },
    ears: [0.7, -0.14, 0.3],
  },
  // Flat as a plate: a button of a nose between the eyes, great copper rounds, full cheeks.
  persian: {
    turn: 27,
    skull: [0.9, 1.22, 0.9],
    tufts: 0.24,
    lumps: [
      [0.36, 0.66, -0.4, 0.4, 0.44, 0.36, "body"],
      [0.74, 0.2, -0.36, 0.22, 0.27, 0.2, "belly"],
    ],
    patches: [
      [27, 4, 0.42, 0.36, 10, "dark"],
      [0, 8, 0.2, 0.5, 0, "dark"],
    ],
    eye: { round: 29, up: 0, r: 0.27, kind: "slit", iris: "accent", rim: "belly" },
    cheek: [54, -24],
    nose: { f: 0.93, u: -0.07, w: 0.1, h: 0.07, kind: "pad", tone: "#e8708a" },
    mouth: { line: [0.95, 0, -0.2, 0.94, 0.12, -0.32, 0.86, 0.26, -0.24], gape: [0.92, -0.32, 0.15] },
    ears: [0.8, -0.04, 0.5],
    whiskers: "#ffffff",
  },
  // A smooth wedge in a dark mask, blue eyes well apart and tipped.
  siamese: {
    turn: 46,
    skull: [0.92, 0.88, 0.8],
    lumps: [[0.76, 0, -0.3, 0.44, 0.34, 0.3, "dark"]],
    patches: [
      [0, -12, 0.42, 0.62, 0, "dark"],
      [34, -8, 0.36, 0.4, 16, "dark"],
    ],
    eye: { round: 38, up: 6, r: 0.215, kind: "almond", iris: "accent", slant: 0.2 },
    nose: { f: 1.2, u: -0.2, w: 0.09, h: 0.075, kind: "pad", tone: "#c98a94" },
    mouth: { line: [1.2, 0, -0.29, 1.1, 0.1, -0.4, 0.94, 0.24, -0.36], gape: [1.04, -0.42, 0.16], tone: "#f3d6cc" },
    ears: [0.72, -0.1, 0.42],
    whiskers: "#ffffff",
  },
  // One loaf from nose to rump: blunt, split down the middle in two colours, eyes at the sides.
  "guinea-pig": {
    turn: 56,
    skull: [1.06, 0.92, 0.86],
    lumps: [[0.76, 0, -0.26, 0.42, 0.5, 0.4, "belly"]],
    patches: [
      [62, 14, 0.52, 0.62, 0, "dark"],
      [0, 40, 0.16, 0.7, 0, "belly"],
    ],
    eye: { round: 54, up: 8, r: 0.19, kind: "dark", iris: "#5a3a30" },
    cheek: [62, -20],
    nose: { f: 1.18, u: -0.12, w: 0.13, h: 0.1, kind: "split", tone: "#f2a3b3" },
    mouth: { line: [1.2, 0, -0.22, 1.16, 0.1, -0.36, 1.04, 0.26, -0.34], gape: [1.1, -0.38, 0.14] },
    teeth: [1.18, -0.3],
    ears: [0.78, -0.2, 0.34],
  },
  lovebird: {
    turn: 48,
    skull: [1, 0.98, 0.92],
    patches: [[0, 4, 0.84, 0.9, 0, "accent"]],
    eye: { round: 42, up: 8, r: 0.2, kind: "bead", rim: "#ffffff" },
    cheek: [58, -20],
  },
  cockatiel: {
    turn: 56,
    skull: [0.94, 0.82, 0.9],
    tone: "accent",
    patches: [[60, -16, 0.3, 0.28, 0, "#ff8a4a"]],
    eye: { round: 50, up: 10, r: 0.19, kind: "dark", iris: "#6b4630" },
  },
  // Bulging eyes at the sides, a small o of a mouth always at work.
  goldfish: {
    turn: 62,
    skull: [1.12, 0.84, 0.92],
    lumps: [[0.98, 0, -0.1, 0.2, 0.24, 0.2, "accent"]],
    patches: [
      [56, -34, 0.6, 0.34, 0, "belly"],
      [60, 46, 0.6, 0.3, 0, "dark"],
    ],
    eye: { round: 46, up: 12, r: 0.26, kind: "round", iris: "#ffe08a", rim: "accent" },
    cheek: [60, -16],
  },
  // A wide smile the length of its jaw, and great cat's eyes with no lids at all.
  gecko: {
    turn: 50,
    skull: [1.02, 0.98, 0.72],
    lumps: [
      [0.72, 0, -0.24, 0.6, 0.6, 0.3, "belly"],
      [0.7, 0, -0.04, 0.6, 0.58, 0.32, "body"],
      [0.34, 0.56, 0.3, 0.34, 0.26, 0.32, "body"],
    ],
    patches: [
      [20, 52, 0.11, 0.09, 0, "dark"],
      [0, 34, 0.09, 0.09, 0, "dark"],
    ],
    eye: { round: 52, up: 22, r: 0.29, kind: "slit", iris: "accent", lid: 0.2 },
    nose: { f: 1.26, u: 0.04, w: 0.13, h: 0.045, kind: "nostrils", tone: "#6a4a3a" },
    mouth: { line: [1.3, 0, -0.2, 1.1, 0.34, -0.26, 0.6, 0.62, -0.18, 0.34, 0.7, -0.02], gape: [1.12, -0.28, 0.22] },
  },
  // A little wedge: white muzzle and brows, a dark band over the eyes, a pink nose.
  ferret: {
    turn: 50,
    skull: [0.98, 0.92, 0.74],
    tufts: 0.1,
    lumps: [[0.8, 0, -0.26, 0.42, 0.36, 0.28, "belly"]],
    patches: [
      [0, 6, 0.74, 0.32, 0, "dark"],
      [40, 34, 0.42, 0.17, -10, "belly"],
      [66, -30, 0.44, 0.24, 0, "belly"],
    ],
    eye: { round: 36, up: 8, r: 0.165, kind: "bead", rim: "dark" },
    nose: { f: 1.24, u: -0.16, w: 0.12, h: 0.1, kind: "button", tone: "accent" },
    mouth: { line: [1.2, 0, -0.3, 1.1, 0.12, -0.42, 0.88, 0.28, -0.36], gape: [1.02, -0.42, 0.16] },
    ears: [0.72, -0.14, 0.34],
    whiskers: "#ffffff",
  },
  // A long face with a soft square nose and a blaze down it.
  pony: {
    turn: 58,
    skull: [0.84, 0.72, 0.84],
    lumps: [
      [0.66, 0, -0.24, 0.62, 0.46, 0.46, "body"],
      [1.14, 0, -0.42, 0.42, 0.44, 0.38, "belly"],
    ],
    patches: [[0, 6, 0.13, 0.62, 0, "accent"]],
    eye: { round: 50, up: 4, r: 0.235, kind: "dark", iris: "#6b4630" },
    cheek: [56, -22],
    nose: { f: 1.44, u: -0.34, w: 0.18, h: 0.07, kind: "nostrils", tone: "#6d4c40" },
    mouth: { line: [1.48, 0, -0.6, 1.2, 0.28, -0.66, 0.96, 0.36, -0.56], gape: [1.24, -0.68, 0.18] },
    ears: [0.42, -0.1, 0.66],
  },
  // A broad straight nose, amber eyes, a pale chin with a small beard.
  lion: {
    turn: 38,
    skull: [0.92, 0.96, 0.9],
    tufts: 0.12,
    lumps: [
      [0.8, 0, -0.56, 0.24, 0.24, 0.2, "belly"],
      [0.84, 0, -0.14, 0.44, 0.26, 0.28, "body"],
      [0.94, 0.17, -0.36, 0.3, 0.27, 0.21, "belly"],
    ],
    eye: { round: 29, up: 8, r: 0.175, kind: "round", iris: "#c98a2a" },
    cheek: [52, -20],
    brow: { up: 32, w: 0.12, tone: "belly", slant: 0.02 },
    nose: { f: 1.29, u: -0.17, w: 0.19, h: 0.13, kind: "pad", tone: "#a0504e" },
    mouth: { line: [1.28, 0, -0.32, 1.22, 0.14, -0.46, 1.02, 0.36, -0.4], gape: [1.14, -0.5, 0.26] },
    ears: [0.76, 0.06, 0.58],
  },
  // White round eyes and cheeks, black bars on brow and cheek.
  tiger: {
    turn: 36,
    skull: [0.94, 1.08, 0.9],
    tufts: 0.26,
    lumps: [
      [0.3, 0.66, -0.36, 0.3, 0.36, 0.36, "belly"],
      [0.86, 0, -0.14, 0.38, 0.24, 0.26, "body"],
      [0.92, 0.19, -0.35, 0.3, 0.28, 0.23, "belly"],
    ],
    patches: [
      [28, 26, 0.24, 0.13, -10, "belly"],
      [0, 62, 0.42, 0.06, 0, "dark"],
      [0, 46, 0.28, 0.055, 0, "dark"],
      [0, 32, 0.14, 0.05, 0, "dark"],
      [68, 6, 0.3, 0.06, 14, "dark"],
      [70, -12, 0.3, 0.06, -4, "dark"],
    ],
    eye: { round: 27, up: 6, r: 0.18, kind: "round", iris: "#b8c23a" },
    cheek: [50, -22],
    nose: { f: 1.24, u: -0.16, w: 0.17, h: 0.12, kind: "pad", tone: "#ec8d94" },
    mouth: { line: [1.24, 0, -0.32, 1.18, 0.14, -0.47, 1, 0.36, -0.4], gape: [1.1, -0.5, 0.25] },
    ears: [0.78, -0.02, 0.56],
    whiskers: "#ffffff",
  },
  // Long lashes, a drooping lip, soft eyes that see all round.
  giraffe: {
    turn: 58,
    skull: [0.86, 0.72, 0.78],
    lumps: [
      [0.7, 0, -0.24, 0.66, 0.38, 0.38, "body"],
      [1.16, 0, -0.38, 0.4, 0.38, 0.3, "belly"],
    ],
    patches: [[96, 26, 0.26, 0.22, 10, "dark"]],
    eye: { round: 52, up: 6, r: 0.24, kind: "dark", iris: "#5a3a26", lashes: "outer" },
    cheek: [54, -22],
    nose: { f: 1.44, u: -0.26, w: 0.16, h: 0.06, kind: "nostrils", tone: "#7a4a2a" },
    mouth: { line: [1.5, 0, -0.5, 1.24, 0.24, -0.58, 0.9, 0.34, -0.48], gape: [1.2, -0.6, 0.17] },
    ears: [0.72, -0.16, 0.4],
  },
  // A black velvet nose on a striped face.
  zebra: {
    turn: 58,
    skull: [0.84, 0.72, 0.84],
    lumps: [
      [0.66, 0, -0.24, 0.62, 0.42, 0.42, "body"],
      [1.1, 0, -0.4, 0.42, 0.4, 0.34, "dark"],
    ],
    patches: [
      [0, 40, 0.07, 0.4, 0, "dark"],
      [22, 38, 0.06, 0.38, 14, "dark"],
      [76, 22, 0.34, 0.06, 18, "dark"],
      [80, 2, 0.36, 0.06, 6, "dark"],
      [80, -18, 0.34, 0.06, -8, "dark"],
    ],
    eye: { round: 50, up: 8, r: 0.205, kind: "dark", iris: "#6b4630" },
    nose: { f: 1.42, u: -0.32, w: 0.17, h: 0.06, kind: "nostrils", tone: "#8d8794" },
    mouth: { line: [1.48, 0, -0.56, 1.2, 0.28, -0.62, 0.96, 0.36, -0.52], gape: [1.22, -0.64, 0.17], tone: "#8d8794" },
    ears: [0.46, -0.1, 0.64],
  },
  // Mostly muzzle: a great soft box with the eyes and ears up on top of it.
  hippo: {
    turn: 50,
    skull: [0.86, 0.86, 0.72],
    lumps: [
      [0.8, 0, -0.62, 0.7, 0.66, 0.3, "belly"],
      [0.86, 0, -0.32, 0.78, 0.72, 0.46, "body"],
      [0.2, 0.44, 0.44, 0.26, 0.24, 0.24, "body"],
      [1.42, 0.3, 0.02, 0.17, 0.17, 0.13, "body"],
    ],
    eye: { round: 40, up: 36, r: 0.175, kind: "bead" },
    cheek: [62, 0],
    nose: { f: 1.52, u: 0.03, w: 0.28, h: 0.065, kind: "nostrils", tone: "#54465c" },
    mouth: { line: [1.56, 0, -0.56, 1.3, 0.56, -0.66, 0.7, 0.72, -0.6, 0.34, 0.76, -0.44], gape: [1.36, -0.66, 0.34] },
    ears: [0.66, -0.16, 0.56],
  },
  // A hooked lip, small mild eyes low on the side; the horns are the drawer's.
  rhino: {
    turn: 58,
    skull: [0.9, 0.74, 0.74],
    lumps: [
      [0.76, 0, -0.26, 0.64, 0.48, 0.42, "body"],
      [1.24, 0, -0.4, 0.3, 0.38, 0.3, "body"],
      [1.42, 0, -0.52, 0.14, 0.18, 0.17, "belly"],
    ],
    eye: { round: 52, up: 4, r: 0.17, kind: "bead", rim: "belly" },
    cheek: [58, -26],
    nose: { f: 1.42, u: -0.24, w: 0.2, h: 0.06, kind: "nostrils", tone: "#54565f" },
    mouth: { line: [1.44, 0, -0.62, 1.2, 0.3, -0.66, 0.8, 0.42, -0.54], gape: [1.2, -0.68, 0.18] },
    ears: [0.54, -0.2, 0.54],
  },
  // A dished face with a pale muzzle: small eyes close to it, round ears wide apart.
  bear: {
    turn: 42,
    skull: [0.94, 1.08, 0.92],
    tufts: 0.12,
    lumps: [
      [0.4, 0.52, -0.36, 0.36, 0.38, 0.34, "body"],
      [0.92, 0, -0.3, 0.42, 0.36, 0.3, "belly"],
    ],
    eye: { round: 25, up: 8, r: 0.15, kind: "bead" },
    cheek: [50, -20],
    nose: { f: 1.32, u: -0.14, w: 0.19, h: 0.13, kind: "pad", tone: "#2f2830" },
    mouth: { line: [1.33, 0, -0.27, 1.27, 0.1, -0.44, 1.08, 0.28, -0.42], gape: [1.2, -0.48, 0.21] },
    ears: [0.82, -0.08, 0.56],
  },
  // A heavy shelf of brow over a bare face; wide nostrils, warm brown eyes deep under it.
  gorilla: {
    turn: 36,
    skull: [0.96, 0.92, 1],
    lumps: [
      [0.02, 0, 0.6, 0.5, 0.42, 0.5, "body"],
      [0.72, 0.22, 0.02, 0.28, 0.32, 0.27, "belly"],
      [0.78, 0, -0.42, 0.42, 0.5, 0.36, "belly"],
      [0.7, 0, 0.27, 0.34, 0.54, 0.13, "body"],
    ],
    eye: { round: 19, up: -1, r: 0.15, kind: "round", iris: "#a8622e" },
    nose: { f: 1.14, u: -0.17, w: 0.15, h: 0.08, kind: "nostrils", tone: "#2b2932" },
    mouth: { line: [1.2, 0, -0.52, 1.1, 0.26, -0.52, 0.9, 0.44, -0.4], gape: [1.1, -0.56, 0.25], tone: "#2b2932" },
    ears: [0.92, -0.1, 0],
  },
  // Great dark cheek pads round a long lip, small eyes close together, a beard.
  orangutan: {
    turn: 30,
    skull: [0.92, 0.94, 0.92],
    tufts: 0.0001,
    lumps: [
      [0.36, 0.7, -0.14, 0.18, 0.44, 0.62, "accent"],
      [0.62, 0, -0.76, 0.26, 0.4, 0.34, "body"],
      [0.74, 0.2, 0.04, 0.24, 0.3, 0.28, "belly"],
      [0.84, 0, -0.4, 0.36, 0.46, 0.34, "belly"],
    ],
    eye: { round: 16, up: 4, r: 0.135, kind: "round", iris: "#7a4a22" },
    cheek: [50, -18],
    nose: { f: 1.1, u: -0.15, w: 0.07, h: 0.05, kind: "nostrils", tone: "#5d4238" },
    mouth: { line: [1.2, 0, -0.44, 1.08, 0.26, -0.42, 0.92, 0.4, -0.28], gape: [1.1, -0.5, 0.24], tone: "#6d4636" },
  },
  // A deer's face with a blunter nose and a pale stripe on the cheek.
  kangaroo: {
    turn: 54,
    skull: [0.86, 0.72, 0.8],
    lumps: [
      [0.74, 0, -0.3, 0.6, 0.38, 0.34, "belly"],
      [0.72, 0, -0.14, 0.6, 0.36, 0.32, "body"],
    ],
    patches: [[62, -24, 0.4, 0.13, 6, "belly"]],
    eye: { round: 46, up: 10, r: 0.22, kind: "dark", iris: "#6b4630", lashes: "outer" },
    cheek: [58, -26],
    nose: { f: 1.34, u: -0.14, w: 0.18, h: 0.14, kind: "pad", tone: "#3a3038" },
    mouth: { line: [1.3, 0, -0.32, 1.16, 0.16, -0.46, 0.84, 0.32, -0.42], gape: [1.12, -0.48, 0.17] },
  },
  // Grey plush and a big black spoon of a nose down the middle.
  koala: {
    turn: 34,
    skull: [0.94, 1.12, 0.92],
    tufts: 0.14,
    lumps: [[0.72, 0, -0.56, 0.3, 0.4, 0.22, "belly"]],
    eye: { round: 31, up: 4, r: 0.145, kind: "bead" },
    cheek: [50, -20],
    nose: { f: 1.02, u: -0.1, w: 0.19, h: 0.33, kind: "button", tone: "accent" },
    mouth: { line: [1.02, 0, -0.48, 0.98, 0.1, -0.56, 0.9, 0.24, -0.5], gape: [0.98, -0.58, 0.15] },
    ears: [1.04, -0.06, 0.3],
  },
  // Long and low with a grin that goes up at the back; gold eyes on two bumps on top.
  crocodile: {
    turn: 64,
    skull: [0.9, 0.82, 0.58],
    lumps: [
      [1.02, 0, -0.36, 1.06, 0.4, 0.18, "belly"],
      [1.06, 0, -0.14, 1.1, 0.44, 0.24, "body"],
      [2.02, 0, 0.04, 0.2, 0.26, 0.16, "body"],
      [0.18, 0.38, 0.4, 0.34, 0.24, 0.28, "body"],
    ],
    eye: { round: 50, up: 48, r: 0.215, kind: "slit", iris: "#ffd23f" },
    cheek: [60, 4],
    nose: { f: 2.06, u: 0.14, w: 0.13, h: 0.05, kind: "nostrils", tone: "#33452a" },
    mouth: { line: [2.12, 0, -0.24, 1.6, 0.32, -0.32, 0.86, 0.46, -0.22, 0.4, 0.64, 0], gape: [1.6, -0.34, 0.22] },
  },
  flamingo: {
    turn: 58,
    skull: [0.98, 0.78, 0.86],
    eye: { round: 50, up: 10, r: 0.2, kind: "round", iris: "#ffe27a" },
    cheek: [60, -18],
  },
  // Blue velvet with white bare skin above and below the eye.
  peacock: {
    turn: 56,
    skull: [0.98, 0.8, 0.88],
    patches: [
      [52, 28, 0.36, 0.13, -8, "#ffffff"],
      [54, -16, 0.38, 0.16, 6, "#ffffff"],
    ],
    eye: { round: 50, up: 8, r: 0.17, kind: "bead", rim: "dark" },
  },
  // A pale mask, a dark stripe out from each eye, and a smile it cannot take off.
  sloth: {
    turn: 34,
    skull: [0.92, 1.02, 0.86],
    patches: [
      [20, -2, 0.62, 0.62, 0, "belly"],
      [50, -10, 0.36, 0.13, 22, "dark"],
      [30, -2, 0.24, 0.2, 22, "dark"],
    ],
    lumps: [[0.8, 0, -0.26, 0.28, 0.34, 0.24, "belly"]],
    eye: { round: 27, up: 1, r: 0.14, kind: "bead", lid: 0.7 },
    cheek: [50, -30],
    nose: { f: 1.08, u: -0.13, w: 0.19, h: 0.1, kind: "pad", tone: "#4b3a34" },
    mouth: { line: [1.06, 0, -0.32, 0.98, 0.24, -0.38, 0.84, 0.46, -0.24, 0.8, 0.52, -0.14], gape: [1, -0.4, 0.18] },
  },
  // A long broad face, pink muzzle, soft eyes at the sides, a blaze.
  cow: {
    turn: 56,
    skull: [0.86, 0.84, 0.86],
    lumps: [
      [0.62, 0, -0.18, 0.62, 0.54, 0.5, "body"],
      [1.08, 0, -0.42, 0.42, 0.56, 0.4, "#f6bcb4"],
    ],
    patches: [[56, 12, 0.46, 0.56, 0, "dark"]],
    eye: { round: 52, up: 6, r: 0.215, kind: "dark", iris: "#5a3a2a", lashes: "outer" },
    cheek: [58, -26],
    nose: { f: 1.4, u: -0.3, w: 0.26, h: 0.085, kind: "nostrils", tone: "#a85a5e" },
    mouth: { line: [1.44, 0, -0.62, 1.2, 0.4, -0.68, 0.86, 0.5, -0.52], gape: [1.2, -0.72, 0.18], tone: "#a85a5e" },
    ears: [0.74, -0.16, 0.36],
  },
  // Narrow, straight-nosed, yellow eyes with a level bar, a pale muzzle.
  goat: {
    turn: 56,
    skull: [0.84, 0.68, 0.84],
    lumps: [
      [0.66, 0, -0.24, 0.6, 0.42, 0.42, "body"],
      [1.06, 0, -0.42, 0.34, 0.34, 0.28, "belly"],
    ],
    patches: [[34, 4, 0.13, 0.5, 14, "dark"]],
    eye: { round: 54, up: 8, r: 0.205, kind: "bar", iris: "#f2c84a" },
    cheek: [58, -24],
    nose: { f: 1.36, u: -0.3, w: 0.12, h: 0.09, kind: "split", tone: "#d98a8a" },
    mouth: { line: [1.36, 0, -0.44, 1.18, 0.22, -0.58, 0.86, 0.34, -0.46], gape: [1.14, -0.58, 0.17] },
    ears: [0.7, -0.14, 0.34],
  },
  // Heavy and grey: a wide wet nose, small calm eyes, the horns are the drawer's.
  buffalo: {
    turn: 56,
    skull: [0.88, 0.86, 0.8],
    lumps: [
      [0.66, 0, -0.2, 0.7, 0.54, 0.46, "body"],
      [1.2, 0, -0.38, 0.38, 0.52, 0.38, "dark"],
    ],
    eye: { round: 52, up: 6, r: 0.18, kind: "bead", rim: "belly" },
    cheek: [58, -22],
    nose: { f: 1.52, u: -0.28, w: 0.24, h: 0.08, kind: "nostrils", tone: "#2f2a33" },
    mouth: { line: [1.56, 0, -0.56, 1.26, 0.38, -0.64, 0.9, 0.48, -0.5], gape: [1.28, -0.68, 0.18] },
    ears: [0.8, -0.22, 0.14],
  },
  rooster: {
    turn: 54,
    skull: [0.96, 0.84, 0.9],
    patches: [[50, -4, 0.42, 0.42, 0, "#e23a3a"]],
    eye: { round: 48, up: 8, r: 0.21, kind: "round", iris: "#ffb43a" },
  },
  // A fine head on a long neck: a dark nose, white round the eyes and the chin.
  deer: {
    turn: 57,
    skull: [0.84, 0.72, 0.82],
    lumps: [
      [0.68, 0, -0.26, 0.6, 0.38, 0.36, "body"],
      [1.02, 0, -0.46, 0.34, 0.3, 0.2, "belly"],
    ],
    patches: [
      [50, 6, 0.38, 0.36, 0, "belly"],
      [0, 46, 0.24, 0.3, 0, "dark"],
    ],
    eye: { round: 52, up: 6, r: 0.24, kind: "dark", iris: "#6b4630", lashes: "outer" },
    cheek: [58, -26],
    nose: { f: 1.3, u: -0.24, w: 0.17, h: 0.14, kind: "pad", tone: "#33282c" },
    mouth: { line: [1.28, 0, -0.42, 1.1, 0.18, -0.54, 0.82, 0.32, -0.46], gape: [1.08, -0.54, 0.16] },
    ears: [0.62, -0.14, 0.44],
  },
  // Round cheeks for carrying, a small blunt nose, bright wide eyes.
  squirrel: {
    turn: 48,
    skull: [0.94, 0.94, 0.86],
    lumps: [
      [0.56, 0.44, -0.4, 0.34, 0.34, 0.28, "belly"],
      [0.8, 0, -0.28, 0.4, 0.34, 0.28, "body"],
    ],
    patches: [[40, 6, 0.34, 0.34, 0, "belly"]],
    eye: { round: 40, up: 8, r: 0.215, kind: "dark", iris: "#4a3024" },
    cheek: [56, -20],
    nose: { f: 1.2, u: -0.16, w: 0.1, h: 0.08, kind: "button", tone: "#6b3a34" },
    mouth: { line: [1.18, 0, -0.28, 1.1, 0.1, -0.4, 0.94, 0.24, -0.36], gape: [1.04, -0.4, 0.15] },
    teeth: [1.12, -0.36],
    ears: [0.6, -0.1, 0.56],
    whiskers: "#ffffff",
  },
  // A long strong muzzle under a broad skull, a pale mask, eyes narrow and gold but not hard.
  wolf: {
    turn: 47,
    skull: [0.9, 0.98, 0.78],
    tufts: 0.32,
    lumps: [
      [0.42, 0.54, -0.36, 0.34, 0.32, 0.28, "belly"],
      [0.92, 0, -0.44, 0.56, 0.27, 0.16, "belly"],
      [0.98, 0, -0.24, 0.62, 0.29, 0.23, "body"],
    ],
    patches: [
      [25, 30, 0.14, 0.09, -16, "belly"],
      [0, 50, 0.3, 0.34, 0, "dark"],
    ],
    eye: { round: 30, up: 3, r: 0.175, kind: "almond", iris: "accent", slant: 0.18 },
    nose: { f: 1.62, u: -0.12, w: 0.16, h: 0.13, kind: "pad", tone: "#26242c" },
    mouth: { line: [1.58, 0, -0.3, 1.4, 0.1, -0.46, 1.06, 0.28, -0.52, 0.66, 0.42, -0.34], gape: [1.18, -0.5, 0.2] },
    ears: [0.62, -0.1, 0.5],
  },
} as const satisfies Record<string, Head>;

export const LATE_HEADS: { readonly [K in keyof typeof rows]: Head } = rows;
