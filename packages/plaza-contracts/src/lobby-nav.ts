import type { LobbyRoomDef } from "./lobby.ts";
import { clampToWalk, freeSpot, isBlocked, type Point, type WalkBlock } from "./lobby-motion.ts";

/**
 * Path planning for walks to a point (a tap, a seat, an object, a person). `stepMotion` walks in
 * a straight line and slides along whatever block is in the way; this plans a route round the
 * blocks first, so the walk is a few straight legs that never touch one.
 *
 * It only chooses where to aim. Every leg is still walked by `stepMotion` as `{ tx, ty }` steps,
 * and the server re-walks exactly those steps, so prediction and server agree whatever is planned.
 * The planner keeps a clearance (`NAV_CLEARANCE`) round every block, stricter than the server's
 * own rule (a character's centre may not enter a block, edges are free), so the planned legs
 * never trigger a slide. Where that clearance closes a gap, it plans again with almost none.
 *
 * Routes run through a visibility graph: the corners of the blocks, grown by the clearance, joined
 * wherever a straight line between them is clear. With rectangular blocks in a rectangular room the
 * shortest route only ever bends at such a corner, so this gives the shortest route, already as
 * straight legs. A coarse grid alongside answers what is reachable from where (connected areas), so
 * a goal behind a wall becomes the reachable spot nearest it.
 *
 * Rooms are static data: each room's graphs (and grid, when first needed) are built once and kept (a WeakMap on the room).
 */

type NavRoom = Pick<LobbyRoomDef, "walk"> & { blocks?: readonly WalkBlock[] };

/** Grid spacing in lobby units, at most. Thinner blocks are still seen: every edge is checked against them. */
export const NAV_CELL = 12;
/** Room kept between a planned route and any block, in lobby units. */
export const NAV_CLEARANCE = 12;
/** The clearance used when `NAV_CLEARANCE` closes the way: just enough to stay off block edges. */
const TIGHT_CLEARANCE = 0.5;
/** Within this of a corner, the aim starts sliding onto the next leg, so the turn is a curve, not a pivot. */
export const NAV_EASE = 16;
/** Drifted this far off the current leg (pushed, corrected by the server): plan again. */
export const NAV_OFF_ROUTE = 32;
/** The goal moved this far (a person walking off): plan again. Less, and only the last leg is moved. */
export const NAV_GOAL_MOVED = 24;
/** No movement for this long while a route is active: plan again from where you stand. */
export const NAV_STUCK_MS = 400;
/** Stuck plans in a row before the walk is given up. */
const NAV_MAX_REPLANS = 2;

const EPS = 1e-9;

type Rect = { x0: number; y0: number; x1: number; y1: number };

const grow = (blocks: readonly WalkBlock[], margin: number): Rect[] =>
  blocks.map((b) => ({
    x0: b.x - margin + EPS,
    y0: b.y - margin + EPS,
    x1: b.x + b.w + margin - EPS,
    y1: b.y + b.h + margin - EPS,
  }));

const inside = (r: Rect, p: Point) => p.x > r.x0 && p.x < r.x1 && p.y > r.y0 && p.y < r.y1;

/** Whether segment a-b crosses the inside of `r` (Liang-Barsky clip; running along an edge is free). */
function crosses(r: Rect, a: Point, b: Point): boolean {
  if (Math.max(a.x, b.x) <= r.x0 || Math.min(a.x, b.x) >= r.x1) return false;
  if (Math.max(a.y, b.y) <= r.y0 || Math.min(a.y, b.y) >= r.y1) return false;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  let t0 = 0;
  let t1 = 1;
  const clip = (p: number, q: number): boolean => {
    if (p === 0) return q > 0;
    const t = q / p;
    if (p < 0) {
      if (t >= t1) return false;
      if (t > t0) t0 = t;
    } else {
      if (t <= t0) return false;
      if (t < t1) t1 = t;
    }
    return true;
  };
  return clip(-dx, a.x - r.x0) && clip(dx, r.x1 - a.x) && clip(-dy, a.y - r.y0) && clip(dy, r.y1 - a.y) && t0 < t1;
}

const clear = (rects: readonly Rect[], a: Point, b: Point) => !rects.some((r) => crosses(r, a, b));

/** Neighbour offsets: four straight, then four diagonal. */
const DC = Int8Array.of(1, -1, 0, 0, 1, -1, 1, -1);
const DR = Int8Array.of(0, 0, 1, -1, 1, 1, -1, -1);

