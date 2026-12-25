import { paintVacuumDock } from "./vacuum-art";
import { celShade } from "./cel";
import {
  corkBoard,
  cutawayPrint,
  liftPortal,
  projectorScreen,
  sideDoorway,
  tradeMap,
  wallScreen,
  whiteboard,
} from "./prop-walls";
import {
  doorSide,
  type LobbyRoomDef,
  type LobbyRoomId,
  type RoomDoor,
  type RoomObject,
  type Seat,
  WAREHOUSE_CRATE_RACK,
  CURVED_DESK,
  CURVED_SEATS,
  curveTop,
  OFFICE_SCREEN,
} from "@plaza/contracts";
import { plant, rug, shade, SHADOW, sheen, snap, type Paint, type Palette, hash } from "./room-art-kit";
import { helmetHook, warehouseMarkings, warehouseWallThings } from "./room-art-yard";
import { gardenGate, netGate, roofDoors } from "./prop-gates";
import { binderCabinet, hammock, singleBed } from "./prop-store";
import { cantileverRack, cartonPallet, longCrates, palletRack, pipeStack, sideRack } from "./prop-yard";
import { MACHINE_ART } from "./room-art-machines";
import { paintCharger, paintLift, paintWasher, stillForklift } from "./room-art-garage";
import { flowerBed, hedge as paintHedge, pond, shrub, stonePath, tree } from "./prop-green";
import {
  bin,
  bookcase,
  drinkingFountain,
  espressoMachine,
  extinguisher,
  floorLamp,
  fridge,
  microwave as paintMicrowave,
  picnicTable,
  roundTable as paintRoundTable,
  tableLamp,
  terminalStand,
  vendingMachine as paintVending,
  waterCooler,
  woodTable,
} from "./prop-appliances";
import { curvedDesk, deskMug } from "./prop-desk";
import { consoleDesk, glassOf, sideTable, waterJug } from "./prop-furniture";
import { CHROME, OAK, PINE, panel, slab } from "./prop-kit";
import { paintThing } from "./room-art-props";
import { blueBin, crazyPaving, deckWalk, deskRun, hoseCabinet } from "./room-art-site";
import { LAWN_END } from "./lawn-edge";
import { floodlight, golfMural, netFence, palm, plantWall } from "./prop-roof";
import { carpetBand, dashCarpet, slatScreen, slatTable, terraceTable, umbrellaPole } from "./prop-office";
import { wallBoxes, type WallBox } from "./wall-slots";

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
  rest: { floorA: "#c9b399", floorB: "#c5af95", wall: "#3f4a73", wallTrim: "#2d3557", window: "#c9d6f2" },
  garden: { floorA: "#8cc56b", floorB: "#84bd63", wall: "#4f8a3a", wallTrim: "#3f7330", window: "#d8ecf7" },
  // Warm gray loop pile and a white wall, as in the real desk hall.
  office: { floorA: "#adaaa6", floorB: "#a29f9b", wall: "#d9d9d5", wallTrim: "#7f8187", window: "#bcd9ee" },
  training: { floorA: "#7f8594", floorB: "#777d8c", wall: "#e8e2d4", wallTrim: "#b9ad94", window: "#dcecf7" },
  warehouse: { floorA: "#aeafa8", floorB: "#a7a8a1", wall: "#7d8a96", wallTrim: "#5b6671", window: "#cfe0ea" },
};

/** Stretches of the warehouse's back wall kept plain, so its windows and season decor stay well apart. */
const WAREHOUSE_PLAIN = [220, 760, 1180, 1440] as const;

/** Stretches of wall with cabinets or signs on them, where no window goes (objects keep their own clear). */
export const WORLD_WALL_FEATURES: Partial<Record<WorldRoomId, [number, number][]>> = {
  pantry: [[360, 720]],
  rest: [[740, 860]],
  // The trade map.
  office: [[904, 1054]],
  // The two course posters.
  training: [[844, 972]],
  warehouse: [[240, 290], [330, 720], ...WAREHOUSE_PLAIN.map((x): [number, number] => [x - 3, x + 17])],
};

