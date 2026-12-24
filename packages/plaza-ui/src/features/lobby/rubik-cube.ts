import { chance, readPlay, writePlay } from "./world-play";
import { CEL_INK } from "./figure-kit";

/**
 * The Rubik's cube, shared by the lounge table's cube (world-props.ts), the one in someone's hand
 * and the inventory panel (world-items.ts, panel-inventory.tsx).
 *
 * The model is a real facelet cube: 54 stickers, `state[i]` is the colour (face index) of the sticker
 * at position `i`. Positions are numbered face by face in the order U R F D L B, nine per face, row
 * by row as the face is seen from outside (U with B at the top, D with F at the top, the sides with
 * U at the top). The twelve quarter turns are permutations built once from the 3D geometry, so
 * every move is exact.
 *
 * A "cycle" is 12 twists: six scramble moves picked from a shared seed (the same on every screen,
 * the relay carries the seed and the twist count), then the six inverses in reverse, so the twelfth
 * twist ends visibly solved.
 *
 * Drawing is a fixed isometric projection (30 degree axes) on a 2D canvas. A turning layer is drawn
 * as its own block rotated about the move's axis, its stickers projected through the rotation; the
 * rest of the cube is the other block, and the farther block is painted first. Projected polygons
 * are cached per move and per time step (60 steps a turn), nothing is allocated per frame, and a
 * cube at rest is a cached sprite.
 */

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
type Surface = HTMLCanvasElement | OffscreenCanvas;

/** Face order of the model: up, right, front, down, left, back. */
export const FACES = ["U", "R", "F", "D", "L", "B"] as const;
/** The twelve quarter turns, by index: face * 2, plus 1 for the prime (counter-clockwise) turn. */
export const MOVES = ["U", "U'", "R", "R'", "F", "F'", "D", "D'", "L", "L'", "B", "B'"] as const;
export type MoveName = (typeof MOVES)[number];
/**
 * The standard scheme, by face: white up, red right, green front, yellow down, orange left, blue
 * back (white opposite yellow, red opposite orange, green opposite blue).
 */
export const CUBE_COLOURS = ["#f4f4ee", "#c8102e", "#009b48", "#ffd500", "#ff6a13", "#0046ad"] as const;
/** Twists in one scramble-and-solve cycle, and the scramble's length. */
export const CUBE_CYCLE = 12;
export const SCRAMBLE_LENGTH = CUBE_CYCLE / 2;
/** One quarter turn on screen. */
export const TURN_MS = 220;
/** Time steps a turn's geometry is cached at. */
export const TURN_STEPS = 60;

const STICKERS = 54;
/** Axis per face (0 x, 1 y, 2 z) and which side of it the face is on. */
const AXIS = [1, 0, 2, 1, 0, 2] as const;
const SIDE = [1, 1, 1, -1, -1, -1] as const;
/** Each face's outward normal, and its "right" and "down" as seen from outside. */
const NORMAL = [
  [0, 1, 0],
  [1, 0, 0],
  [0, 0, 1],
  [0, -1, 0],
  [-1, 0, 0],
  [0, 0, -1],
] as const;
const RIGHT = [
  [1, 0, 0],
  [0, 0, -1],
  [1, 0, 0],
  [1, 0, 0],
  [0, 0, 1],
  [-1, 0, 0],
] as const;
const DOWN = [
  [0, 0, 1],
  [0, -1, 0],
  [0, -1, 0],
  [0, 0, -1],
  [0, -1, 0],
  [0, -1, 0],
] as const;

/** Cubie position (each -1, 0 or 1) of every sticker. */
const POS = new Int8Array(STICKERS * 3);
for (let f = 0; f < 6; f++)
  for (let i = 0; i < 9; i++) {
    const col = (i % 3) - 1;
    const row = Math.floor(i / 3) - 1;
    for (let a = 0; a < 3; a++) POS[(f * 9 + i) * 3 + a] = NORMAL[f]![a]! + col * RIGHT[f]![a]! + row * DOWN[f]![a]!;
  }