/** The visibility graph at one clearance. */
type Graph = {
  /** Blocks grown by the clearance. */
  rects: Rect[];
  /** The grown blocks' corners that stand on free floor. */
  corners: Point[];
  /** Length of the straight line between corners `i` and `j` at `[i * corners.length + j]`, or -1 when a block is between. */
  links: Float64Array;
};

function buildGraph(room: NavRoom, margin: number): Graph {
  const rects = grow(room.blocks ?? [], margin);
  const { walk } = room;
  // A grown block's inside starts `EPS` in from its corner, so a line to a corner never grazes it.
  const corners = rects
    .flatMap((r) => [
      { x: r.x0 - EPS, y: r.y0 - EPS },
      { x: r.x1 + EPS, y: r.y0 - EPS },
      { x: r.x0 - EPS, y: r.y1 + EPS },
      { x: r.x1 + EPS, y: r.y1 + EPS },
    ])
    .filter(
      (p) =>
        p.x >= walk.minX &&
        p.x <= walk.maxX &&
        p.y >= walk.minY &&
        p.y <= walk.maxY &&
        !rects.some((r) => inside(r, p)),
    );
  const m = corners.length;
  const links = new Float64Array(m * m).fill(-1);
  for (let i = 0; i < m; i++)
    for (let j = i + 1; j < m; j++) {
      const a = corners[i]!;
      const b = corners[j]!;
      if (clear(rects, a, b)) links[i * m + j] = links[j * m + i] = Math.hypot(a.x - b.x, a.y - b.y);
    }
  return { rects, corners, links };
}

/**
 * A coarse grid of the floor, for one question: what can be reached from where. Nodes are at most
 * `NAV_CELL` apart; two neighbours connect when the straight line between them is clear (so a
 * block thinner than a cell still splits them), diagonals only when both straight ways are free.
 */
type Grid = {
  minX: number;
  minY: number;
  sx: number;
  sy: number;
  cols: number;
  rows: number;
  /** 1 where a node is outside every grown block. */
  free: Uint8Array;
  /** Connected area per node (-1: not free). */
  comp: Int32Array;
};

const nodeAt = (grid: Grid, i: number): Point => ({
  x: grid.minX + (i % grid.cols) * grid.sx,
  y: grid.minY + Math.floor(i / grid.cols) * grid.sy,
});

function buildGrid(room: NavRoom, rects: readonly Rect[]): Grid {
  const { walk } = room;
  const width = Math.max(0, walk.maxX - walk.minX);
  const height = Math.max(0, walk.maxY - walk.minY);
  const cols = Math.max(2, Math.ceil(width / NAV_CELL) + 1);
  const rows = Math.max(2, Math.ceil(height / NAV_CELL) + 1);
  const sx = width / (cols - 1);
  const sy = height / (rows - 1);
  const n = cols * rows;
  const free = new Uint8Array(n).fill(1);
  const comp = new Int32Array(n).fill(-1);
  // Nodes within a cell of a grown block: only their links are checked against the blocks.
  const near = new Uint8Array(n);
  for (const r of rects) {
    const c0 = Math.max(0, Math.floor((r.x0 - walk.minX) / (sx || 1)) - 1);
    const c1 = Math.min(cols - 1, Math.ceil((r.x1 - walk.minX) / (sx || 1)) + 1);
    const r0 = Math.max(0, Math.floor((r.y0 - walk.minY) / (sy || 1)) - 1);
    const r1 = Math.min(rows - 1, Math.ceil((r.y1 - walk.minY) / (sy || 1)) + 1);
    for (let row = r0; row <= r1; row++)
      for (let col = c0; col <= c1; col++) {
        const i = row * cols + col;
        near[i] = 1;
        const x = walk.minX + col * sx;
        const y = walk.minY + row * sy;
        if (x > r.x0 && x < r.x1 && y > r.y0 && y < r.y1) free[i] = 0;
      }
  }
  const a = { x: 0, y: 0 };
  const b = { x: 0, y: 0 };
  // Flood fill: a neighbour joins the area when it is free, and the line to it is clear, and (a
  // diagonal) both straight neighbours are free too. Lines are only checked near a block.
  const stack = new Int32Array(n);
  let label = 0;
  for (let s = 0; s < n; s++) {
    if (!free[s] || comp[s] !== -1) continue;
    comp[s] = label;
    let top = 0;
    stack[top++] = s;
    while (top > 0) {
      const i = stack[--top]!;
      const col = i % cols;
      const row = (i - col) / cols;
      for (let d = 0; d < 8; d++) {
        const c = col + DC[d]!;
        const r = row + DR[d]!;
        if (c < 0 || r < 0 || c >= cols || r >= rows) continue;
        const j = r * cols + c;
        if (!free[j] || comp[j] !== -1) continue;
        if (d >= 4 && (!free[row * cols + c] || !free[r * cols + col])) continue;
        if (near[i] || near[j]) {
          a.x = walk.minX + col * sx;
          a.y = walk.minY + row * sy;
          b.x = walk.minX + c * sx;
          b.y = walk.minY + r * sy;
          if (!clear(rects, a, b)) continue;
        }
        comp[j] = label;
        stack[top++] = j;
      }
    }
    label += 1;
  }
  return { minX: walk.minX, minY: walk.minY, sx, sy, cols, rows, free, comp };
}

