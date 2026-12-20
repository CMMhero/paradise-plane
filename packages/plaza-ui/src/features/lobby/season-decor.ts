import type { LobbyRoomDef, SeasonId } from "@plaza/contracts";
import { UNIT } from "./room-art";

/**
 * Seasonal decor for the lobby. Two layers:
 *
 * - `seasonArt` paints the still decor (bunting, lanterns, a tree, pumpkins...) once onto a copy of
 *   the room's art, at whatever scale that art was painted (the room layer's display scale), so a
 *   frame still draws the whole room with one `drawImage`. Results are cached per room layout,
 *   season and size.
 * - `drawSeasonOverlay` draws the moving part (snow, confetti, hearts) and the ambient tint in
 *   screen space after the scene. With reduced motion only the tint is drawn.
 *
 * Nothing here knows where furniture is. Props go where the painted room is still bare: a spot is
 * used only if its pixels are plain floor (two checker colours) or plain wall (one colour), away
 * from doors and seats. The pixels read are the room's flat build (`paintRoom(room, { flat: true })`,
 * solid colours at one pixel per `UNIT`), not the shaded art people see. New rooms and moved furniture therefore get decor without changes here.
 */

type Paint = (x: number, y: number, w: number, h: number, color: string) => void;
/** A disc, minus an optional `cut` disc (offset from the centre): rings and crescents. */
type Disc = (cx: number, cy: number, r: number, color: string, cut?: { dx: number; dy: number; r: number }) => void;
type Pen = { p: Paint; disc: Disc };
type Prop = (pen: Pen, x: number, y: number) => void;

export type ParticleKind = "snow" | "confetti" | "hearts" | "petals" | "sparkle" | "leaves";

export type SeasonDecor = {
  /** Pennants or a garland along the top of the wall. */
  wall: { kind: "bunting"; colors: readonly string[] } | { kind: "garland" } | null;
  /** Hung on bare wall, spread along it. `w`/`h` is the footprint in lobby units. */
  hang: { prop: Prop; w: number; h: number; max: number } | null;
  /** Floor props standing against the back wall, at most two per room. `tall` is how far one reaches up from its base. */
  stand: readonly { prop: Prop; w: number; h: number; tall: number }[];
  /** Small things dropped on bare floor tiles. */
  scatter: { prop: Prop; count: number } | null;
  cobwebs?: boolean;
  particles: { kind: ParticleKind; colors: readonly string[]; density: number } | null;
  /** Ambient colour over the whole scene, people included. */
  tint: string | null;
};

// ---- props, drawn with their anchor at the bottom centre (stand, scatter) or top centre (hang) ----

const tree: Prop = ({ p, disc }, x, y) => {
  p(x - 6, y - 14, 12, 14, "#6b4423");
  const tiers = [
    [y - 30, 64],
    [y - 52, 52],
    [y - 72, 40],
    [y - 90, 28],
    [y - 104, 16],
  ] as const;
  for (const [ty, w] of tiers) {
    p(x - w / 2, ty, w, 20, "#1f6b3a");
    p(x - w / 2 + 4, ty + 16, w - 8, 4, "#17532d");
  }
  const lights = ["#ffd447", "#ff5a5a", "#5ac8ff", "#ffffff", "#ff9ff3"];
  let i = 0;
  for (const [ty, w] of tiers)
    for (let lx = x - w / 2 + 6; lx < x + w / 2 - 4; lx += 12) p(lx, ty + 8 + (i % 2) * 4, 4, 4, lights[i++ % 5]!);
  disc(x, y - 110, 6, "#ffd447");
  p(x - 24, y - 6, 18, 12, "#c0392b");
  p(x - 16, y - 6, 2, 12, "#f1c40f");
  p(x + 8, y - 8, 16, 14, "#2e86c1");
  p(x + 15, y - 8, 2, 14, "#ecf0f1");
};

const gifts: Prop = ({ p }, x, y) => {
  const box = (bx: number, by: number, w: number, h: number, c: string, r: string) => {
    p(bx, by - h, w, h, c);
    p(bx + w / 2 - 2, by - h, 4, h, r);
    p(bx, by - h + h / 2 - 2, w, 4, r);
    p(bx + w / 2 - 6, by - h - 4, 12, 4, r);
  };
  box(x - 30, y, 26, 22, "#c0392b", "#f1c40f");
  box(x - 2, y, 30, 30, "#27ae60", "#ecf0f1");
  box(x - 18, y - 22, 20, 16, "#2e86c1", "#e74c3c");
};

const wreath: Prop = ({ p, disc }, x, y) => {
  disc(x, y + 14, 13, "#1f6b3a", { dx: 0, dy: 0, r: 7 });
  for (const [dx, dy] of [
    [-8, 4],
    [8, 6],
    [-10, 18],
    [9, 20],
    [0, 26],
  ] as const)
    p(x + dx - 2, y + dy, 4, 4, "#e74c3c");
  p(x - 8, y + 24, 6, 6, "#c0392b");
  p(x + 2, y + 24, 6, 6, "#c0392b");
};