const faceOfNormal = (x: number, y: number, z: number): number => {
  for (let f = 0; f < 6; f++) if (NORMAL[f]![0] === x && NORMAL[f]![1] === y && NORMAL[f]![2] === z) return f;
  return -1;
};
/** Sticker index at a cubie position on a face. */
function stickerAt(f: number, x: number, y: number, z: number): number {
  for (let i = f * 9; i < f * 9 + 9; i++)
    if (POS[i * 3] === x && POS[i * 3 + 1] === y && POS[i * 3 + 2] === z) return i;
  return -1;
}

/** Rotates `v` a quarter turn `q` (+1 is +90 degrees, right-handed) about `axis`, into `out`. */
function quarter(v: ArrayLike<number>, axis: number, q: number, out: number[]): number[] {
  const [x, y, z] = [v[0]!, v[1]!, v[2]!];
  if (axis === 0) [out[0], out[1], out[2]] = [x, -q * z, q * y];
  else if (axis === 1) [out[0], out[1], out[2]] = [q * z, y, -q * x];
  else [out[0], out[1], out[2]] = [-q * y, q * x, z];
  return out;
}

/** Which way move `m` turns its layer about the axis: clockwise seen from the face is -90 degrees about its normal. */
const turnSign = (m: number): number => {
  const f = m >> 1;
  return (m & 1 ? 1 : -1) * SIDE[f]!;
};

/** `PERM[m * 54 + i]`: where the sticker at `i` goes under move `m`. */
const PERM = new Uint8Array(MOVES.length * STICKERS);
{
  const p: number[] = [0, 0, 0];
  const n: number[] = [0, 0, 0];
  for (let m = 0; m < MOVES.length; m++) {
    const f = m >> 1;
    const axis = AXIS[f]!;
    const q = turnSign(m);
    for (let i = 0; i < STICKERS; i++) {
      const at = POS.subarray(i * 3, i * 3 + 3);
      if (at[axis] !== SIDE[f]) {
        PERM[m * STICKERS + i] = i;
        continue;
      }
      quarter(at, axis, q, p);
      quarter(NORMAL[Math.floor(i / 9)]!, axis, q, n);
      PERM[m * STICKERS + i] = stickerAt(faceOfNormal(n[0]!, n[1]!, n[2]!), p[0]!, p[1]!, p[2]!);
    }
  }
}

// ---------------------------------------------------------------------------------------------
// The model
// ---------------------------------------------------------------------------------------------

export type CubeState = Uint8Array;

/** A solved cube (into `out` when given). */
export function solvedState(out: CubeState = new Uint8Array(STICKERS)): CubeState {
  for (let i = 0; i < STICKERS; i++) out[i] = Math.floor(i / 9);
  return out;
}

const scratch = new Uint8Array(STICKERS);
/** Applies move `m` (an index into `MOVES`) to `state` in place. */
export function applyMove(state: CubeState, m: number): CubeState {
  scratch.set(state);
  const base = m * STICKERS;
  for (let i = 0; i < STICKERS; i++) state[PERM[base + i]!] = scratch[i]!;
  return state;
}

/** The move that undoes `m`. */
export const inverseMove = (m: number): number => m ^ 1;
/** A move's index by name, or -1. */
export const moveIndex = (name: string): number => (MOVES as readonly string[]).indexOf(name);

/** Every face one colour. */
export function isSolved(state: CubeState): boolean {
  for (let f = 0; f < 6; f++) for (let i = 1; i < 9; i++) if (state[f * 9 + i] !== state[f * 9]) return false;
  return true;
}

export const sameState = (a: CubeState, b: CubeState): boolean => {
  for (let i = 0; i < STICKERS; i++) if (a[i] !== b[i]) return false;
  return true;
};

/**
 * `count` moves from `seed`, the same on every screen: never the same axis twice in a row, so no
 * move cancels or commutes with the one before it.
 */
export function scrambleMoves(seed: string, count = SCRAMBLE_LENGTH): number[] {
  const moves: number[] = [];
  let lastAxis = -1;
  for (let i = 0; i < count; i++) {
    const faces = [0, 1, 2, 3, 4, 5].filter((f) => AXIS[f] !== lastAxis);
    const f = faces[Math.floor(chance(`${seed}:${i}`) * faces.length) % faces.length]!;
    moves.push(f * 2 + (chance(`${seed}:${i}:p`) < 0.5 ? 1 : 0));
    lastAxis = AXIS[f]!;
  }
  return moves;
}

