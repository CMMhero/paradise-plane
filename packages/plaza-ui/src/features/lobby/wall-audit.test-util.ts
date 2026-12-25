import { doorSide, SEASON_IDS, type LobbyRoomDef } from "@plaza/contracts";
import { paintDecor, wallBottomOf, windowBoxes } from "./room-art";
import { recordingPaint, type PaintCall } from "./room-art-kit";
import { onFurniture } from "./room-art-props";
import { paintObject } from "./room-art-world";
import { PROPS, type PropDef } from "./season-props";
import { seasonPlan } from "./season-decor";

/**
 * The wall audit (wall-items.test.ts): every thing on a room's top wall as the box it really
 * paints, so overlapping wall pieces fail loudly.
 *
 * - Objects: the union of what `paintObject` paints (its still art), else the data box (art drawn
 *   live in the object's box: paintings, tip boards, clocks).
 * - Windows and top doors: the frame boxes room-art.ts paints.
 * - Decor: the room's decor function recorded with the call stack, one item per call site in the
 *   room painter (a helper call or a run of inline calls that build one thing), split where a loop
 *   paints separate pieces. Surfaces are left out: wall-wide bands, faint textures, thin stripes.
 * - Season decor: the banner and hung props of every season (`seasonPlan`), at their bounds.
 *
 * Only things whose box reaches above the floor line (`wallBottom`) count. `mounted` is true for a
 * thing wholly on the wall; a thing that stands on the floor and rises in front of the wall (a
 * vending machine, a shelf, a plant) has it false.
 */

export type WallItem = {
  id: string;
  source: "object" | "window" | "door" | "decor" | "season";
  x: number;
  y: number;
  w: number;
  h: number;
  mounted: boolean;
  /** Paint order: higher is painted later, over lower. */
  rank: number;
};

type Box = { x: number; y: number; w: number; h: number };

const union = (boxes: readonly Box[]): Box => {
  const x0 = Math.min(...boxes.map((b) => b.x));
  const y0 = Math.min(...boxes.map((b) => b.y));
  const x1 = Math.max(...boxes.map((b) => b.x + b.w));
  const y1 = Math.max(...boxes.map((b) => b.y + b.h));
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
};

export const overlapArea = (a: Box, b: Box): number =>
  Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) *
  Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

const touches = (a: Box, b: Box, gap = 1): boolean =>
  a.x - gap < b.x + b.w && b.x - gap < a.x + a.w && a.y - gap < b.y + b.h && b.y - gap < a.y + a.h;

const contains = (outer: Box, inner: Box, slack = 3): boolean =>
  inner.x >= outer.x - slack &&
  inner.y >= outer.y - slack &&
  inner.x + inner.w <= outer.x + outer.w + slack &&
  inner.y + inner.h <= outer.y + outer.h + slack;

const alphaOf = (fill: string): number => {
  const m = /rgba\([^)]*,\s*([\d.]+)\)/.exec(fill);
  return m ? Number(m[1]) : 1;
};

/** A part of the wall itself, not a thing on it. */
function isSurface(call: PaintCall, room: LobbyRoomDef): boolean {
  if (call.op === "glow" || call.op === "contact") return true;
  if (call.w >= room.size.width * 0.4) return true;
  if (alphaOf(call.fill) < 0.2) return true;
  // Mullions, slats, posts and cable-ladder rungs: long and at most a few units thick.
  if (Math.min(call.w, call.h) <= 3.5 && Math.max(call.w, call.h) >= 30) return true;
  return false;
}

/** Call sites: the frames between `paintDecor` and the paint call, outermost first. */
function chainOf(stack: string): string[] {
  const frames = stack
    .split("\n")
    .map((line) => /\(?([^\s()]+):(\d+):\d+\)?$/.exec(line.trim()))
    .filter((m): m is RegExpExecArray => m !== null)
    .map((m) => `${m[1]!.split("/").pop()}:${m[2]}`);
  const lines = stack.split("\n");
  const top = lines.findIndex((line) => line.includes("paintDecor"));
  if (top < 0) return frames.reverse();
  // Frames after the "Error" line; keep those inside paintDecor (above it in the stack).
  const inner = lines
    .slice(1, top)
    .map((line) => /\(?([^\s()]+):(\d+):\d+\)?$/.exec(line.trim()))
    .filter((m): m is RegExpExecArray => m !== null)
    .map((m) => `${m[1]!.split("/").pop()}:${m[2]}`);
  return inner.reverse();
}

type Tagged = PaintCall & { chain: string[]; order: number };