const roundLantern: Prop = ({ p, disc }, x, y) => {
  p(x - 1, y, 2, 8, "#5a3a1a");
  p(x - 8, y + 6, 16, 4, "#d4a017");
  disc(x, y + 20, 11, "#d0202f");
  p(x - 10, y + 16, 20, 2, "#a3151f");
  p(x - 10, y + 22, 20, 2, "#a3151f");
  p(x - 8, y + 30, 16, 4, "#d4a017");
  p(x - 2, y + 34, 4, 8, "#f1c40f");
};

const fanous: Prop = ({ p }, x, y) => {
  p(x - 1, y, 2, 6, "#5a3a1a");
  p(x - 4, y + 4, 8, 4, "#b8860b");
  p(x - 8, y + 8, 16, 4, "#d4a017");
  p(x - 10, y + 12, 20, 18, "#d4a017");
  p(x - 6, y + 14, 12, 14, "#ffe08a");
  p(x - 1, y + 14, 2, 14, "#d4a017");
  p(x - 8, y + 30, 16, 4, "#b8860b");
  p(x - 2, y + 34, 4, 4, "#b8860b");
};

const ketupat: Prop = ({ p }, x, y) => {
  p(x - 1, y, 2, 6, "#6b8e23");
  const rows = [2, 6, 10, 14, 10, 6, 2];
  rows.forEach((half, i) => {
    for (let dx = -half; dx < half; dx += 4)
      p(x + dx, y + 6 + i * 4, 4, 4, ((dx + half) / 4 + i) % 2 === 0 ? "#5f9e2f" : "#e3d465");
  });
  p(x - 6, y + 34, 2, 8, "#7cb342");
  p(x + 4, y + 34, 2, 10, "#7cb342");
};

const crescent: Prop = ({ p, disc }, x, y) => {
  p(x - 1, y, 2, 4, "#8a7a4a");
  disc(x, y + 16, 11, "#f2c94c", { dx: 5, dy: -3, r: 9 });
  p(x + 8, y + 14, 4, 4, "#f2c94c");
  p(x + 9, y + 12, 2, 8, "#f2c94c");
  p(x + 6, y + 15, 8, 2, "#f2c94c");
};

const heart: Prop = ({ p, disc }, x, y) => {
  p(x - 1, y, 2, 6, "#8a4a5a");
  disc(x - 5, y + 12, 6, "#e0457b");
  disc(x + 5, y + 12, 6, "#e0457b");
  for (let i = 0; i < 6; i++) p(x - 10 + i * 2, y + 14 + i * 2, 20 - i * 4, 2, "#e0457b");
  p(x - 6, y + 9, 3, 3, "#ff9ec0");
};

const star: Prop = ({ p }, x, y) => {
  p(x - 1, y, 2, 6, "#8a7a4a");
  p(x - 2, y + 6, 4, 24, "#f2c94c");
  p(x - 12, y + 16, 24, 4, "#f2c94c");
  p(x - 6, y + 12, 12, 12, "#f2c94c");
  p(x - 2, y + 16, 4, 4, "#fff6c9");
};

const flag: Prop = ({ p }, x, y) => {
  p(x - 1, y, 2, 6, "#777");
  p(x - 12, y + 6, 24, 8, "#ce1126");
  p(x - 12, y + 14, 24, 8, "#ffffff");
  p(x - 12, y + 22, 24, 1, "rgba(0,0,0,0.15)");
};

const flagPole: Prop = ({ p, disc }, x, y) => {
  p(x - 10, y - 6, 20, 6, "#7f8c8d");
  p(x - 2, y - 80, 4, 74, "#bdc3c7");
  disc(x, y - 82, 3, "#f1c40f");
  p(x + 2, y - 76, 36, 12, "#ce1126");
  p(x + 2, y - 64, 36, 12, "#f5f5f5");
};

const pumpkins: Prop = ({ p, disc }, x, y) => {
  const one = (px: number, py: number, r: number, face: boolean) => {
    disc(px, py - r, r, "#e8731c");
    p(px - 1, py - 2 * r, 2, 2 * r, "#c85f12");
    p(px - 2, py - 2 * r - 5, 4, 6, "#4e6b2a");
    if (face) {
      p(px - r / 2 - 2, py - r - 4, 4, 4, "#3a2200");
      p(px + r / 2 - 2, py - r - 4, 4, 4, "#3a2200");
      p(px - r / 2, py - r + 3, r, 3, "#3a2200");
      p(px - r / 2 - 1, py - r - 3, 2, 2, "#ffd447");
    }
  };
  one(x - 14, y, 12, true);
  one(x + 14, y, 9, false);
  one(x + 2, y + 2, 7, false);
};

