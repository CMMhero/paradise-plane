import {
  doorSide,
  type LobbyRoomDef,
  type LobbyRoomId,
  type RoomDoor,
  type RoomObject,
  type Seat,
} from "@plaza/contracts";
import {
  bigPlant,
  crate,
  hash,
  partPoster,
  plant,
  rgba,
  rug,
  shade,
  SHADOW,
  sheen,
  type Paint,
  type Palette,
} from "./room-art-kit";
import { paintThing } from "./room-art-props";

/**
 * The still art of the rooms added with the world foundation (pantry, rest area, garden, monitor
 * office, training room, warehouse), of every room object (coffee machines, screens, racks, the
 * lift) and of the newer seat kinds (benches, chairs, beds, hammocks, the presenter's spot).
 * room-art.ts calls in here; the moving parts (steam, a microwave's light) are in world-draw.ts.
 *
 * To add a room: a palette and a decor function below, keyed by its id. Objects and seats need
 * nothing here unless they are a new kind.
 */

export type WorldRoomId = Extract<LobbyRoomId, "pantry" | "rest" | "garden" | "office" | "training" | "warehouse">;

export const WORLD_PALETTES: Record<WorldRoomId, Palette> = {
  pantry: { floorA: "#f1ece2", floorB: "#e2dacb", wall: "#5fa8a0", wallTrim: "#43807a", window: "#e6f6f2" },
  rest: { floorA: "#b7a9cf", floorB: "#ad9ec6", wall: "#3f4a73", wallTrim: "#2d3557", window: "#c9d6f2" },
  garden: { floorA: "#8cc56b", floorB: "#84bd63", wall: "#4f8a3a", wallTrim: "#3f7330", window: "#d8ecf7" },
  office: { floorA: "#c3c9d2", floorB: "#b9c0ca", wall: "#3b4656", wallTrim: "#2a3340", window: "#bcd9ee" },
  training: { floorA: "#d9c9a9", floorB: "#cfbd99", wall: "#e8e2d4", wallTrim: "#b9ad94", window: "#dcecf7" },
  warehouse: { floorA: "#aeafa8", floorB: "#a7a8a1", wall: "#7d8a96", wallTrim: "#5b6671", window: "#cfe0ea" },
};

/** Stretches of wall with cabinets or signs on them, where no window goes (objects keep their own clear). */
export const WORLD_WALL_FEATURES: Partial<Record<WorldRoomId, [number, number][]>> = {
  pantry: [[360, 720]],
  rest: [[740, 860]],
  warehouse: [
    [240, 290],
    [330, 720],
  ],
};

/** Rooms with no walls: the garden paints its own ground and hedges instead of floor and wall. */
export const OUTDOOR: ReadonlySet<LobbyRoomId> = new Set(["garden"]);

const WOOD = "#b07b4f";
const WOOD_DARK = "#8a5a2b";
const WOOD_LIGHT = "#c99a68";
const STEEL = "#9aa3ab";
const STEEL_DARK = "#5f6870";
const INK = "#2b2b33";

/** A round-ish table seen from above: top, rim and its shadow. */
function roundTable(p: Paint, x: number, y: number, w = 68, h = 52) {
  if (p.rich) {
    p.contact(x, y + h / 2 + 2, w * 0.6, 9, 0.3);
    p.ellipse(x, y, w / 2, h / 2, { v: ["#c99a68", WOOD, WOOD_DARK] }, 5);
    p.ellipse(x - w * 0.12, y - h * 0.22, w * 0.22, 3, "rgba(255,255,255,0.18)");
    return;
  }
  p(x - w / 2 + 4, y - h / 2 + 6, w, h, SHADOW);
  p(x - w / 2 + 6, y - h / 2, w - 12, h, WOOD_DARK);
  p(x - w / 2, y - h / 2 + 6, w, h - 12, WOOD_DARK);
  p(x - w / 2 + 8, y - h / 2 + 2, w - 16, h - 8, WOOD);
  p(x - w / 2 + 2, y - h / 2 + 8, w - 4, h - 20, WOOD);
  p(x - w / 2 + 12, y - h / 2 + 6, w / 3, 4, WOOD_LIGHT);
}

function mug(p: Paint, x: number, y: number, colour: string) {
  if (p.rich) {
    p.contact(x + 4, y + 8, 6, 2, 0.3);
    p.stroke(colour, 1.6, (c) => c.arc(x + 8, y + 4, 2.4, -Math.PI / 2, Math.PI / 2));
    p.ellipse(x + 4, y + 4, 4.5, 4.5, colour);
    p.ellipse(x + 4, y + 3.6, 3.2, 3, "#4a2c1a");
    return;
  }
  p(x, y, 8, 8, colour);
  p(x + 8, y + 2, 3, 4, colour);
  p(x + 1, y + 1, 6, 2, "#4a2c1a");
}

/** A door in a side wall: an opening in the wall strip and a mat on the floor inside. */
export function paintSideDoor(p: Paint, room: LobbyRoomDef, door: RoomDoor, palette: Palette) {
  const left = doorSide(room, door) === "left";
  const { width } = room.size;
  const wallX = left ? 0 : width - 14;
  p(wallX, door.y - 10, 14, door.h + 20, palette.wallTrim);
  p(wallX + (left ? 0 : 2), door.y, 12, door.h, "#2b2230");
  p(wallX + (left ? 2 : 4), door.y + 6, 8, door.h - 12, "#3b3042");
  p(left ? 14 : width - 34, door.y + 8, 20, door.h - 16, WOOD_DARK);
  p(left ? 16 : width - 32, door.y + 12, 16, door.h - 24, "#a86f44");
}

// ---------------------------------------------------------------------------------------------
// Objects
// ---------------------------------------------------------------------------------------------

