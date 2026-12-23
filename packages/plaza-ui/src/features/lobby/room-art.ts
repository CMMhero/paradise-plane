import { onFurniture } from "./room-art-props";
import { doorSide, type LobbyRoomDef, type LobbyRoomId, type RoomDoor, type Seat } from "@plaza/contracts";
import {
  flatPaint,
  hash,
  mix,
  OVERHEAD,
  beanBag,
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

/** Floors that shine: the sun through a window leaves a reflection streak on them (world-fx.ts). */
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
const CURTAINS: Partial<Record<LobbyRoomId, string>> = { lounge: "#d9776b", cafe: "#f2d06b", rest: "#8b7fe0" };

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

/** Where the room's shadows fall: away from the sun by day in a room with sky, else straight down from the ceiling lights. */
export function lightOf(room: LobbyRoomDef, sky: Sky): Light {
  if (!roomHasSky(room) || sky.sunStrength <= 0.05) return OVERHEAD;
  const reach = OUTDOOR.has(room.id) ? 1 : 0.55;
  const len = Math.min(1.6, sky.shadowLength) * reach * sky.sunStrength;
  return { dx: sky.sunDir.x * len, dy: 0.7 + len * 0.3, strength: sky.sunStrength };
}

const BOOKS = ["#c0392b", "#2e86c1", "#27ae60", "#f1c40f", "#8e44ad", "#e67e22", "#16a085"];
const WARM = "#ffcf7a";
const BEAN_BAGS = ["#e2b04a", "#e07a5f", "#6fae8a", "#8b7fe0", "#4f9fd6"];

/** How far below a front-facing desk chair its desk top starts. */
const DESK_FRONT_GAP = 24;
/**
 * A desk's upper edge for the chair at `seat`: above the chair for a sitter facing up, below it for
 * one facing down (v2.43: desks face the room, so the sitter is seen from the front). The two
 * spans line up when a chair moves `DESK_FRONT_GAP + 58` up from its old place (the office).
 */
export const deskTop = (seat: Pick<Seat, "y" | "facing">): number =>
  seat.facing === "down" ? seat.y + DESK_FRONT_GAP : seat.y - 58;

function seatFurniture(p: Paint, seat: Seat, room: LobbyRoomId, index: number) {
  // The musholla's seats are sajadah, painted by the room's decor (room-art-musholla.ts).
  if (room === "musholla") return;
  const { x, y } = seat;
  switch (seat.kind) {
    case "desk": {
      const screen = room === "library" ? "#3c64b1" : "#2f7d5b";
      // A sitter facing down has the desk in front of them, below the chair (`deskTop`).
      const front = seat.facing === "down";
      const top = deskTop(seat);
      if (!p.rich) {
        p(x - 34, top + 6, 68, 6, SHADOW);
        p(x - 34, top, 68, 32, "#a87b51");
        p(x - 14, front ? top + 14 : top + 4, 22, front ? 6 : 16, front ? "#2b2f36" : "#cfd6dc");
        p(x - 12, front ? y - 12 : y - 6, 24, 18, "#5b4636");
        return;
      }
      if (room === "office") {
        officeDesk(p, x, y, front);
        return;
      }
      p.contact(x, top + 34, 42, 9, 0.3);
      p.box(x - 34, top, 68, 30, { v: ["#c08e5e", "#a87b51", "#93683f"] }, 4, 6);
      p.box(x - 34, top + 27, 68, 9, { v: ["#8a6240", "#6e4c30"] }, [0, 0, 4, 4]);
      p.stroke("rgba(90,50,20,0.14)", 0.8, (c) => {
        for (const gy of [top + 8, top + 17]) {
          c.moveTo(x - 30, gy);
          c.bezierCurveTo(x - 10, gy + 2, x + 10, gy - 2, x + 30, gy + 1);
        }
      });
      if (front) {
        // Keyboard on the sitter's side, the monitor's back and the lamp on the far edge.
        p.box(x - 14, top + 3, 22, 5, "#e3e6ea", 1.5);
        p.ellipse(x + 13, top + 6, 2.4, 3, "#55585e");
        p.box(x - 15, top + 13, 24, 7, { v: ["#3a3f46", "#22262c"] }, 2, 2);
        p.box(x - 5, top + 19, 8, 4, "#3a3f46", 1);
        p.ellipse(x + 20, top + 22, 5, 2.5, "#55585e");
        p.rect(x + 19, top + 10, 2, 12, "#6b6b6b");
        p.shape({ x: x + 13, y: top + 4, w: 14, h: 8 }, { v: ["#fbe3a0", "#e6b84e"] }, (c) => {
          c.moveTo(x + 15, top + 4);
          c.lineTo(x + 25, top + 4);
          c.lineTo(x + 28, top + 11);
          c.lineTo(x + 12, top + 11);
          c.closePath();
        });
        p.glow(x + 20, top + 12, 40, WARM, 0.32);
      } else {
        // Monitor on a stand, keyboard, and a desk lamp.
        p.box(x - 5, top + 18, 8, 5, "#3a3f46", 1);
        p.box(x - 15, top + 1, 24, 18, "#2b2f36", 3, 2);
        p.box(x - 13, top + 3, 20, 13, { v: [shade(screen, 0.12), shade(screen, -0.1)] }, 2);
        p.rect(x - 11, top + 6, 9, 1.5, "rgba(255,255,255,0.45)");
        p.rect(x - 11, top + 9, 13, 1.5, "rgba(255,255,255,0.3)");
        p.box(x - 14, top + 22, 22, 5, "#e3e6ea", 1.5);
        p.ellipse(x + 17, top + 16, 5, 2.5, "#55585e");
        p.rect(x + 16, top + 2, 2, 14, "#6b6b6b");
        p.shape({ x: x + 10, y: top - 4, w: 14, h: 8 }, { v: ["#fbe3a0", "#e6b84e"] }, (c) => {
          c.moveTo(x + 12, top - 4);
          c.lineTo(x + 22, top - 4);
          c.lineTo(x + 25, top + 3);
          c.lineTo(x + 9, top + 3);
          c.closePath();
        });
        p.glow(x + 17, top + 12, 40, WARM, 0.32);
      }
      // The chair the person sits on: its back behind them, above when they face us.
      p.contact(x, y + 14, 16, 5, 0.3);
      if (front) p.box(x - 11, y - 14, 22, 6, "#3e2f24", 3);
      p.box(x - 12, y - 6, 24, 16, { v: ["#6e5644", "#5b4636", "#47362a"] }, 6, 2);
      if (!front) p.box(x - 11, y + 8, 22, 6, "#3e2f24", 3);
      return;
    }
    case "sofa": {
      const colour = room === "lounge" ? "#6688b3" : room === "library" ? "#9a5050" : "#3f8079";
      const dark = shade(colour, -0.1);
      const light = shade(colour, 0.12);
      if (!p.rich) {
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
      // Bean bags are seats of the sofa kind, in a colour of their own.
      if (seat.id.startsWith("beanbag")) {
        const n = Number.parseInt(seat.id.slice(seat.id.lastIndexOf("-") + 1), 10) || index;
        beanBag(p, x, y, BEAN_BAGS[(n - 1 + BEAN_BAGS.length) % BEAN_BAGS.length]!);
        return;
      }
      if (seat.facing === "down") {
        p.contact(x, y + 12, 38, 10, 0.3);
        p.box(x - 30, y - 28, 60, 22, { v: [light, dark] }, 9, 5);
        p.box(x - 26, y - 12, 52, 21, { v: [light, colour, dark] }, 8);
        p.rect(x - 22, y - 10, 44, 3, "rgba(255,255,255,0.14)");
        for (const ax of [x - 32, x + 20]) p.box(ax, y - 24, 12, 34, { v: [light, dark] }, 6);
      } else if (seat.facing === "up") {
        p.contact(x, y + 26, 38, 9, 0.32);
        p.box(x - 26, y - 6, 52, 20, { v: [light, colour] }, 8);
        p.box(x - 30, y + 8, 60, 19, { v: [light, colour, dark] }, 9, 4);
        p.rect(x - 22, y + 10, 44, 2.5, "rgba(255,255,255,0.18)");
        for (const ax of [x - 32, x + 20]) p.box(ax, y - 8, 12, 34, { v: [light, dark] }, 6);
      } else {
        const back = seat.facing === "left" ? x + 8 : x - 24;
        p.contact(x, y + 22, 28, 9, 0.3);
        p.box(x - 21, y - 26, 42, 48, { v: [light, colour] }, 10, 5);
        p.box(back, y - 28, 16, 52, { h: seat.facing === "left" ? [colour, dark] : [dark, colour] }, 8);
        p.box(x - 21, y - 30, 42, 10, { v: [light, colour] }, 6);
        p.box(x - 21, y + 14, 42, 10, { v: [colour, dark] }, 6);
      }
      return;
    }
    case "stool":
      if (!p.rich) {
        p(x - 12, y - 4, 24, 12, "#c0392b");
        return;
      }
      if (room === "cafe" && !seat.id.startsWith("stool")) {
        cafeChair(p, x, y, seat.facing);
        return;
      }
      p.contact(x, y + 14, 16, 5, 0.32);
      p.box(x - 9, y + 3, 3, 12, "#4a382b", 1.5);
      p.box(x + 6, y + 3, 3, 12, "#4a382b", 1.5);
      p.ellipse(x, y + 1, 13, 8, { v: ["#ef6b5a", "#c0392b", "#8e2418"] });
      p.ellipse(x - 4, y - 2, 5, 2, "rgba(255,255,255,0.3)");
      return;
    default:
      // Benches, chairs, beds, hammocks and the presenter's spot.
      paintWorldSeat(p, seat, room, index);
  }
}

/**
 * The monitor office's desk, after the real one: a light wood top with a drawer pedestal, a big
 * monitor, keyboard and mouse, a desk phone and a little calendar, and a lime-green mesh chair.
 */
function officeDesk(p: Paint, x: number, y: number, front: boolean) {
  // The top's upper edge: above the chair, or below it when the sitter faces us (`deskTop`).
  const t = front ? y + DESK_FRONT_GAP : y - 58;
  p.contact(x, t + 36, 42, 9, 0.28);
  p.box(x - 34, t, 68, 30, { v: ["#ecdcbc", "#dcc69e", "#c9b087"] }, 3, 5);
  p.rect(x - 32, t + 1, 64, 1, "rgba(255,255,255,0.5)");
  p.box(x - 34, t + 28, 68, 6, { v: ["#bfa57a", "#a88d62"] }, [0, 0, 3, 3]);
  // Drawer pedestal on the right, under the top.
  p.box(x + 14, t + 32, 18, 14, { v: ["#d9c49e", "#bda47a"] }, [0, 0, 2, 2]);
  p.rect(x + 20, t + 37, 6, 1.4, "#8d959c");
  if (front) {
    // Keyboard and mouse on the sitter's side; the monitor's back, the phone and the calendar
    // along the far edge.
    p.box(x - 14, t + 3, 22, 5, { v: ["#4a4f58", "#2f333a"] }, 1.5);
    p.ellipse(x + 12, t + 6, 2.4, 3, "#2f333a");
    p.box(x - 17, t + 15, 28, 7, { v: ["#2a2f38", "#15181e"] }, 2.5, 2);
    p.box(x - 5, t + 21, 8, 4, "#3a3f46", 1);
    p.box(x + 16, t + 12, 12, 9, { v: ["#efe9da", "#d8d0bd"] }, 2);
    p.box(x + 17, t + 13, 4, 7, "#c9c1ad", 1.5);
    p.box(x + 17, t + 22, 10, 6, "#ffffff", 1);
    p.rect(x + 17, t + 26, 10, 2, "#e5533d");
  } else {
    // Monitor, keyboard, mouse, phone and calendar.
    p.box(x - 5, t + 17, 8, 5, "#3a3f46", 1);
    p.box(x - 17, t, 28, 19, { v: ["#2a2f38", "#15181e"] }, 2.5, 2);
    p.box(x - 15, t + 2, 24, 14, { v: ["#f4f7f5", "#dfe8e2"] }, 1.5);
    p.rect(x - 15, t + 2, 24, 2.5, "#2f9e6e");
    for (let r = 0; r < 4; r++) p.rect(x - 13, t + 6 + r * 2.6, 20, 0.8, "rgba(60,90,120,0.35)");
    p.box(x - 14, t + 22, 22, 5, { v: ["#4a4f58", "#2f333a"] }, 1.5);
    p.ellipse(x + 12, t + 24, 2.4, 3, "#2f333a");
    p.box(x + 16, t + 6, 12, 9, { v: ["#efe9da", "#d8d0bd"] }, 2);
    p.box(x + 17, t + 7, 4, 7, "#c9c1ad", 1.5);
    p.box(x + 23, t + 12, 4, 2.4, "#9aa3ab", 0.8);
    p.box(x + 17, t + 16, 10, 7, "#ffffff", 1);
    p.rect(x + 17, t + 16, 10, 2, "#e5533d");
  }
  // Lime-green mesh chair; its back behind the sitter (above them when they face us).
  p.contact(x, y + 15, 17, 5, 0.3);
  if (front) p.box(x - 11, y - 14, 22, 6, { v: ["#3a3f46", "#25282d"] }, 3);
  p.box(x - 13, y - 6, 26, 15, { v: ["#b8e04a", "#9ccc2e", "#7fae1c"] }, 7, 2);
  p.stroke("rgba(40,70,0,0.25)", 0.6, (c) => {
    for (let i = -9; i <= 9; i += 3) {
      c.moveTo(x + i, y - 4);
      c.lineTo(x + i, y + 7);
    }
  });
  if (!front) p.box(x - 11, y + 8, 22, 6, { v: ["#3a3f46", "#25282d"] }, 3);
}

/** The cafe's chair, after the real one: a mint-green moulded seat and back on thin dark legs. */
function cafeChair(p: Paint, x: number, y: number, facing: Seat["facing"]) {
  const mint = "#8fd6bd";
  const side = facing === "left" || facing === "right";
  p.contact(x, y + 14, 15, 5, 0.3);
  p.stroke("#3a3f46", 1.4, (c) => {
    for (const [lx, ly] of [
      [x - 9, y + 4],
      [x + 9, y + 4],
    ] as const) {
      c.moveTo(lx, ly);
      c.lineTo(lx + (lx < x ? -1 : 1), y + 15);
    }
  });
  p.box(x - 12, y - 6, 24, 16, { v: [shade(mint, 0.08), mint, shade(mint, -0.1)] }, 7);
  p.ellipse(x - 4, y - 2, 5, 1.6, "rgba(255,255,255,0.3)");
  if (side) {
    const bx = facing === "right" ? x - 15 : x + 9;
    p.box(bx, y - 12, 6, 24, { h: [shade(mint, -0.06), shade(mint, -0.16)] }, 3);
  } else p.box(x - 12, y + 7, 24, 7, { v: [shade(mint, -0.04), shade(mint, -0.18)] }, 3.5);
}

/** A cafe table, after the real one: a dark top with two place mats. */
function cafeTable(p: Paint, x: number, y: number, w: number, h: number) {
  p.contact(x + w / 2, y + h + 3, w * 0.6, 7, 0.3);
  p.box(x, y, w, h, { v: ["#4a4f56", "#33373d", "#26292e"] }, 5, 4);
  p.rect(x + 3, y + 1.5, w - 6, 1, "rgba(255,255,255,0.18)");
  for (const mx of [x + 3, x + w / 2 + 1]) p.box(mx, y + 5, w / 2 - 4, h - 10, "#1f2226", 2);
}

/** A wooden table seen from above, with a contact shadow and a highlight along its near edge. */
function table(p: Paint, x: number, y: number, w: number, h: number, r = 8) {
  if (!p.rich) {
    p(x, y, w, h, "#8a5a2b");
    p(x + 4, y + 4, w - 8, h - 8, "#b07b4f");
    return;
  }
  p.contact(x + w / 2, y + h + 4, w * 0.6, 10, 0.3);
  p.box(x, y, w, h, { v: ["#c08b5a", "#a8743f", "#7e5432"] }, r, 5);
  p.box(x + 4, y + 2, w - 8, 3, "rgba(255,255,255,0.14)", 1.5);
}

function bookRows(p: Paint, x: number, y: number, w: number) {
  p.box(x, y, w, 64, { v: ["#7a5236", "#5e3f29"] }, 3, 3);
  for (let row = 0; row < 3; row++) {
    p.rect(x + 2, y + 2 + row * 20, w - 4, 18, "#3a2618");
    for (let i = 0; i < 6; i++) {
      const tall = 13 + hash(x + i, row) * 4;
      p.box(x + 4 + i * 8, y + 2 + row * 20 + 18 - tall, 6, tall, BOOKS[(x / 8 + i + row * 3) % BOOKS.length]!, 1);
    }
    p.rect(x + 2, y + 19 + row * 20, w - 4, 2, "#8a6240");
  }
}

const decor: Record<LobbyRoomId, DecorPainter> = {
  hallway(p, room) {
    // The reception lobby (v2.35): see room-art-ground.ts.
    paintLobby(p, room);
  },
  lounge(p) {
    // The rug and coffee table, the fireplace, the arcade, the board-game table, bean bags, plants.
    rug(p, 118, 192, 314, 264, ["#b85a50", "#d9776b", "#e8a17a", "#fff0d8"], 18);
    table(p, 230, 290, 140, 56, 10);
    if (p.rich) {
      p.box(318, 306, 24, 16, "#3c64b1", 2);
      p.rect(319, 307, 2, 14, "#f4efe6");
      p.ellipse(266, 310, 7, 5, "#f4f1ea");
      p.ellipse(266, 309, 5, 3.2, "#5a3018");
    }
    // Hearth rug, then the fireplace (room-art-kit.ts; the live fire is clipped to its firebox).
    rug(p, 568, 194, 224, 116, ["#7a4a2a", "#a86a42", "#c08055", "#f2d08a"], 14);
    fireplace(p);
    // Arcade cabinets.
    for (const x of [960, 1024, 1088, 1152]) {
      p.contact(x, 186, 30, 8, 0.35);
      p.box(x - 24, 100, 48, 84, { h: ["#2e2550", "#4b3d80", "#2a2149"] }, [10, 10, 4, 4], 4);
      p.box(x - 18, 112, 36, 30, "#14102a", 4);
      p.box(x - 16, 114, 32, 26, { v: ["#9ef0ff", "#4fb8e0"] }, 3);
      p.box(x - 20, 146, 40, 14, { v: ["#3a2f66", "#221a40"] }, 3);
      p.ellipse(x - 9, 152, 2.2, 2.2, "#111111");
      p.ellipse(x + 4, 151, 2.3, 2.3, "#ff5a7a");
      p.ellipse(x + 11, 154, 2.3, 2.3, "#ffd166");
      p.glow(x, 150, 30, "#7ee0ff", 0.18, 0.8);
    }
    // Board-game table with a chess board.
    table(p, 262, 624, 76, 64, 10);
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 3; j++) p.rect(284 + i * 8, 642 + j * 8, 8, 8, (i + j) % 2 ? "#3a3a3a" : "#f4f1ea");
    // A reading lamp by the armchair and a framed print beside the chimney breast.
    p.contact(92, 252, 14, 4, 0.32);
    p.ellipse(92, 249, 10, 4, { v: ["#6b5a4a", "#3e3328"] });
    p.box(90.8, 198, 2.4, 50, "#4a3f36", 1);
    p.shape({ x: 78, y: 182, w: 28, h: 20 }, { v: ["#fff1c4", "#f2c879", "#d9a24a"] }, (c) => {
      c.moveTo(84, 182);
      c.lineTo(100, 182);
      c.lineTo(106, 201);
      c.lineTo(78, 201);
      c.closePath();
    });
    p.glow(92, 220, 80, WARM, 0.42, 0.7);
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
    plant(p, 860, 112);
    plant(p, 1236, 112);
    plant(p, 60, 790);
    plant(p, 1236, 600);
  },
  library(p, room) {
    // Shelves along the wall (the wiki bookshelf object paints its own stretch), a rug under the
    // desks, the study table, the nook's lamps, plants.
    const wiki = room.objects.filter((object) => object.kind === "bookshelf");
    for (let x = 40; x < 880; x += 64) if (!wiki.some((o) => x + 56 > o.x && x < o.x + o.w)) bookRows(p, x, 30, 56);
    // The rug reaches past the back row's desks, which sit below their chairs (v2.43).
    rug(p, 70, 150, 460, 380, ["#5a6a50", "#6a7a5f", "#738566", "#d8e0c0"], 16);
    table(p, 706, 214, 88, 160, 8);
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
      p.box(940, y + 12, 30, 30, { v: ["#94673f", "#6e4a2e"] }, 5, 4);
      p.ellipse(955, y + 18, 4, 2, "#40464c");
      p.rect(954, y + 8, 2, 10, "#40464c");
      p.shape({ x: 945, y: y - 2, w: 20, h: 14 }, { v: ["#fff0bf", "#f2c24f"] }, (c) => {
        c.moveTo(948, y - 2);
        c.lineTo(962, y - 2);
        c.lineTo(966, y + 11);
        c.lineTo(944, y + 11);
        c.closePath();
      });
      p.glow(955, y + 16, 70, WARM, 0.45, 0.75);
    }
    plant(p, 900, 110);
    plant(p, 1070, 110);
    plant(p, 40, 720);
    plant(p, 1070, 720);
  },
  cafe(p) {
    // The counter with its coffee machine and radio, a menu board, six tables and a booth.
    p.contact(250, 152, 220, 10, 0.3);
    p.box(40, 110, 420, 40, { v: ["#8a5a35", "#6a4024"] }, [0, 0, 4, 4], 4);
    p.box(40, 104, 420, 12, { v: ["#c58a58", "#a86f44"] }, 3);
    p.box(70, 84, 34, 24, { v: ["#b0b8bf", "#808990"] }, 3);
    p.box(76, 88, 22, 10, "#40464c", 2);
    p.box(130, 90, 18, 16, "#f4f1ea", 2);
    p.box(160, 92, 24, 14, "#e2b04a", 2);
    for (const x of [220, 250, 280]) p.box(x, 94, 12, 12, "#f4f1ea", 3);
    p.box(380, 84, 40, 22, "#40464c", 3);
    p.ellipse(390, 94, 6, 6, "#9aa3ab");
    p.box(402, 90, 14, 3, "#e5533d", 1);
    // Menu board with chalk lines.
    p.box(560, 20, 160, 50, { v: ["#36474f", "#263238"] }, 4, 3);
    for (let i = 0; i < 4; i++) p.box(572, 30 + i * 10, 80 + ((i * 17) % 40), 4, "#e9f1f2", 2);
    for (const x of [620, 840])
      for (const y of [180, 300, 420]) {
        if (p.rich) cafeTable(p, x - 22, y - 20, 44, 36);
        else table(p, x - 22, y - 20, 44, 36, 14);
        p.ellipse(x - 9, y - 3, 4.5, 3.6, "#f4f1ea");
        p.ellipse(x - 9, y - 3.5, 3.1, 2.3, "#6a3a1e");
        p.ellipse(x + 9, y + 1, 1.8, 3, "#e9eef0");
      }
    // The booth: an upholstered bench with a tufted back, facing the room over its table (v2.43).
    p.shadow(60, 488, 230, 46, 4);
    p.box(60, 488, 230, 18, { v: ["#3d7a74", "#2a5752"] }, [10, 10, 4, 4]);
    if (p.rich) for (let bx = 84; bx < 290; bx += 40) p.ellipse(bx, 497, 1.6, 1.6, "rgba(0,0,0,0.25)");
    p.box(60, 504, 230, 32, { v: ["#4d9089", "#3d7a74", "#2e605b"] }, 10);
    p.rect(64, 506, 222, 1.2, "rgba(255,255,255,0.25)");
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
          p.rect(x0, y0, w, th, base);
          p.rect(x0, y0, w, 1 / s, "rgba(255,255,255,0.28)");
          p.rect(x0, y0 + th - 1 / s, w, 1 / s, "rgba(60,40,20,0.08)");
          p.rect(x0 + w * 0.12, y0 + th * 0.12, w * 0.3, th * 0.3, "rgba(255,255,255,0.05)");
        }
      p.grain(0, top, width, h, 0.05);
      return;
    }
    case "planks":
      p.rect(0, top, width, h, shade(palette.floorB, -0.2));
      woodFloor(p, { x: 0, y: top, w: width, h }, { a: palette.floorA, b: palette.floorB });
      p.grain(0, top, width, h, 0.05);
      return;
    case "carpet": {
      p.rect(0, top, width, h, mix(palette.floorA, palette.floorB, 0.5));
      // Soft mottling, so a big carpet does not read as one flat colour.
      for (let i = 0; i < 14; i++)
        p.ellipse(
          hash(i, 1) * width,
          top + hash(i, 2) * h,
          90 + hash(i, 3) * 120,
          50 + hash(i, 4) * 60,
          rgba(shade(palette.floorA, hash(i, 5) > 0.5 ? 0.04 : -0.04), 0.25),
        );
      p.grain(0, top, width, h, 0.12);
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
      p.grain(0, top, width, h, 0.2);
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
      p.grain(0, top, width, h, 0.22);
      return;
    }
    case "concrete": {
      p.rect(0, top, width, h, mix(palette.floorA, palette.floorB, 0.4));
      for (let i = 0; i < 18; i++)
        p.ellipse(
          hash(i, 8) * width,
          top + hash(i, 9) * h,
          60 + hash(i, 3) * 140,
          30 + hash(i, 4) * 50,
          rgba(hash(i, 5) > 0.5 ? "#8c8e88" : "#c4c6bf", 0.12),
        );
      // Saw-cut joints, one device pixel dark with a pale lip, on whole pixels.
      for (let x = 128; x < width; x += 128) {
        p.rect(X(x), top, 1 / s, h, "rgba(60,60,60,0.28)");
        p.rect(X(x) + 1 / s, top, 1 / s, h, "rgba(255,255,255,0.1)");
      }
      for (let y = top + 128; y < height; y += 128) {
        p.rect(0, X(y), width, 1 / s, "rgba(60,60,60,0.28)");
        p.rect(0, X(y) + 1 / s, width, 1 / s, "rgba(255,255,255,0.1)");
      }
      p.grain(0, top, width, h, 0.14);
      return;
    }
  }
}

