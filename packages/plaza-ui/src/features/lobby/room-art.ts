import { GARAGE_SURFACE, WAREHOUSE_SURFACE, type RoomSurface } from "./room-art-yard";
import { listPaint, play } from "./room-list";
import { onFurniture } from "./room-art-props";
import {
  CAFE_TABLES,
  CURVED_SEATS,
  curveTop,
  TERRACE,
  doorSide,
  isPrivateSeat,
  RESTROOM_IDS,
  roomById,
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
  type Light,
  type Paint,
  type PaintCall,
  type Palette,
} from "./room-art-kit";
import { celShade } from "./cel";
import { bottomDoorway, panelledWall, plaque, sideWalls, topDoorway, tradeMap } from "./prop-walls";
import { paintSeat } from "./prop-seats";
import { bookcase, cafeTable, floorLamp, tableLamp, teaCup, woodTable } from "./prop-appliances";
import { arcadeCabinet, barCounter, counterRadio, cupStack, sideTable, sideboard } from "./prop-furniture";
import { PINE, WALNUT } from "./prop-kit";
import { curvedPlaceKit, workDesk } from "./prop-desk";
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
import { decorCaster, FLAT, castBox, stillShadows, type StillLight } from "./light-bake";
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
import { GROUND_DECOR, GROUND_GRADE, GROUND_PALETTES, GROUND_WALL_FEATURES, paintLobby } from "./room-art-rooms";
import { MUSHOLLA_GRADE, MUSHOLLA_PALETTE, paintMusholla, wudhuStool } from "./room-art-musholla";
import { paintRestroom, RESTROOM_PALETTES } from "./room-art-restroom";
import { ANNEX_DECOR, ANNEX_GRADE, ANNEX_PALETTES, ANNEX_WALL_FEATURES } from "./room-art-annex";
import { isNudgy } from "./nudge-kinds";
import { paintFinish } from "./room-finish";
import { paintFireDoor, paintFireSide, paintStairwell } from "./stairs-art";
import { snakePlanter } from "./room-art-site";
import { paintTerrace, TERRACE_SKY } from "./room-art-terrace";
import { dashCarpet, dottedGlass, floorNumber, hoseBox, servingHatch, slatTable } from "./prop-office";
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
  // White marble underfoot and on the wall, as in the office's entrance hall.
  hallway: { floorA: "#e8e7e4", floorB: "#dcdbd8", wall: "#dfdedb", wallTrim: "#8f8b87", window: "#d8ecf7" },
  lounge: { floorA: "#c99a68", floorB: "#bb8c5e", wall: "#e7e6e2", wallTrim: "#8f959b", window: "#bfe3f5" },
  library: { floorA: "#b98a5a", floorB: "#ad7f51", wall: "#6d4a33", wallTrim: "#432c1e", window: "#f4e4b8" },
  // The canteen: cream tiles and white walls.
  cafe: { floorA: "#ebe3d3", floorB: "#ddd2be", wall: "#eceae5", wallTrim: "#8f9296", window: "#e3f1f6" },
  ...WORLD_PALETTES,
  ...GROUND_PALETTES,
  ...ANNEX_PALETTES,
  musholla: MUSHOLLA_PALETTE,
  ...RESTROOM_PALETTES,
  // Bare concrete.
  stairwell: { floorA: "#b4b3ae", floorB: "#aaa9a4", wall: "#c4c3be", wallTrim: "#8a8983", window: "#d5dde2" },
};

/** Floors that shine: a sunny window is mirrored in them (light-bake.ts). */
export const GLOSSY_FLOORS: ReadonlySet<LobbyRoomId> = new Set([
  "hallway",
  "cafe",
  "pantry",
  "warehouse",
  ...RESTROOM_IDS,
]);