let cycleSeed: string | null = null;
let cycleCache: number[] = [];
/** The cycle's 12 moves for `seed`: the scramble, then its inverse played back. */
export function cycleMoves(seed: string): readonly number[] {
  if (seed !== cycleSeed) {
    const scramble = scrambleMoves(seed);
    cycleCache = [...scramble, ...[...scramble].reverse().map(inverseMove)];
    cycleSeed = seed;
  }
  return cycleCache;
}

/** The move twist `k` (1-based, any count) makes. */
export const twistMove = (seed: string, k: number): number => cycleMoves(seed)[(k - 1) % CUBE_CYCLE]!;

/** The cube after `k` twists of the cycle from `seed` (twist 12, 24, ... is solved). */
export function stateAt(seed: string, k: number, out: CubeState = new Uint8Array(STICKERS)): CubeState {
  solvedState(out);
  const moves = cycleMoves(seed);
  const done = ((k % CUBE_CYCLE) + CUBE_CYCLE) % CUBE_CYCLE;
  for (let i = 0; i < done; i++) applyMove(out, moves[i]!);
  return out;
}

/**
 * Your next twist of the cube kept under `key` in this browser ("rubik" for the lounge's,
 * "item.cube" for the one you carry): the first twist of a cycle picks a new scramble seed, the
 * rest of the cycle keeps it. The seed and the count go to the room so everyone turns the same layer.
 */
export function nextCubeTwist(key: string, now: number): { seed: string; twists: number } {
  const twists = readPlay<number>(key, 0) + 1;
  const seed = (twists - 1) % CUBE_CYCLE === 0 ? String(now) : readPlay<string>(`${key}.seed`, key);
  writePlay(key, twists);
  writePlay(`${key}.seed`, seed);
  return { seed, twists };
}

/** Your own cube under `key` as last twisted (no animation), for a first draw. */
export const storedTwist = (key: string): { seed: string; twists: number } => ({
  seed: readPlay<string>(`${key}.seed`, key),
  twists: readPlay<number>(key, 0),
});

// ---------------------------------------------------------------------------------------------
// Projection and geometry
// ---------------------------------------------------------------------------------------------

const COS30 = Math.sqrt(3) / 2;
/** Isometric projection of a point in cube units (x right, y up, z towards the front) into `out` [x, y], y down. */
export function project(x: number, y: number, z: number, out: Float32Array | number[], at = 0): void {
  out[at] = (x - z) * COS30;
  out[at + 1] = (x + z) * 0.5 - y;
}
/** The whole cube spans 6 units top to bottom on screen (corners at +-1.5 cube units). */
const SCREEN_HEIGHT = 6;

/** Shade levels: top lighter, the left (front) face darker, the right darker still. */
const LEVELS = 16;
const LIGHT = (() => {
  const v = [0.35, 1, 0.6];
  const len = Math.hypot(v[0]!, v[1]!, v[2]!);
  return v.map((c) => c / len);
})();
const levelOf = (nx: number, ny: number, nz: number): number =>
  Math.round((0.5 + 0.5 * Math.max(0, nx * LIGHT[0]! + ny * LIGHT[1]! + nz * LIGHT[2]!)) * LEVELS);
/** Body plastic as colour 6: a soft charcoal, so the gaps read as seams rather than ink outlines. */
const BODY = "#33343f";
/**
 * The sticker colours per level in the lobby's cel look (figure-kit.ts): flat base colour where the
 * light falls, moving toward the same cool shade ink (not black) as a face turns away, so the far
 * face sits one clear step down instead of going muddy.
 */