function coffeeMachine(p: Paint, o: RoomObject) {
  const { x, y, w, h } = o;
  p(x + 3, y + 4, w, h, SHADOW);
  p(x, y, w, h, "#40464c");
  p(x + 2, y + 2, w - 4, h * 0.3, "#5a6168");
  // Bean hopper and display.
  p(x + w * 0.15, y - h * 0.12, w * 0.35, h * 0.16, "#7a5434");
  p(x + w * 0.58, y + h * 0.1, w * 0.3, h * 0.14, "#9fd3e8");
  // Spout, drip tray and a cup.
  p(x + w * 0.38, y + h * 0.36, w * 0.24, h * 0.1, STEEL);
  p(x + w * 0.2, y + h * 0.42, w * 0.6, h * 0.4, "#2b2f34");
  p(x + w * 0.4, y + h * 0.58, w * 0.2, h * 0.18, "#f4f1ea");
  p(x + w * 0.12, y + h * 0.84, w * 0.76, h * 0.08, STEEL_DARK);
  p(x + w * 0.1, y + h * 0.12, 4, 4, "#e5533d");
}

function waterDispenser(p: Paint, o: RoomObject) {
  const { x, y, w, h } = o;
  p(x + 3, y + 4, w, h, SHADOW);
  // The bottle on top.
  p(x + w * 0.2, y, w * 0.6, h * 0.36, "#7cc4ea");
  p(x + w * 0.26, y + 2, w * 0.14, h * 0.3, "#b6e2f7");
  p(x + w * 0.36, y + h * 0.34, w * 0.28, h * 0.06, "#4f9fd6");
  // Cabinet, taps and tray.
  p(x, y + h * 0.4, w, h * 0.6, "#eef1f3");
  p(x, y + h * 0.4, w, 4, "#d5dadd");
  p(x + w * 0.18, y + h * 0.5, w * 0.64, h * 0.18, "#c9cfd3");
  p(x + w * 0.24, y + h * 0.53, 6, 6, "#3c64b1");
  p(x + w * 0.62, y + h * 0.53, 6, 6, "#c81e2c");
  p(x + w * 0.2, y + h * 0.7, w * 0.6, 4, STEEL_DARK);
  p(x + 4, y + h - 6, w - 8, 4, "#b5bcc1");
}

function microwave(p: Paint, o: RoomObject) {
  const { x, y, w, h } = o;
  p(x + 3, y + 4, w, h, SHADOW);
  p(x, y, w, h, "#e9edf0");
  p(x, y + h - 4, w, 4, "#c4cad0");
  p(x + 4, y + 5, w * 0.62, h - 12, INK);
  p(x + 6, y + 7, w * 0.62 - 4, 4, "#4a4f58");
  p(x + w * 0.72, y + 6, w * 0.22, 6, "#2f9e6e");
  for (let i = 0; i < 3; i++) p(x + w * 0.72, y + 16 + i * 6, w * 0.22, 3, "#b5bcc1");
}

function vendingMachine(p: Paint, o: RoomObject) {
  const { x, y, w, h } = o;
  // The hallway's drinks machine is blue with bottles; the pantry's snack machine red.
  const drinks = o.bind === "drinks";
  const SNACKS = drinks
    ? ["#7cc4ea", "#3fb68b", "#f0a35e", "#e5533d", "#f4f1ea", "#e9b824"]
    : ["#e5533d", "#f0a35e", "#e9b824", "#3fb68b", "#8b7fe0", "#e879a8"];
  p(x + 4, y + 5, w, h, SHADOW);
  p(x, y, w, h, drinks ? "#2e6fb5" : "#c81e2c");
  p(x, y, w, 8, drinks ? "#4f9fd6" : "#e5533d");
  p(x + 6, y + 12, w * 0.66, h * 0.66, "#d8ecf7");
  for (let row = 0; row < 4; row++)
    for (let col = 0; col < 3; col++)
      p(x + 10 + col * (w * 0.2), y + 16 + row * (h * 0.15), w * 0.14, h * 0.08, SNACKS[(row * 3 + col) % 6]!);
  p(x + w * 0.78, y + 14, w * 0.14, h * 0.3, INK);
  p(x + w * 0.8, y + 18, w * 0.1, 6, "#7ee0ff");
  p(x + 8, y + h * 0.82, w * 0.6, h * 0.1, INK);
  sheen(p, x + 6, y + 12, w * 0.66, h * 0.66, 0.16);
  p.glow(x + w / 2, y + h + 6, w * 0.9, drinks ? "#7ec8ff" : "#ff8a7a", 0.18, 0.5);
}