/** Each room's own colour grade, laid over the whole room: warm wood rooms, cool work rooms. */
const GRADE: Partial<Record<LobbyRoomId, [string, number]>> = {
  hallway: ["#ffe2bd", 0.04],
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
  lounge: [
    [590, 770],
    [905, 1060],
    [1180, 1214],
  ],
  cafe: [[360, 720]],
  ...WORLD_WALL_FEATURES,
  ...GROUND_WALL_FEATURES,
  ...ANNEX_WALL_FEATURES,
  // The musholla has no windows: its back wall is the mihrab, the shelf, the clock and the boards.
  musholla: [[0, 1088]],
};
/** Rooms without windows: the library has shelves along its wall, the hallway its doors. */
const NO_WINDOWS: ReadonlySet<LobbyRoomId> = new Set(["stairwell", "library", "hallway", ...RESTROOM_IDS]);
/** Rooms with curtains beside their windows. */
export const CURTAINS: Partial<Record<LobbyRoomId, string>> = { lounge: "#5f8f8c", rest: "#8b7fe0" };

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
/** `open`: no window at all but the open air over a railing (the cafe's terrace), which its room's decor frames. */
type WindowRect = { x: number; y: number; w: number; h: number; open?: boolean };
/** A room never changes after load, and the frame loop asks for its windows several times a frame. */
const WINDOWS = new WeakMap<LobbyRoomDef, readonly WindowRect[]>();
function computeWindows(room: LobbyRoomDef): WindowRect[] {
  if (NO_WINDOWS.has(room.id) || OUTDOOR.has(room.id)) return [];
  const taken = wallTaken(room, room.walk.minY - 26);
  const out: WindowRect[] = [];
  const inside = room.id === "cafe" ? TERRACE.x : room.size.width;
  for (let x = 80; x < inside - 80; x += 200)
    if (!taken.some(([from, to]) => x + 72 > from && x < to)) out.push({ x, y: 12, w: 72, h: 34 });
  if (room.id === "cafe") out.push(...TERRACE_SKY);
  // The blinds' own window, which the wall keeps clear for them.
  for (const object of room.objects)
    if (object.bind === "blinds") out.push({ x: object.x, y: object.y, w: object.w, h: object.h });
  return out;
}

/** Whether the time of day reaches the room: outdoors, or through windows. Others keep steady light. */
export const roomHasSky = (room: LobbyRoomDef): boolean => OUTDOOR.has(room.id) || windowsOf(room).length > 0;
/** Whether the room's still art follows the time of day: also the parking, open at its sides, which has no window to look out of. */
export const roomHasDay = (room: LobbyRoomDef): boolean => roomHasSky(room) || room.id === "garage";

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
  if (seat.id.startsWith("rug-") || isPrivateSeat(seat)) return [];
  if (seat.kind === "podium") return [];
  const height = seatHeight(seat.kind);
  // Drawn up to its desk, only its back stands free.
  const chair = { x: seat.x - 12, y: seat.y - 8, w: 24, h: seat.kind === "desk" ? DESK_FRONT_GAP + 8 : 22 };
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

/** How far below a front-facing desk chair its desk top starts: the sitter's knees are under it, the keys in arm's reach. */
const DESK_FRONT_GAP = 4;
/**
 * A desk's upper edge for the chair at `seat`: above the chair for a sitter facing up, below it for
 * one facing down (v2.43: desks face the room, so the sitter is seen from the front). The two
 * spans line up when a chair moves `DESK_FRONT_GAP + 58` up from its old place (the office).
 */
export const deskTop = (seat: Pick<Seat, "y" | "facing">): number =>
  seat.facing === "down" ? seat.y + DESK_FRONT_GAP : seat.y - 58;

function seatFurniture(p: Paint, seat: Seat, room: LobbyRoomDef, index: number) {
  // The musholla's seats are sajadah, painted by the room's decor (room-art-musholla.ts).
  // A stall and a urinal are the restroom's decor too.
  if (seat.id.startsWith("rug-") || isPrivateSeat(seat)) return;
  if (room.id === "musholla") return wudhuStool(p, seat.x, seat.y);
  if (!p.rich) return flatSeat(p, seat, room.id, index);
  if (seat.kind === "desk" && CURVED_SEATS.includes(seat)) curvedPlaceKit(p, seat.x, deskTop(seat), index);
  else if (seat.kind === "desk") workDesk(p, seat.x, deskTop(seat), seat.facing === "down", room.id, index);
  // Beds, hammocks and the presenter's spot are painted with the newer rooms.
  const chair = () => {
    if (!paintSeat(p, room, seat)) paintWorldSeat(p, seat, room.id, index);
  };
  // The desk top is over the front half of a chair drawn up to it.
  if (seat.kind === "desk" && seat.facing === "down")
    p.clip((c) => {
      const { y, slope } = deskEdge(seat);
      c.moveTo(seat.x - 40, seat.y - 60);
      c.lineTo(seat.x + 40, seat.y - 60);
      c.lineTo(seat.x + 40, y + slope * 40);
      c.lineTo(seat.x - 40, y - slope * 40);
      c.closePath();
    }, chair);
  else chair();
}