function wall(p: Paint, room: LobbyRoomDef, palette: Palette, wallBottom: number) {
  const { width, height } = room.size;
  p.rect(0, 0, width, wallBottom, { v: [shade(palette.wall, 0.08), palette.wall, shade(palette.wall, -0.08)] });
  for (let x = 0; x < width; x += 24) p.rect(x, 6, 10, wallBottom - 30, "rgba(255,255,255,0.035)");
  // Crown moulding, wainscot band with panels, and the skirting.
  p.rect(0, 0, width, 6, { v: [shade(palette.wallTrim, -0.1), shade(palette.wallTrim, 0.1)] });
  const wy = wallBottom - 30;
  p.rect(0, wy, width, 30, { v: [shade(palette.wallTrim, 0.12), palette.wallTrim, shade(palette.wallTrim, -0.12)] });
  p.rect(0, wy, width, 1.5, "rgba(255,255,255,0.16)");
  for (let x = 30; x < width; x += 90) p.box(x, wy + 6, 70, 14, "rgba(0,0,0,0.1)", 3);
  p.rect(0, wallBottom - 5, width, 5, { v: [shade(palette.wallTrim, -0.05), shade(palette.wallTrim, -0.2)] });
  // Ambient occlusion where the wall meets the floor, and down the side walls.
  p.rect(0, wallBottom, width, 46, { v: ["rgba(20,10,30,0.3)", "rgba(20,10,30,0.1)", "rgba(20,10,30,0)"] });
  for (const left of [true, false]) {
    const x = left ? 0 : width - 14;
    p.rect(x, wallBottom - 4, 14, height, {
      h: left
        ? [shade(palette.wallTrim, -0.15), shade(palette.wallTrim, 0.08)]
        : [shade(palette.wallTrim, 0.08), shade(palette.wallTrim, -0.15)],
    });
    const ax = left ? 14 : width - 54;
    p.rect(ax, wallBottom, 40, height, {
      h: left ? ["rgba(20,10,30,0.2)", "rgba(20,10,30,0)"] : ["rgba(20,10,30,0)", "rgba(20,10,30,0.2)"],
    });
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
 * The room's own grade and a soft vignette, over everything. The colour of the hour is not baked:
 * world-ambient.ts washes it over the whole frame, people included.
 */
function grade(ctx: CanvasRenderingContext2D, room: LobbyRoomDef) {
  const { width, height } = room.size;
  // Painted small and stretched: a radial gradient over millions of pixels costs far more than
  // scaling a 64-pixel tile, and a vignette has no detail to lose.
  const tile = document.createElement("canvas");
  tile.width = 64;
  tile.height = Math.max(8, Math.round((64 * height) / width));
  const t = tile.getContext("2d");
  if (!t) return;
  const own = GRADE[room.id];
  if (own) {
    t.fillStyle = rgba(own[0], own[1]);
    t.fillRect(0, 0, tile.width, tile.height);
  }
  const r = Math.max(tile.width, tile.height) * 0.75;
  const g = t.createRadialGradient(tile.width / 2, tile.height * 0.55, 0, tile.width / 2, tile.height * 0.55, r);
  g.addColorStop(0, "rgba(0,0,0,0)");
  g.addColorStop(0.6, "rgba(20,10,30,0.05)");
  g.addColorStop(1, "rgba(20,10,30,0.26)");
  t.fillStyle = g;
  t.fillRect(0, 0, tile.width, tile.height);
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(tile, 0, 0, width, height);
  ctx.restore();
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
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  const sky = skyAt(options.at ?? Date.now(), options.weather);
  let p: Paint;
  let flush = () => {};
  if (flat) p = flatPaint(ctx, UNIT);
  else {
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    const rich = richPaint(ctx, { scale, light: lightOf(room, sky), lampsOn: !roomHasSky(room) || sky.lampsOn });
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
  // Small gadgets stand on desks and tables, so they go on after the furniture.
  for (const object of room.objects) if (!onFurniture(object)) paintObject(p, object);
  room.seats.forEach((seat, i) => seatFurniture(p, seat, room.id, i));
  for (const object of room.objects) if (onFurniture(object)) paintObject(p, object);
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
  room.seats.forEach((seat, i) => seatFurniture(p, seat, room.id, i));
  for (const object of room.objects) if (onFurniture(object)) paintObject(p, object);
  return calls.filter((call) => call.op !== "glow");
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
