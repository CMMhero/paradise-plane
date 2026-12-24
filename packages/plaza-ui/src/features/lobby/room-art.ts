import { onFurniture } from "./room-art-props";
import {
  CAFE_TABLES,
  doorSide,
  LIBRARY_STACKS,
  type LobbyRoomDef,
  type LobbyRoomId,
  type RoomDoor,
  type RoomObject,
  type Seat,
} from "@plaza/contracts";
import {
  flatPaint,
  hash,
  mix,
  OVERHEAD,
  fireplace,
  plant,
  recordingPaint,
  rgba,
  richPaint,
  rug,
  shade,
  SHADOW,
  snap,
  woodFloor,
  type Light,
  type Paint,
  type PaintCall,
  type Palette,
} from "./room-art-kit";
import { celShade } from "./cel";
import { paintSeat } from "./prop-seats";
import { bookcase, cafeTable, espressoMachine, floorLamp, tableLamp, teaCup, woodTable } from "./prop-appliances";
import { arcadeCabinet, barCounter, counterRadio, cupStack, sideTable } from "./prop-furniture";
import { PINE } from "./prop-kit";
import { workDesk } from "./prop-desk";
import type { GreenMark } from "./prop-green";
import {
  baseOf,
  ceilingGrid,
  formOf,
  heightOf,
  lampCast,
  lampFrom,
  onPole,
  panesOf,
  seatHeight,
  sunOf,
  type Cast,
  type Caster,
  type Lamp,
  type Pane,
} from "./light";
import { decorCaster, FLAT, stillShadows, type StillLight } from "./light-bake";
import {
  OUTDOOR,
  paintObject,
  paintOutdoor,
  paintSideDoor,
  paintWorldSeat,
  WORLD_DECOR,
  WORLD_PALETTES,
  WORLD_WALL_FEATURES,
  type DecorPainter,
} from "./room-art-world";
import {
  GROUND_DECOR,
  GROUND_FLOORS,
  GROUND_GRADE,
  GROUND_PALETTES,
  GROUND_WALL_FEATURES,
  paintLobby,
} from "./room-art-rooms";
import { MUSHOLLA_GRADE, MUSHOLLA_PALETTE, paintMusholla } from "./room-art-musholla";
import { ANNEX_DECOR, ANNEX_FLOORS, ANNEX_GRADE, ANNEX_PALETTES, ANNEX_WALL_FEATURES } from "./room-art-annex";
import { snakePlanter } from "./room-art-site";
import { skyAt, type Sky, type Weather } from "./sky";
import { objectReach, topDoorFrames } from "./wall-slots";

/**
 * The still part of each room, painted once. Two builds (see room-art-kit.ts):
 *
 * - rich: what people see, painted at the display scale by the room layer (room-layer.ts) with
 *   soft shapes, shadows that follow the office sun (sky.ts), lamp light and a colour grade, so a
 *   frame still draws the whole room with one `drawImage`.
 * - flat: one pixel per `UNIT` lobby units in solid colours, the old look. Seasonal decor reads its
 *   pixels to find bare floor and wall.
 *
 * Rooms own their colours; they look the same in light and dark themes.
 */
export const UNIT = 2;

const PALETTES: Record<LobbyRoomId, Palette> = {
  // Cream stone tiles and a warm greige wall, like the office's lift lobby.
  hallway: { floorA: "#efe6d6", floorB: "#e4d8c3", wall: "#cbbfae", wallTrim: "#a89a86", window: "#d8ecf7" },
  lounge: { floorA: "#cf9f6b", floorB: "#b8875a", wall: "#6d8fb5", wallTrim: "#4d6d93", window: "#bfe3f5" },
  library: { floorA: "#7d8f70", floorB: "#738566", wall: "#5b3f2c", wallTrim: "#432c1e", window: "#f4e4b8" },
  cafe: { floorA: "#eee3cf", floorB: "#d6c5aa", wall: "#e07a5f", wallTrim: "#b85c45", window: "#fff1c9" },
  ...WORLD_PALETTES,
  ...GROUND_PALETTES,
  ...ANNEX_PALETTES,
  musholla: MUSHOLLA_PALETTE,
};

type FloorStyle = "tiles" | "planks" | "carpet" | "carpetTiles" | "patchwork" | "concrete";
const FLOORS: Record<Exclude<LobbyRoomId, "garden">, FloorStyle> = {
  hallway: "tiles",
  lounge: "planks",
  library: "carpet",
  cafe: "tiles",
  pantry: "tiles",
  rest: "carpet",
  office: "carpetTiles",
  training: "patchwork",
  warehouse: "concrete",
  ...GROUND_FLOORS,
  ...ANNEX_FLOORS,
  musholla: "tiles",
};

/** Floors that shine: a sunny window is mirrored in them (light-bake.ts). */
export const GLOSSY_FLOORS: ReadonlySet<LobbyRoomId> = new Set(["hallway", "cafe", "pantry", "warehouse"]);

/** Each room's own colour grade, laid over the whole room: warm wood rooms, cool work rooms. */
const GRADE: Partial<Record<LobbyRoomId, [string, number]>> = {
  hallway: ["#ffd29a", 0.06],
  lounge: ["#ffc27a", 0.07],
  library: ["#ffb35c", 0.08],
  cafe: ["#ffcf94", 0.06],
  pantry: ["#d6fff2", 0.04],
  rest: ["#6f5bd6", 0.07],
  office: ["#cfe2ff", 0.05],
  training: ["#ffe2b0", 0.03],
  warehouse: ["#bcd3e4", 0.06],
  garden: ["#fff2b0", 0.04],
  ...GROUND_GRADE,
  ...ANNEX_GRADE,
  musholla: MUSHOLLA_GRADE,
};

/**
 * Stretches of wall (x from, x to) taken by the fireplace or the menu board, where no window goes.
 * Objects hung on the wall (screens, lifts) keep their stretch free by themselves (`wallTaken`).
 */