function recordDecor(room: LobbyRoomDef): Tagged[] {
  const raw: PaintCall[] = [];
  const tagged: Tagged[] = [];
  const base = recordingPaint(raw);
  const tag = () => {
    while (tagged.length < raw.length)
      tagged.push({ ...raw[tagged.length]!, chain: chainOf(new Error().stack ?? ""), order: tagged.length });
  };
  const wrap =
    (fn: (...args: never[]) => unknown) =>
    (...args: never[]) => {
      const out = fn(...args);
      tag();
      return out;
    };
  const p = Object.assign(wrap(base as never), base);
  for (const key of ["rect", "box", "ellipse", "shape", "contact", "shadow", "glow"] as const)
    Object.assign(p, { [key]: wrap(base[key] as never) });
  const limit = Error.stackTraceLimit;
  Error.stackTraceLimit = 100;
  try {
    paintDecor(p, room);
  } finally {
    Error.stackTraceLimit = limit;
  }
  return tagged;
}

const lineOf = (key: string): [string, number] => {
  const at = key.lastIndexOf(":");
  return [key.slice(0, at), Number(key.slice(at + 1))];
};
/** Two call sites in the same file within `lines` of each other. */
const near = (a: string, b: string, lines: number): boolean => {
  const [fa, la] = lineOf(a);
  const [fb, lb] = lineOf(b);
  return fa === fb && Math.abs(la - lb) <= lines;
};

/** The decor's things on the wall: grouped by call site, split into separate pieces, surfaces dropped. */
function decorItems(room: LobbyRoomDef, wallBottom: number): WallItem[] {
  const calls = recordDecor(room);
  // Descend while every call goes through the same single call site (a wrapper that only delegates).
  let depth = 0;
  for (;;) {
    const sites = new Set(calls.map((c) => c.chain[depth]));
    if (sites.size !== 1 || calls.some((c) => c.chain.length <= depth + 1)) break;
    depth += 1;
  }
  const groups = new Map<string, Tagged[]>();
  for (const call of calls) {
    if (isSurface(call, room)) continue;
    const key = call.chain[depth] ?? "?";
    groups.set(key, [...(groups.get(key) ?? []), call]);
  }
  // Split a call site into connected pieces (a loop painting several posters).
  type Piece = { key: string; box: Box; order: number };
  const pieces: Piece[] = [];
  for (const [key, group] of groups) {
    const parts: Tagged[][] = [];
    for (const call of group) {
      const hits = parts.filter((part) => part.some((c) => touches(c, call)));
      const merged = [call, ...hits.flat()];
      for (const hit of hits) parts.splice(parts.indexOf(hit), 1);
      parts.push(merged);
    }
    for (const part of parts) pieces.push({ key, box: union(part), order: Math.min(...part.map((c) => c.order)) });
  }
  pieces.sort((a, b) => a.order - b.order);
  // Inline runs build one thing over a few statements: a piece inside the one before it (a frame,
  // then its print), or touching it from the very next line (a cylinder, then its valve).
  const items: Piece[] = [];
  for (const piece of pieces) {
    const last = items[items.length - 1];
    if (
      last &&
      ((contains(last.box, piece.box) && near(last.key, piece.key, 10)) ||
        (touches(last.box, piece.box) && near(last.key, piece.key, 1)))
    ) {
      last.box = union([last.box, piece.box]);
      last.key = piece.key;
      continue;
    }
    items.push({ ...piece });
  }
  return (
    items
      // Ceiling fittings (sprinkler heads and hangers) sit on the pipe along the very top.
      .filter((item) => item.box.y < wallBottom - 2 && item.box.y + item.box.h > 14)
      .map((item) => ({
        id: `decor@${Math.round(item.box.x)},${Math.round(item.box.y)}`,
        source: "decor" as const,
        ...item.box,
        mounted: item.box.y + item.box.h <= wallBottom + 2,
        rank: 2 + item.order / 1e6,
      }))
  );
}

/** Objects whose face is drawn every frame over the room layer (world-draw.ts): clocks, screens, TVs. */
const LIVE_KINDS: ReadonlySet<string> = new Set(["clock", "screen", "tv", "meetingscreen", "sharescreen"]);

function objectItems(room: LobbyRoomDef, wallBottom: number): WallItem[] {
  const out: WallItem[] = [];
  room.objects.forEach((object, index) => {
    const calls: PaintCall[] = [];
    paintObject(recordingPaint(calls), object);
    const art = calls.filter((c) => c.op !== "glow" && c.op !== "contact" && c.w > 0 && c.h > 0);
    const box = art.length ? union([...art, ...(LIVE_KINDS.has(object.kind) ? [object] : [])]) : object;
    if (box.y >= wallBottom - 2) return;
    // Painted after the decor, in data order; small things on furniture after the seats; live faces over everything.
    const live = LIVE_KINDS.has(object.kind) || art.length === 0;
    const rank = live ? 100 : (onFurniture(object) ? 5 : 3) + index / 1e3;
    out.push({
      id: `object:${object.id}`,
      source: "object",
      x: box.x,
      y: box.y,
      w: box.w,
      h: box.h,
      mounted: box.y + box.h <= wallBottom + 2,
      rank,
    });
  });
  return out;
}