const STYLE: string[] = (() => {
  const out: string[] = [];
  for (const hex of [...CUBE_COLOURS, BODY]) {
    const rgb = [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
    for (let l = 0; l <= LEVELS; l++) {
      const k = Math.min(1, Math.max(0, (1 - l / LEVELS) * 0.38));
      const c = (i: number) => Math.round(rgb[i]! + (CEL_INK[i]! - rgb[i]!) * k);
      out.push(`rgb(${c(0)},${c(1)},${c(2)})`);
    }
  }
  return out;
})();
const styleOf = (colour: number, level: number) => STYLE[colour * (LEVELS + 1) + level]!;

/** A sticker's half width (cubie half is 0.5; the rest is the dark gap). */
const STICKER_HALF = 0.43;

/** Projected polygons for one frame of a turn (or the cube at rest). */
type Geometry = {
  /** Number of blocks (1 at rest, 2 while a layer turns), in paint order. */
  blocks: number;
  /** Visible block faces: 4 projected corners each, their block and shade level. */
  faces: number;
  faceQuad: Float32Array;
  faceBlock: Uint8Array;
  faceLevel: Uint8Array;
  /** Per sticker: 4 projected corners, its block, its shade level or -1 when facing away. */
  sticker: Float32Array;
  stickerBlock: Uint8Array;
  stickerLevel: Int8Array;
};

/** Ease for a layer moving on screen: the strong ease-in-out cubic-bezier(0.77, 0, 0.175, 1). */
function bezier(x1: number, y1: number, x2: number, y2: number) {
  const at = (a: number, b: number, t: number) => 3 * a * (1 - t) ** 2 * t + 3 * b * (1 - t) * t * t + t ** 3;
  return (x: number): number => {
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 30; i++) {
      const mid = (lo + hi) / 2;
      if (at(x1, x2, mid) < x) lo = mid;
      else hi = mid;
    }
    return at(y1, y2, (lo + hi) / 2);
  };
}
const EASE = (() => {
  const ease = bezier(0.77, 0, 0.175, 1);
  const out = new Float32Array(TURN_STEPS + 1);
  for (let s = 0; s <= TURN_STEPS; s++) out[s] = ease(s / TURN_STEPS);
  return out;
})();

const corner = [0, 0, 0];
const normal = [0, 0, 0];
/** Rotates the point in `v` by angle (cos `c`, sin `s`) about `axis`, in place. */
function rotate(v: number[], axis: number, c: number, s: number) {
  const [x, y, z] = [v[0]!, v[1]!, v[2]!];
  if (axis === 0) {
    v[1] = y * c - z * s;
    v[2] = y * s + z * c;
  } else if (axis === 1) {
    v[0] = x * c + z * s;
    v[2] = -x * s + z * c;
  } else {
    v[0] = x * c - y * s;
    v[1] = x * s + y * c;
  }
}