const bat: Prop = ({ p }, x, y) => {
  p(x - 1, y, 2, 4, "#555");
  p(x - 4, y + 4, 8, 6, "#2b2233");
  p(x - 14, y + 4, 10, 4, "#2b2233");
  p(x + 4, y + 4, 10, 4, "#2b2233");
  p(x - 14, y + 8, 4, 2, "#2b2233");
  p(x + 10, y + 8, 4, 2, "#2b2233");
  p(x - 2, y + 5, 1, 1, "#ffd447");
  p(x + 1, y + 5, 1, 1, "#ffd447");
};

const eggBasket: Prop = ({ p, disc }, x, y) => {
  disc(x - 10, y - 18, 6, "#f7b2d9");
  disc(x, y - 20, 6, "#9fd8f5");
  disc(x + 10, y - 18, 6, "#fff08a");
  p(x - 20, y - 16, 40, 16, "#b07b4f");
  p(x - 20, y - 12, 40, 2, "#8a5a2b");
  p(x - 20, y - 6, 40, 2, "#8a5a2b");
  p(x - 22, y - 30, 2, 16, "#8a5a2b");
  p(x + 20, y - 30, 2, 16, "#8a5a2b");
  p(x - 22, y - 32, 44, 2, "#8a5a2b");
};

const egg: Prop = ({ p, disc }, x, y) => {
  const colors = ["#f7b2d9", "#9fd8f5", "#fff08a", "#b8f2b0", "#d6b8ff"];
  const c = colors[Math.abs(Math.round(x * 7 + y * 3)) % colors.length]!;
  disc(x, y - 5, 4, c);
  p(x - 4, y - 5, 8, 2, "#ffffff");
};

const flowerWreath: Prop = ({ disc }, x, y) => {
  disc(x, y + 14, 12, "#5b8c3a", { dx: 0, dy: 0, r: 6 });
  const petals = ["#ff9ec0", "#ffffff", "#ffd447", "#ff9ec0", "#d6b8ff", "#ffffff"];
  petals.forEach((c, i) => {
    const a = (i / petals.length) * Math.PI * 2;
    disc(x + Math.cos(a) * 9, y + 14 + Math.sin(a) * 9, 3, c);
  });
};

const vase: Prop = ({ p, disc }, x, y) => {
  p(x - 8, y - 22, 16, 22, "#3d6fa8");
  p(x - 10, y - 24, 20, 4, "#2c5486");
  p(x - 1, y - 44, 2, 20, "#4e8b3a");
  p(x - 8, y - 40, 2, 16, "#4e8b3a");
  p(x + 6, y - 38, 2, 14, "#4e8b3a");
  disc(x, y - 46, 5, "#ffffff");
  disc(x - 8, y - 42, 4, "#ff9ec0");
  disc(x + 7, y - 40, 4, "#ffffff");
};

const roses: Prop = ({ p, disc }, x, y) => {
  p(x - 8, y - 20, 16, 20, "#f1f1f1");
  p(x - 8, y - 14, 16, 3, "#e0457b");
  for (const [dx, h] of [
    [-6, 30],
    [0, 38],
    [6, 32],
  ] as const) {
    p(x + dx - 1, y - 20 - h + 6, 2, h - 6, "#3f7a35");
    disc(x + dx, y - 20 - h + 4, 4, "#c8102e");
  }
};

const balloons: Prop = ({ p, disc }, x, y) => {
  const set = [
    [-12, -78, "#f2c94c"],
    [0, -92, "#c0c7d0"],
    [12, -80, "#3c64b1"],
    [-4, -66, "#e0457b"],
  ] as const;
  for (const [dx, dy] of set) p(x + dx / 2, y + dy, 1, -dy - 4, "#999999");
  for (const [dx, dy, c] of set) {
    disc(x + dx, y + dy, 9, c);
    p(x + dx - 4, y + dy - 5, 3, 3, "rgba(255,255,255,0.6)");
  }
  p(x - 6, y - 6, 12, 6, "#7f8c8d");
};

const heartBalloons: Prop = ({ p, disc }, x, y) => {
  for (const [dx, dy, c] of [
    [-10, -80, "#e0457b"],
    [8, -92, "#c8102e"],
    [2, -70, "#ff9ec0"],
  ] as const) {
    p(x + dx / 2, y + dy, 1, -dy - 4, "#999999");
    disc(x + dx - 4, y + dy - 2, 5, c);
    disc(x + dx + 4, y + dy - 2, 5, c);
    for (let i = 0; i < 4; i++) p(x + dx - 8 + i * 2, y + dy + i * 2, 16 - i * 4, 2, c);
  }
  p(x - 6, y - 6, 12, 6, "#7f8c8d");
};