/** A screen's look by variant. world-draw.ts adds the moving picture on top. */
function screen(p: Paint, o: RoomObject) {
  const { x, y, w, h } = o;
  switch (o.variant ?? "monitor") {
    case "wall":
    case "monitor": {
      p(x + 4, y + 5, w, h, SHADOW);
      p(x, y, w, h, "#1b1f27");
      p(x + 5, y + 5, w - 10, h - 10, "#12324a");
      // A still chart, so the screen is never blank.
      p(x + 10, y + 10, w * 0.3, 4, "#7ee0ff");
      for (let i = 0; i < 6; i++)
        p(x + 12 + i * (w * 0.06), y + h - 14 - ((i * 37) % 30), w * 0.04, 4 + ((i * 37) % 30), "#3fb68b");
      p(x + w * 0.6, y + 12, w * 0.3, h * 0.45, "#1f4e6b");
      p(x + w * 0.62, y + 16, w * 0.22, 4, "#e9b824");
      p(x + w / 2 - 6, y + h, 12, 6, "#1b1f27");
      sheen(p, x + 5, y + 5, w - 10, h - 10, 0.1);
      return;
    }
    case "whiteboard": {
      p(x + 4, y + 5, w, h, SHADOW);
      p(x, y, w, h, "#b5bcc1");
      p(x + 4, y + 4, w - 8, h - 12, "#fbfbf8");
      p(x + 14, y + 14, w * 0.4, 3, "#3c64b1");
      p(x + 14, y + 24, w * 0.55, 3, "#3c64b1");
      p(x + 14, y + 34, w * 0.3, 3, "#c81e2c");
      p(x + w * 0.62, y + 14, w * 0.24, h * 0.36, "#2f7d5b");
      p(x + w * 0.64, y + 16, w * 0.2, h * 0.36 - 4, "#fbfbf8");
      p(x + 8, y + h - 8, w - 16, 4, "#7a8188");
      p(x + 16, y + h - 10, 10, 3, "#c81e2c");
      p(x + 30, y + h - 10, 10, 3, "#3c64b1");
      sheen(p, x + 4, y + 4, w - 8, h - 12, 0.18);
      return;
    }
    case "projector": {
      p(x - 6, y, w + 12, 8, "#5b5f66");
      p(x + 4, y + 10, w - 8, h - 14, SHADOW);
      p(x, y + 6, w, h - 10, "#f4f6f8");
      p(x + 8, y + 12, w - 16, h - 24, "#dfe9f2");
      p(x, y + h - 6, w, 4, "#5b5f66");
      return;
    }
    case "board": {
      p(x + 4, y + 5, w, h, SHADOW);
      p(x, y, w, h, WOOD_DARK);
      p(x + 4, y + 4, w - 8, h - 8, "#c9a16b");
      const notes = ["#f2d06b", "#f4a4a4", "#9fd3e8", "#b8e0a0", "#f2d06b"];
      const count = Math.max(2, Math.floor(w / 34));
      for (let i = 0; i < count; i++) {
        const nx = x + 8 + i * ((w - 22) / count);
        const ny = y + 8 + ((i * 13) % 2) * (h * 0.36);
        p(nx, ny, 18, 16, notes[i % notes.length]!);
        p(nx + 7, ny + 1, 4, 3, "#c81e2c");
        p(nx + 3, ny + 8, 12, 2, "rgba(0,0,0,0.25)");
      }
      return;
    }
  }
}

/** The stock a rack holds, drawn on its two shelves. */
function stock(p: Paint, kind: string, x: number, y: number, w: number, h: number) {
  const GREY = "#8d959c";
  const GREY_LIGHT = "#b9c0c6";
  switch (kind) {
    case "pipes":
      for (let i = 0; i < 3; i++) {
        p(x + 6, y + 2 + i * (h / 3), w - 12, h / 3 - 3, GREY);
        p(x + 6, y + 2 + i * (h / 3), w - 12, 2, GREY_LIGHT);
        p(x + 4, y + 2 + i * (h / 3), 4, h / 3 - 3, "#5f6870");
      }
      return;
    case "flanges":
      for (let fx = x + 8; fx < x + w - 20; fx += 24) {
        p(fx, y + 1, 18, h - 2, GREY);
        p(fx + 6, y + h / 2 - 3, 6, 6, "#4a4f58");
        p(fx + 2, y + 2, 3, 3, GREY_LIGHT);
      }
      return;
    case "elbows":
      for (let fx = x + 8; fx < x + w - 24; fx += 30) {
        p(fx, y + 2, 8, h - 4, GREY);
        p(fx, y + h - 8, 20, 6, GREY);
        p(fx + 1, y + 2, 2, h - 6, GREY_LIGHT);
      }
      return;
    case "fittings":
      for (let fx = x + 8; fx < x + w - 24; fx += 26) {
        p(fx, y + h / 2 - 3, 20, 6, GREY);
        p(fx + 7, y + 2, 6, h - 4, GREY);
        p(fx + 8, y + 2, 2, 4, GREY_LIGHT);
      }
      return;
    case "valves":
      for (let fx = x + 8; fx < x + w - 24; fx += 30) {
        p(fx, y + h / 2, 22, h / 2 - 2, GREY);
        p(fx + 8, y + 4, 6, h / 2, "#5f6870");
        p(fx + 2, y + 1, 18, 4, "#c81e2c");
      }
      return;
    default:
      // Gaskets and bolts: black rings and small boxes.
      for (let fx = x + 8; fx < x + w - 20; fx += 22) {
        p(fx, y + 2, 16, h - 4, "#2b2b2b");
        p(fx + 5, y + h / 2 - 2, 6, 4, "#e9e4d8");
      }
  }
}

/** A pallet rack seen from the front aisle: blue uprights, orange beams, two shelves of stock. */
function rack(p: Paint, o: RoomObject) {
  const { x, y, w, h } = o;
  const kind = o.bind ?? "";
  p(x + 4, y + h - 4, w, 10, SHADOW);
  // Top deck.
  p(x, y, w, 12, "#c7ccd1");
  p(x, y + 10, w, 3, "#e07a2f");
  // Two shelves of stock, each with an orange beam under it.
  const shelf = (h - 18) / 2;
  for (let i = 0; i < 2; i++) {
    const sy = y + 14 + i * shelf;
    p(x, sy, w, shelf - 4, "#6b7480");
    stock(p, kind, x, sy + 1, w, shelf - 6);
    p(x, sy + shelf - 4, w, 4, "#e07a2f");
  }
  for (let ux = x; ux <= x + w - 6; ux += w / 4) p(ux, y, 6, h, "#2f5fa3");
  p(x + w - 6, y, 6, h, "#2f5fa3");
  // A label plate on the front.
  p(x + w / 2 - 22, y + h - 14, 44, 10, "#f4f1ea");
  p(x + w / 2 - 18, y + h - 11, 36, 3, "#40464c");
}