const WALL_FEATURES: Partial<Record<LobbyRoomId, [number, number][]>> = {
  lounge: [[590, 770]],
  cafe: [[560, 720]],
  ...WORLD_WALL_FEATURES,
  ...GROUND_WALL_FEATURES,
  ...ANNEX_WALL_FEATURES,
  // The musholla has no windows: its back wall is the mihrab, the shelf, the clock and the boards.
  musholla: [[0, 1088]],
};
/** Rooms without windows: the library has shelves along its wall, the hallway its doors. */
const NO_WINDOWS: ReadonlySet<LobbyRoomId> = new Set(["library", "hallway"]);
/** Rooms with curtains beside their windows. */
export const CURTAINS: Partial<Record<LobbyRoomId, string>> = { lounge: "#d9776b", cafe: "#f2d06b", rest: "#8b7fe0" };

const wallTaken = (room: LobbyRoomDef, wallBottom: number): [number, number][] => [
  ...(WALL_FEATURES[room.id] ?? []),
  ...room.objects
    .filter((object) => object.y < wallBottom)
    .map(objectReach)
    .map((o): [number, number] => [o.x - 16, o.x + o.w + 16]),
  // A window never cuts into a top door's frame (the warehouse's door to the lobby).
  ...topDoorFrames(room).map((frame): [number, number] => [frame.x - 16, frame.x + frame.w + 16]),
];
/** The room's windows in the top wall (none outdoors, in the library or the hallway). Blinds and light shafts use them too. */
export function windowsOf(room: LobbyRoomDef): readonly WindowRect[] {
  let found = WINDOWS.get(room);
  if (!found) WINDOWS.set(room, (found = computeWindows(room)));
  return found;
}
type WindowRect = { x: number; y: number; w: number; h: number };
/** A room never changes after load, and the frame loop asks for its windows several times a frame. */
const WINDOWS = new WeakMap<LobbyRoomDef, readonly WindowRect[]>();
function computeWindows(room: LobbyRoomDef): WindowRect[] {
  if (NO_WINDOWS.has(room.id) || OUTDOOR.has(room.id)) return [];
  const taken = wallTaken(room, room.walk.minY - 26);
  const out: { x: number; y: number; w: number; h: number }[] = [];
  for (let x = 80; x < room.size.width - 80; x += 200)
    if (!taken.some(([from, to]) => x + 72 > from && x < to)) out.push({ x, y: 12, w: 72, h: 34 });
  // The blinds' own window, which the wall keeps clear for them.
  for (const object of room.objects)
    if (object.bind === "blinds") out.push({ x: object.x, y: object.y, w: object.w, h: object.h });
  return out;
}

/** Whether the time of day reaches the room: outdoors, or through windows. Others keep steady light. */
export const roomHasSky = (room: LobbyRoomDef): boolean => OUTDOOR.has(room.id) || windowsOf(room).length > 0;

/** Where a painter that asks (`p.light`) finds the light: the sun outdoors, else the ceiling lights. */
export function lightOf(room: LobbyRoomDef, sky: Sky): Light {
  if (!OUTDOOR.has(room.id) || sky.sunStrength <= 0.05) return OVERHEAD;
  const sun = sunOf(sky);
  return { dx: sun.x, dy: sun.y, strength: sun.strength };
}

/** What the light model needs to know of a room, read from its data and its painters (never per frame). */
export type LightPlan = {
  /** Panes of the windows, and where their wall meets the floor. */
  panes: readonly Pane[];
  floor: number;
  /** Every lamp the art lights and every glowing thing; ceiling lights where it hangs none. */
  lamps: readonly Lamp[];
  /** Everything that stands on the floor. */
  casters: readonly Caster[];
};

/** Things that glow by themselves and have no lamp light in their art, by kind or bind. */
const GLOWING: Readonly<Record<string, { colour: string; r: number; power: number }>> = {
  tv: { colour: "#8ec5ff", r: 62, power: 0.4 },
  screen: { colour: "#a9d2ff", r: 56, power: 0.3 },
  terminal: { colour: "#8fe0c0", r: 40, power: 0.3 },
  aquarium: { colour: "#6fd3ff", r: 58, power: 0.42 },
  meetingscreen: { colour: "#a9d2ff", r: 90, power: 0.36 },
  coffee: { colour: "#ffb066", r: 26, power: 0.25 },
  microwave: { colour: "#ffb066", r: 24, power: 0.25 },
  fingerprint: { colour: "#63d2f7", r: 26, power: 0.22 },
  facescan: { colour: "#8fd8f2", r: 34, power: 0.28 },
  filter: { colour: "#bfe6f7", r: 40, power: 0.3 },
  espresso: { colour: "#ffd89a", r: 40, power: 0.3 },
};

const LIGHT_PLANS = new WeakMap<LobbyRoomDef, LightPlan>();
export function lightPlan(room: LobbyRoomDef): LightPlan {
  let plan = LIGHT_PLANS.get(room);
  if (!plan) LIGHT_PLANS.set(room, (plan = planLight(room)));
  return plan;
}