/** Geometry of move `m` at `step` of `TURN_STEPS`, or of the cube at rest when `m` is -1. */
function buildGeometry(m: number, step: number): Geometry {
  const g: Geometry = {
    blocks: m < 0 ? 1 : 2,
    faces: 0,
    faceQuad: new Float32Array(12 * 8),
    faceBlock: new Uint8Array(12),
    faceLevel: new Uint8Array(12),
    sticker: new Float32Array(STICKERS * 8),
    stickerBlock: new Uint8Array(STICKERS),
    stickerLevel: new Int8Array(STICKERS),
  };
  const f = m < 0 ? 0 : m >> 1;
  const axis = AXIS[f]!;
  const side = SIDE[f]!;
  const angle = m < 0 ? 0 : turnSign(m) * (Math.PI / 2) * EASE[step]!;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  // The view looks along -(1, 1, 1): the block on the axis' negative side is farther, so it paints first.
  const layerBlock = m < 0 ? 0 : side < 0 ? 0 : 1;
  const restBlock = m < 0 ? 0 : 1 - layerBlock;

  const addBox = (min: number[], max: number[], block: number, turning: boolean) => {
    for (let a = 0; a < 3; a++)
      for (const dir of [-1, 1]) {
        normal[0] = normal[1] = normal[2] = 0;
        normal[a] = dir;
        if (turning) rotate(normal, axis, c, s);
        if (normal[0]! + normal[1]! + normal[2]! <= 1e-6) continue;
        const u = (a + 1) % 3;
        const w = (a + 2) % 3;
        const at = g.faces * 8;
        for (let k = 0; k < 4; k++) {
          corner[a] = dir < 0 ? min[a]! : max[a]!;
          corner[u] = k === 0 || k === 3 ? min[u]! : max[u]!;
          corner[w] = k < 2 ? min[w]! : max[w]!;
          if (turning) rotate(corner, axis, c, s);
          project(corner[0]!, corner[1]!, corner[2]!, g.faceQuad, at + k * 2);
        }
        g.faceBlock[g.faces] = block;
        g.faceLevel[g.faces] = levelOf(normal[0]!, normal[1]!, normal[2]!) - 3;
        g.faces++;
      }
  };
  if (m < 0) addBox([-1.5, -1.5, -1.5], [1.5, 1.5, 1.5], 0, false);
  else {
    const layerMin = [-1.5, -1.5, -1.5];
    const layerMax = [1.5, 1.5, 1.5];
    const restMin = [-1.5, -1.5, -1.5];
    const restMax = [1.5, 1.5, 1.5];
    if (side > 0) {
      layerMin[axis] = 0.5;
      restMax[axis] = 0.5;
    } else {
      layerMax[axis] = -0.5;
      restMin[axis] = -0.5;
    }
    addBox(layerMin, layerMax, layerBlock, true);
    addBox(restMin, restMax, restBlock, false);
  }

  for (let i = 0; i < STICKERS; i++) {
    const face = Math.floor(i / 9);
    const n0 = NORMAL[face]!;
    const r = RIGHT[face]!;
    const d = DOWN[face]!;
    const turning = m >= 0 && POS[i * 3 + axis] === side;
    g.stickerBlock[i] = turning ? layerBlock : restBlock;
    normal[0] = n0[0];
    normal[1] = n0[1];
    normal[2] = n0[2];
    if (turning) rotate(normal, axis, c, s);
    if (normal[0]! + normal[1]! + normal[2]! <= 1e-6) {
      g.stickerLevel[i] = -1;
      continue;
    }
    g.stickerLevel[i] = levelOf(normal[0]!, normal[1]!, normal[2]!);
    for (let k = 0; k < 4; k++) {
      const hr = k === 0 || k === 3 ? -STICKER_HALF : STICKER_HALF;
      const hd = k < 2 ? -STICKER_HALF : STICKER_HALF;
      for (let a = 0; a < 3; a++) corner[a] = POS[i * 3 + a]! + 0.5 * n0[a]! + hr * r[a]! + hd * d[a]!;
      if (turning) rotate(corner, axis, c, s);
      project(corner[0]!, corner[1]!, corner[2]!, g.sticker, i * 8 + k * 2);
    }
  }
  return g;
}

const REST = buildGeometry(-1, 0);
/** Turn geometry, filled in as moves are seen: at most 12 x 61 entries of about 2 KB. */
const turns = new Map<number, Geometry>();
function geometryOf(m: number, step: number): Geometry {
  if (m < 0) return REST;
  const key = m * (TURN_STEPS + 1) + step;
  let g = turns.get(key);
  if (!g) {
    g = buildGeometry(m, step);
    turns.set(key, g);
  }
  return g;
}

/** Projected corners of every visible sticker at rest, for tests and hit checks. */
export const restStickers = (): Float32Array => REST.sticker;
/** A turn's projected sticker corners at `step`, for tests. */
export const turnStickers = (m: number, step: number): Float32Array => geometryOf(m, step).sticker;

const painted = new Uint8Array(STICKERS);
/** A cubie's cap against its sticker, and its plastic. */
const CAP = 1.14;
const CAP_COLOUR = "#30333c";

/** Adds the quad at `at` in `q` to the current path. */
function quad(ctx: Ctx, q: Float32Array, at: number, cx: number, cy: number, scale: number) {
  ctx.moveTo(cx + q[at]! * scale, cy + q[at + 1]! * scale);
  ctx.lineTo(cx + q[at + 2]! * scale, cy + q[at + 3]! * scale);
  ctx.lineTo(cx + q[at + 4]! * scale, cy + q[at + 5]! * scale);
  ctx.lineTo(cx + q[at + 6]! * scale, cy + q[at + 7]! * scale);
  ctx.closePath();
}