function terminal(p: Paint, o: RoomObject) {
  const { x, y, w, h } = o;
  p(x + 6, y + h - 6, w - 8, 10, SHADOW);
  p(x + w / 2 - 5, y + h * 0.5, 10, h * 0.5, "#40464c");
  p(x + w / 2 - 14, y + h - 6, 28, 6, "#2b2f34");
  p(x, y, w, h * 0.56, "#2b2f34");
  p(x + 4, y + 4, w - 8, h * 0.56 - 10, "#0d2a1f");
  for (let i = 0; i < 3; i++) p(x + 8, y + 8 + i * 6, (w - 18) * (1 - i * 0.25), 3, "#3fb68b");
  p(x + 6, y + h * 0.56 - 6, w - 12, 4, "#5a6168");
  sheen(p, x + 4, y + 4, w - 8, h * 0.56 - 10, 0.12);
}

const SPINES = ["#c0392b", "#2e86c1", "#27ae60", "#f1c40f", "#8e44ad", "#e67e22", "#16a085"];

/** A bookshelf on the wall: shelf units of three rows of spines each, and a brass plaque. */
function bookshelf(p: Paint, o: RoomObject) {
  const { x, y, w, h } = o;
  const row = (h - 4) / 3;
  for (let ux = x; ux + 40 <= x + w; ux += 64) {
    const uw = Math.min(56, x + w - ux);
    p(ux, y, uw, h, "#6e4a31");
    for (let r = 0; r < 3; r++)
      for (let i = 0; i * 8 + 10 <= uw; i++)
        p(ux + 4 + i * 8, y + 4 + r * row, 6, row - 4, SPINES[(ux / 8 + i + r * 3) % SPINES.length]!);
  }
  p(x + w / 2 - 18, y + h - 7, 36, 6, "#c9a227");
}

/** A lift in the top wall: a steel frame, two closed doors, a floor display and a call button. */
function lift(p: Paint, o: RoomObject) {
  const { x, y, w, h } = o;
  p(x - 10, y - 4, w + 20, h + 6, "#6b7178");
  p(x - 6, y, w + 12, h + 2, STEEL_DARK);
  p(x, y + 16, w, h - 14, "#c7ccd1");
  p(x + 4, y + 18, w / 2 - 6, h - 18, "#d9dee2");
  p(x + w / 2 + 2, y + 18, w / 2 - 6, h - 18, "#d9dee2");
  p(x + w / 2 - 1, y + 16, 2, h - 14, "#8d959c");
  p(x + 8, y + 22, 3, h - 30, "#eef1f3");
  sheen(p, x + 4, y + 18, w - 8, h - 18, 0.16);
  // Floor display (world-draw.ts writes the floor in it) and the call button.
  p(x + w / 2 - 18, y + 2, 36, 12, "#1b1f27");
  p(x + w + 12, y + h * 0.45, 10, 18, "#40464c");
  p(x + w + 14, y + h * 0.45 + 3, 6, 5, "#e9b824");
  p(x + w + 14, y + h * 0.45 + 10, 6, 5, "#9aa3ab");
  // The landing floor in front of it.
  p(x - 4, y + h + 2, w + 8, 10, "#8d959c");
}

function fountain(p: Paint, o: RoomObject) {
  const { x, y, w, h } = o;
  p(x + 4, y + h - 6, w, 10, SHADOW);
  p(x + w * 0.2, y + h * 0.3, w * 0.6, h * 0.7, "#a8a49a");
  p(x, y, w, h * 0.34, "#bdb8ad");
  p(x + 4, y + 4, w - 8, h * 0.2, "#7cc4ea");
  p(x + w / 2 - 2, y + 2, 4, 4, STEEL_DARK);
}

/** Paints a room object's still art. */
export function paintObject(p: Paint, object: RoomObject) {
  switch (object.kind) {
    case "coffee":
      return coffeeMachine(p, object);
    case "water":
      return object.h <= 60 ? fountain(p, object) : waterDispenser(p, object);
    case "microwave":
      return microwave(p, object);
    case "vending":
      return vendingMachine(p, object);
    case "screen":
      return screen(p, object);
    case "shelf":
      return rack(p, object);
    case "terminal":
      return terminal(p, object);
    case "lift":
      return lift(p, object);
    case "bookshelf":
      return bookshelf(p, object);
    default:
      // Clocks, switches, gym kit, games and gadgets (room-art-props.ts).
      paintThing(p, object);
  }
}

// ---------------------------------------------------------------------------------------------
// Seats
// ---------------------------------------------------------------------------------------------

const BEDDING = ["#5f7fa8", "#b2477d", "#3fb68b", "#e9b824", "#8b7fe0"];

/** A bed's blanket colour, by the seat's place in its room's list; world-draw.ts tucks sleepers in with it. */
export const beddingOf = (index: number): string => BEDDING[index % BEDDING.length]!;