function planLight(room: LobbyRoomDef): LightPlan {
  const floor = room.walk.minY - 26;
  const lamps: Lamp[] = [];
  const casters: Caster[] = [];
  const outdoor = OUTDOOR.has(room.id);
  const add = (c: Caster | null) => {
    if (c) casters.push(c);
  };
  const decorBox = (box: Caster["box"], lift: number | undefined, round = false) => {
    if (lift && lift >= FLAT && (outdoor || box.y + box.h > floor + 3)) add(decorCaster(box, lift, round, outdoor));
  };
  const listen = (standing: boolean): Paint => {
    const plain = recordingPaint([]);
    const block = ((x, y, w, h, fill) => {
      if (standing && fill === SHADOW) decorBox({ x: x - 3, y: y - 4, w, h }, 5);
    }) as Paint;
    return Object.assign(block, plain, {
      box: (x, y, w, h, _fill, _r, lift) => standing && decorBox({ x, y, w, h }, lift),
      ellipse: (cx, cy, rx, ry, _fill, lift) =>
        standing && decorBox({ x: cx - rx, y: cy - ry, w: rx * 2, h: ry * 2 }, lift, true),
      shape: (box, _fill, _draw, lift) => standing && decorBox(box, lift),
      shadow: (x, y, w, h, lift = 4) => standing && decorBox({ x, y, w, h }, lift),
      glow: (cx, cy, r, colour, alpha) => void lamps.push(lampFrom(cx, cy, r, colour, alpha)),
    } satisfies Partial<Paint>);
  };
  decor[room.id](listen(true), room, PALETTES[room.id], windowBoxes(room));
  for (const object of room.objects) {
    const before = lamps.length;
    paintObject(listen(false), object);
    for (const c of castersOf(room, { object }, floor)) add(c);
    const glows = GLOWING[object.bind ?? ""] ?? GLOWING[object.kind];
    // A whiteboard and a notice board do not shine.
    const dull = object.variant === "whiteboard" || object.variant === "board";
    if (glows && !dull && lamps.length === before)
      lamps.push({
        ...lampFrom(
          object.x + object.w / 2,
          object.y + object.h * 0.8,
          Math.min(88, glows.r + object.w * 0.2),
          glows.colour,
          glows.power,
        ),
        ceiling: false,
      });
  }
  room.seats.forEach((seat, i) => {
    seatFurniture(listen(false), seat, room, i);
    for (const c of castersOf(room, { seat }, floor)) add(c);
  });
  if (!outdoor && !lamps.some((lamp) => lamp.ceiling)) lamps.push(...ceilingGrid(room));
  return { panes: windowsOf(room).flatMap((win) => panesOf(win, floor)), floor, lamps, casters };
}

/** The shadows one object or seat throws, from its own footprint and the height of its kind. */
function castersOf(room: LobbyRoomDef, item: { object: RoomObject } | { seat: Seat }, floor: number): Caster[] {
  const wall = OUTDOOR.has(room.id) ? -Infinity : floor + 3;
  const stand = (box: Caster["box"], height: number, round = false): Caster[] =>
    height < 3 || box.y + box.h <= wall ? [] : [{ box, base: baseOf(box, height), height, round }];
  if ("object" in item) {
    const { object } = item;
    if (onFurniture(object)) return [];
    const { x, y, w, h } = object;
    const [whole] = stand({ x, y, w, h }, heightOf(object));
    if (!whole) return [];
    if (!onPole(object)) return [{ ...whole, form: formOf(object) }];
    return [{ ...whole, base: { x: x + w * 0.3, y: y + h - w * 0.2, w: w * 0.4, h: w * 0.2 }, round: true }];
  }
  const { seat } = item;
  if (room.id === "musholla") return [];
  if (seat.kind === "podium") return [];
  const height = seatHeight(seat.kind);
  const chair = { x: seat.x - 12, y: seat.y - 8, w: 24, h: 22 };
  if (seat.kind === "desk")
    return [...stand({ x: seat.x - 34, y: deskTop(seat), w: 68, h: 38 }, height), ...stand(chair, 14, true)];
  // Its own art says how big it is, whatever it is drawn as.
  const calls: PaintCall[] = [];
  seatFurniture(recordingPaint(calls), seat, room, room.seats.indexOf(seat));
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const c of calls) {
    if (c.op === "contact" || c.op === "glow" || c.fill === SHADOW) continue;
    x0 = Math.min(x0, c.x);
    y0 = Math.min(y0, c.y);
    x1 = Math.max(x1, c.x + c.w);
    y1 = Math.max(y1, c.y + c.h);
  }
  return x1 - x0 < 8
    ? []
    : stand({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 }, height, x1 - x0 < 34).map((c) => ({
        ...c,
        // Slung in the air, or a plank on legs with a back.
        form: seat.kind === "hammock" ? "table" : seat.kind === "bench" && room.id !== "cafe" ? "bench" : "solid",
      }));
}

/** The still shadows' light: the sun over an outdoor room (an even grey sky without it), the lamps indoors. */
function stillLight(room: LobbyRoomDef, sky: Sky): StillLight {
  const { width, height } = room.size;
  const plan = lightPlan(room);
  if (OUTDOOR.has(room.id)) {
    const sun = sunOf(sky);
    const k = sun.strength;
    const s = Math.min(1, k * 1.6);
    const v: Cast = { x: sun.x * s, y: sun.y * s + 0.28 * (1 - s), strength: 0.45 + 0.55 * k };
    return {
      at: (_x, _y, out) => Object.assign(out, v),
      wall: -Infinity,
      floor: { x: 0, y: 0, w: width, h: height },
      shade: 0.3,
      soft: 6 + (1 - k) * 4,
    };
  }
  return {
    at: (x, y, out) => lampCast(plan.lamps, x, y, 1, out),
    wall: plan.floor,
    floor: { x: 14, y: plan.floor, w: width - 28, h: height - plan.floor },
    shade: 0.27,
    soft: 6,
  };
}

const WARM = "#ffcf7a";

/** How far below a front-facing desk chair its desk top starts. */
const DESK_FRONT_GAP = 24;
/**
 * A desk's upper edge for the chair at `seat`: above the chair for a sitter facing up, below it for
 * one facing down (v2.43: desks face the room, so the sitter is seen from the front). The two
 * spans line up when a chair moves `DESK_FRONT_GAP + 58` up from its old place (the office).
 */
export const deskTop = (seat: Pick<Seat, "y" | "facing">): number =>
  seat.facing === "down" ? seat.y + DESK_FRONT_GAP : seat.y - 58;

function seatFurniture(p: Paint, seat: Seat, room: LobbyRoomDef, index: number) {
  // The musholla's seats are sajadah, painted by the room's decor (room-art-musholla.ts).
  if (room.id === "musholla") return;
  if (!p.rich) return flatSeat(p, seat, room.id, index);
  if (seat.kind === "desk") workDesk(p, seat.x, deskTop(seat), seat.facing === "down", room.id, index);
  // Beds, hammocks and the presenter's spot are painted with the newer rooms.
  if (!paintSeat(p, room, seat)) paintWorldSeat(p, seat, room.id, index);
}