const kumquat: Prop = ({ p, disc }, x, y) => {
  p(x - 14, y - 18, 28, 18, "#c8102e");
  p(x - 14, y - 12, 28, 3, "#d4a017");
  disc(x, y - 40, 22, "#2f6b3a");
  for (const [dx, dy] of [
    [-12, -48],
    [6, -54],
    [14, -38],
    [-4, -32],
    [-16, -34],
    [2, -44],
    [10, -26],
  ] as const)
    disc(x + dx, y + dy, 3, "#f39c12");
  p(x - 4, y - 66, 8, 10, "#d0202f");
};

const lanternStand: Prop = ({ p }, x, y) => {
  p(x - 10, y - 4, 20, 4, "#5a3a1a");
  p(x - 1, y - 60, 2, 56, "#5a3a1a");
  p(x - 10, y - 62, 20, 2, "#5a3a1a");
  fanous({ p, disc: () => {} }, x - 10, y - 62);
  fanous({ p, disc: () => {} }, x + 10, y - 62);
};

const lotusLamp: Prop = ({ p, disc }, x, y) => {
  p(x - 12, y - 6, 24, 6, "#8a5a2b");
  for (const [dx, c] of [
    [-8, "#f7b2d9"],
    [8, "#f7b2d9"],
    [0, "#ffd1e8"],
  ] as const)
    disc(x + dx, y - 12, 6, c);
  p(x - 1, y - 24, 2, 6, "#ffffff");
  p(x - 2, y - 30, 4, 6, "#ffd447");
};

const lotusLantern: Prop = ({ p, disc }, x, y) => {
  p(x - 1, y, 2, 6, "#8a7a4a");
  disc(x, y + 18, 11, "#ffd447");
  disc(x - 6, y + 16, 5, "#ffe9a8");
  disc(x + 6, y + 16, 5, "#ffe9a8");
  p(x - 10, y + 24, 20, 4, "#e0a526");
  p(x - 1, y + 28, 2, 6, "#e0a526");
};

const confettiBit: Prop = ({ p }, x, y) => {
  const colors = ["#f2c94c", "#e0457b", "#3c64b1", "#2f9e6e", "#c0c7d0"];
  p(x, y - 4, 4, 2, colors[Math.abs(Math.round(x + y)) % colors.length]!);
};

const petal: Prop = ({ p }, x, y) => {
  p(x, y - 4, 4, 2, "#ff9ec0");
  p(x + 2, y - 2, 2, 2, "#ffc4d8");
};

const smallPumpkin: Prop = ({ p, disc }, x, y) => {
  disc(x, y - 5, 5, "#e8731c");
  p(x - 1, y - 12, 2, 3, "#4e6b2a");
};

const RED_WHITE = ["#ce1126", "#f5f5f5"] as const;