type Nav = { raw: Rect[]; graphs: Map<number, Graph>; grid: Grid | null };
const navs = new WeakMap<object, Nav>();

function navFor(room: NavRoom): Nav {
  let nav = navs.get(room);
  if (!nav) {
    nav = { raw: grow(room.blocks ?? [], 0), graphs: new Map(), grid: null };
    navs.set(room, nav);
  }
  return nav;
}

function graphFor(room: NavRoom, margin: number): Graph {
  const nav = navFor(room);
  let graph = nav.graphs.get(margin);
  if (!graph) {
    graph = buildGraph(room, margin);
    nav.graphs.set(margin, graph);
  }
  return graph;
}

/** The reachability grid, built the first time a goal cannot be reached (at the tight clearance). */
function gridFor(room: NavRoom): Grid {
  const nav = navFor(room);
  nav.grid ??= buildGrid(room, graphFor(room, TIGHT_CLEARANCE).rects);
  return nav.grid;
}

/**
 * The free node nearest `p` (in area `comp`, or any area when null) with a clear straight line to
 * `p` against `legRects`; failing that, the nearest at all. -1 when the grid has none.
 */
function nearestNode(grid: Grid, p: Point, comp: number | null, legRects: readonly Rect[]): number {
  const { cols, rows } = grid;
  const c = Math.min(cols - 1, Math.max(0, Math.round((p.x - grid.minX) / (grid.sx || 1))));
  const r = Math.min(rows - 1, Math.max(0, Math.round((p.y - grid.minY) / (grid.sy || 1))));
  const step = Math.min(grid.sx || Infinity, grid.sy || Infinity);
  let best = -1;
  let bestD = Infinity;
  let any = -1;
  let anyD = Infinity;
  const maxRing = Math.max(cols, rows);
  for (let ring = 0; ring <= maxRing; ring++) {
    // Every node in this ring is at least this far from `p`.
    const bound = (ring - 1) * step;
    if (best !== -1 && bound > bestD) break;
    if (best === -1 && any !== -1 && bound > anyD + 4 * step) break;
    for (let row = r - ring; row <= r + ring; row++) {
      if (row < 0 || row >= rows) continue;
      const edge = row === r - ring || row === r + ring;
      for (let col = c - ring; col <= c + ring; col += edge ? 1 : 2 * ring || 1) {
        if (col < 0 || col >= cols) continue;
        const i = row * cols + col;
        if (!grid.free[i] || (comp !== null && grid.comp[i] !== comp)) continue;
        const q = nodeAt(grid, i);
        const d = Math.hypot(q.x - p.x, q.y - p.y);
        if (d < anyD || (d === anyD && i < any)) {
          any = i;
          anyD = d;
        }
        if ((d < bestD || (d === bestD && i < best)) && clear(legRects, p, q)) {
          best = i;
          bestD = d;
        }
      }
    }
  }
  return best !== -1 ? best : any;
}

/**
 * Where someone who should stand at `p` can stand: `p` itself, or, inside a solid thing or walled in between
 * some, the nearest floor that is connected to where people come in. For places saved before something was put
 * there, and for anybody set down beside someone else.
 */
export function standingSpot(room: NavRoom & Pick<LobbyRoomDef, "spawn">, p: Point): Point {
  const at = clampToWalk(room, p);
  if (!room.blocks?.length) return at;
  const { spawn } = room;
  const grid = gridFor(room);
  const home = nearestNode(grid, { x: spawn.x + spawn.w / 2, y: spawn.y + spawn.h / 2 }, null, []);
  if (home === -1) return at;
  const comp = grid.comp[home]!;
  if (!isBlocked(room, at)) {
    const near = nearestNode(grid, at, comp, navFor(room).raw);
    const q = near === -1 ? null : nodeAt(grid, near);
    if (q && dist(q, at) <= NAV_CELL * 2 && clear(navFor(room).raw, at, q)) return at;
  }
  const best = nearestNode(grid, at, comp, []);
  return best === -1 ? at : nodeAt(grid, best);
}