/** The seats' flat build, which seasonal decor reads for bare floor. */
function flatSeat(p: Paint, seat: Seat, room: LobbyRoomId, index: number) {
  const { x, y } = seat;
  switch (seat.kind) {
    case "desk": {
      const front = seat.facing === "down";
      const top = deskTop(seat);
      p(x - 34, top + 6, 68, 6, SHADOW);
      p(x - 34, top, 68, 32, "#a87b51");
      p(x - 14, front ? top + 14 : top + 4, 22, front ? 6 : 16, front ? "#2b2f36" : "#cfd6dc");
      p(x - 12, front ? y - 12 : y - 6, 24, 18, "#5b4636");
      return;
    }
    case "sofa": {
      const colour = room === "lounge" ? "#6688b3" : room === "library" ? "#9a5050" : "#3f8079";
      const dark = shade(colour, -0.1);
      if (seat.facing === "down") {
        p(x - 28, y - 26, 56, 18, dark);
        p(x - 28, y - 10, 56, 18, colour);
      } else if (seat.facing === "up") {
        p(x - 28, y - 4, 56, 16, colour);
        p(x - 28, y + 10, 56, 16, dark);
      } else {
        p(x - 18, y - 24, 36, 44, colour);
        p(seat.facing === "left" ? x + 10 : x - 26, y - 24, 16, 44, dark);
      }
      return;
    }
    case "stool":
      p(x - 12, y - 4, 24, 12, "#c0392b");
      return;
    default:
      paintWorldSeat(p, seat, room, index);
  }
}

/** A wooden table with its things on it: `x`, `y`, `w`, `h` is its top. */
function table(p: Paint, x: number, y: number, w: number, h: number, r = 8) {
  if (p.rich) return woodTable(p, x, y, w, h, PINE, r);
  p(x, y, w, h, "#8a5a2b");
  p(x + 4, y + 4, w - 8, h - 8, "#b07b4f");
}

const bookRows = (p: Paint, x: number, y: number, w: number) => bookcase(p, { x, y, w, h: 64 }, "#6e4b32", 3, x);

/** Timber laid into a tiled floor: plank floor in each box, one thin dark strip round the lot. */
function woodZone(p: Paint, ...areas: { x: number; y: number; w: number; h: number }[]) {
  for (const { x, y, w, h } of areas) p.rect(x - 4, y - 4, w + 8, h + 8, "#8a6240");
  for (const area of areas) {
    if (p.rich) woodFloor(p, area, { a: "#d8b285", b: "#cba271" });
    else p(area.x, area.y, area.w, area.h, "#cba271");
  }
}

/** A low media bench under a TV, `y` its top: an oak top, two doors and an open shelf for the player. */
function mediaBench(p: Paint, x: number, y: number, w: number) {
  p.contact(x + w / 2, y + 29, w * 0.55, 6, 0.3);
  p.box(x, y, w, 28, { v: ["#8a5a35", "#6a4024"] }, 3, 3);
  p.box(x - 1, y - 2, w + 2, 7, { v: ["#c99a68", "#b07b4f"] }, 2);
  const third = w / 3;
  for (const dx of [x + 4, x + third * 2 + 2]) p.box(dx, y + 8, third - 6, 16, "#7a4e2c", 2);
  p.box(x + third + 2, y + 8, third - 4, 16, "#2a1d14", 2);
  p.box(x + third + 10, y + 15, third - 20, 6, "#15181e", 1.5);
}