export const SEASON_DECOR: Readonly<Record<SeasonId, SeasonDecor>> = {
  christmas: {
    wall: { kind: "garland" },
    hang: { prop: wreath, w: 30, h: 32, max: 4 },
    stand: [
      { prop: tree, w: 72, h: 40, tall: 118 },
      { prop: gifts, w: 64, h: 32, tall: 40 },
    ],
    scatter: null,
    particles: { kind: "snow", colors: ["#ffffff"], density: 1 },
    tint: "rgba(170,200,255,0.07)",
  },
  "new-year": {
    wall: { kind: "bunting", colors: ["#f2c94c", "#c0c7d0", "#1f2d5a"] },
    hang: { prop: star, w: 28, h: 32, max: 5 },
    stand: [
      { prop: balloons, w: 40, h: 28, tall: 102 },
      { prop: balloons, w: 40, h: 28, tall: 102 },
    ],
    scatter: { prop: confettiBit, count: 26 },
    particles: { kind: "confetti", colors: ["#f2c94c", "#e0457b", "#3c64b1", "#2f9e6e", "#ffffff"], density: 0.9 },
    tint: null,
  },
  valentine: {
    wall: { kind: "bunting", colors: ["#e0457b", "#ffffff", "#c8102e"] },
    hang: { prop: heart, w: 26, h: 30, max: 6 },
    stand: [
      { prop: heartBalloons, w: 40, h: 28, tall: 100 },
      { prop: roses, w: 28, h: 28, tall: 62 },
    ],
    scatter: { prop: petal, count: 18 },
    particles: { kind: "hearts", colors: ["#e0457b", "#ff9ec0", "#c8102e"], density: 0.45 },
    tint: "rgba(255,120,170,0.06)",
  },
  imlek: {
    wall: null,
    hang: { prop: roundLantern, w: 26, h: 42, max: 8 },
    stand: [
      { prop: kumquat, w: 48, h: 28, tall: 66 },
      { prop: kumquat, w: 48, h: 28, tall: 66 },
    ],
    scatter: null,
    particles: { kind: "sparkle", colors: ["#f2c94c", "#ffe08a"], density: 0.35 },
    tint: "rgba(220,40,40,0.05)",
  },
  ramadan: {
    wall: null,
    hang: { prop: fanous, w: 24, h: 40, max: 7 },
    stand: [{ prop: lanternStand, w: 44, h: 24, tall: 100 }],
    scatter: null,
    particles: { kind: "sparkle", colors: ["#ffe08a", "#ffffff"], density: 0.3 },
    tint: "rgba(30,50,120,0.08)",
  },
  lebaran: {
    wall: { kind: "bunting", colors: ["#1f8a5b", "#f2c94c", "#ffffff"] },
    hang: { prop: ketupat, w: 30, h: 44, max: 7 },
    stand: [
      { prop: lanternStand, w: 44, h: 24, tall: 100 },
      { prop: lanternStand, w: 44, h: 24, tall: 100 },
    ],
    scatter: null,
    particles: { kind: "sparkle", colors: ["#f2c94c", "#ffffff"], density: 0.3 },
    tint: "rgba(40,140,90,0.05)",
  },
  iduladha: {
    wall: { kind: "bunting", colors: ["#2a7f62", "#f2c94c"] },
    hang: { prop: crescent, w: 28, h: 30, max: 6 },
    stand: [{ prop: lanternStand, w: 44, h: 24, tall: 100 }],
    scatter: null,
    particles: null,
    tint: "rgba(40,120,100,0.05)",
  },
  easter: {
    wall: { kind: "bunting", colors: ["#f7b2d9", "#9fd8f5", "#fff08a", "#b8f2b0"] },
    hang: { prop: flowerWreath, w: 28, h: 30, max: 5 },
    stand: [
      { prop: eggBasket, w: 48, h: 28, tall: 34 },
      { prop: vase, w: 28, h: 28, tall: 52 },
    ],
    scatter: { prop: egg, count: 10 },
    particles: { kind: "petals", colors: ["#ffffff", "#ffd1e8"], density: 0.3 },
    tint: null,
  },
  waisak: {
    wall: null,
    hang: { prop: lotusLantern, w: 26, h: 36, max: 6 },
    stand: [
      { prop: lotusLamp, w: 28, h: 24, tall: 30 },
      { prop: lotusLamp, w: 28, h: 24, tall: 30 },
    ],
    scatter: null,
    particles: { kind: "sparkle", colors: ["#ffd447", "#fff6c9"], density: 0.3 },
    tint: "rgba(255,190,60,0.05)",
  },
  kartini: {
    wall: { kind: "bunting", colors: ["#b5487a", "#ffffff", "#f2c94c"] },
    hang: { prop: flowerWreath, w: 28, h: 30, max: 4 },
    stand: [{ prop: vase, w: 28, h: 28, tall: 52 }],
    scatter: { prop: petal, count: 10 },
    particles: { kind: "petals", colors: ["#ffffff", "#ffd1e8"], density: 0.25 },
    tint: null,
  },
  merdeka: {
    wall: { kind: "bunting", colors: RED_WHITE },
    hang: { prop: flag, w: 28, h: 26, max: 6 },
    stand: [
      { prop: flagPole, w: 30, h: 24, tall: 86 },
      { prop: flagPole, w: 30, h: 24, tall: 86 },
    ],
    scatter: null,
    particles: { kind: "confetti", colors: [...RED_WHITE], density: 0.35 },
    tint: null,
  },
  halloween: {
    wall: { kind: "bunting", colors: ["#e8731c", "#2b2233", "#7d3c98"] },
    hang: { prop: bat, w: 30, h: 14, max: 6 },
    stand: [
      { prop: pumpkins, w: 56, h: 30, tall: 30 },
      { prop: pumpkins, w: 56, h: 30, tall: 30 },
    ],
    scatter: { prop: smallPumpkin, count: 6 },
    cobwebs: true,
    particles: { kind: "leaves", colors: ["#e8731c", "#a0522d", "#d4a017"], density: 0.35 },
    tint: "rgba(30,10,60,0.24)",
  },
};

// ---- placement ----