/** The same quad grown (`k` over 1) or shrunk about its middle, its corners rounded off. */
function tile(ctx: Ctx, q: Float32Array, at: number, cx: number, cy: number, scale: number, k: number) {
  const mx = (q[at]! + q[at + 4]!) / 2;
  const my = (q[at + 1]! + q[at + 5]!) / 2;
  for (let i = 0; i < 4; i++) {
    const a = at + i * 2;
    const b = at + ((i + 1) % 4) * 2;
    const c = at + ((i + 2) % 4) * 2;
    const ax = mx + (q[a]! - mx) * k;
    const ay = my + (q[a + 1]! - my) * k;
    const bx = mx + (q[b]! - mx) * k;
    const by = my + (q[b + 1]! - my) * k;
    const ex = mx + (q[c]! - mx) * k;
    const ey = my + (q[c + 1]! - my) * k;
    if (i === 0) ctx.moveTo(cx + (ax + (bx - ax) * 0.2) * scale, cy + (ay + (by - ay) * 0.2) * scale);
    ctx.lineTo(cx + (ax + (bx - ax) * 0.8) * scale, cy + (ay + (by - ay) * 0.8) * scale);
    ctx.quadraticCurveTo(
      cx + bx * scale,
      cy + by * scale,
      cx + (bx + (ex - bx) * 0.2) * scale,
      cy + (by + (ey - by) * 0.2) * scale,
    );
  }
  ctx.closePath();
}

/** Paints `g` with sticker colours `state`, centred on (cx, cy), `scale` px per projected unit. */
function paint(ctx: Ctx, g: Geometry, state: CubeState, cx: number, cy: number, scale: number) {
  painted.fill(0);
  for (let b = 0; b < g.blocks; b++) {
    for (let f = 0; f < g.faces; f++) {
      if (g.faceBlock[f] !== b) continue;
      ctx.beginPath();
      quad(ctx, g.faceQuad, f * 8, cx, cy, scale);
      ctx.fillStyle = styleOf(6, g.faceLevel[f]!);
      ctx.fill();
    }
    // Each cubie's own rounded cap of plastic, a gap of shadow left between it and the next.
    ctx.beginPath();
    for (let i = 0; i < STICKERS; i++)
      if (g.stickerLevel[i]! >= 0 && g.stickerBlock[i] === b) tile(ctx, g.sticker, i * 8, cx, cy, scale, CAP);
    ctx.fillStyle = CAP_COLOUR;
    ctx.fill();
    // One path per colour and shade: a block's visible stickers never overlap each other.
    for (let i = 0; i < STICKERS; i++) {
      const level = g.stickerLevel[i]!;
      if (painted[i] || level < 0 || g.stickerBlock[i] !== b) continue;
      const colour = state[i]!;
      ctx.beginPath();
      for (let j = i; j < STICKERS; j++) {
        if (painted[j] || g.stickerBlock[j] !== b || g.stickerLevel[j] !== level || state[j] !== colour) continue;
        tile(ctx, g.sticker, j * 8, cx, cy, scale, 1);
        painted[j] = 1;
      }
      ctx.fillStyle = styleOf(colour, level);
      ctx.fill();
    }
    // Gloss along the edge of every sticker nearest the light.
    ctx.beginPath();
    for (let i = 0; i < STICKERS; i++) {
      if (g.stickerLevel[i]! < 0 || g.stickerBlock[i] !== b) continue;
      const at = i * 8;
      const mx = (g.sticker[at]! + g.sticker[at + 4]!) / 2;
      const my = (g.sticker[at + 1]! + g.sticker[at + 5]!) / 2;
      const x = (k: number) => cx + (mx + (g.sticker[at + k]! - mx) * 0.74) * scale;
      const y = (k: number) => cy + (my + (g.sticker[at + k + 1]! - my) * 0.74) * scale;
      ctx.moveTo(x(0) + (x(6) - x(0)) * 0.3, y(0) + (y(6) - y(0)) * 0.3);
      ctx.lineTo(x(0), y(0));
      ctx.lineTo(x(0) + (x(2) - x(0)) * 0.42, y(0) + (y(2) - y(0)) * 0.42);
    }
    ctx.strokeStyle = "rgba(255,255,255,0.5)";
    ctx.lineWidth = scale * 0.05;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.stroke();
  }
}

/** Draws `state` at rest, `size` tall (canvas units), centred on (cx, cy). */
export function drawCubeState(ctx: Ctx, state: CubeState, cx: number, cy: number, size: number): void {
  paint(ctx, REST, state, cx, cy, size / SCREEN_HEIGHT);
}