/** Paints a seat of a kind room-art.ts does not know. False when it does not know it either. */
export function paintWorldSeat(p: Paint, seat: Seat, room: LobbyRoomId, index: number): boolean {
  const { x, y } = seat;
  switch (seat.kind) {
    case "bench": {
      const slat = room === "garden" ? WOOD : "#7a5434";
      if (seat.facing === "up" || seat.facing === "down") {
        const back = seat.facing === "up" ? y + 12 : y - 18;
        p.contact(x, y + 12, 40, 7, 0.28);
        p(x - 34, y - 4, 68, 6, SHADOW);
        p(x - 34, y - 6, 68, 14, slat);
        p(x - 34, y - 6, 68, 3, WOOD_LIGHT);
        p(x - 34, back, 68, 7, WOOD_DARK);
        p(x - 30, y + 8, 4, 8, "#40464c");
        p(x + 26, y + 8, 4, 8, "#40464c");
      } else {
        const back = seat.facing === "left" ? x + 12 : x - 18;
        p.contact(x, y + 28, 18, 8, 0.28);
        p(x - 12, y - 28, 26, 58, SHADOW);
        p(x - 10, y - 30, 22, 56, slat);
        p(x - 10, y - 30, 4, 56, WOOD_LIGHT);
        p(back, y - 30, 7, 56, WOOD_DARK);
      }
      return true;
    }
    case "chair": {
      p.contact(x, y + 20, 16, 5, 0.3);
      p(x - 12, y - 2, 26, 18, SHADOW);
      p(x - 13, y - 6, 26, 14, "#3c64b1");
      p(x - 13, y + 8, 26, 8, "#2b4a86");
      p(x - 11, y + 16, 3, 6, "#40464c");
      p(x + 8, y + 16, 3, 6, "#40464c");
      // A fold-out writing tablet.
      p(x + 12, y - 12, 12, 10, "#e9e4d8");
      return true;
    }
    case "bed": {
      const blanket = beddingOf(index);
      p.contact(x, y + 58, 40, 8, 0.3);
      p(x - 30, y - 40, 66, 100, SHADOW);
      p(x - 34, y - 48, 68, 12, WOOD_DARK);
      p(x - 32, y - 38, 64, 94, WOOD);
      p(x - 28, y - 36, 56, 88, "#f4f1ea");
      p.box(x - 20, y - 32, 40, 18, { v: ["#ffffff", "#e6e2da"] }, 7);
      p(x - 20, y - 16, 40, 2, "#d9d4c7");
      p(x - 28, y + 2, 56, 50, blanket);
      p(x - 28, y + 2, 56, 6, "#f4f1ea");
      p(x - 28, y + 40, 56, 3, "rgba(0,0,0,0.12)");
      return true;
    }
    case "hammock": {
      const half = room === "garden" ? 84 : 62;
      p(x - half + 6, y + 18, half * 2 - 12, 10, SHADOW);
      if (room !== "garden") {
        p(x - half - 4, y - 30, 8, 56, WOOD_DARK);
        p(x + half - 4, y - 30, 8, 56, WOOD_DARK);
      }
      p(x - half, y - 22, half - 40, 3, "#d9c3a0");
      p(x + 40, y - 22, half - 40, 3, "#d9c3a0");
      p(x - 44, y - 16, 88, 30, "#e5533d");
      for (let i = 0; i < 4; i++) p(x - 44, y - 12 + i * 8, 88, 3, i % 2 ? "#f4f1ea" : "#e9b824");
      return true;
    }
    case "podium": {
      // The presenter stands here; the lectern is beside them so it never hides them.
      p(x - 22, y + 10, 44, 8, "rgba(0,0,0,0.12)");
      p(x + 30, y - 24, 30, 6, WOOD_LIGHT);
      p(x + 32, y - 18, 26, 40, WOOD_DARK);
      p(x + 36, y - 14, 18, 30, WOOD);
      p(x + 42, y - 30, 4, 8, "#40464c");
      p(x + 40, y - 34, 8, 4, "#2b2b2b");
      return true;
    }
    default:
      return false;
  }
}

// ---------------------------------------------------------------------------------------------
// Rooms
// ---------------------------------------------------------------------------------------------

/** The garden's ground: grass, hedges round the edge and a gate where the door is. */
export function paintOutdoor(p: Paint, room: LobbyRoomDef, palette: Palette) {
  const { width, height } = room.size;
  if (p.rich) {
    // Lawn: a soft gradient, mown stripes, patches, tufts and daisies.
    p.rect(0, 0, width, height, palette.floorA);
    for (let x = 0; x < width; x += 96) p.rect(x, 0, 48, height, "rgba(255,255,255,0.035)");
    for (let i = 0; i < 22; i++)
      p.ellipse(
        hash(i, 11) * width,
        hash(i, 12) * height,
        50 + hash(i, 13) * 90,
        30 + hash(i, 14) * 40,
        rgba(hash(i, 15) > 0.5 ? "#9ed27a" : "#6fae55", 0.14),
      );
    // Every tuft in one path, one stroke: a stroke call per tuft costs more than the lines.
    p.stroke("#5f9a45", 1.2, (c) => {
      for (let y = 0; y < height; y += 32)
        for (let x = 0; x < width; x += 32) {
          const seed = (x * 7 + y * 13) % 11;
          if (seed >= 3) continue;
          const bx = x + seed * 8 + 4;
          const by = y + 16 + seed * 4;
          c.moveTo(bx, by);
          c.quadraticCurveTo(bx - 1, by - 4, bx - 3, by - 7);
          c.moveTo(bx + 2, by);
          c.quadraticCurveTo(bx + 2, by - 5, bx + 4, by - 8);
        }
    });
    for (let y = 0; y < height; y += 32)
      for (let x = 0; x < width; x += 32)
        if ((x * 7 + y * 13) % 11 === 5) {
          p.ellipse(x + 20, y + 22, 2.6, 2.6, "#f4f1ea");
          p.ellipse(x + 20, y + 22, 1, 1, "#f2c94c");
        }
    p.grain(0, 0, width, height, 0.08);
  } else
    for (let y = 0; y < height; y += 32)
      for (let x = 0; x < width; x += 32) {
        const odd = (Math.floor(x / 32) + Math.floor(y / 32)) % 2 === 1;
        p(x, y, 32, 32, odd ? palette.floorB : palette.floorA);
      }
  const hedge = (x: number, y: number, w: number, h: number) => {
    if (!p.rich) {
      p(x, y, w, h, palette.wallTrim);
      return;
    }
    p.box(x, y, w, h, { v: [palette.wall, palette.wallTrim, shade(palette.wallTrim, -0.08)] }, 8, 4);
    // Leafy bumps along the hedge's top.
    for (let i = x + 8; i < x + w - 6; i += 16)
      p.ellipse(i, y + 6, 9, 6, shade(palette.wall, (hash(i, y) - 0.5) * 0.1));
    for (let i = x + 6; i < x + w - 8; i += 22) p.ellipse(i + 4, y + 6, 4, 2, "rgba(255,255,255,0.12)");
  };
  const gate = room.doors[0];
  hedge(0, 0, width, 40);
  hedge(0, height - 28, width, 28);
  hedge(width - 28, 0, 28, height);
  if (gate) {
    hedge(0, 0, 28, gate.y - 12);
    hedge(0, gate.y + gate.h + 12, 28, height - gate.y - gate.h - 12);
    for (const py of [gate.y - 20, gate.y + gate.h + 4]) {
      p(0, py, 32, 18, "#a8a49a");
      p(2, py - 4, 28, 6, "#c4c0b6");
    }
    p(0, gate.y - 2, 30, gate.h + 4, "#c9b48a");
  } else hedge(0, 0, 28, height);
}