function frameItems(room: LobbyRoomDef, wallBottom: number): WallItem[] {
  const out: WallItem[] = windowBoxes(room).map((box, i) => ({
    id: `window:${i}`,
    source: "window" as const,
    ...box,
    mounted: true,
    rank: 0,
  }));
  for (const door of room.doors)
    if (doorSide(room, door) === "top")
      out.push({
        id: `door:${door.id}`,
        source: "door",
        // A fire door is a narrow leaf (wall-slots.ts `topDoorFrames`).
        x: door.x - (door.kind === "fire" ? 3 : 10),
        y: wallBottom - 96,
        w: door.w + (door.kind === "fire" ? 6 : 20),
        h: 96,
        mounted: false,
        rank: 1,
      });
  return out;
}

/** Season decor on the wall: the banner and hung props of every season. Swags are cords over the top, left out. */
function seasonItems(room: LobbyRoomDef, wallBottom: number): WallItem[] {
  const out: WallItem[] = [];
  for (const season of SEASON_IDS) {
    const plan = seasonPlan(room, season);
    plan.items.forEach((item, i) => {
      const b = (PROPS[item.prop] as PropDef).bounds;
      const box = { x: item.x + b.x * item.s, y: item.y + b.y * item.s, w: b.w * item.s, h: b.h * item.s };
      if (box.y >= wallBottom - 2 || box.y + box.h > wallBottom + 2) return;
      out.push({ id: `season:${season}:${item.prop}#${i}`, source: "season", ...box, mounted: true, rank: 50 });
    });
  }
  return out;
}

/** Every thing on the room's top wall. */
export function wallItems(room: LobbyRoomDef, options: { season?: boolean } = {}): WallItem[] {
  const wallBottom = wallBottomOf(room);
  const objects = objectItems(room, wallBottom);
  // Decor that paints an object's own art (a tip board the object leaves to the room) is that object.
  const decor = decorItems(room, wallBottom).filter(
    (item) =>
      !room.objects.some(
        (o) =>
          Math.abs(o.x - item.x) <= 4 &&
          Math.abs(o.y - item.y) <= 4 &&
          Math.abs(o.w - item.w) <= 6 &&
          Math.abs(o.h - item.h) <= 6,
      ),
  );
  return [
    ...frameItems(room, wallBottom),
    ...objects,
    ...decor,
    ...(options.season === false ? [] : seasonItems(room, wallBottom)),
  ];
}

export type Clash = { a: WallItem; b: WallItem; area: number; why: "overlap" | "behind" };

/** How far a thing standing in front of the wall may rise over a mounted one: a plant's leaves over a shelf's foot. */
export const STANDING_OVERLAP = 0.25;

/**
 * Pairs of wall things that cover each other.
 *
 * - Two mounted things never may (`overlap`).
 * - A mounted thing and one standing in front of the wall may not either when the standing one
 *   covers more than `STANDING_OVERLAP` of its height (a poster half behind a vending machine). A
 *   smaller overlap is fine if the standing thing is painted later, so it is in front (`behind`
 *   reports the reverse: a clock face drawn live over the plant in front of it).
 * - Two standing things are floor layout, not the wall's business.
 * - Season props only clash with the room's own things (each season is shown alone).
 */
export function wallClashes(items: readonly WallItem[], minArea = 4): Clash[] {
  const out: Clash[] = [];
  for (let i = 0; i < items.length; i++)
    for (let j = i + 1; j < items.length; j++) {
      const a = items[i]!;
      const b = items[j]!;
      if (!a.mounted && !b.mounted) continue;
      if (a.source === "season" && b.source === "season") continue;
      const area = overlapArea(a, b);
      if (area < minArea) continue;
      if (a.mounted && b.mounted) {
        out.push({ a, b, area, why: "overlap" });
        continue;
      }
      const [wall, stand] = a.mounted ? [a, b] : [b, a];
      const rise = Math.min(wall.y + wall.h, stand.y + stand.h) - Math.max(wall.y, stand.y);
      if (rise > wall.h * STANDING_OVERLAP) out.push({ a: wall, b: stand, area, why: "overlap" });
      else if (stand.rank < wall.rank) out.push({ a: wall, b: stand, area, why: "behind" });
    }
  return out;
}

export const describeItem = (item: WallItem): string =>
  `${item.id} [${Math.round(item.x)}..${Math.round(item.x + item.w)} x ${Math.round(item.y)}..${Math.round(item.y + item.h)}]${item.mounted ? "" : " (standing)"}`;