const edge = { y: 0, slope: 0 };
/** The far edge of the desk before a chair facing down, at the chair's middle, and how it slopes there. Reused. */
export function deskEdge({ x, y }: Pick<Seat, "x" | "y">): Readonly<{ y: number; slope: number }> {
  const curved = CURVED_SEATS.some((seat) => seat.x === x && seat.y === y);
  edge.y = curved ? curveTop(x) : deskTop({ y, facing: "down" });
  edge.slope = curved ? (curveTop(x + 12) - curveTop(x - 12)) / 24 : 0;
  return edge;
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

const decor: Record<LobbyRoomId, DecorPainter> = {
  hallway(p, room) {
    // The reception lobby (v2.35): see room-art-ground.ts.
    paintLobby(p, room);
  },
  lounge(p) {
    // The rug and coffee table, the fireplace, the arcade, the board-game table, bean bags, plants.
    dashCarpet(p, { x: 134, y: 158, w: 332, h: 210 }, "#39434d", ["#2f8d8b", "#a7adb2", "#c0463f"]);
    // The TV's media bench, the player on it.
    sideboard(p, 216, 82, 168, 31, WALNUT);
    p.box(272, 84, 34, 6, "#24272c", 1.4);
    p.box(272, 84, 34, 3.6, "#3f4650", 1.4);
    p.ellipse(301, 87.8, 0.9, 0.9, "#5fe39a");
    slatTable(p, 230, 240, 140, 50);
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
    // A reading lamp by the armchair and a map of the sea lanes beside the chimney breast.
    floorLamp(p, 830, 264, 70);
    p.glow(830, 234, 80, WARM, 0.42, 0.7);
    tradeMap(p, { x: 780, y: 9, w: 72, h: 46 }, "");
    // The glass with its rows of colored dots, and the red hose box, as by the real stairs.
    dottedGlass(p, { x: 912, y: 8, w: 142, h: 54 });
    hoseBox(p, 1184, 14);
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
    plaque(p, { x: 990, y: 34, w: 76, h: 18 }, "QUIET, PLEASE", "#3f5a45");
    plant(p, 900, 110);
    plant(p, 1070, 110);
    plant(p, 200, 640);
    plant(p, 1060, 700);
  },
  cafe(p, room) {
    // The counter with its radio (the coffee machine on it is an object), a menu board, six tables and a booth.
    // The canteen's serving hatch over the counter's end, and the floor's number on its wood panel.
    servingHatch(p, { x: 372, y: 14, w: 104, h: 40 });
    floorNumber(p, { x: 516, y: 9, w: 36, h: 48 }, "3");
    barCounter(p, 40, 103, 420, 47);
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
    plant(p, 972, 110);
    plant(p, 40, 690);
    plant(p, 972, 690);
    paintTerrace(p, room);
  },
  ...WORLD_DECOR,
  ...GROUND_DECOR,
  ...ANNEX_DECOR,
  musholla: (p, room) => paintMusholla(p, room),
  stairwell: (p, room) => paintStairwell(p, room),
  "restroom-men": (p, room) => paintRestroom(p, room),
  "restroom-women": (p, room) => paintRestroom(p, room),
};

// ---------------------------------------------------------------------------------------------
// Floors, walls, doors and windows (rich build)
// ---------------------------------------------------------------------------------------------

/** Rooms whose bare floor and wall have a painter of their own; every other room has a finish (room-finish.ts). */
const SURFACES: Partial<Record<LobbyRoomId, RoomSurface>> = { garage: GARAGE_SURFACE, warehouse: WAREHOUSE_SURFACE };

function floor(p: Paint, room: LobbyRoomDef, palette: Palette, top: number) {
  const own = SURFACES[room.id];
  if (own) return own.floor(p, room, top);
  const { width, height } = room.size;
  const h = height - top;
  const s = p.scale;
  const X = (v: number) => snap(v, s);
  const line = Math.max(1, Math.round(1.2 * s)) / s;
  // Flat slabs, each a faintly different tone, with saw-cut joints on whole pixels.
  const base = mix(palette.floorA, palette.floorB, 0.4);
  p.rect(0, top, width, h, base);
  for (let y = top, j = 0; y < height; y += 128, j++)
    for (let x = 0, i = 0; x < width; x += 128, i++)
      if (hash(i, j + 30) > 0.6) p.rect(X(x), X(y), 128, Math.min(128, height - y), shade(base, -0.025));
  for (let x = 128; x < width; x += 128) p.rect(X(x), top, line, h, "rgba(60,60,60,0.22)");
  for (let y = top + 128; y < height; y += 128) p.rect(0, X(y), width, line, "rgba(60,60,60,0.22)");
}

function wall(p: Paint, room: LobbyRoomDef, palette: Palette, wallBottom: number) {
  const own = SURFACES[room.id];
  if (own) return own.wall(p, room, wallBottom);
  const { width, height } = room.size;
  panelledWall(p, width, wallBottom, palette.wall, palette.wallTrim);
  // The wall's hard shadow on the floor, and down the side walls.
  p.rect(0, wallBottom, width, 12, "rgba(36,22,60,0.16)");
  sideWalls(p, width, wallBottom - 4, height, palette.wallTrim);
  for (const x of [14, width - 24]) p.rect(x, wallBottom, 10, height, "rgba(36,22,60,0.12)");
}

/** A window's frame, sill and (in some rooms) curtains. The sky in it is drawn live (world-fx.ts). */
function windowFrame(p: Paint, room: LobbyRoomDef, palette: Palette, x: number, w: number) {
  // A painted casing with a lit edge, the sash set back in it, and a sill throwing its shade on the wall.
  const casing = mix(palette.wallTrim, "#ffffff", 0.42);
  p.shadow(x - 3, 8, w + 6, 40, 3);
  p.box(x - 3, 9, w + 6, 39, celShade(casing, 0.3), 2);
  p.box(x - 3, 9, w + 5, 38, casing, 2);
  p.rect(x - 2, 9.6, w + 3, 1, "rgba(255,255,255,0.45)");
  p.box(x + 1.6, 13.4, w - 3.2, 31, celShade(casing, 0.44), 1);
  p.box(x + 2.8, 14.8, w - 4.4, 29, shade(casing, 0.05), 1);
  p.rect(x + 4, 16, w - 8, 26, palette.window);
  p.rect(x + 34, 16, 4, 26, casing);
  p.box(x - 6, 50, w + 13, 2.4, "rgba(36,22,60,0.22)", 1);
  p.box(x - 7, 45, w + 14, 6, celShade("#f1ebdf", 0.26), 1.4);
  p.box(x - 7, 45, w + 14, 3.4, "#f6f1e7", 1.4);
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
  topDoorway(p, x, w, wallBottom, palette.wallTrim, roomById(door.to).name);
}

function bottomDoor(p: Paint, palette: Palette, x: number, w: number, height: number) {
  if (!p.rich) {
    p(x - 10, height - 14, w + 20, 14, "#3b3042");
    p(x, height - 26, w, 12, "#8a5a2b");
    return;
  }
  bottomDoorway(p, x, w, height, palette.wallTrim);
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
/** A rectangle of a room's picture, in its device pixels. */
export type PartBox = { x: number; y: number; w: number; h: number };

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
      lampsOn: !roomHasDay(room) || sky.lampsOn,
      shadows,
    });
    p = rich.p;
    flush = rich.flush;
  }
  drawRoom(p, room, shadows);
  if (p.rich) {
    grade(ctx, room);
    flush();
  }
  return canvas;
}