/** Rooms with no walls: the garden paints its own ground and hedges instead of floor and wall. */
export const OUTDOOR: ReadonlySet<LobbyRoomId> = new Set(["garden"]);

const WOOD = "#b07b4f";
const WOOD_DARK = "#8a5a2b";
const WOOD_LIGHT = "#c99a68";
const STEEL = "#9aa3ab";
const STEEL_DARK = "#5f6870";
const INK = "#2b2b33";

/** A round table on a pedestal, centred on (`x`, `y`). */
function roundTable(p: Paint, x: number, y: number, w = 68, h = 52) {
  if (p.rich) return paintRoundTable(p, x, y, w, h, PINE);
  p(x - w / 2 + 4, y - h / 2 + 6, w, h, SHADOW);
  p(x - w / 2 + 6, y - h / 2, w - 12, h, WOOD_DARK);
  p(x - w / 2, y - h / 2 + 6, w, h - 12, WOOD_DARK);
  p(x - w / 2 + 8, y - h / 2 + 2, w - 16, h - 8, WOOD);
  p(x - w / 2 + 2, y - h / 2 + 8, w - 4, h - 20, WOOD);
  p(x - w / 2 + 12, y - h / 2 + 6, w / 3, 4, WOOD_LIGHT);
}

function mug(p: Paint, x: number, y: number, colour: string) {
  if (p.rich) {
    p.contact(x + 4, y + 8, 7, 2.4, 0.3);
    deskMug(p, x + 4, y + 2, colour, 4);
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
  if (p.rich) return sideDoorway(p, wallX, door.y, door.h, left, palette.wallTrim);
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
  if (p.rich) return espressoMachine(p, o);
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
  if (p.rich) return waterCooler(p, o);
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
  if (p.rich) return paintMicrowave(p, o);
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
  if (p.rich) return paintVending(p, o, drinks);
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
}

/** A screen's look by variant. world-draw.ts adds the moving picture on top. */
function screen(p: Paint, o: RoomObject) {
  const { x, y, w, h } = o;
  switch (o.variant ?? "monitor") {
    case "wall":
    case "monitor": {
      if (p.rich) {
        // Every one of them has something live on its glass (world-objects.ts).
        wallScreen(p, o, 5);
        return;
      }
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
      if (p.rich) {
        // Stickies are laid over the training room's; the meeting room's shows somebody's plan.
        whiteboard(p, o, true);
        return;
      }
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
      if (p.rich) {
        projectorScreen(p, o);
        return;
      }
      p(x - 6, y, w + 12, 8, "#5b5f66");
      p(x + 4, y + 10, w - 8, h - 14, SHADOW);
      p(x, y + 6, w, h - 10, "#f4f6f8");
      p(x + 8, y + 12, w - 16, h - 24, "#dfe9f2");
      p(x, y + h - 6, w, 4, "#5b5f66");
      return;
    }
    case "board": {
      // The bound ones have their own words and notes drawn live; the menu wears a few slips of its own.
      if (p.rich) return corkBoard(p, o, o.bind === "cafe-menu" || o.bind === "gym-board" || o.bind === "garage-board");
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

/** A rack seen from its aisle (prop-yard.ts); the flat build keeps a plain one. */
function rack(p: Paint, o: RoomObject) {
  const { x, y, w, h } = o;
  const kind = o.bind ?? "";
  if (p.rich) {
    if (kind === "pipes") cantileverRack(p, o);
    else palletRack(p, o, kind);
    return;
  }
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
  if (p.rich) return terminalStand(p, o);
  const { x, y, w, h } = o;
  p(x + 6, y + h - 6, w - 8, 10, SHADOW);
  p(x + w / 2 - 5, y + h * 0.5, 10, h * 0.5, "#40464c");
  p(x + w / 2 - 14, y + h - 6, 28, 6, "#2b2f34");
  p(x, y, w, h * 0.56, "#2b2f34");
  p(x + 4, y + 4, w - 8, h * 0.56 - 10, "#0d2a1f");
  for (let i = 0; i < 3; i++) p(x + 8, y + 8 + i * 6, (w - 18) * (1 - i * 0.25), 3, "#3fb68b");
  p(x + 6, y + h * 0.56 - 6, w - 12, 4, "#5a6168");
}

const SPINES = ["#c0392b", "#2e86c1", "#27ae60", "#f1c40f", "#8e44ad", "#e67e22", "#16a085"];

/** A bookshelf on the wall: shelf units of three rows of spines each, and a brass plaque. */
function bookshelf(p: Paint, o: RoomObject) {
  const { x, y, w, h } = o;
  const row = (h - 4) / 3;
  if (p.rich) {
    for (let ux = x; ux + 40 <= x + w; ux += 64)
      bookcase(p, { x: ux, y, w: Math.min(56, x + w - ux), h }, "#7d5537", 3, ux);
    p.box(x + w / 2 - 18, y + h - 7, 36, 6, { v: ["#e8c75a", "#a8841f"] }, 2);
    return;
  }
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
  if (p.rich) return liftPortal(p, o);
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
  if (p.rich) return drinkingFountain(p, o);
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
    case "evcharger":
      return paintCharger(p);
    case "carwash":
      return paintWasher(p);
    case "carlift":
      return paintLift(p);
    case "vacuum":
      return paintVacuumDock(p, object);
    case "umbrella":
      return umbrellaPole(p, object.x + 10, object.y + 96);
    case "fingerprint":
    case "facescan":
    case "filter":
    case "espresso":
      return MACHINE_ART[object.kind](p, object);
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

/** Paints a bed, a hammock or the presenter's spot, or any newer seat in the flat build (the rest is prop-seats.ts). False when it does not know the kind. */
export function paintWorldSeat(p: Paint, seat: Seat, room: LobbyRoomId, index: number): boolean {
  if (!p.rich) return flatWorldSeat(p, seat, room, index);
  const { x, y } = seat;
  switch (seat.kind) {
    case "bed": {
      singleBed(p, x, y, beddingOf(index));
      return true;
    }
    case "hammock": {
      hammock(p, x, y, room === "garden" ? 84 : 62, room !== "garden");
      return true;
    }
    case "podium": {
      // The presenter stands here; the lectern is beside them so it never hides them.
      p.contact(x, y + 14, 22, 5, 0.16);
      // The training room's lectern is an object of its own (the one you press E at).
      if (room === "training") return true;
      p.contact(x + 45, y + 22, 18, 5, 0.32);
      p.shape(
        { x: x + 32, y: y - 18, w: 26, h: 40 },
        { h: [WOOD_DARK, WOOD, shade(WOOD_DARK, -0.06)] },
        (c) => {
          c.moveTo(x + 34, y - 18);
          c.lineTo(x + 56, y - 18);
          c.lineTo(x + 58, y + 22);
          c.lineTo(x + 32, y + 22);
          c.closePath();
        },
        4,
      );
      p.box(x + 37, y - 10, 16, 22, "rgba(255,240,220,0.12)", 2);
      p.box(x + 29, y - 26, 32, 9, { v: [WOOD_LIGHT, WOOD] }, 3);
      p.box(x + 36, y - 25, 14, 6, "#f4f1ea", 1);
      p.stroke("#40464c", 1.4, (c) => {
        c.moveTo(x + 52, y - 22);
        c.quadraticCurveTo(x + 54, y - 30, x + 48, y - 34);
      });
      p.box(x + 44, y - 37, 7, 5, "#2b2b2b", 2.5);
      return true;
    }
    default:
      return false;
  }
}

/** The seats' flat build, which seasonal decor reads for bare floor. */
function flatWorldSeat(p: Paint, seat: Seat, room: LobbyRoomId, index: number): boolean {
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
    // Lawn: flat green, crisp mown stripes, tufts and daisies.
    p.rect(0, 0, width, height, palette.floorA);
    for (let x = 0; x < width; x += 96) p.rect(x, 0, 48, height, "rgba(255,255,255,0.05)");
    // Every tuft in one path, one stroke: a stroke call per tuft costs more than the lines.
    p.stroke("#5f9a45", 1.2, (c) => {
      for (let y = 0; y < height; y += 32)
        for (let x = 0; x < width; x += 32) {
          const seed = (x * 7 + y * 13) % 11;
          // The lawn's own tufts move (grass.ts); these are the golf course's.
          if (seed >= 3 || x < LAWN_END) continue;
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
  } else
    for (let y = 0; y < height; y += 32)
      for (let x = 0; x < width; x += 32) {
        const odd = (Math.floor(x / 32) + Math.floor(y / 32)) % 2 === 1;
        p(x, y, 32, 32, odd ? palette.floorB : palette.floorA);
      }
  const hedge = (x: number, y: number, w: number, h: number) =>
    p.rich ? paintHedge(p, x, y, w, h, palette.wall) : p(x, y, w, h, palette.wallTrim);
  const gates = room.doors.filter((door) => doorSide(room, door) === "left").sort((a, b) => a.y - b.y);
  if (p.rich) {
    // A bed of dark soil along the foot of the hedges, cut to the lawn with a spade's clean edge.
    p.stroke("rgba(58,92,40,0.55)", 3, (c) => c.roundRect(37, 49, width - 74, height - 86, 6));
    p.stroke("#7d6244", 12, (c) => c.roundRect(30, 42, width - 60, height - 72, 4));
  }
  hedge(0, 0, width, 40);
  // The white parapet at the terrace's end of the roof, green growing down it.
  if (p.rich) plantWall(p, { x: 28, y: 0, w: 1540, h: 40 });
  hedge(0, height - 28, width, 28);
  hedge(width - 28, 0, 28, height);
  let from = 0;
  for (const { y, h } of gates) {
    hedge(0, from, 28, y - 12 - from);
    from = y + h + 12;
  }
  hedge(0, from, 28, height - from);
  for (const { y, h } of gates) gardenGate(p, 0, y, 30, h);
  for (const door of room.doors) if (doorSide(room, door) === "top") roofDoors(p, door.x, door.w, 42);
}

/** A room's decor painter. `windows` are the painted window frames (room-art.ts `windowBoxes`), for wall pieces that keep off them. */
export type DecorPainter = (p: Paint, room: LobbyRoomDef, palette: Palette, windows: readonly WallBox[]) => void;

/** A patch of terracotta tiles set into a tiled floor, on its grid (`size`), with a pale border. */
function tileZone(p: Paint, x: number, y: number, w: number, h: number, size: number) {
  p.rect(x - 4, y - 4, w + 8, h + 8, "#b7a58f");
  p.rect(x - 3, y - 3, w + 6, h + 6, "#efe7d8");
  p.rect(x, y, w, h, "#bf8a70");
  for (let ty = y, j = 0; ty < y + h; ty += size, j++)
    for (let tx = x, i = 0; tx < x + w; tx += size, i++)
      p.rect(tx + 1, ty + 1, size - 2, size - 2, (i + j) % 2 ? "#d3a185" : "#ce9b7f");
}

export const WORLD_DECOR: Record<WorldRoomId, DecorPainter> = {
  pantry(p) {
    // Subway-tile splashback, upper cabinets, the counter with a sink, the fridge, two tables with
    // pendant lights, a pedal bin and plants.
    for (const [from, to] of [
      [40, 200],
      [248, 440],
      [504, 708],
    ] as const) {
      p.rect(from, 50, to - from, 46, "#eef5f2");
      // Grout as one stroke: a box per tile costs a repaint several times more.
      p.stroke("#c9d8d3", 1, (c) => {
        for (let y = 50, r = 0; y < 96; y += 8, r++) {
          c.moveTo(from, y);
          c.lineTo(to, y);
          for (let x = from + (r % 2 ? 8 : 16); x < to; x += 16) {
            c.moveTo(x, y);
            c.lineTo(x, Math.min(96, y + 8));
          }
        }
      });
    }
    for (const [from, to] of [
      [380, 430],
      [520, 700],
    ] as const) {
      const doors = Math.max(1, Math.round((to - from) / 45));
      const dw = (to - from) / doors;
      p.shadow(from, 14, to - from, 32, 5);
      p.box(from, 14, to - from, 34, celShade("#ece5d6", 0.3), 1.6);
      p.rect(from + 2, 46, to - from - 4, 1.4, "#fff1c9");
      for (let d = 0; d < doors; d++) {
        const x = from + d * dw + 1;
        panel(p, x, 14, dw - 2, 31, "#f4efe3", 1.4, 1.4);
        p.stroke("rgba(120,104,80,0.34)", 0.8, (c) => c.roundRect(x + 3.6, 18, dw - 10, 22, 1));
        p.box(d % 2 ? x + 3 : x + dw - 7.4, 31, 2, 9, CHROME, 1);
      }
    }
    for (const [from, to] of [
      [40, 200],
      [248, 708],
    ] as const) {
      const w = to - from;
      const door = "#eee7d8";
      p.shadow(from, 98, w, 50, 3);
      p.box(from + 3, 142, w - 6, 6, "#5b5348", 1);
      p.box(from, 104, w, 40, celShade(door, 0.26), 1.4);
      for (let x = from + 4; x + 40 <= to; x += 48) {
        if (x > 436 && x < 508) continue;
        p.box(x, 111, 44, 31, celShade(door, 0.14), 1.4);
        p.box(x, 111, 43, 29.8, door, 1.4);
        p.stroke("rgba(120,104,80,0.32)", 0.8, (c) => c.roundRect(x + 4, 121, 34.6, 16, 1));
        p.box(x + 14, 114.6, 16, 2.4, celShade(CHROME, 0.3), 1.2);
        p.box(x + 14, 114.6, 16, 1.4, CHROME, 0.8);
      }
      // A speckled stone worktop.
      slab(p, from - 2, 94, w + 4, 10, 3.4, "#b9c2c1", 1.6);
      p.stroke("rgba(70,80,86,0.34)", 1, (c) => {
        for (let i = 0; i < w / 7; i++) {
          const sx = from + 3 + hash(i, from) * (w - 7);
          const sy = 95.6 + hash(i, from + 1) * 7;
          c.moveTo(sx, sy);
          c.lineTo(sx + 1, sy + 0.3);
        }
      });
    }
    // Fridge: two doors, long handles and a note under a magnet.
    fridge(p, { x: 440, y: 20, w: 64, h: 128 });
    // The floor under the tables changes to warm terracotta tiles, on the room's own 48-unit grid.
    tileZone(p, 192, 290, 576, 192, 48);
    for (const x of [330, 630]) {
      roundTable(p, x, 370);
      p.glow(x, 370, 90, "#ffd68a", 0.3, 0.6);
    }
    mug(p, 316, 356, "#f4f1ea");
    mug(p, 640, 364, "#e5533d");
    // A steel pedal bin.
    bin(p, 737, 150, 26, 36, "#b9c1c9");
    plant(p, 60, 600);
    plant(p, 900, 600);
  },
  rest(p, room, _palette, windows) {
    // Stars on the night-blue wall (not on the windows or behind what hangs there), the house tips
    // board, nightstands with lamps, a rug and table by the sofas, an arc lamp by the hammocks, plants.
    const hung = [...windows, ...wallBoxes(room)];
    for (let i = 0; i < 26; i++) {
      const sx = 20 + ((i * 97) % 1100);
      const sy = 8 + ((i * 53) % 62);
      if (hung.some((b) => sx + 7 > b.x && sx - 7 < b.x + b.w && sy + 7 > b.y && sy - 7 < b.y + b.h)) continue;
      const gold = i % 3 === 0;
      if (i % 5 === 0 && p.rich)
        p.shape({ x: sx - 4, y: sy - 4, w: 8, h: 8 }, gold ? "#f2d06b" : "#e9e4d8", (c) => {
          c.moveTo(sx, sy - 4);
          c.quadraticCurveTo(sx, sy, sx + 4, sy);
          c.quadraticCurveTo(sx, sy, sx, sy + 4);
          c.quadraticCurveTo(sx, sy, sx - 4, sy);
          c.quadraticCurveTo(sx, sy, sx, sy - 4);
        });
      else p.ellipse(sx, sy, 1.4, 1.4, gold ? "#f2d06b" : "#e9e4d8");
    }
    for (const x of [180, 320, 460, 600]) {
      sideTable(p, x - 14, 148, 28, 34);
      tableLamp(p, x, 155);
      p.glow(x, 150, 60, "#ffcf7a", 0.38, 0.7);
    }
    // The sofa faces the room, its coffee table in front of it (v2.43).
    // A long runner at the feet of the beds, a woven mat under both hammocks, a round-cornered rug
    // for the bean bags in the middle of the room.
    rug(p, 64, 244, 650, 58, ["#6d77b0", "#7f89c4", "#8d97d2", "#e9e4ff"], 12);
    rug(p, 846, 204, 188, 296, ["#8a6a4a", "#a5815c", "#b8946c", "#f4e2bd"], 14);
    rug(p, 450, 390, 270, 130, ["#4f8f8a", "#62a59f", "#74b6ae", "#e6f6f2"], 30);
    roundTable(p, 585, 446, 38, 24);
    mug(p, 585, 441, "#f4f1ea");
    rug(p, 76, 500, 240, 136, ["#7a6ed0", "#8b7fe0", "#a397ea", "#e9e4ff"], 16);
    woodTable(p, 130, 584, 130, 28, PINE, 7);
    mug(p, 170, 590, "#f4f1ea");
    p.box(212, 592, 22, 14, "#e9b824", 2);
    // An arc floor lamp.
    floorLamp(p, 1066, 360, 88, 17);
    p.glow(1066, 300, 90, "#ffcf7a", 0.42, 0.7);
    // Below the musholla door, not in it (v2.43).
    plant(p, 60, 700);
    plant(p, 1080, 160);
  },
  garden(p, room) {
    // The terrace inside the gate, as on the real roof: slate crazy paving either side of a timber
    // deck walkway, black slatted chairs round wooden tables, the fire-hose cabinet on its column.
    crazyPaving(p, 28, 352, 320, 240, true);
    crazyPaving(p, 28, 646, 320, 66, true);
    deckWalk(p, 28, 592, 330, 54);
    terraceTable(p, 256, 406);
    hoseCabinet(p, 36, 192);
    // The path from the cafe's gate past the pond to the gym's, one line across the lawn, and one down to the flowers.
    stonePath(p, { x: 384, y: 618 }, { x: 930, y: 618 });
    stonePath(p, { x: 1074, y: 618 }, { x: 1560, y: 618 });
    stonePath(p, { x: 180, y: 78 }, { x: 180, y: 330 });
    stonePath(p, { x: 760, y: 656 }, { x: 760, y: 750 });
    // Off to the golf course; and a timber deck for the yoga mat.
    stonePath(p, { x: 1330, y: 330 }, { x: 1480, y: 330 });
    deckWalk(p, 956, 622, 98, 128);
    pond(p);
    for (const [x, y] of [
      [228, 226],
      [412, 226],
    ] as const)
      tree(p, x, y);
    for (const [x, y] of [
      [1008, 136],
      [148, 770],
      [1288, 470],
    ] as const)
      palm(p, x, y);
    // The putting green's painted wall, and the net round it with its floodlights.
    golfMural(p, { x: 1580, y: 4, w: 500, h: 66 });
    netFence(p, { x: 2084, y: 0, w: 28, h: 932 }, 116);
    netFence(p, { x: 1580, y: 932, w: 532, h: 28 }, 118);
    for (const y of [150, 420, 720]) floodlight(p, 2084, y, -1);
    const gym = room.doors.find((door) => door.to === "gym");
    if (gym) netGate(p, 2084, gym.y, 28, gym.h);
    // Picnic table between its benches.
    picnicTable(p, 1172, 224, 76, 104, PINE);
    p.box(1196, 250, 14, 10, "#e5533d", 2);
    p.stroke("rgba(255,255,255,0.7)", 0.8, (c) => {
      c.moveTo(1196, 255);
      c.lineTo(1210, 255);
      c.moveTo(1203, 250);
      c.lineTo(1203, 260);
    });
    p.box(1220, 290, 16, 8, "#f4f1ea", 2);
    flowerBed(p, 420, 790, 180, ["#e5533d", "#f2d06b", "#e879a8"]);
    flowerBed(p, 640, 790, 180, ["#8b7fe0", "#f4f1ea", "#38a3d8"]);
    flowerBed(p, 880, 790, 160, ["#f08a24", "#e5533d", "#f2d06b"]);
    for (const [x, y] of [
      [80, 120],
      [520, 110],
      [1400, 160],
      [1390, 520],
      [384, 556],
      [1180, 880],
    ] as const)
      shrub(p, x, y);
  },
  office(p) {
    // Ceiling light pools, a runner down the aisle, desk zones, a binder cabinet, the printer, the
    // supervisor's console and plants (the clocks are live objects).
    for (const x of [420, 820]) for (const y of [300, 440, 580]) p.glow(x, y, 120, "#eef4ff", 0.16, 0.6);
    // The light curve that sweeps through the desk hall: from the lift between the desks to the meeting room's door,
    // and off it in one long bend to the server room's.
    if (p.rich)
      p.clip(
        (c) => c.rect(230, 130, 1207, 732),
        () =>
          carpetBand(p, 34, (c) => {
            // Round the near side of the curved desk to the training room's door.
            const { x0, x1 } = CURVED_DESK;
            const by = (x: number) => curveTop(x) + 90;
            c.moveTo(200, 178);
            c.bezierCurveTo(500, 176, 540, by(x0 - 40) - 70, x0 - 30, by(x0 - 30));
            for (let x = x0; x <= x1 + 90; x += 20) c.lineTo(x, by(x));
            c.moveTo(602, 428);
            c.bezierCurveTo(618, 470, 620, 640, 620, 890);
          }),
      );
    else p.box(590, 400, 60, 460, "#c9c2b2", 4);
    // Dark navy carpet with a thin blue weave at the lift, as in the real lift hall.
    dashCarpet(p, { x: 40, y: 126, w: 220, h: 178 }, "#2b3145", ["#4a6fa8", "#3c4a70", "#3f5f95"], 5);
    // Desk zones: each row's chairs (behind the desks) and desks.
    for (const y0 of [212, 352, 492]) p.box(270, y0, 292, 96, "rgba(60,70,90,0.07)", 10);
    // Bench desk runs through each row (the desks paint their own tops over them), blue bins.
    for (const y of [320, 460, 600]) deskRun(p, 276, 556, y);
    curvedDesk(
      p,
      CURVED_SEATS.map(({ x }) => x),
    );
    slatScreen(p, OFFICE_SCREEN.x, OFFICE_SCREEN.y, OFFICE_SCREEN.w);
    for (const [x, y] of [
      [570, 476],
      [570, 616],
    ] as const)
      blueBin(p, x, y);
    // A low cabinet of ring binders under the wall screens.
    binderCabinet(p, 1040, 104, 160, 38);
    // Where the company buys and sells, over the print wall.
    tradeMap(p, { x: 904, y: 8, w: 150, h: 72 });
    // The breakout corner: a rug under the two sofas and their coffee table, the aquarium beside it.
    dashCarpet(p, { x: 1112, y: 650, w: 172, h: 144 }, "#3a4650", ["#2f8d8b", "#a7adb2", "#c0463f"]);
    slatTable(p, 1148, 742, 100, 24);
    p.box(1162, 750, 20, 13, "#c0392b", 1.5);
    p.box(1166, 752, 20, 13, "#f4f1ea", 1.5);
    mug(p, 1222, 750, "#7ee0ff");
    // The supervisor's console, facing the desks from the right; its middle monitor is the console object itself.
    consoleDesk(p, 1096, 270, 220, [
      [1140, "map"],
      [1262, "chart"],
    ]);
  },
  training(p) {
    // The stage, centred on the seats, with the TV over it, a portrait board on a stand either
    // side; one plain carpet under the seats; a side table with water by the wall.
    for (const x of [470, 640, 810]) p.glow(x, 190, 110, "#fff0c8", 0.3, 0.5);
    p.shadow(290, 112, 700, 172, 3);
    p.box(290, 112, 700, 168, { v: ["#ead9b6", "#dcc79f"] }, 4);
    if (p.rich)
      for (let y = 112 + 25; y < 280; y += 25) p.rect(292, snap(y, p.scale), 696, 1 / p.scale, "rgba(120,90,50,0.18)");
    p.rect(292, 113, 696, 1.2, "rgba(255,255,255,0.4)");
    p.box(290, 276, 700, 12, { v: ["#b8996a", "#8a6c44"] }, [0, 0, 4, 4]);
    // The seats' carpet, its aisle in line with the TV.
    rug(p, 378, 326, 524, 362, ["#333c4e", "#3c465a", "#455067", "#c8d2e0"], 12);
    // Side table with a water jug and glasses.
    woodTable(p, 1160, 300, 80, 34, OAK, 5);
    waterJug(p, 1180, 316);
    for (const gx of [1218, 1230]) glassOf(p, gx, 314);
    // The course material on the wall: pipe and valve.
    cutawayPrint(p, "pipe", { x: 848, y: 14, w: 56, h: 70 });
    cutawayPrint(p, "valve", { x: 916, y: 14, w: 56, h: 70 });
    plant(p, 1220, 780);
    plant(p, 60, 780);
  },
  warehouse(p, room) {
    // Floor and wall: room-art-yard.ts. Pallets and crates, the forklift and the loading bay.
    const { width, height } = room.size;
    // High-bay lamps pool light down the aisles at night.
    for (let x = 300; x < width - 200; x += 330)
      for (const y of [360, 700]) if (y < height) p.glow(x, y, 150, "#fff3d6", 0.24, 0.6);
    warehouseWallThings(p);
    warehouseMarkings(p);
    // The tall rack down the left wall, the stacks of pipe.
    sideRack(p, WAREHOUSE_CRATE_RACK);
    pipeStack(p, 380, 920, 320, false);
    pipeStack(p, 740, 920, 320, true);
    // By the bay, clear of the garage door: long crates in a row, cartons on a pallet.
    longCrates(p, 1436, 676, 102, 4);
    cartonPallet(p, 1486, 728, 3, 3);
    // The forklift.
    stillForklift(p, 1370, 860, "#ee7430");
    // Loading bay: a roller shutter in the right wall.
    p(width - 14, 720, 14, 200, "#5b6671");
    if (p.rich) {
      // The roller gate: grey slats with a dark bottom rail.
      p.rect(width - 13, 722, 12, 196, { h: ["#8d959c", "#c4cad0"] });
      for (let y = 726; y < 916; y += 6) p.rect(width - 13, y, 12, 1.4, "rgba(40,50,60,0.3)");
    } else for (let y = 724; y < 916; y += 8) p(width - 12, y, 10, 3, "#8d959c");
    helmetHook(p, 311, 24);
    // A fire extinguisher.
    extinguisher(p, 260, 44);
    // Part-family charts for the stock people: pipe, flange, fitting and valve.
    for (const [x, kind] of [
      [340, "pipe"],
      [410, "flange"],
      [480, "fitting"],
      [656, "valve"],
    ] as const)
      cutawayPrint(p, kind, { x, y: 14, w: 58, h: 70 });
    plant(p, 1540, 200);
  },
};