const same = (a: Point, b: Point) => Math.abs(a.x - b.x) < 1e-6 && Math.abs(a.y - b.y) < 1e-6;
const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/**
 * What a leg from or to `p` is checked against: the grown blocks, or, when `p` stands inside the
 * clearance (someone by a desk), the blocks themselves, minus any `p` is inside (a layout change:
 * the server lets you walk out).
 */
const legRects = (graph: Graph, raw: readonly Rect[], p: Point): readonly Rect[] =>
  graph.rects.some((r) => inside(r, p)) ? raw.filter((r) => !inside(r, p)) : graph.rects;

/** Shortest route from `from` to `to` through the graph's corners (Dijkstra over a few dozen nodes). Null: none. */
function route(graph: Graph, raw: readonly Rect[], from: Point, to: Point): Point[] | null {
  const { corners, links } = graph;
  const m = corners.length;
  const fromRects = legRects(graph, raw, from);
  const toRects = legRects(graph, raw, to);
  if (clear(fromRects, from, to) && clear(toRects, from, to)) return [to];
  // Nodes: corners 0..m-1, then `from` (m) and `to` (m + 1).
  const n = m + 2;
  const best = new Float64Array(n).fill(Infinity);
  const came = new Int32Array(n).fill(-1);
  const done = new Uint8Array(n);
  const toTo = new Float64Array(m).fill(-1);
  for (let j = 0; j < m; j++) if (clear(toRects, corners[j]!, to)) toTo[j] = dist(corners[j]!, to);
  best[m] = 0;
  for (;;) {
    let i = -1;
    for (let k = 0; k < n; k++) if (!done[k] && best[k]! < Infinity && (i === -1 || best[k]! < best[i]!)) i = k;
    if (i === -1 || i === m + 1) break;
    done[i] = 1;
    const relax = (j: number, length: number) => {
      if (length < 0 || done[j]) return;
      const via = best[i]! + length;
      if (via < best[j]!) {
        best[j] = via;
        came[j] = i;
      }
    };
    for (let j = 0; j < m; j++) {
      if (j === i || done[j]) continue;
      if (i === m) relax(j, clear(fromRects, from, corners[j]!) ? dist(from, corners[j]!) : -1);
      else relax(j, links[i * m + j]!);
    }
    if (i !== m) relax(m + 1, toTo[i]!);
  }
  if (came[m + 1] === -1) return null;
  const out: Point[] = [];
  for (let k = m + 1; k !== m; k = came[k]!) out.push(k === m + 1 ? to : corners[k]!);
  return out.reverse();
}

/** The route at the full clearance, else hugging the blocks (a gap the clearance closes). Null: none. */
const routeEither = (room: NavRoom, raw: readonly Rect[], from: Point, to: Point): Point[] | null =>
  route(graphFor(room, NAV_CLEARANCE), raw, from, to) ?? route(graphFor(room, TIGHT_CLEARANCE), raw, from, to);

/**
 * The route from `from` to `to` in `room`, as waypoints to walk to in turn (not counting `from`).
 * The last one is `to` when it can be reached; a goal in a block becomes its nearest free edge
 * (`freeSpot`), and a goal nobody can get to becomes the reachable spot nearest it. Empty when
 * already there. Pure and deterministic; the room's graph is built once and kept. Each leg is
 * clear of every block, so `stepMotion` walks it without a slide.
 */
export function planPath(room: NavRoom, from: Point, to: Point): Point[] {
  const goal = freeSpot(room, to);
  if (same(from, goal)) return [];
  if (!room.blocks?.length) return [goal];
  const { raw } = navFor(room);
  const direct = !isBlocked(room, goal) ? routeEither(room, raw, from, goal) : null;
  if (direct) return direct;
  // Walled off (or a goal in overlapping blocks): the reachable spot nearest it.
  const grid = gridFor(room);
  const startNode = nearestNode(grid, from, null, isBlocked(room, from) ? [] : raw);
  if (startNode === -1) return [goal];
  const end = nodeAt(grid, nearestNode(grid, goal, grid.comp[startNode]!, raw));
  if (same(end, from)) return [];
  // No graph route even so (the grid and the graphs disagree): walk straight and slide, as before.
  return routeEither(room, raw, from, end) ?? [end];
}

/**
 * A walk under way along a planned route. `goal` is the point it was planned for, `path` the
 * waypoints still ahead, `from` where the current leg started.
 */