/** Seeded so every client puts the scatter in the same places. */
function rng(seed: string) {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

type Box = { x: number; y: number; w: number; h: number };

/** Where a room's people need room: door strips and their arrival spots, and every seat. */
function keepClear(room: LobbyRoomDef): Box[] {
  return [
    ...room.doors.flatMap((door) => [
      { x: door.x - 30, y: door.y - 60, w: door.w + 60, h: door.h + 120 },
      { x: door.arrive.x - 30, y: door.arrive.y - 30, w: 60, h: 60 },
    ]),
    { x: room.spawn.x - 20, y: room.spawn.y - 20, w: room.spawn.w + 40, h: room.spawn.h + 40 },
    ...room.seats.map((seat) => ({ x: seat.x - 34, y: seat.y - 34, w: 68, h: 68 })),
  ];
}

const overlaps = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** How many colours the art has in `box` (lobby units, `px` pixels each); stops counting past `limit`. */
function countColours(data: ImageData, box: Box, limit: number, px = 1 / UNIT): number {
  const seen = new Set<number>();
  const x0 = Math.max(0, Math.round(box.x * px));
  const y0 = Math.max(0, Math.round(box.y * px));
  const x1 = Math.min(data.width, Math.round((box.x + box.w) * px));
  const y1 = Math.min(data.height, Math.round((box.y + box.h) * px));
  if (x1 <= x0 || y1 <= y0) return Infinity;
  for (let y = y0; y < y1; y++)
    for (let x = x0; x < x1; x++) {
      const i = (y * data.width + x) * 4;
      seen.add((data.data[i]! << 16) | (data.data[i + 1]! << 8) | data.data[i + 2]!);
      if (seen.size > limit) return seen.size;
    }
  return seen.size;
}

/** Wall bottom as room-art paints it. */
const wallBottomOf = (room: LobbyRoomDef) => room.walk.minY - 26;

/** A pen in lobby units onto a canvas of `k` pixels per unit. */
function makePen(ctx: CanvasRenderingContext2D, k: number): Pen {
  const p: Paint = (x, y, w, h, color) => {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x * k), Math.round(y * k), Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k)));
  };
  // At display scale a disc is a smooth path; on the small pixel canvas, whole pixels.
  const smooth = k > 1 / UNIT && typeof ctx.arc === "function";
  const disc: Disc = (cx, cy, r, color, cut) => {
    ctx.fillStyle = color;
    if (smooth) {
      ctx.beginPath();
      ctx.arc(cx * k, cy * k, r * k, 0, Math.PI * 2);
      if (cut) ctx.arc((cx + cut.dx) * k, (cy + cut.dy) * k, cut.r * k, 0, Math.PI * 2);
      ctx.fill(cut ? "evenodd" : "nonzero");
      return;
    }
    const pr = r * k;
    const pcx = Math.round(cx * k);
    const pcy = Math.round(cy * k);
    const span = Math.ceil(pr);
    for (let dy = -span; dy <= span; dy++)
      for (let dx = -span; dx <= span; dx++) {
        if (dx * dx + dy * dy > pr * pr) continue;
        if (cut) {
          const ux = dx - cut.dx * k;
          const uy = dy - cut.dy * k;
          if (ux * ux + uy * uy <= (cut.r * k) ** 2) continue;
        }
        ctx.fillRect(pcx + dx, pcy + dy, 1, 1);
      }
  };
  return { p, disc };
}

/** Props are drawn this much larger than their numbers say, so they read at lobby zoom. */
const PROP_SCALE = 1.6;
/** Standing props are tall already (a tree reaches up the wall), so they grow less. */
const STAND_SCALE = 1.3;

/** `pen` scaled by `k` around the anchor (`ax`, `ay`). */
function scaled(pen: Pen, ax: number, ay: number, k: number): Pen {
  const sx = (x: number) => ax + (x - ax) * k;
  const sy = (y: number) => ay + (y - ay) * k;
  return {
    p: (x, y, w, h, color) => pen.p(sx(x), sy(y), w * k, h * k, color),
    disc: (cx, cy, r, color, cut) =>
      pen.disc(sx(cx), sy(cy), r * k, color, cut && { dx: cut.dx * k, dy: cut.dy * k, r: cut.r * k }),
  };
}

function bunting(pen: Pen, width: number, colors: readonly string[]) {
  const top = 4;
  pen.p(0, top, width, 2, "#4a3b2a");
  let i = 0;
  for (let x = 6; x < width - 20; x += 24, i++) {
    const c = colors[i % colors.length]!;
    for (let r = 0; r < 6; r++) pen.p(x + r * 1.5, top + 2 + r * 2, 18 - r * 3, 2, c);
  }
}

function garland(pen: Pen, width: number) {
  for (let x = 0; x < width; x += 4) {
    const sag = Math.sin(((x % 96) / 96) * Math.PI) * 10;
    pen.p(x, 4 + sag, 4, 6, (x / 4) % 3 === 0 ? "#17532d" : "#1f6b3a");
  }
  const baubles = ["#e74c3c", "#f1c40f", "#3498db"];
  let i = 0;
  for (let x = 48; x < width; x += 96) {
    pen.disc(x, 22, 4, baubles[i++ % 3]!);
    pen.p(x - 1, 14, 2, 4, "#c9a227");
  }
}

function cobweb(pen: Pen, x: number, y: number, flip: boolean) {
  const s = flip ? -1 : 1;
  const c = "rgba(235,235,245,0.75)";
  for (let i = 0; i < 40; i += 2) {
    pen.p(x + s * i - (flip ? 2 : 0), y + i, 2, 2, c);
    pen.p(x + s * i * 0.4 - (flip ? 2 : 0), y + i, 2, 2, c);
  }
  for (let i = 0; i < 40; i += 2) pen.p(x + (flip ? -i - 2 : i), y + 2, 2, 2, c);
  for (const r of [14, 26, 38])
    for (let a = 0; a <= 8; a++) {
      const t = (a / 8) * (Math.PI / 2);
      pen.p(x + s * Math.cos(t) * r - (flip ? 2 : 0), y + Math.sin(t) * r, 2, 2, c);
    }
}