const decor: Record<LobbyRoomId, DecorPainter> = {
  hallway(p, room) {
    // The reception lobby (v2.35): see room-art-ground.ts.
    paintLobby(p, room);
  },
  lounge(p) {
    // The rug and coffee table, the fireplace, the arcade, the board-game table, bean bags, plants.
    rug(p, 134, 158, 332, 210, ["#b85a50", "#d9776b", "#e8a17a", "#fff0d8"], 18);
    mediaBench(p, 216, 84, 168);
    table(p, 230, 240, 140, 56, 10);
    if (p.rich) {
      p.box(318, 256, 24, 16, "#3c64b1", 2);
      p.rect(319, 257, 2, 14, "#f4efe6");
      p.ellipse(266, 260, 7, 5, "#f4f1ea");
      p.ellipse(266, 259, 5, 3.2, "#5a3018");
    }
    // Hearth rug, then the fireplace (room-art-kit.ts; the live fire is clipped to its firebox).
    rug(p, 552, 176, 256, 142, ["#7a4a2a", "#a86a42", "#c08055", "#f2d08a"], 14);
    fireplace(p);
    // A dark mat under the arcade's stools, a games mat round the board-game table, a play mat for the bean bags.
    rug(p, 928, 176, 256, 70, ["#2a2149", "#3a2f66", "#463a78", "#9ef0ff"], 10);
    rug(p, 196, 566, 208, 150, ["#3f5a4a", "#4f7360", "#5d8570", "#e8f0d8"], 14);
    rug(p, 926, 668, 308, 96, ["#5a4b86", "#6f5fa0", "#8272b5", "#f2e6ff"], 20);
    // Arcade cabinets.
    for (const x of [960, 1024, 1088, 1152]) {
      arcadeCabinet(p, x, 100, 86, x / 64 - 15);
      p.glow(x, 150, 30, "#7ee0ff", 0.18, 0.8);
    }
    // Board-game table with a chess board.
    table(p, 262, 624, 76, 64, 10);
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 3; j++) p.rect(284 + i * 8, 642 + j * 8, 8, 8, (i + j) % 2 ? "#3a3a3a" : "#f4f1ea");
    // A reading lamp by the armchair and a framed print beside the chimney breast.
    floorLamp(p, 830, 264, 70);
    p.glow(830, 234, 80, WARM, 0.42, 0.7);
    p.box(786, 12, 56, 40, { v: ["#3e3328", "#2a221b"] }, 2, 2);
    p.box(790, 16, 48, 32, "#f4ecdb", 1);
    p.box(794, 20, 40, 24, { v: ["#9fc9e0", "#e8d2a0"] }, 1);
    p.shape({ x: 794, y: 30, w: 40, h: 14 }, "#5c7f6a", (c) => {
      c.moveTo(794, 44);
      c.lineTo(794, 36);
      c.quadraticCurveTo(806, 28, 816, 36);
      c.quadraticCurveTo(824, 31, 834, 35);
      c.lineTo(834, 44);
      c.closePath();
    });
    plant(p, 64, 112);
    plant(p, 470, 112);
    plant(p, 1236, 112);
    plant(p, 60, 790);
    plant(p, 1236, 600);
  },
  library(p, room) {
    // Shelves along the wall (the wiki bookshelf object paints its own stretch), a rug under the
    // desks, the study table, the nook's lamps, plants.
    const wiki = room.objects.filter((object) => object.kind === "bookshelf");
    // The last stretch is the plant's.
    for (let x = 40; x < 860; x += 64) if (!wiki.some((o) => x + 56 > o.x && x < o.x + o.w)) bookRows(p, x, 30, 56);
    // The rug reaches past the back row's desks, which sit below their chairs (v2.43).
    rug(p, 50, 150, 492, 382, ["#5a6a50", "#6a7a5f", "#738566", "#d8e0c0"], 16);
    // The study table's rug takes in its stools; the nook's runs along the armchairs and their lamps.
    rug(p, 634, 180, 232, 230, ["#6b4a34", "#80593f", "#8f6748", "#f2dfb8"], 14);
    rug(p, 916, 160, 140, 326, ["#6e3535", "#824242", "#8f4c4a", "#f2d9b0"], 14);
    table(p, 706, 214, 88, 160, 8);
    // The stacks: free-standing shelves, a wooden end panel and a hard shadow under each row.
    for (const { x, y, w } of LIBRARY_STACKS) {
      p.contact(x + w / 2, y + 66, w * 0.54, 7, 0.32);
      p.box(x - 5, y - 4, w + 10, 70, { v: ["#6a4630", "#4f3423"] }, 3, 4);
      for (let i = 0; i < 3; i++) bookRows(p, x + 4 + i * 64, y, 56);
    }
    p.box(728, 240, 16, 10, "#c0392b", 1.5);
    p.box(752, 300, 16, 10, "#2e86c1", 1.5);
    p.box(744, 334, 10, 10, "#f2d06b", 1.5);
    // Reading lamps by the nook: a stand and a glowing shade, lit all day (no windows here).
    for (const y of [256, 366]) {
      if (!p.rich) {
        p(940, y + 12, 30, 30, "#7a5434");
        p(948, y, 14, 14, "#f2d06b");
        continue;
      }
      sideTable(p, 940, y + 12, 30, 34);
      tableLamp(p, 955, y + 18, 11, "#4f7a5e");
      p.glow(955, y + 16, 70, WARM, 0.45, 0.75);
    }
    plant(p, 900, 110);
    plant(p, 1070, 110);
    plant(p, 200, 640);
    plant(p, 1060, 700);
  },
  cafe(p) {
    // The counter with its coffee machine and radio, a menu board, six tables and a booth.
    // The floor turns to timber where people sit; the tiles stay for the counter's queue and the way through.
    woodZone(p, { x: 532, y: 118, w: 412, h: 368 }, { x: 312, y: 242, w: 220, h: 244 });
    barCounter(p, 40, 103, 420, 47);
    if (p.rich) espressoMachine(p, { x: 68, y: 72, w: 40, h: 38 });
    else p.box(70, 84, 34, 24, "#808990", 3);
    cupStack(p, 122, 108, 4);
    cupStack(p, 136, 108, 3);
    p.box(158, 93, 26, 15, "#cf9b34", 2);
    p.box(158, 93, 24, 13.6, "#e8b84a", 2);
    for (const x of [226, 256, 286]) teaCup(p, x, 104, "#f6f3ec", 4);
    counterRadio(p, 380, 82, 40, 25);
    // Menu board with chalk lines.
    p.box(560, 20, 160, 50, { v: ["#36474f", "#263238"] }, 4, 3);
    for (let i = 0; i < 4; i++) p.box(572, 30 + i * 10, 80 + ((i * 17) % 40), 4, "#e9f1f2", 2);
    for (const { x, y } of CAFE_TABLES) {
      if (p.rich) cafeTable(p, x - 22, y - 20, 44, 36);
      else table(p, x - 22, y - 20, 44, 36, 14);
      p.ellipse(x - 9, y - 3, 4.5, 3.6, "#f4f1ea");
      p.ellipse(x - 9, y - 3.5, 3.1, 2.3, "#6a3a1e");
      p.ellipse(x + 9, y + 1, 1.8, 3, "#e9eef0");
    }
    // The booth faces the room over its table (v2.43); its seats paint the sofa itself (prop-seats.ts).
    // Planters stand behind its back.
    for (const x of [62, 178]) snakePlanter(p, x, 470, 110);
    if (!p.rich) p(60, 488, 230, 48, "#3d7a74");
    table(p, 64, 552, 222, 22, 6);
    // Pendant lights over the counter.
    for (const x of [140, 300]) {
      if (!p.rich) break;
      p.ellipse(x, 64, 10, 6, { v: ["#3a3f46", "#1b1f27"] });
      p.glow(x, 118, 80, WARM, 0.32, 0.5);
    }
    plant(p, 980, 110);
    plant(p, 40, 690);
    plant(p, 980, 690);
  },
  ...WORLD_DECOR,
  ...GROUND_DECOR,
  ...ANNEX_DECOR,
  musholla: (p, room) => paintMusholla(p, room),
};

// ---------------------------------------------------------------------------------------------
// Floors, walls, doors and windows (rich build)
// ---------------------------------------------------------------------------------------------

/** The training room's carpet: muted patchwork blocks, as in the real room. */
const PATCHWORK = ["#5f5868", "#6e5058", "#53606a", "#665f55", "#585466", "#735a60", "#56646a", "#4e4c58"];