export type NavRoute = {
  room: object;
  goal: Point;
  path: Point[];
  from: Point;
  /** Where we last moved from, and when: for spotting a walk that stopped. */
  still: Point;
  stillSince: number;
  replans: number;
};

export type NavStep =
  /** Walk toward `aim` this frame. */
  | { kind: "walk"; route: NavRoute; aim: Point }
  /** At the end of the route: `reached` when that is the goal itself, false when it could not be reached. */
  | { kind: "done"; reached: boolean };

const plan = (room: NavRoom, pos: Point, goal: Point, now: number, replans = 0): NavRoute => ({
  room,
  goal: { x: goal.x, y: goal.y },
  path: planPath(room, pos, goal),
  from: { x: pos.x, y: pos.y },
  still: { x: pos.x, y: pos.y },
  stillSince: now,
  replans,
});

/** Distance from `p` to segment a-b. */
function offLeg(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length2 = dx * dx + dy * dy;
  const t = length2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / length2));
  return Math.hypot(p.x - (a.x + dx * t), p.y - (a.y + dy * t));
}

/**
 * One frame of a walk to `goal` from `pos`: plans (or re-plans) the route when needed and says
 * where to aim. Re-plans when the goal moved more than `NAV_GOAL_MOVED`, when you drifted more
 * than `NAV_OFF_ROUTE` off the leg, or when you stood still for `NAV_STUCK_MS`; gives up after
 * `NAV_MAX_REPLANS` stuck plans in a row. Near a corner the aim eases onto the next leg.
 */
export function followRoute(route: NavRoute | null, room: NavRoom, pos: Point, goal: Point, now: number): NavStep {
  const { raw } = navFor(room);
  let r = route;
  if (!r || r.room !== room || dist(r.goal, goal) > NAV_GOAL_MOVED) r = plan(room, pos, goal, now);
  else if (!same(r.goal, goal)) {
    // A goal that moved a little (someone shifting on the spot): move the last leg's end when it
    // was the goal and the new end is still in clear sight; otherwise plan again.
    const target = freeSpot(room, goal);
    const last = r.path.at(-1);
    const legStart = r.path.at(-2) ?? pos;
    if (last && same(last, freeSpot(room, r.goal)) && !isBlocked(room, target) && clear(raw, legStart, target)) {
      r.path[r.path.length - 1] = target;
      r.goal = { x: goal.x, y: goal.y };
    } else r = plan(room, pos, goal, now, r.replans);
  }
  if (dist(pos, r.still) >= 1) {
    r.still = { x: pos.x, y: pos.y };
    r.stillSince = now;
    if (dist(pos, r.from) > NAV_CELL) r.replans = 0;
  } else if (now - r.stillSince >= NAV_STUCK_MS && r.path.length > 0 && dist(pos, r.path.at(-1)!) >= 0.01) {
    if (r.replans >= NAV_MAX_REPLANS) return { kind: "done", reached: false };
    r = plan(room, pos, goal, now, r.replans + 1);
  }
  if (r.path.length > 0 && offLeg(pos, r.from, r.path[0]!) > NAV_OFF_ROUTE) r = plan(room, pos, goal, now, r.replans);
  // Past a corner (or on it): the next leg starts, if it can be walked straight from here.
  while (r.path.length > 1) {
    const w0 = r.path[0]!;
    const w1 = r.path[1]!;
    const d = dist(pos, w0);
    const past = (pos.x - w0.x) * (w1.x - w0.x) + (pos.y - w0.y) * (w1.y - w0.y) > 0;
    if (d >= 0.01 && !(past && d < NAV_EASE && clear(raw, pos, w1))) break;
    r.from = w0;
    r.path.shift();
  }
  const w0 = r.path[0];
  if (!w0 || (r.path.length === 1 && dist(pos, w0) < 0.01)) {
    return {
      kind: "done",
      reached: dist(pos, freeSpot(room, goal)) < 0.01 || dist(pos, clampToWalk(room, goal)) < 0.01,
    };
  }
  const w1 = r.path[1];
  const d = dist(pos, w0);
  if (!w1 || d >= NAV_EASE) return { kind: "walk", route: r, aim: w0 };
  // Easing round the corner: aim a little way down the next leg, further the closer we get.
  const leg = dist(w0, w1);
  const along = Math.min(leg, NAV_EASE - d);
  const eased = { x: w0.x + ((w1.x - w0.x) / leg) * along, y: w0.y + ((w1.y - w0.y) / leg) * along };
  // Only a corner with room to cut: an eased line that would touch a block (a leg hugging one) waits for the corner.
  return { kind: "walk", route: r, aim: clear(raw, pos, eased) ? eased : w0 };
}