const cache = new Map<string, HTMLCanvasElement>();

/**
 * The room's art with `season`'s still decor painted on, as one canvas. `base` is `paintRoom(room)`
 * at any scale; `mask` is its flat build for finding bare spots (defaults to `base`). Cached per room
 * id, layout, season and canvas size, so repeated calls cost one map lookup.
 */
export function seasonArt(
  room: LobbyRoomDef,
  season: SeasonId,
  base: HTMLCanvasElement,
  mask: HTMLCanvasElement = base,
): HTMLCanvasElement {
  const key = `${room.id}:${room.layout}:${room.size.width}x${room.size.height}:${season}:${base.width}x${base.height}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const canvas = paintSeasonDecor(room, season, base, mask);
  cache.set(key, canvas);
  return canvas;
}

/** Uncached `seasonArt` (the room layer caches its own result), for tests and previews. */
export function paintSeasonDecor(
  room: LobbyRoomDef,
  season: SeasonId,
  base: HTMLCanvasElement,
  mask: HTMLCanvasElement = base,
): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = base.width;
  canvas.height = base.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return base;
  ctx.drawImage(base, 0, 0);
  let data: ImageData;
  try {
    const source = mask === base ? ctx : mask.getContext("2d", { willReadFrequently: true });
    if (!source) return base;
    data = source.getImageData(0, 0, mask.width, mask.height);
  } catch {
    return base;
  }
  /** Mask pixels per unit, for reading; canvas pixels per unit, for painting. */
  const maskPx = mask.width / room.size.width;
  const colours = (d: ImageData, box: Box, limit: number) => countColours(d, box, limit, maskPx);
  const decor = SEASON_DECOR[season];
  const pen = makePen(ctx, base.width / room.size.width);
  const { width, height } = room.size;
  const wallBottom = wallBottomOf(room);
  const blocked = keepClear(room);
  const taken: Box[] = [];
  /** Wall columns a tall standing prop reaches into; nothing is hung there. */
  const columns: Box[] = [];
  const free = (box: Box, limit: number) =>
    !blocked.some((b) => overlaps(b, box)) &&
    !taken.some((b) => overlaps(b, box)) &&
    colours(data, box, limit) <= limit;

  // Standing against the back wall: the bare floor spots nearest a quarter in from each side.
  const standY = wallBottom + 8;
  const candidates: number[] = [];
  for (let x = 24; x < width - 24; x += 8) candidates.push(x);
  decor.stand.forEach(({ prop, tall, ...size }, i) => {
    // Shrink a tall prop so its top stays below the top of a low wall.
    const k = Math.max(0.8, Math.min(STAND_SCALE, (standY + size.h * STAND_SCALE - 22) / tall));
    const w = size.w * k;
    const h = size.h * k;
    const target = i === 0 ? width * 0.86 : width * 0.14;
    const order = [...candidates].sort((a, b) => Math.abs(a - target) - Math.abs(b - target));
    const reachesWall = tall * k > h + 16;
    // First look for a spot with bare wall behind (no window, board or door); else take bare floor.
    for (const strict of [true, false])
      for (const cx of order) {
        const box = { x: cx - w / 2, y: standY, w, h };
        if (!free(box, 2)) continue;
        const top = Math.max(16, standY + h - 4 - tall * k);
        const behind = { x: box.x + w * 0.2, y: top, w: w * 0.6, h: wallBottom - 10 - top };
        if (strict && reachesWall && behind.h > 0 && colours(data, behind, 1) > 1) continue;
        taken.push({ x: box.x - 40, y: box.y, w: box.w + 80, h: box.h });
        if (reachesWall) columns.push({ x: box.x - 10, y: 0, w: box.w + 20, h: wallBottom });
        prop(scaled(pen, cx, standY + h - 4, k), cx, standY + h - 4);
        return;
      }
  });

  // Hung on the wall: bare wall only, spread out, left to right.
  if (decor.hang) {
    const { prop, max } = decor.hang;
    const w = decor.hang.w * PROP_SCALE;
    const h = decor.hang.h * PROP_SCALE;
    const top = Math.max(18, wallBottom - 14 - h - 20);
    const spots: number[] = [];
    for (let x = 24; x < width - 24 - w; x += 8) {
      const box = { x, y: top, w, h };
      const clear = colours(data, box, 1) <= 1 && !columns.some((c) => overlaps(c, box));
      if (clear && (spots.length === 0 || x - spots.at(-1)! >= w + 70)) spots.push(x);
    }
    const step = Math.max(1, spots.length / max);
    for (let i = 0; i < max && Math.floor(i * step) < spots.length; i++) {
      const x = spots[Math.floor(i * step)]!;
      // String from the top of the wall down to the item.
      pen.p(x + w / 2 - 1, 0, 2, top, "rgba(60,45,30,0.6)");
      prop(scaled(pen, x + w / 2, top, PROP_SCALE), x + w / 2, top);
    }
  }

  if (decor.wall?.kind === "bunting") bunting(pen, width, decor.wall.colors);
  if (decor.wall?.kind === "garland") garland(pen, width);
  if (decor.cobwebs) {
    cobweb(pen, 12, 0, false);
    cobweb(pen, width - 12, 0, true);
  }

  if (decor.scatter) {
    const random = rng(`${room.id}:${season}`);
    let placed = 0;
    for (let tries = 0; tries < decor.scatter.count * 30 && placed < decor.scatter.count; tries++) {
      const x = 40 + random() * (width - 80);
      const y = wallBottom + 40 + random() * (height - wallBottom - 80);
      const box = { x: x - 10, y: y - 16, w: 20, h: 18 };
      if (!free(box, 2)) continue;
      decor.scatter.prop(scaled(pen, x, y, 1.3), x, y);
      taken.push(box);
      placed += 1;
    }
  }
  return canvas;
}

// ---- moving overlay ----

export type OverlayFrame = {
  season: SeasonId;
  /** Canvas size in device pixels. */
  width: number;
  height: number;
  now: number;
  reducedMotion: boolean;
  /** Device pixels per CSS pixel; particles keep their CSS size. */
  dpr?: number;
};

/** Golden-ratio spread so particles never line up. */
const spread = (i: number, salt: number) => (((i * 0.6180339887 + salt * 0.7548776662) % 1) + 1) % 1;

/**
 * The tint and the falling (or rising, or twinkling) particles, in screen space. Call after the
 * scene with the transform reset. At most 70 small shapes, so it fits easily in a frame.
 */
export function drawSeasonOverlay(ctx: CanvasRenderingContext2D, frame: OverlayFrame): void {
  const decor = SEASON_DECOR[frame.season];
  const { width, height, now } = frame;
  const dpr = frame.dpr ?? 1;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (decor.tint) {
    ctx.fillStyle = decor.tint;
    ctx.fillRect(0, 0, width, height);
  }
  const particles = decor.particles;
  if (!particles || frame.reducedMotion) {
    ctx.restore();
    return;
  }
  const area = (width / dpr) * (height / dpr);
  const count = Math.min(70, Math.round((area / 16_000) * particles.density));
  const t = now / 1000;
  for (let i = 0; i < count; i++) {
    const seedX = spread(i, 1);
    const seedY = spread(i, 2);
    const speed = 0.5 + spread(i, 3);
    const color = particles.colors[i % particles.colors.length]!;
    const size = (2 + Math.floor(spread(i, 4) * 3)) * dpr;
    ctx.fillStyle = color;
    switch (particles.kind) {
      case "snow":
      case "confetti":
      case "petals":
      case "leaves": {
        const fall = particles.kind === "confetti" ? 50 : particles.kind === "snow" ? 28 : 20;
        const y = ((seedY * (height + 40) + t * fall * speed * dpr) % (height + 40)) - 20;
        const sway = Math.sin(t * (0.6 + speed) + i) * 12 * dpr;
        const x = (((seedX * width + sway) % width) + width) % width;
        if (particles.kind === "snow") {
          ctx.globalAlpha = 0.85;
          ctx.fillRect(x, y, size, size);
        } else if (particles.kind === "confetti") {
          const flip = Math.abs(Math.sin(t * 3 * speed + i));
          ctx.fillRect(x, y, size * 1.6, Math.max(dpr, size * flip));
        } else {
          ctx.globalAlpha = 0.8;
          ctx.fillRect(x, y, size * 1.5, size);
          ctx.fillRect(x + size * 0.5, y + size, size, size * 0.6);
        }
        break;
      }
      case "hearts": {
        const y = height + 20 - ((seedY * (height + 40) + t * 18 * speed * dpr) % (height + 40));
        const x = seedX * width + Math.sin(t + i) * 10 * dpr;
        const s = size * 0.8;
        ctx.globalAlpha = 0.7;
        ctx.fillRect(x - s, y - s, s, s);
        ctx.fillRect(x + s * 0.2, y - s, s, s);
        ctx.fillRect(x - s * 1.2, y - s * 0.4, s * 2.6, s);
        ctx.fillRect(x - s * 0.6, y + s * 0.4, s * 1.4, s * 0.8);
        break;
      }
      case "sparkle": {
        const phase = (t * 0.8 * speed + seedY * 10) % 1;
        const alpha = Math.max(0, Math.sin(phase * Math.PI));
        const x = seedX * width;
        const y = seedY * height;
        ctx.globalAlpha = alpha * 0.9;
        ctx.fillRect(x - size, y, size * 3, dpr * 1.5);
        ctx.fillRect(x, y - size, dpr * 1.5, size * 3);
        break;
      }
    }
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}