/** What throws shadows while a room is painted: each piece of furniture from its footprint, its own parts not again. */
type Casting = { cast(c: Caster): void; item(body: () => void): void };

/** Everything in the room's still picture, back to front, through `p`. */
function drawRoom(p: Paint, room: LobbyRoomDef, shadows: Casting | null) {
  const palette = PALETTES[room.id];
  const { width, height } = room.size;
  const wallBottom = room.walk.minY - 26;

  if (OUTDOOR.has(room.id)) {
    paintOutdoor(p, room, palette);
  } else {
    if (p.rich) {
      if (!paintFinish(p, room, palette)) {
        floor(p, room, palette, wallBottom);
        wall(p, room, palette, wallBottom);
      }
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
    for (const { x, w, open } of windowsOf(room)) {
      if (open) continue;
      if (room.objects.some((object) => object.bind === "blinds" && object.x === x)) continue;
      windowFrame(p, room, palette, x, w);
    }
    // Doors: an opening in the top wall with a frame and a mat, or a doorway in the bottom wall.
    for (const door of room.doors) {
      const side = doorSide(room, door);
      if (side === "left" || side === "right") {
        paintSideDoor(p, room, door, palette);
        if (door.kind === "fire") paintFireSide(p, room, door);
      } else if (door.kind === "fire") paintFireDoor(p, door, wallBottom);
      else if (side === "top") topDoor(p, palette, door, wallBottom);
      else bottomDoor(p, palette, door.x, door.w, height);
    }
    // A room with no door and no lift still shows where people come in.
    if (room.doors.length === 0 && room.objects.every((object) => object.kind !== "lift"))
      bottomDoor(p, palette, room.spawn.x, room.spawn.w, height);
  }

  decor[room.id](p, room, palette, windowBoxes(room));
  // Each object and seat throws the shadow of its own footprint (light.ts); its painter's shadows are its parts'.
  const cast = (item: { object: RoomObject } | { seat: Seat }, body: () => void) => {
    if (!shadows) return body();
    for (const c of castersOf(room, item, wallBottom)) shadows.cast(c);
    shadows.item(body);
  };
  // Small gadgets stand on desks and tables, so they go on after the furniture.
  // Things that answer whoever passes are drawn live (nudge.ts); here they only throw their shadow.
  const body = (object: RoomObject) => () => (p.rich && isNudgy(object) ? undefined : paintObject(p, object));
  for (const object of room.objects) if (!onFurniture(object)) cast({ object }, body(object));
  room.seats.forEach((seat, i) => cast({ seat }, () => seatFurniture(p, seat, room, i)));
  for (const object of room.objects) if (onFurniture(object)) cast({ object }, body(object));
}

/**
 * The room's still picture written down once for `scale` and the light of `at`, so parts of it can be
 * painted by themselves, each running only the steps that reach it (room-detail.ts). A part is the same
 * picture `paintRoom` makes there.
 */
export function recordRoom(room: LobbyRoomDef, options: { scale: number; at?: number; weather?: Weather }) {
  const { scale } = options;
  const sky = skyAt(options.at ?? Date.now(), options.weather);
  const lit = stillLight(room, sky);
  const look = { scale, light: lightOf(room, sky), lampsOn: !roomHasDay(room) || sky.lampsOn };
  const list = listPaint({ ...look, crown: true });
  drawRoom(list.p, room, {
    cast: (c) => list.step(castBox(lit, c), (_p, _view, _ctx, hooks) => hooks?.cast(c)),
    item: (body) => list.within(body, (play, hooks) => (hooks ? hooks.item(play) : play())),
  });
  return {
    steps: list.steps.length,
    paint(part: PartBox): HTMLCanvasElement {
      const canvas = document.createElement("canvas");
      canvas.width = part.w;
      canvas.height = part.h;
      const ctx = canvas.getContext("2d", { alpha: false });
      if (!ctx) return canvas;
      ctx.fillStyle = "#1c1f26";
      ctx.fillRect(0, 0, part.w, part.h);
      ctx.setTransform(scale, 0, 0, scale, -part.x, -part.y);
      const shadows = stillShadows(ctx, lit);
      const { p, flush } = richPaint(ctx, { ...look, shadows });
      play(list.steps, p, { x: part.x / scale, y: part.y / scale, w: part.w / scale, h: part.h / scale }, ctx, shadows);
      grade(ctx, room);
      flush();
      return canvas;
    },
  };
}
export type RoomRecord = ReturnType<typeof recordRoom>;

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
/** Where the room's plants, trees and reeds stand, as its decor and objects painted them: their front leaves are drawn live. */
export function greensOf(room: LobbyRoomDef): readonly GreenMark[] {
  let found = GREENS.get(room);
  if (!found) {
    const marks: GreenMark[] = [];
    const p = recordingPaint([], true, (kind, x, y) => void marks.push({ kind, x, y }));
    if (OUTDOOR.has(room.id)) paintOutdoor(p, room, PALETTES[room.id]);
    decor[room.id](p, room, PALETTES[room.id], windowBoxes(room));
    for (const object of room.objects) paintObject(p, object);
    GREENS.set(room, (found = marks));
  }
  return found;
}

export type PanelMark = Parameters<NonNullable<Paint["panel"]>>[0];
const PANELS = new WeakMap<LobbyRoomDef, readonly PanelMark[]>();
/** The monitors of the room that face us, as its furniture painted them: their pictures move (screens-live.ts). */
export function panelsOf(room: LobbyRoomDef): readonly PanelMark[] {
  let found = PANELS.get(room);
  if (!found) {
    const marks: PanelMark[] = [];
    const p = recordingPaint([], true, undefined, (mark) => void marks.push(mark));
    decor[room.id](p, room, PALETTES[room.id], windowBoxes(room));
    for (const object of room.objects) paintObject(p, object);
    room.seats.forEach((seat, i) => seatFurniture(p, seat, room, i));
    PANELS.set(room, (found = marks));
  }
  return found;
}

/** Something of the room you can act on: an object, a seat, a door. */
export type RoomItem = { object: RoomObject } | { seat: Seat } | { door: RoomDoor };

/** Paints one of them by itself, as the room layer has it (for its outline, thing-outline.ts). */
export function paintItem(p: Paint, room: LobbyRoomDef, item: RoomItem): void {
  if ("object" in item) return void paintObject(p, item.object);
  if ("seat" in item) return seatFurniture(p, item.seat, room, room.seats.indexOf(item.seat));
  const { door } = item;
  const palette = PALETTES[room.id];
  // A garden gate is part of the hedge round it.
  if (OUTDOOR.has(room.id)) return paintOutdoor(p, room, palette);
  const side = doorSide(room, door);
  if (door.kind === "fire" && side === "top") return paintFireDoor(p, door, wallBottomOf(room));
  if (side === "left" || side === "right") paintSideDoor(p, room, door, palette);
  else if (side === "top") topDoor(p, palette, door, wallBottomOf(room));
  else bottomDoor(p, palette, door.x, door.w, room.size.height);
}

/** Where the top wall meets the floor: wall things are drawn above it. */
export const wallBottomOf = (room: Pick<LobbyRoomDef, "walk">): number => room.walk.minY - 26;

/** The boxes the painted window frames cover (frame, sill and curtains), without the blinds' own window (an object). */
export function windowBoxes(room: LobbyRoomDef): { x: number; y: number; w: number; h: number }[] {
  const curtains = CURTAINS[room.id] !== undefined;
  return windowsOf(room)
    .filter(({ x, open }) => !open && !room.objects.some((object) => object.bind === "blinds" && object.x === x))
    .map(({ x, w }) => (curtains ? { x: x - 12, y: 4, w: w + 24, h: 50 } : { x: x - 6, y: 10, w: w + 12, h: 40 }));
}

/** Paints just the room's decor function (its furniture and wall pieces, no floor, walls, objects or seats). For the wall audit (wall-items.test.ts). */
export function paintDecor(p: Paint, room: LobbyRoomDef): void {
  decor[room.id](p, room, PALETTES[room.id], windowBoxes(room));
}