function floor(p: Paint, room: LobbyRoomDef, palette: Palette, top: number) {
  const { width, height } = room.size;
  const style = FLOORS[room.id as keyof typeof FLOORS] ?? "planks";
  const h = height - top;
  const s = p.scale;
  const X = (v: number) => snap(v, s);
  const line = Math.max(1, Math.round(1.2 * s)) / s;
  switch (style) {
    case "tiles": {
      // Square tiles on a room-wide grid, edges on whole device pixels, a thin grout line between.
      const size = room.id === "pantry" ? 48 : 64;
      p.rect(0, top, width, h, shade(palette.floorB, -0.1));
      for (let y = top, j = 0; y < height; y += size, j++)
        for (let x = 0, i = 0; x < width; x += size, i++) {
          const base = shade((i + j) % 2 ? palette.floorB : palette.floorA, (hash(i, j) - 0.5) * 0.03);
          const x0 = X(x) + line;
          const y0 = X(y) + line;
          const w = X(x + size) - x0;
          const th = X(Math.min(height, y + size)) - y0;
          // A flat tile with a hard shade lip along its bottom edge.
          p.rect(x0, y0, w, th, base);
          p.rect(x0, y0 + th - X(3), w, X(3), celShade(base, 0.1));
        }
      return;
    }
    case "planks":
      p.rect(0, top, width, h, shade(palette.floorB, -0.2));
      woodFloor(p, { x: 0, y: top, w: width, h }, { a: palette.floorA, b: palette.floorB });
      return;
    case "carpet": {
      // One flat colour: the cel look reads a carpet by its colour, not by mottling.
      p.rect(0, top, width, h, mix(palette.floorA, palette.floorB, 0.5));
      return;
    }
    case "carpetTiles": {
      // Grey speckled carpet tiles, the pile turned a quarter on every other tile, faint seams.
      const size = 64;
      for (let y = top, j = 0; y < height; y += size, j++)
        for (let x = 0, i = 0; x < width; x += size, i++) {
          const x0 = X(x);
          const y0 = X(y);
          const w = X(x + size) - x0;
          const th = X(Math.min(height, y + size)) - y0;
          p.rect(x0, y0, w, th, shade((i + j) % 2 ? palette.floorB : palette.floorA, (hash(i, j) - 0.5) * 0.025));
          p.rect(x0, y0, w, 1 / s, "rgba(40,50,60,0.12)");
          p.rect(x0, y0, 1 / s, th, "rgba(40,50,60,0.12)");
        }
      return;
    }
    case "patchwork": {
      // Blocks of muted colour on a room-wide grid, each with a pale stripe, like a modular carpet.
      const size = 64;
      for (let y = top, j = 0; y < height; y += size, j++)
        for (let x = 0, i = 0; x < width; x += size, i++) {
          const x0 = X(x);
          const y0 = X(y);
          const w = X(x + size) - x0;
          const th = X(Math.min(height, y + size)) - y0;
          const colour = PATCHWORK[Math.floor(hash(i, j + 50) * PATCHWORK.length)]!;
          p.rect(x0, y0, w, th, colour);
          const across = hash(i + 7, j) > 0.5;
          const band = X(size * (0.2 + hash(i, j + 3) * 0.5));
          const bw = X(size * 0.16);
          if (across)
            p.rect(
              x0,
              Math.min(y0 + th, y0 + band),
              w,
              Math.max(0, Math.min(bw, th - band)),
              rgba(shade(colour, 0.12), 0.9),
            );
          else p.rect(x0 + band, y0, bw, th, rgba(shade(colour, 0.12), 0.9));
          p.rect(x0, y0, w, 1 / s, "rgba(20,10,20,0.16)");
          p.rect(x0, y0, 1 / s, th, "rgba(20,10,20,0.16)");
        }
      return;
    }
    case "concrete": {
      // Flat slabs, each a faintly different tone, with saw-cut joints on whole pixels.
      const base = mix(palette.floorA, palette.floorB, 0.4);
      p.rect(0, top, width, h, base);
      for (let y = top, j = 0; y < height; y += 128, j++)
        for (let x = 0, i = 0; x < width; x += 128, i++)
          if (hash(i, j + 30) > 0.6) p.rect(X(x), X(y), 128, Math.min(128, height - y), shade(base, -0.025));
      for (let x = 128; x < width; x += 128) p.rect(X(x), top, line, h, "rgba(60,60,60,0.22)");
      for (let y = top + 128; y < height; y += 128) p.rect(0, X(y), width, line, "rgba(60,60,60,0.22)");
      return;
    }
  }
}

function wall(p: Paint, room: LobbyRoomDef, palette: Palette, wallBottom: number) {
  const { width, height } = room.size;
  p.rect(0, 0, width, wallBottom, palette.wall);
  for (let x = 0; x < width; x += 24) p.rect(x, 6, 10, wallBottom - 30, "rgba(255,255,255,0.035)");
  // Crown moulding, wainscot band with panels, and the skirting.
  p.rect(0, 0, width, 6, { v: [shade(palette.wallTrim, -0.1), shade(palette.wallTrim, 0.1)] });
  const wy = wallBottom - 30;
  p.rect(0, wy, width, 30, { v: [shade(palette.wallTrim, 0.12), palette.wallTrim, shade(palette.wallTrim, -0.12)] });
  for (let x = 30; x < width; x += 90) p.box(x, wy + 6, 70, 14, "rgba(0,0,0,0.1)", 3);
  p.rect(0, wallBottom - 5, width, 5, { v: [shade(palette.wallTrim, -0.05), shade(palette.wallTrim, -0.2)] });
  // The wall's hard shadow on the floor, and down the side walls.
  p.rect(0, wallBottom, width, 12, "rgba(36,22,60,0.16)");
  for (const left of [true, false]) {
    const x = left ? 0 : width - 14;
    p.rect(x, wallBottom - 4, 14, height, {
      h: left
        ? [shade(palette.wallTrim, -0.15), shade(palette.wallTrim, 0.08)]
        : [shade(palette.wallTrim, 0.08), shade(palette.wallTrim, -0.15)],
    });
    p.rect(left ? 14 : width - 24, wallBottom, 10, height, "rgba(36,22,60,0.12)");
  }
}