function stonePath(p: Paint, from: { x: number; y: number }, to: { x: number; y: number }) {
  const steps = Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / 36);
  for (let i = 0; i <= steps; i++) {
    const t = i / Math.max(1, steps);
    const x = from.x + (to.x - from.x) * t;
    const y = from.y + (to.y - from.y) * t;
    if (!p.rich) {
      p(x - 14, y - 9, 28, 18, "#b3a98f");
      continue;
    }
    p.contact(x, y + 6, 17, 6, 0.22);
    p.ellipse(x, y, 14 + hash(i, x) * 2, 9, { v: ["#d6cdb4", "#b3a98f", "#988e74"] });
    p.ellipse(x - 3, y - 3, 6, 2, "rgba(255,255,255,0.2)");
  }
}

function tree(p: Paint, trunkX: number, trunkY: number) {
  const cx = trunkX + 12;
  if (p.rich) {
    // The canopy's shadow falls away from the sun; the trunk and a rounded, layered crown.
    const { dx, dy } = p.light;
    p.ellipse(cx + dx * 40, trunkY + 14 + dy * 8, 52, 18, "rgba(24,40,20,0.22)");
    p.contact(cx, trunkY + 16, 20, 6, 0.3);
    p.box(trunkX + 4, trunkY - 22, 16, 40, { h: ["#5e3f26", "#94673f", "#6e4a2e"] }, 5);
    for (const [ox, oy, r, colour] of [
      [-28, -46, 30, "#2f7d4a"],
      [26, -50, 30, "#357a4c"],
      [0, -62, 40, "#3f8f5a"],
      [-14, -82, 26, "#4fa66b"],
      [16, -78, 22, "#4fa66b"],
    ] as const)
      p.ellipse(cx + ox, trunkY + oy, r, r * 0.85, { v: [shade(colour, 0.1), colour, shade(colour, -0.12)] });
    p.ellipse(cx - 12, trunkY - 88, 12, 6, "rgba(255,255,255,0.14)");
    return;
  }
  p(cx - 30, trunkY + 10, 60, 12, "rgba(0,0,0,0.18)");
  p(trunkX + 4, trunkY - 20, 16, 38, "#7a5434");
  p(trunkX + 6, trunkY - 20, 4, 38, "#94673f");
  p(cx - 46, trunkY - 78, 92, 60, "#2f7d4a");
  p(cx - 36, trunkY - 96, 72, 30, "#3f8f5a");
  p(cx - 54, trunkY - 60, 24, 30, "#357a4c");
  p(cx + 30, trunkY - 64, 24, 34, "#357a4c");
  p(cx - 24, trunkY - 92, 30, 16, "#4fa66b");
  p(cx + 6, trunkY - 70, 18, 12, "#4fa66b");
}

function flowerBed(p: Paint, x: number, y: number, w: number, colours: string[]) {
  p(x, y, w, 44, "#7a5434");
  p(x, y, w, 4, "#94673f");
  for (let fx = x + 8, i = 0; fx < x + w - 8; fx += 16, i++) {
    for (const row of [0, 1]) {
      const fy = y + 10 + row * 18 + (i % 2) * 4;
      p(fx + 2, fy + 4, 2, 8, "#3f8f5a");
      p(fx, fy, 6, 6, colours[(i + row) % colours.length]!);
      p(fx + 2, fy + 2, 2, 2, "#f2d06b");
    }
  }
}

function pond(p: Paint) {
  if (p.rich) {
    // Stone rim, deep water with a lighter edge, a sky reflection, lily pads and fish.
    p.contact(760, 568, 180, 16, 0.25);
    p.ellipse(760, 490, 172, 92, { v: ["#c9c4b8", "#a8a49a", "#8a867c"] });
    p.ellipse(760, 490, 160, 80, { v: ["#5fb0e0", "#3d84bb", "#2e6a9a"] });
    p.ellipse(760, 500, 120, 52, "rgba(20,60,100,0.25)");
    p.ellipse(700, 452, 70, 10, "rgba(255,255,255,0.22)");
    for (const [x, y, r] of [
      [670, 477, 12],
      [851, 447, 10],
      [771, 507, 11],
    ] as const) {
      p.shape({ x: x - r, y: y - r * 0.7, w: r * 2, h: r * 1.4 }, { v: ["#5cb878", "#3f8f5a"] }, (c) => {
        c.ellipse(x, y, r, r * 0.7, 0, 0.35, Math.PI * 2 - 0.1);
        c.lineTo(x, y);
        c.closePath();
      });
    }
    p.ellipse(847, 441, 3.5, 3.5, "#e879a8");
    p.ellipse(726, 470, 6, 2.6, "#f08a24");
    p.ellipse(806, 492, 6, 2.6, "#f08a24");
    return;
  }
  // Stone rim, water, depth, lily pads and two fish.
  p(600, 404, 320, 172, "#a8a49a");
  p(588, 420, 344, 140, "#a8a49a");
  p(612, 414, 296, 152, "#4f9fd6");
  p(600, 430, 320, 120, "#4f9fd6");
  p(650, 450, 220, 80, "#3d84bb");
  for (const [x, y, w] of [
    [640, 430, 40],
    [800, 520, 60],
    [700, 540, 30],
  ] as const)
    p(x, y, w, 3, "#bfe3f5");
  for (const [x, y] of [
    [660, 470],
    [840, 440],
    [760, 500],
  ] as const) {
    p(x, y, 22, 14, "#3f8f5a");
    p(x + 14, y + 4, 8, 4, "#4f9fd6");
  }
  p(844, 438, 6, 6, "#e879a8");
  p(720, 468, 12, 5, "#f08a24");
  p(800, 490, 12, 5, "#f08a24");
  for (let x = 596; x < 920; x += 46) p(x, 398, 18, 8, "#c4c0b6");
}