function surface(px: number): Surface | null {
  try {
    if (typeof OffscreenCanvas !== "undefined") return new OffscreenCanvas(px, px);
    if (typeof document !== "undefined") {
      const canvas = document.createElement("canvas");
      canvas.width = px;
      canvas.height = px;
      return canvas;
    }
  } catch {
    // No canvas: drawn as vectors instead.
  }
  return null;
}

/** Room for the corners of a turning layer around the cube's own box. */
const SPRITE_PAD = 1.1;

/**
 * One cube on screen: its state, the twist turning now and a sprite of it at rest. Keep one per
 * place a cube shows (an object, a person's hand, a panel).
 */
export class RubikCube {
  /** The committed state (after the last twist). */
  readonly state: CubeState = solvedState();
  /** The state the turning layer starts from. */
  private readonly from: CubeState = solvedState();
  private move = -1;
  private at = -Infinity;
  private version = 0;
  private sprite: Surface | null = null;
  private spriteCtx: Ctx | null = null;
  private spritePx = 0;
  private spriteVersion = -1;
  private noSprite = false;
  seed = "";
  twists = 0;

  /**
   * Shows twist `k` of the cycle from `seed`. With `now` the layer turns into place from the state
   * before; without it the cube jumps straight there (first sight, a reload).
   */
  setTwist(seed: string, k: number, now?: number): void {
    if (seed === this.seed && k === this.twists) return;
    this.seed = seed;
    this.twists = k;
    stateAt(seed, k, this.state);
    this.version++;
    if (now === undefined || k <= 0) {
      this.move = -1;
      return;
    }
    stateAt(seed, k - 1, this.from);
    this.move = twistMove(seed, k);
    this.at = now;
  }

  solved(): boolean {
    return isSolved(this.state);
  }

  /** A layer is mid-turn (never under reduced motion: the turn is instant). */
  turning(now: number, reduced: boolean): boolean {
    return !reduced && this.move >= 0 && now >= this.at && now - this.at < TURN_MS;
  }

  /** Vector paint, every time (for a panel canvas that only repaints on change). */
  paint(ctx: Ctx, cx: number, cy: number, size: number, now: number, reduced: boolean): void {
    if (this.turning(now, reduced)) {
      const step = Math.min(TURN_STEPS, Math.round(((now - this.at) / TURN_MS) * TURN_STEPS));
      paint(ctx, geometryOf(this.move, step), this.from, cx, cy, size / SCREEN_HEIGHT);
    } else paint(ctx, REST, this.state, cx, cy, size / SCREEN_HEIGHT);
  }

  /**
   * Draws the cube `size` tall centred on (cx, cy): live while a layer turns, else a sprite drawn
   * `pxPerUnit` device pixels per canvas unit (rebuilt only when the state or the density changes).
   */
  draw(ctx: Ctx, cx: number, cy: number, size: number, now: number, reduced: boolean, pxPerUnit = 4): void {
    if (this.turning(now, reduced) || this.noSprite) {
      this.paint(ctx, cx, cy, size, now, reduced);
      return;
    }
    const box = size * SPRITE_PAD;
    // Density in steps of 16 px, so a camera zoom does not rebuild the sprite every frame.
    const px = Math.min(512, Math.max(16, Math.ceil((box * pxPerUnit) / 16) * 16));
    if (!this.sprite || this.spritePx !== px) {
      this.sprite = surface(px);
      this.spriteCtx = (this.sprite?.getContext("2d") as Ctx | null | undefined) ?? null;
      this.spritePx = px;
      this.spriteVersion = -1;
      if (!this.spriteCtx) {
        this.noSprite = true;
        this.paint(ctx, cx, cy, size, now, reduced);
        return;
      }
    }
    if (this.spriteVersion !== this.version) {
      const sctx = this.spriteCtx!;
      sctx.clearRect(0, 0, px, px);
      paint(sctx, REST, this.state, px / 2, px / 2, px / SPRITE_PAD / SCREEN_HEIGHT);
      this.spriteVersion = this.version;
    }
    ctx.drawImage(this.sprite!, cx - box / 2, cy - box / 2, box, box);
  }
}