/** A window's frame, sill and (in some rooms) curtains. The sky in it is drawn live (world-fx.ts). */
function windowFrame(p: Paint, room: LobbyRoomDef, palette: Palette, x: number, w: number) {
  p.box(x - 2, 10, w + 4, 38, { v: [shade(palette.wallTrim, 0.1), shade(palette.wallTrim, -0.1)] }, 4, 3);
  p.box(x + 4, 16, w - 8, 26, { v: [palette.window, shade(palette.window, -0.12)] }, 2);
  p.rect(x + 34, 16, 4, 26, palette.wallTrim);
  p.box(x - 6, 44, w + 12, 6, { v: ["#f4efe6", "#c9c1b2"] }, 2);
  const curtain = CURTAINS[room.id];
  if (!curtain || !p.rich) return;
  p.box(x - 12, 4, w + 24, 4, "#8a6a4a", 2);
  for (const right of [false, true]) {
    const cx = right ? x + w - 10 : x - 8;
    p.shape(
      { x: cx, y: 6, w: 18, h: 48 },
      { h: [shade(curtain, -0.08), shade(curtain, 0.08), shade(curtain, -0.12)] },
      (c) => {
        c.moveTo(cx, 6);
        c.lineTo(cx + 18, 6);
        c.quadraticCurveTo(cx + (right ? 8 : 10), 30, cx + (right ? 18 : 12), 54);
        c.lineTo(cx + (right ? 6 : -2), 54);
        c.quadraticCurveTo(cx + 2, 30, cx, 6);
      },
    );
  }
}

function topDoor(p: Paint, palette: Palette, door: RoomDoor, wallBottom: number) {
  const { x, w } = door;
  if (!p.rich) {
    p(x - 8, wallBottom - 92, w + 16, 92, palette.wallTrim);
    p(x, wallBottom - 84, w, 84, "#2b2230");
    p(x, wallBottom, w, 12, "#8a5a2b");
    return;
  }
  p.box(
    x - 10,
    wallBottom - 96,
    w + 20,
    96,
    { v: [shade(palette.wallTrim, 0.15), shade(palette.wallTrim, -0.05)] },
    [16, 16, 0, 0],
    3,
  );
  // A deep doorway, lit from the room beyond, with both doors swung open.
  p.box(x, wallBottom - 86, w, 86, { v: ["#1d1724", "#2b2233", "#5a4636"] }, [10, 10, 0, 0]);
  for (const s of [-1, 1]) {
    const hx = s < 0 ? x + 4 : x + w - 4;
    p.shape({ x: Math.min(hx, hx - s * 18), y: wallBottom - 80, w: 18, h: 80 }, { v: ["#4a3b55", "#3a2e44"] }, (c) => {
      c.moveTo(hx, wallBottom - 80);
      c.lineTo(hx - s * 18, wallBottom - 74);
      c.lineTo(hx - s * 18, wallBottom - 4);
      c.lineTo(hx, wallBottom);
      c.closePath();
    });
    p.ellipse(hx - s * 15, wallBottom - 40, 1.6, 1.6, "#e0b65a");
  }
  p.box(x + 6, wallBottom + 2, w - 12, 14, { v: ["#9a6a3a", "#7a4e26"] }, 4, 2);
  p.stroke("rgba(255,220,160,0.35)", 1, (c) => c.roundRect(x + 10, wallBottom + 5, w - 20, 8, 2), [2, 2]);
}

function bottomDoor(p: Paint, x: number, w: number, height: number) {
  if (!p.rich) {
    p(x - 10, height - 14, w + 20, 14, "#3b3042");
    p(x, height - 26, w, 12, "#8a5a2b");
    return;
  }
  p.box(x - 10, height - 16, w + 20, 16, { v: ["#3b3042", "#1d1724"] }, [6, 6, 0, 0]);
  p.box(x + 4, height - 30, w - 8, 14, { v: ["#9a6a3a", "#7a4e26"] }, 4, 2);
  p.stroke("rgba(255,220,160,0.35)", 1, (c) => c.roundRect(x + 8, height - 27, w - 16, 8, 2), [2, 2]);
}

/**
 * The room's own grade, one flat wash over everything (no vignette: the cel look keeps its
 * colours flat to the edges). The colour of the hour is not baked: world-ambient.ts washes it over
 * the whole frame, people included.
 */
function grade(ctx: CanvasRenderingContext2D, room: LobbyRoomDef) {
  const own = GRADE[room.id];
  if (!own) return;
  ctx.fillStyle = rgba(own[0], own[1]);
  ctx.fillRect(0, 0, room.size.width, room.size.height);
}

export type PaintOptions = {
  /** Device pixels per lobby unit for the rich build (default 0.5, the old canvas size). */
  scale?: number;
  /** The flat build, for reading pixels (season-decor.ts). Always one pixel per `UNIT`. */
  flat?: boolean;
  /** The instant whose office sky lights the room (default now). */
  at?: number;
  weather?: Weather;
};

/** Canvas size in device pixels for a room painted at `scale`. */
export const canvasSize = (room: LobbyRoomDef, scale: number) => ({
  width: Math.max(1, Math.ceil(room.size.width * scale)),
  height: Math.max(1, Math.ceil(room.size.height * scale)),
});

