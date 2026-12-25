import type { Head } from "./figure-pets-heads";

/**
 * Every animal's head, one row each, in head radii and degrees (see `figure-pets-heads.ts`). The rules they
 * keep to: hunters look ahead and what is hunted looks to the sides; the snout is as long as the animal's;
 * eyes are its own size and colour. What keeps them kin is the soft round parts, not one pair of eyes.
 */
const rows = {
  // Round skull, a face that is nearly flat, slit eyes tipped up, a small pink nose over two whisker pads.
  cat: {
    turn: 34,
    skull: [0.96, 1.04, 0.88],
    tufts: 0.14,
    lumps: [
      [0.72, 0, -0.42, 0.24, 0.24, 0.2, "belly"],
      [0.8, 0.19, -0.28, 0.26, 0.25, 0.2, "belly"],
    ],
    patches: [
      [0, 62, 0.07, 0.3, 0, "dark"],
      [16, 60, 0.07, 0.26, 12, "dark"],
      [78, -4, 0.26, 0.06, 8, "dark"],
      [80, -18, 0.24, 0.06, 0, "dark"],
    ],
    eye: { round: 27, up: 1, r: 0.235, kind: "almond", iris: "#a8d64f", slant: 0.1 },
    cheek: [52, -20],
    nose: { f: 1.04, u: -0.16, w: 0.1, h: 0.09, kind: "pad", tone: "#e8708a" },
    mouth: { line: [1.05, 0, -0.26, 1.02, 0.1, -0.36, 0.94, 0.26, -0.32], gape: [0.98, -0.36, 0.17] },
    ears: [0.58, -0.06, 0.62],
    whiskers: "#ffffff",
  },
  // A long square muzzle, a big black nose, kind brown eyes under a mobile brow.
  dog: {
    turn: 46,
    skull: [0.9, 0.9, 0.86],
    lumps: [
      [0.82, 0, -0.46, 0.42, 0.32, 0.2, "belly"],
      [0.94, 0, -0.24, 0.5, 0.36, 0.28, "belly"],
    ],
    patches: [[34, 12, 0.32, 0.36, 0, "dark"]],
    eye: { round: 31, up: 6, r: 0.18, kind: "round", iris: "#8a5a34" },
    cheek: [56, -22],
    brow: { up: 34, w: 0.1, tone: "dark", slant: 0.04 },
    nose: { f: 1.42, u: -0.08, w: 0.2, h: 0.15, kind: "pad", tone: "#2b2932" },
    mouth: { line: [1.4, 0, -0.24, 1.36, 0.02, -0.4, 1.1, 0.3, -0.48, 0.66, 0.44, -0.3], gape: [1.16, -0.46, 0.22] },
    ears: [0.86, -0.1, 0.66],
  },
  // A wide head falling to a fine sharp snout, white cheeks, amber eyes on the slant.
  fox: {
    turn: 46,
    skull: [0.88, 1, 0.78],
    tufts: 0.24,
    lumps: [
      [0.5, 0.5, -0.36, 0.34, 0.34, 0.26, "belly"],
      [0.86, 0, -0.4, 0.5, 0.24, 0.17, "belly"],
      [0.94, 0, -0.26, 0.56, 0.24, 0.18, "body"],
    ],
    eye: { round: 30, up: 0, r: 0.205, kind: "almond", iris: "#e8a22e", slant: 0.14 },
    nose: { f: 1.52, u: -0.24, w: 0.11, h: 0.1, kind: "button", tone: "#2b2932" },
    mouth: { line: [1.46, 0, -0.36, 1.2, 0.12, -0.44, 0.8, 0.28, -0.46], gape: [1.1, -0.46, 0.16] },
    ears: [0.62, -0.08, 0.54],
  },
  // A fox's ears on a shorter, fuller face: a white blaze and a smile.
  corgi: {
    turn: 42,
    skull: [0.9, 0.98, 0.84],
    tufts: 0.16,
    lumps: [
      [0.74, 0, -0.46, 0.38, 0.32, 0.2, "belly"],
      [0.86, 0, -0.26, 0.44, 0.32, 0.25, "belly"],
    ],
    patches: [
      [0, 40, 0.13, 0.62, 0, "belly"],
      [58, -32, 0.42, 0.3, 0, "belly"],
    ],
    eye: { round: 30, up: 5, r: 0.18, kind: "round", iris: "#6b4228" },
    cheek: [54, -20],
    nose: { f: 1.27, u: -0.1, w: 0.16, h: 0.13, kind: "pad", tone: "#2b2932" },
    mouth: { line: [1.26, 0, -0.24, 1.22, 0.02, -0.4, 1.02, 0.28, -0.48, 0.74, 0.44, -0.3], gape: [1.06, -0.44, 0.22] },
    ears: [0.62, -0.08, 0.52],
  },
  // Long narrow face with flanks: a yellow eye each side, its pupil lying flat; a pink split nose.
  lamb: {
    turn: 54,
    skull: [0.84, 0.66, 0.8],
    tone: "dark",
    lumps: [
      [0.62, 0, -0.3, 0.6, 0.46, 0.44, "dark"],
      [0.92, 0, -0.44, 0.38, 0.4, 0.32, "dark"],
    ],
    eye: { round: 60, up: 0, r: 0.21, kind: "bar", iris: "#f0cf6a" },
    nose: { f: 1.28, u: -0.36, w: 0.14, h: 0.12, kind: "split", tone: "#f2a3b3" },
    mouth: { line: [1.27, 0, -0.44, 1.24, 0.06, -0.58, 0.98, 0.32, -0.6], gape: [1.1, -0.6, 0.17], tone: "#f2a3b3" },
    ears: [0.66, -0.1, 0.4],
  },
  // A pointed face behind a bandit's mask: small dark eyes in it, white above and below.
  raccoon: {
    turn: 44,
    skull: [0.9, 1.04, 0.82],
    tufts: 0.2,
    lumps: [
      [0.82, 0, -0.4, 0.46, 0.3, 0.22, "belly"],
      [0.9, 0, -0.24, 0.46, 0.22, 0.16, "belly"],
    ],
    patches: [
      [30, 34, 0.42, 0.16, -14, "belly"],
      [36, -2, 0.42, 0.26, 16, "dark"],
      [60, -14, 0.34, 0.26, 24, "dark"],
      [72, -40, 0.4, 0.2, 0, "belly"],
      [0, 26, 0.09, 0.4, 0, "dark"],
    ],
    eye: { round: 30, up: 0, r: 0.165, kind: "bead", rim: "#23262f" },
    nose: { f: 1.38, u: -0.2, w: 0.13, h: 0.11, kind: "button", tone: "#23262f" },
    mouth: { line: [1.36, 0, -0.34, 1.16, 0.14, -0.48, 0.92, 0.28, -0.46], gape: [1.08, -0.48, 0.16] },
    ears: [0.72, -0.1, 0.5],
  },
  // A short round face, white brows and cheeks, a rust tear running down from each eye.
  "red-panda": {
    turn: 38,
    skull: [0.92, 1.06, 0.84],
    tufts: 0.22,
    lumps: [[0.82, 0, -0.32, 0.3, 0.34, 0.24, "belly"]],
    patches: [
      [28, 36, 0.24, 0.14, -18, "belly"],
      [70, -16, 0.4, 0.34, 10, "belly"],
      [34, -24, 0.12, 0.4, -10, "dark"],
    ],
    eye: { round: 30, up: 1, r: 0.175, kind: "bead" },
    nose: { f: 1.12, u: -0.18, w: 0.13, h: 0.11, kind: "pad", tone: "#2b2932" },
    mouth: { line: [1.12, 0, -0.3, 1.08, 0.1, -0.42, 0.98, 0.24, -0.38], gape: [1.04, -0.42, 0.17] },
    ears: [0.7, -0.06, 0.5],
  },
  // Broad and heavy: little round eyes lost in patches that droop, a short white muzzle.
  panda: {
    turn: 32,
    skull: [0.96, 1.12, 0.9],
    lumps: [
      [0.66, 0.4, -0.38, 0.32, 0.36, 0.3, "body"],
      [0.86, 0, -0.34, 0.3, 0.36, 0.25, "belly"],
    ],
    patches: [[28, -2, 0.28, 0.35, 28, "dark"]],
    eye: { round: 26, up: 0, r: 0.155, kind: "bead", rim: "#4a4652" },
    cheek: [56, -26],
    nose: { f: 1.15, u: -0.2, w: 0.15, h: 0.1, kind: "pad", tone: "#2b2932" },
    mouth: { line: [1.15, 0, -0.3, 1.1, 0.1, -0.44, 0.98, 0.22, -0.4], gape: [1.06, -0.44, 0.17] },
    ears: [0.78, -0.06, 0.52],
  },
  // Flat broad skull, a great pad of whiskers, eyes small and high, ears no more than folds.
  otter: {
    turn: 46,
    skull: [0.96, 1, 0.7],
    lumps: [
      [0.76, 0, -0.38, 0.34, 0.34, 0.18, "belly"],
      [0.84, 0.17, -0.2, 0.34, 0.3, 0.24, "belly"],
    ],
    eye: { round: 36, up: 16, r: 0.15, kind: "bead" },
    cheek: [58, -14],
    nose: { f: 1.2, u: 0, w: 0.18, h: 0.13, kind: "pad", tone: "#3a2a26" },
    mouth: { line: [1.2, 0, -0.14, 1.16, 0.12, -0.32, 0.92, 0.42, -0.28], gape: [1.06, -0.36, 0.17] },
    ears: [0.84, -0.2, 0.34],
    whiskers: "#5a4034",
  },
  // Cheeks stuffed as wide as its body; black beads set wide; two teeth.
  hamster: {
    turn: 36,
    skull: [0.9, 0.98, 0.86],
    lumps: [
      [0.42, 0.66, -0.36, 0.42, 0.42, 0.38, "belly"],
      [0.84, 0, -0.26, 0.28, 0.32, 0.22, "belly"],
    ],
    eye: { round: 44, up: 4, r: 0.205, kind: "bead" },
    cheek: [64, -16],
    nose: { f: 1.12, u: -0.14, w: 0.08, h: 0.07, kind: "button", tone: "#e8708a" },
    mouth: { line: [1.12, 0, -0.2, 1.08, 0.1, -0.32, 0.98, 0.2, -0.28], gape: [1.04, -0.34, 0.14] },
    teeth: [1.08, -0.3],
    ears: [0.7, -0.14, 0.58],
    whiskers: "#ffffff",
  },
  // A cone of a face, its wet nose turned up at the end; tiny eyes near-sighted and far apart.
  hedgehog: {
    turn: 56,
    skull: [0.84, 0.86, 0.8],
    tufts: 0.1,
    lumps: [
      [0.7, 0, -0.2, 0.62, 0.44, 0.42, "body"],
      [1.14, 0, -0.12, 0.44, 0.24, 0.24, "body"],
    ],
    eye: { round: 40, up: 5, r: 0.155, kind: "bead" },
    cheek: [58, -18],
    nose: { f: 1.6, u: 0, w: 0.15, h: 0.14, kind: "button", tone: "#2b2932" },
    mouth: { line: [1.44, 0, -0.26, 1.14, 0.18, -0.4, 0.84, 0.34, -0.36], gape: [1.1, -0.4, 0.15] },
    ears: [0.72, -0.1, 0.5],
  },
  // Long and flat, a mouth that runs right back under a small cold eye; no lips, no brow to speak of.
  komodo: {
    turn: 62,
    skull: [0.96, 0.78, 0.66],
    lumps: [
      [0.9, 0, -0.26, 0.86, 0.46, 0.24, "belly"],
      [0.94, 0, -0.04, 0.9, 0.5, 0.32, "body"],
      [0.18, 0.44, 0.38, 0.32, 0.18, 0.18, "body"],
    ],
    eye: { round: 56, up: 24, r: 0.18, kind: "round", iris: "#e0b04a" },
    nose: { f: 1.68, u: 0.04, w: 0.16, h: 0.06, kind: "nostrils", tone: "#3d3c2a" },
    mouth: { line: [1.8, 0, -0.16, 1.5, 0.3, -0.2, 1, 0.5, -0.22, 0.3, 0.66, -0.14], gape: [1.4, -0.24, 0.24] },
  },
  // Wider than long, a smile from side to side, and two lidless dots nearly off the edges of it.
  axolotl: {
    turn: 34,
    skull: [0.84, 1.14, 0.66],
    lumps: [[0.52, 0, -0.14, 0.5, 0.86, 0.42, "body"]],
    eye: { round: 52, up: 8, r: 0.145, kind: "bead", rim: "belly" },
    cheek: [62, -10],
    mouth: { line: [1.02, 0, -0.26, 0.92, 0.34, -0.24, 0.64, 0.7, -0.12], gape: [0.98, -0.28, 0.24] },
  },
  // A boxy snout with smoking nostrils, a gold slit eye under a ridge, a fang.
  dragon: {
    turn: 46,
    skull: [0.92, 0.88, 0.84],
    lumps: [
      [0.8, 0, -0.42, 0.5, 0.42, 0.2, "belly"],
      [0.86, 0, -0.18, 0.54, 0.44, 0.3, "body"],
      [1.2, 0.2, 0, 0.16, 0.15, 0.14, "body"],
    ],
    eye: { round: 34, up: 8, r: 0.25, kind: "slit", iris: "accent", slant: 0.04 },
    cheek: [56, -18],
    nose: { f: 1.3, u: 0.02, w: 0.18, h: 0.055, kind: "nostrils", tone: "#5b1f24" },
    mouth: { line: [1.38, 0, -0.32, 1.2, 0.26, -0.42, 0.86, 0.46, -0.36], gape: [1.16, -0.34, 0.24] },
  },
  // Narrow from the front, eyes right on its flanks to see behind it, a nose that is all twitch.
  rabbit: {
    turn: 50,
    skull: [0.94, 0.78, 0.86],
    lumps: [
      [0.68, 0, -0.44, 0.26, 0.22, 0.18, "belly"],
      [0.76, 0.16, -0.28, 0.32, 0.28, 0.24, "belly"],
    ],
    eye: { round: 58, up: 5, r: 0.225, kind: "dark", iris: "#7a4a34" },
    cheek: [70, -22],
    nose: { f: 1.08, u: -0.14, w: 0.1, h: 0.11, kind: "split", tone: "#ef7f98" },
    mouth: { line: [1.07, 0, -0.2, 1.05, 0.03, -0.32, 0.94, 0.2, -0.38], gape: [0.98, -0.38, 0.14] },
    teeth: [1.0, -0.36],
    ears: [0.4, -0.1, 0.66],
    whiskers: "#cfc6ba",
  },
  // The disc is its face. Behind it small pale-lashed eyes, jowls, a mouth tucked under in a smirk.
  pig: {
    turn: 48,
    skull: [0.88, 0.96, 0.86],
    lumps: [
      [0.4, 0.44, -0.4, 0.4, 0.4, 0.36, "body"],
      [0.78, 0, -0.46, 0.34, 0.32, 0.2, "body"],
      [0.94, 0, -0.16, 0.42, 0.34, 0.32, "body"],
    ],
    eye: { round: 38, up: 14, r: 0.145, kind: "bead", lashes: true },
    cheek: [58, -16],
    nose: { f: 1.36, u: -0.12, w: 0.35, h: 0.3, kind: "disc", tone: "accent" },
    mouth: { line: [1.1, 0, -0.56, 0.9, 0.24, -0.6, 0.66, 0.42, -0.46], gape: [1.02, -0.58, 0.2] },
    ears: [0.66, -0.02, 0.56],
  },
  // A drop of a face on a fine neck: enormous dark eyes on its flanks, a wet black nose, a white chin.
  "mouse-deer": {
    turn: 56,
    skull: [0.86, 0.68, 0.74],
    lumps: [
      [0.8, 0, -0.42, 0.44, 0.22, 0.16, "belly"],
      [0.82, 0, -0.22, 0.64, 0.32, 0.28, "body"],
    ],
    patches: [
      [0, 50, 0.22, 0.4, 0, "dark"],
      [60, -26, 0.26, 0.16, 0, "belly"],
    ],
    eye: { round: 60, up: 6, r: 0.275, kind: "dark", iris: "#8a5230" },
    nose: { f: 1.44, u: -0.18, w: 0.14, h: 0.12, kind: "button", tone: "#2b2932" },
    mouth: { line: [1.38, 0, -0.32, 1.12, 0.14, -0.42, 0.9, 0.22, -0.4], gape: [1.12, -0.42, 0.13] },
    ears: [0.62, -0.18, 0.5],
  },
  // Eyes close together under one brow in a bare face, a wide flat muzzle and a long thoughtful lip.
  monkey: {
    turn: 30,
    skull: [0.96, 0.98, 0.94],
    tufts: 0.12,
    lumps: [
      [0.72, 0.24, 0.02, 0.24, 0.32, 0.34, "belly"],
      [0.8, 0, -0.44, 0.4, 0.5, 0.34, "belly"],
    ],
    patches: [[0, 50, 0.5, 0.2, 0, "dark"]],
    eye: { round: 18, up: 1, r: 0.17, kind: "round", iris: "#a8622e" },
    cheek: [48, -22],
    brow: { up: 29, w: 0.17, tone: "dark", slant: 0 },
    nose: { f: 1.12, u: -0.2, w: 0.075, h: 0.05, kind: "nostrils", tone: "#6b4636" },
    mouth: { line: [1.2, 0, -0.52, 1.1, 0.24, -0.5, 0.92, 0.42, -0.4], gape: [1.12, -0.56, 0.22], tone: "#7a4a38" },
    ears: [0.98, -0.04, 0.06],
  },
  // Made for the night: two black globes bulging from a small pointed face.
  "sugar-glider": {
    turn: 42,
    skull: [0.9, 0.92, 0.8],
    tufts: 0.12,
    lumps: [[0.86, 0, -0.32, 0.34, 0.26, 0.22, "belly"]],
    patches: [
      [0, 50, 0.1, 0.62, 0, "dark"],
      [44, 4, 0.36, 0.38, 0, "dark"],
      [82, -34, 0.3, 0.24, 0, "belly"],
    ],
    eye: { round: 42, up: 2, r: 0.31, kind: "dark", iris: "#4a3a36" },
    nose: { f: 1.2, u: -0.26, w: 0.09, h: 0.08, kind: "button", tone: "#e8708a" },
    mouth: { line: [1.18, 0, -0.34, 1.08, 0.1, -0.44, 0.94, 0.18, -0.42], gape: [1.04, -0.44, 0.12] },
    ears: [0.72, -0.16, 0.46],
  },
  // All jaw: a mouth line from the tip of its nose to behind the eye. The turrets are drawn by its row.
  chameleon: {
    turn: 60,
    skull: [0.9, 0.7, 0.84],
    lumps: [
      [0.66, 0, -0.38, 0.72, 0.46, 0.3, "belly"],
      [0.72, 0, -0.08, 0.7, 0.44, 0.36, "body"],
    ],
    eye: { round: 58, up: 12, r: 0.01, kind: "bead" },
    nose: { f: 1.32, u: 0.02, w: 0.12, h: 0.05, kind: "nostrils", tone: "dark" },
    mouth: { line: [1.4, 0, -0.26, 1.1, 0.32, -0.3, 0.6, 0.5, -0.34, 0.1, 0.62, -0.22], gape: [1.12, -0.32, 0.2] },
  },
  // High twin-domed brow, a little wise eye under folds, no nose but the trunk its row grows.
  elephant: {
    turn: 48,
    skull: [0.86, 0.84, 0.92],
    lumps: [
      [0.1, 0.34, 0.6, 0.46, 0.36, 0.36, "body"],
      [0.6, 0, -0.24, 0.44, 0.42, 0.44, "body"],
    ],
    eye: { round: 46, up: 4, r: 0.165, kind: "round", iris: "#8a5a34" },
    cheek: [66, -16],
    mouth: { line: [0.86, 0.12, -0.72, 0.6, 0.36, -0.7, 0.42, 0.46, -0.56], gape: [0.72, -0.74, 0.18] },
  },
  // Low and wedge-shaped; the eye looks out over a mouth that never stops smiling.
  snake: {
    turn: 56,
    skull: [0.98, 0.9, 0.68],
    lumps: [
      [0.56, 0, -0.22, 0.66, 0.6, 0.3, "belly"],
      [0.6, 0, 0, 0.68, 0.6, 0.38, "body"],
    ],
    patches: [[0, 60, 0.4, 0.3, 0, "dark"]],
    eye: { round: 48, up: 15, r: 0.235, kind: "slit", iris: "#ffd23f" },
    cheek: [62, -14],
    nose: { f: 1.2, u: 0.06, w: 0.13, h: 0.05, kind: "nostrils", tone: "dark" },
    mouth: {
      line: [1.28, 0, -0.14, 1.04, 0.34, -0.2, 0.6, 0.6, -0.18, 0.12, 0.8, -0.02],
      gape: [1.08, -0.2, 0.28],
      w: 0.11,
    },
  },
  // A fox's face in little: a snub nose turned up, small sharp eyes. Ears and fangs are its drawer's.
  bat: {
    turn: 34,
    skull: [0.94, 0.98, 0.88],
    lumps: [[0.8, 0, -0.3, 0.32, 0.36, 0.26, "belly"]],
    eye: { round: 34, up: 3, r: 0.185, kind: "bead" },
    cheek: [56, -18],
    nose: { f: 1.1, u: -0.12, w: 0.17, h: 0.13, kind: "disc", tone: "accent" },
    mouth: { line: [1.08, 0, -0.34, 1.02, 0.16, -0.42, 0.86, 0.32, -0.34], gape: [1, -0.42, 0.18] },
  },
  // A blunt horn beak, wrinkled lids, all the time in the world.
  turtle: {
    turn: 50,
    skull: [0.96, 0.86, 0.86],
    lumps: [
      [0.62, 0, -0.34, 0.5, 0.46, 0.28, "belly"],
      [0.66, 0, -0.06, 0.48, 0.42, 0.36, "body"],
    ],
    eye: { round: 46, up: 8, r: 0.215, kind: "round", iris: "#5f7a34" },
    cheek: [64, -14],
    nose: { f: 1.1, u: 0.02, w: 0.1, h: 0.045, kind: "nostrils", tone: "#4a5a34" },
    mouth: { line: [1.14, 0, -0.2, 1, 0.26, -0.28, 0.56, 0.5, -0.24], gape: [1, -0.26, 0.22] },
  },
  // A round smooth head, a small eye high on the side, a bill as broad as the face.
  duck: {
    turn: 52,
    skull: [0.96, 0.9, 0.95],
    eye: { round: 52, up: 9, r: 0.17, kind: "bead", rim: "belly" },
    cheek: [72, -14],
  },
  // Down and a point of a beak.
  chick: {
    turn: 42,
    skull: [0.98, 0.98, 0.94],
    eye: { round: 44, up: 2, r: 0.165, kind: "bead" },
    cheek: [66, -14],
  },
  // Sleek black, a white ear patch, a slim beak with a stripe of colour.
  penguin: {
    turn: 44,
    skull: [0.94, 0.94, 0.88],
    patches: [
      [86, -16, 0.3, 0.36, 0, "accent"],
      [24, 0, 0.44, 0.5, 12, "belly"],
      [0, -36, 0.7, 0.36, 0, "belly"],
    ],
    eye: { round: 38, up: 2, r: 0.17, kind: "bead" },
    cheek: [52, -18],
  },
  // An eagle's: a brow that frowns over a burning eye.
  phoenix: {
    turn: 56,
    skull: [0.98, 0.84, 0.9],
    eye: { round: 48, up: 8, r: 0.22, kind: "round", iris: "accent" },
    brow: { up: 36, w: 0.24, tone: "dark", slant: 0.02 },
  },
  // Yellow crown, a green velvet mask to the eye, a long pale bill.
  "paradise-bird": {
    turn: 58,
    skull: [0.98, 0.84, 0.92],
    eye: { round: 52, up: 10, r: 0.18, kind: "round", iris: "#ffe27a" },
  },
  // A bare white face ringed round a pale eye on the side of its head.
  parrot: {
    turn: 58,
    skull: [0.98, 0.86, 0.95],
    patches: [[56, -2, 0.52, 0.5, 0, "#fffaf0"]],
    eye: { round: 56, up: 8, r: 0.21, kind: "round", iris: "#ffe9a0" },
  },
  // Blue skin, a hard amber eye.
  cassowary: {
    turn: 58,
    skull: [0.98, 0.78, 0.86],
    eye: { round: 52, up: 6, r: 0.22, kind: "round", iris: "#e8902e" },
    brow: { up: 38, w: 0.18, tone: "dark", slant: -0.02 },
  },
  // Two shining shells of facets, taking up most of its face.
  bee: {
    turn: 38,
    skull: [0.94, 0.96, 0.96],
    eye: { round: 48, up: 8, r: 0.3, kind: "facets", iris: "#7a6250" },
    cheek: [62, -22],
    mouth: { line: [0.98, 0, -0.42, 0.92, 0.16, -0.44, 0.84, 0.26, -0.36], gape: [0.94, -0.44, 0.15] },
  },
} as const satisfies Record<string, Head>;

export const HEADS: { readonly [K in keyof typeof rows]: Head } = rows;