export const WORLD_DECOR: Record<WorldRoomId, (p: Paint, room: LobbyRoomDef, palette: Palette) => void> = {
  pantry(p) {
    // Upper cabinets, the counter with a sink, the fridge, two tables, a bin, a clock and plants.
    for (const [from, to] of [
      [380, 430],
      [520, 700],
    ] as const) {
      p(from, 14, to - from, 32, "#e9e4d8");
      p(from, 44, to - from, 3, "#c4bba8");
      for (let x = from + (to - from) / 4; x < to; x += (to - from) / 2) p(x - 1, 24, 2, 10, "#8d959c");
    }
    p(40, 98, 160, 50, "#e9e4d8");
    p(248, 98, 460, 50, "#e9e4d8");
    p(40, 96, 160, 12, "#d9d4c7");
    p(248, 96, 460, 12, "#d9d4c7");
    for (let x = 48; x < 700; x += 52) {
      if (x > 190 && x < 250) continue;
      p(x, 114, 44, 30, "#f4f1ea");
      p(x + 20, 124, 4, 8, "#8d959c");
    }
    // Sink and tap.
    p(548, 98, 64, 10, "#9aa3ab");
    p(554, 100, 52, 6, "#5f6870");
    p(576, 86, 6, 12, "#b5bcc1");
    // Fridge.
    p(440, 20, 64, 128, "#dfe6ea");
    p(440, 20, 64, 4, "#f4f6f8");
    p(440, 70, 64, 3, "#b5bcc1");
    p(494, 34, 4, 26, "#8d959c");
    p(494, 82, 4, 40, "#8d959c");
    p(450, 30, 16, 12, "#f2d06b");
    roundTable(p, 300, 350);
    roundTable(p, 620, 350);
    for (const x of [300, 620]) p.glow(x, 350, 90, "#ffd68a", 0.3, 0.6);
    mug(p, 286, 336, "#f4f1ea");
    mug(p, 630, 344, "#e5533d");
    p(724, 120, 26, 30, "#5f6870");
    p(722, 116, 30, 6, "#40464c");
    plant(p, 60, 600);
    plant(p, 900, 600);
    bigPlant(p, 900, 220);
  },
  rest(p) {
    // Stars on the night-blue wall, nightstands with lamps, a rug and table by the sofas, plants.
    for (let i = 0; i < 26; i++) p(20 + ((i * 97) % 1100), 8 + ((i * 53) % 70), 3, 3, i % 3 ? "#e9e4d8" : "#f2d06b");
    p(760, 20, 80, 28, "#2d3557");
    p(764, 24, 72, 20, "#c9d6f2");
    p(772, 30, 56, 3, "#3f4a73");
    p(772, 36, 40, 3, "#3f4a73");
    for (const x of [180, 320, 460, 600]) {
      p(x - 14, 150, 28, 30, WOOD_DARK);
      p(x - 12, 150, 24, 4, WOOD_LIGHT);
      p(x - 4, 136, 8, 14, "#40464c");
      p(x - 10, 126, 20, 12, "#f2d06b");
      p.glow(x, 150, 60, "#ffcf7a", 0.38, 0.7);
    }
    rug(p, 90, 490, 240, 140, ["#7a6ed0", "#8b7fe0", "#a397ea", "#e9e4ff"], 16);
    p(130, 506, 130, 28, WOOD_DARK);
    p(134, 502, 122, 26, WOOD);
    mug(p, 170, 508, "#f4f1ea");
    p(1060, 290, 12, 70, "#40464c");
    p(1048, 272, 36, 22, "#f2d06b");
    p.glow(1066, 300, 90, "#ffcf7a", 0.42, 0.7);
    bigPlant(p, 790, 180);
    bigPlant(p, 1080, 600);
    plant(p, 60, 700);
    plant(p, 1080, 160);
  },
  garden(p) {
    // Paths from the gate, the pond, trees, a picnic table, flower beds and bushes.
    stonePath(p, { x: 60, y: 480 }, { x: 570, y: 490 });
    stonePath(p, { x: 940, y: 490 }, { x: 1180, y: 380 });
    stonePath(p, { x: 760, y: 600 }, { x: 760, y: 750 });
    pond(p);
    for (const [x, y] of [
      [228, 226],
      [412, 226],
      [1008, 136],
      [148, 770],
      [1288, 470],
    ] as const)
      tree(p, x, y);
    // Picnic table between its benches.
    p(1176, 230, 76, 104, SHADOW);
    p(1172, 224, 76, 104, WOOD_DARK);
    for (let y = 228; y < 324; y += 16) p(1174, y, 72, 12, WOOD);
    p(1196, 250, 12, 10, "#e5533d");
    p(1220, 290, 16, 8, "#f4f1ea");
    flowerBed(p, 420, 790, 180, ["#e5533d", "#f2d06b", "#e879a8"]);
    flowerBed(p, 640, 790, 180, ["#8b7fe0", "#f4f1ea", "#38a3d8"]);
    flowerBed(p, 880, 790, 160, ["#f08a24", "#e5533d", "#f2d06b"]);
    for (const [x, y] of [
      [80, 120],
      [520, 110],
      [1400, 160],
      [1380, 600],
      [300, 600],
      [1100, 880],
    ] as const) {
      p(x - 22, y - 10, 44, 26, "#3f8f5a");
      p(x - 16, y - 16, 32, 12, "#4fa66b");
      p(x - 8, y - 6, 4, 4, "#e879a8");
    }
  },
  office(p) {
    // A runner down the aisle, a printer, a console and plants (the clocks are live objects).
    for (const x of [420, 820]) for (const y of [300, 440, 580]) p.glow(x, y, 120, "#eef4ff", 0.16, 0.6);
    p(590, 210, 60, 650, "#aab1bc");
    p(596, 210, 48, 650, "#b3bac4");
    // Under-desk carpet blocks.
    for (const x0 of [270, 670]) for (const y0 of [250, 390, 530]) p(x0, y0, 292, 96, "rgba(60,70,90,0.08)");
    p(1180, 380, 70, 50, "#e9edf0");
    p(1180, 380, 70, 10, "#c4cad0");
    p(1190, 394, 50, 4, "#40464c");
    p(1196, 368, 38, 14, "#f4f1ea");
    // The supervisor's console.
    p(1100, 640, 220, 50, SHADOW);
    p(1096, 630, 220, 50, "#40464c");
    p(1100, 634, 212, 10, "#5a6168");
    for (const x of [1116, 1176, 1236]) {
      p(x, 600, 48, 34, "#1b1f27");
      p(x + 4, 604, 40, 24, "#12324a");
      sheen(p, x + 4, 604, 40, 24, 0.12);
    }
    bigPlant(p, 1420, 220);
    bigPlant(p, 60, 840);
    bigPlant(p, 1420, 840);
    plant(p, 1000, 860);
  },
  training(p) {
    // The stage, an aisle runner, a side table with water and plants; spotlights on the stage.
    for (const x of [520, 690, 860]) p.glow(x, 190, 110, "#fff0c8", 0.3, 0.5);
    p(380, 112, 620, 150, "#e6d3ad");
    p(380, 112, 620, 4, "#f1e3c4");
    p(380, 256, 620, 10, "#a88a5a");
    p(380, 266, 620, 6, SHADOW);
    p(620, 300, 60, 480, "#b84a4a");
    p(626, 300, 48, 480, "#c85a5a");
    p(1120, 300, 80, 40, WOOD_DARK);
    p(1122, 300, 76, 6, WOOD_LIGHT);
    p(1134, 286, 12, 16, "#9fd3e8");
    p(1160, 290, 8, 10, "#f4f1ea");
    p(1174, 290, 8, 10, "#f4f1ea");
    // The course material on the wall: the four part families people are trained on.
    for (const [x, kind] of [
      [120, "pipe"],
      [190, "flange"],
      [260, "fitting"],
      [330, "valve"],
    ] as const)
      partPoster(p, kind, x, 18);
    bigPlant(p, 1220, 200);
    bigPlant(p, 60, 200);
    plant(p, 1220, 780);
  },
  warehouse(p, room) {
    // Corrugated wall, lane markings, pallets and crates, the forklift and the loading bay.
    const { width, height } = room.size;
    // High-bay lamps pool light down the aisles at night.
    for (let x = 300; x < width - 200; x += 330)
      for (const y of [360, 700]) if (y < height) p.glow(x, y, 150, "#fff3d6", 0.24, 0.6);
    for (let x = 0; x < width; x += 16) p(x, 0, 6, 96, "rgba(0,0,0,0.08)");
    for (let x = 340; x < 1290; x += 40) {
      p(x, 232, 24, 4, "#e9b824");
      p(x, 756, 24, 4, "#e9b824");
    }
    for (let y = 232; y < 760; y += 40) {
      p(332, y, 4, 24, "#e9b824");
      p(1288, y, 4, 24, "#e9b824");
    }
    // Pallets with crates by the racks and in the bay.
    for (const [x, y] of [
      [120, 520],
      [120, 600],
      [1440, 720],
      [1490, 720],
      [1440, 770],
    ] as const) {
      p(x - 4, y + 28, 48, 8, "#9a7a52");
      crate(p, x, y);
    }
    crate(p, 1444, 676, 40, 32);
    // The forklift.
    p(1334, 806, 96, 62, SHADOW);
    p(1330, 800, 70, 54, "#e9b824");
    p(1334, 804, 40, 26, "#40464c");
    p(1338, 808, 32, 18, "#9fd3e8");
    p(1400, 806, 8, 50, "#2b2b2b");
    p(1408, 820, 24, 4, "#5f6870");
    p(1408, 844, 24, 4, "#5f6870");
    p(1334, 850, 14, 12, "#1b1b1b");
    p(1380, 850, 14, 12, "#1b1b1b");
    // Loading bay: a striped edge and a roller shutter in the right wall.
    for (let x = 1300; x < 1560; x += 24) {
      p(x, 960, 12, 20, "#e9b824");
      p(x + 12, 960, 12, 20, "#2b2b2b");
    }
    p(width - 14, 720, 14, 200, "#5b6671");
    for (let y = 724; y < 916; y += 8) p(width - 12, y, 10, 3, "#8d959c");
    // A fire extinguisher and a safety sign.
    p(260, 50, 10, 26, "#c81e2c");
    p(262, 44, 6, 6, "#2b2b2b");
    // Part-family charts for the stock people: pipe, flange, fitting and valve.
    for (const [x, kind] of [
      [340, "pipe"],
      [410, "flange"],
      [480, "fitting"],
      [660, "valve"],
    ] as const)
      partPoster(p, kind, x, 18);
    p(560, 30, 60, 36, "#2f9e6e");
    p(568, 38, 44, 6, "#f4f1ea");
    p(568, 50, 30, 6, "#f4f1ea");
    plant(p, 1540, 200);
  },
};