export function paintRoom(room: LobbyRoomDef, options: PaintOptions = {}): HTMLCanvasElement {
  const flat = options.flat ?? false;
  const scale = flat ? 1 / UNIT : (options.scale ?? 1 / UNIT);
  const canvas = document.createElement("canvas");
  const size = canvasSize(room, scale);
  canvas.width = size.width;
  canvas.height = size.height;
  // Opaque, on the ground colour: the frame loop copies it without anything painted underneath.
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) return canvas;
  ctx.fillStyle = "#1c1f26";
  ctx.fillRect(0, 0, size.width, size.height);
  const sky = skyAt(options.at ?? Date.now(), options.weather);
  let p: Paint;
  let flush = () => {};
  let shadows: ReturnType<typeof stillShadows> | null = null;
  if (flat) p = flatPaint(ctx, UNIT);
  else {
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    shadows = stillShadows(ctx, stillLight(room, sky));
    const rich = richPaint(ctx, {
      scale,
      light: lightOf(room, sky),
      lampsOn: !roomHasSky(room) || sky.lampsOn,
      shadows,
    });
    p = rich.p;
    flush = rich.flush;
  }
  const palette = PALETTES[room.id];
  const { width, height } = room.size;
  const wallBottom = room.walk.minY - 26;

  if (OUTDOOR.has(room.id)) {
    paintOutdoor(p, room, palette);
  } else {
    if (p.rich) {
      floor(p, room, palette, wallBottom);
      wall(p, room, palette, wallBottom);
    } else {
      // Floor: planks or tiles, 32 units each, in two colours; wall with trim and side walls.
      for (let y = wallBottom; y < height; y += 32)
        for (let x = 0; x < width; x += 32) {
          const odd = (Math.floor(x / 32) + Math.floor(y / 32)) % 2 === 1;
          p(x, y, 32, 32, odd ? palette.floorB : palette.floorA);
        }
      p(0, 0, width, wallBottom, palette.wall);
      p(0, wallBottom - 8, width, 8, palette.wallTrim);
      p(0, wallBottom, width, 6, SHADOW);
      p(0, wallBottom, 12, height, palette.wallTrim);
      p(width - 12, wallBottom, 12, height, palette.wallTrim);
    }
    for (const { x, w } of windowsOf(room)) {
      if (room.objects.some((object) => object.bind === "blinds" && object.x === x)) continue;
      windowFrame(p, room, palette, x, w);
    }
    // Doors: an opening in the top wall with a frame and a mat, or a doorway in the bottom wall.
    for (const door of room.doors) {
      const side = doorSide(room, door);
      if (side === "left" || side === "right") paintSideDoor(p, room, door, palette);
      else if (side === "top") topDoor(p, palette, door, wallBottom);
      else bottomDoor(p, door.x, door.w, height);
    }
    // A room with no door and no lift still shows where people come in.
    if (room.doors.length === 0 && room.objects.every((object) => object.kind !== "lift"))
      bottomDoor(p, room.spawn.x, room.spawn.w, height);
  }

  decor[room.id](p, room, palette, windowBoxes(room));
  // Each object and seat throws the shadow of its own footprint (light.ts); its painter's shadows are its parts'.
  const cast = (item: { object: RoomObject } | { seat: Seat }, body: () => void) => {
    if (!shadows) return body();
    for (const c of castersOf(room, item, wallBottom)) shadows.cast(c);
    shadows.item(body);
  };
  // Small gadgets stand on desks and tables, so they go on after the furniture.
  for (const object of room.objects) if (!onFurniture(object)) cast({ object }, () => paintObject(p, object));
  room.seats.forEach((seat, i) => cast({ seat }, () => seatFurniture(p, seat, room, i)));
  for (const object of room.objects) if (onFurniture(object)) cast({ object }, () => paintObject(p, object));
  if (p.rich) {
    grade(ctx, room);
    flush();
  }
  return canvas;
}

/**
 * Everything the room's painters put over its bare floor and wall (furniture, wall pieces, objects
 * and seats), as boxes in lobby units, without painting. Seasonal decor keeps clear of these
 * (season-decor.ts). Lamp light pools are left out: they are light, not things.
 */
export function roomFootprints(room: LobbyRoomDef): PaintCall[] {
  const calls: PaintCall[] = [];
  const p = recordingPaint(calls);
  decor[room.id](p, room, PALETTES[room.id], windowBoxes(room));
  // Small gadgets stand on desks and tables, so they go on after the furniture.
  for (const object of room.objects) if (!onFurniture(object)) paintObject(p, object);
  room.seats.forEach((seat, i) => seatFurniture(p, seat, room, i));
  for (const object of room.objects) if (onFurniture(object)) paintObject(p, object);
  return calls.filter((call) => call.op !== "glow");
}

const GREENS = new WeakMap<LobbyRoomDef, readonly GreenMark[]>();
/** Where the room's plants, trees and reeds stand, as its decor painted them: their front leaves are drawn live. */
export function greensOf(room: LobbyRoomDef): readonly GreenMark[] {
  let found = GREENS.get(room);
  if (!found) {
    const marks: GreenMark[] = [];
    decor[room.id](
      recordingPaint([], true, (kind, x, y) => void marks.push({ kind, x, y })),
      room,
      PALETTES[room.id],
      windowBoxes(room),
    );
    GREENS.set(room, (found = marks));
  }
  return found;
}

/** Paints one object or seat of the room by itself, as the room layer has it (for its outline, interact-outline.ts). */
export function paintItem(p: Paint, room: LobbyRoomDef, item: { object: RoomObject } | { seat: Seat }): void {
  if ("object" in item) paintObject(p, item.object);
  else seatFurniture(p, item.seat, room, room.seats.indexOf(item.seat));
}

/** Where the top wall meets the floor: wall things are drawn above it. */
export const wallBottomOf = (room: Pick<LobbyRoomDef, "walk">): number => room.walk.minY - 26;

/** The boxes the painted window frames cover (frame, sill and curtains), without the blinds' own window (an object). */
export function windowBoxes(room: LobbyRoomDef): { x: number; y: number; w: number; h: number }[] {
  const curtains = CURTAINS[room.id] !== undefined;
  return windowsOf(room)
    .filter(({ x }) => !room.objects.some((object) => object.bind === "blinds" && object.x === x))
    .map(({ x, w }) => (curtains ? { x: x - 12, y: 4, w: w + 24, h: 50 } : { x: x - 6, y: 10, w: w + 12, h: 40 }));
}

/** Paints just the room's decor function (its furniture and wall pieces, no floor, walls, objects or seats). For the wall audit (wall-items.test.ts). */
export function paintDecor(p: Paint, room: LobbyRoomDef): void {
  decor[room.id](p, room, PALETTES[room.id], windowBoxes(room));
}
