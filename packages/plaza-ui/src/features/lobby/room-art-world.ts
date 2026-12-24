import {
  doorSide,
  type LobbyRoomDef,
  type LobbyRoomId,
  type RoomDoor,
  type RoomObject,
  type Seat,
  WAREHOUSE_CRATE_RACK,
} from "@plaza/contracts";
import {
  bigPlant,
  crate,
  partPoster,
  plant,
  rgba,
  rug,
  shade,
  SHADOW,
  sheen,
  snap,
  type Paint,
  type Palette,
  type PathPen,
} from "./room-art-kit";
import { MACHINE_ART } from "./room-art-machines";
import { flowerBed, hedge as paintHedge, pond, shrub, stonePath, tree } from "./prop-green";
import {
  bin,
  bookcase,
  drinkingFountain,
  espressoMachine,
  extinguisher,
  floorLamp,
  forklift,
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
import { deskMug } from "./prop-desk";
import { consoleDesk, glassOf, sideTable, waterJug } from "./prop-furniture";
import { OAK, PINE } from "./prop-kit";
import { paintThing } from "./room-art-props";
import {
  crateRack,
  blueBin,
  crazyPaving,
  deckWalk,
  deskRun,
  epoxyAisle,
  hoseCabinet,
  patternCarpet,
  pipeStack,
  terraceSet,
} from "./room-art-site";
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
  rest: { floorA: "#b7a9cf", floorB: "#ad9ec6", wall: "#3f4a73", wallTrim: "#2d3557", window: "#c9d6f2" },
  garden: { floorA: "#8cc56b", floorB: "#84bd63", wall: "#4f8a3a", wallTrim: "#3f7330", window: "#d8ecf7" },
  office: { floorA: "#c3c9d2", floorB: "#b9c0ca", wall: "#3b4656", wallTrim: "#2a3340", window: "#bcd9ee" },
  training: { floorA: "#d9c9a9", floorB: "#cfbd99", wall: "#e8e2d4", wallTrim: "#b9ad94", window: "#dcecf7" },
  warehouse: { floorA: "#aeafa8", floorB: "#a7a8a1", wall: "#7d8a96", wallTrim: "#5b6671", window: "#cfe0ea" },
};

/** The warehouse's yellow steel columns on the back wall (left edges, 14 wide); the last stands left of the end window. */
const WAREHOUSE_COLUMNS = [220, 760, 1180, 1440] as const;

/** Stretches of wall with cabinets or signs on them, where no window goes (objects keep their own clear). */
export const WORLD_WALL_FEATURES: Partial<Record<WorldRoomId, [number, number][]>> = {
  pantry: [[360, 720]],
  rest: [[740, 860]],
  // The two course posters.
  training: [[844, 972]],
  warehouse: [
    [240, 290],
    [330, 720],
    // The steel columns (painted 3 past each side with their base plates).
    ...WAREHOUSE_COLUMNS.map((x): [number, number] => [x - 3, x + 17]),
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
        // A slim bezel on a wall bracket, a still chart so it is never blank (world-draw.ts animates it).
        p.box(x, y, w, h, { v: ["#2a2f38", "#15181e"] }, 4, 3);
        p.box(x + 5, y + 5, w - 10, h - 10, { v: ["#174060", "#0f2a40"] }, 2);
        p.box(x + 10, y + 10, w * 0.3, 4, "#7ee0ff", 2);
        for (let i = 0; i < 6; i++) {
          const bh = 4 + ((i * 37) % 30);
          p.box(
            x + 12 + i * (w * 0.06),
            y + h - 10 - bh,
            w * 0.04,
            bh,
            { v: ["#5fd6a4", "#2f9e6e"] },
            [1.5, 1.5, 0, 0],
          );
        }
        p.box(x + w * 0.6, y + 12, w * 0.3, h * 0.45, "#1f4e6b", 2);
        p.box(x + w * 0.62, y + 16, w * 0.22, 4, "#e9b824", 2);
        p.rect(x + 1, y + 1, w - 2, 1, "rgba(255,255,255,0.12)");
        p.box(x + w / 2 - 6, y + h, 12, 5, "#2a2f38", [0, 0, 2, 2]);
        sheen(p, x + 5, y + 5, w - 10, h - 10, 0.09);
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
        // An aluminium-framed whiteboard with marker notes and a pen tray. A portrait one stands on legs.
        if (h > w) {
          p.contact(x + w / 2, y + h + 20, w * 0.55, 5, 0.3);
          for (const lx of [x + 8, x + w - 12]) {
            p.box(lx, y + h - 8, 4, 28, { h: [STEEL_DARK, "#a9b1b8", STEEL_DARK] }, 2);
            p.box(lx - 4, y + h + 17, 12, 3, INK, 1.5);
          }
        }
        p.box(x, y, w, h - 4, { v: ["#d6dce1", "#a9b1b8"] }, 3, 3);
        p.box(x + 4, y + 4, w - 8, h - 14, { v: ["#ffffff", "#f1f3f2"] }, 1.5);
        p.stroke("#3c64b1", 2, (c) => {
          c.moveTo(x + 14, y + 15);
          c.lineTo(x + 14 + w * 0.4, y + 15);
          c.moveTo(x + 14, y + 25);
          c.lineTo(x + 14 + w * 0.55, y + 25);
        });
        p.stroke("#c81e2c", 2, (c) => {
          c.moveTo(x + 14, y + 35);
          c.lineTo(x + 14 + w * 0.3, y + 35);
        });
        p.stroke("#2f7d5b", 1.6, (c) =>
          h > w
            ? c.roundRect(x + 14, y + h * 0.42, w - 28, h * 0.3, 3)
            : c.roundRect(x + w * 0.63, y + 14, w * 0.22, h * 0.34, 3),
        );
        p.box(x + 8, y + h - 9, w - 16, 4, { v: ["#9aa3ab", "#6b737a"] }, 2);
        p.box(x + 16, y + h - 11, 10, 3, "#c81e2c", 1.5);
        p.box(x + 30, y + h - 11, 10, 3, "#3c64b1", 1.5);
        sheen(p, x + 4, y + 4, w - 8, h - 14, 0.14);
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
        // A pull-down screen from its roller case, with a weighted bottom bar.
        p.shadow(x + 2, y + 6, w - 4, h - 10, 3);
        p.box(x - 6, y, w + 12, 8, { v: ["#7a7f86", "#4a4e55"] }, 4);
        p.rect(x, y + 6, w, h - 10, { v: ["#ffffff", "#eef2f6"] });
        p.rect(x + 8, y + 12, w - 16, h - 24, { v: ["#e4edf5", "#d4e1ec"] });
        p.box(x - 2, y + h - 6, w + 4, 4, { v: ["#6b7078", "#40444a"] }, 2);
        p.ellipse(x + w / 2, y + h + 1, 2, 3, "#40444a");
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

/** End-cap colours on the racked pipe, as on the real yard's stacks. */
const CAPS = ["#2f6fb5", "#c8432f", "#e9b824"];

/** The stock on one shelf in the rich build: pipe ends capped in colour, steel parts lit from above. */
function richStock(p: Paint, kind: string, x: number, y: number, w: number, h: number) {
  const steel = { v: ["#e6eaee", "#a9b1b8", "#6b737a"] } as const;
  switch (kind) {
    case "pipes":
      for (let i = 0; i < 3; i++) {
        const py = y + 1 + i * (h / 3);
        const ph = h / 3 - 1.5;
        p.box(x + 6, py, w - 12, ph, steel, ph / 2);
        for (let cx = x + 8; cx < x + w - 10; cx += 46) p.ellipse(cx, py + ph / 2, 2.6, ph / 2, CAPS[(i + cx) % 3]!);
      }
      return;
    case "flanges":
      for (let fx = x + 14; fx < x + w - 14; fx += 24) {
        p.ellipse(fx, y + h / 2, 9, h / 2 - 0.5, { v: ["#dfe3e6", "#8d959c"] });
        p.ellipse(fx, y + h / 2, 3.2, 3, "#3a3f46");
      }
      return;
    case "valves":
      for (let fx = x + 8; fx < x + w - 24; fx += 30) {
        p.box(fx, y + h / 2, 22, h / 2 - 1, steel, 2);
        p.box(fx + 8, y + 3, 6, h / 2, "#5f6870", 1.5);
        p.ellipse(fx + 11, y + 3, 9, 2.6, "#c8432f");
      }
      return;
    case "gaskets":
      for (let fx = x + 14; fx < x + w - 14; fx += 22) {
        p.ellipse(fx, y + h / 2, 8, h / 2 - 0.5, "#24262a");
        p.ellipse(fx, y + h / 2, 3.4, 3, "#e9e4d8");
      }
      return;
    default:
      // Elbows and fittings: in wooden crates with their stock showing, as in the crate racks.
      for (let fx = x + 6, i = 0; fx + 40 < x + w; fx += 47, i++) {
        p.box(fx, y, 42, h, { v: ["#d2a678", "#b8875a", "#94643c"] }, 2);
        p.rect(fx + 2, y + 2, 38, h - 4, "#6e4a2e");
        p.box(fx + 6, y + 3, 30, h - 6, steel, kind === "elbows" ? (h - 6) / 2 : 2);
      }
  }
}

/** A pallet rack seen from the front aisle: blue uprights, orange beams, two shelves of stock. */
function rack(p: Paint, o: RoomObject) {
  const { x, y, w, h } = o;
  const kind = o.bind ?? "";
  if (p.rich) {
    p.shadow(x, y, w, h, 8);
    p.box(x, y, w, 12, { v: ["#d6dade", "#b3bac0"] }, 2);
    p.rect(x, y + 10, w, 3, "#e07a2f");
    const shelf = (h - 18) / 2;
    for (let i = 0; i < 2; i++) {
      const sy = y + 14 + i * shelf;
      p.rect(x, sy, w, shelf - 4, { v: ["#3e444b", "#565d65"] });
      richStock(p, kind, x, sy + 1, w, shelf - 6);
      p.rect(x, sy + shelf - 4, w, 4, { v: ["#f08a3a", "#c8641e"] });
    }
    for (let ux = x; ux < x + w - 6; ux += w / 4) p.rect(ux, y, 6, h, { h: ["#2a5596", "#4f7fc3", "#2a5596"] });
    p.rect(x + w - 6, y, 6, h, { h: ["#2a5596", "#4f7fc3", "#2a5596"] });
    p.box(x + w / 2 - 22, y + h - 14, 44, 10, "#f4f1ea", 1.5);
    p.rect(x + w / 2 - 18, y + h - 11, 36, 3, "#40464c");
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
      // A wooden bed: headboard, frame, mattress, a plump pillow and a folded-back blanket.
      const blanket = beddingOf(index);
      p.contact(x, y + 58, 40, 8, 0.32);
      p.shadow(x - 32, y - 40, 64, 96, 4);
      p.box(x - 34, y - 48, 68, 14, { v: [shade(WOOD, 0.08), WOOD_DARK] }, [7, 7, 2, 2]);
      p.rect(x - 30, y - 46, 60, 1.2, "rgba(255,240,220,0.3)");
      p.box(x - 32, y - 38, 64, 94, { v: [WOOD, shade(WOOD, -0.08)] }, 5);
      p.box(x - 28, y - 36, 56, 88, { v: ["#fbf8f2", "#ebe5da"] }, 4);
      p.box(x - 20, y - 32, 40, 18, { v: ["#ffffff", "#e6e2da"] }, 8);
      p.stroke("rgba(160,150,135,0.5)", 0.8, (c) => {
        c.moveTo(x - 14, y - 23);
        c.quadraticCurveTo(x, y - 20, x + 14, y - 23);
      });
      p.box(x - 29, y + 2, 58, 50, { v: [shade(blanket, 0.06), blanket, shade(blanket, -0.1)] }, [3, 3, 5, 5]);
      p.box(x - 29, y + 1, 58, 8, { v: ["#ffffff", "#e9e4da"] }, 3);
      p.stroke(rgba(shade(blanket, -0.25), 0.4), 0.8, (c) => {
        for (const fx of [x - 12, x + 10]) {
          c.moveTo(fx, y + 14);
          c.quadraticCurveTo(fx + 3, y + 30, fx - 1, y + 48);
        }
      });
      return true;
    }
    case "hammock": {
      // Striped cloth slung on ropes from two posts (or the garden's trees), sagging in the middle.
      const half = room === "garden" ? 84 : 62;
      p.contact(x, y + 22, half - 10, 7, 0.22);
      if (room !== "garden")
        for (const px of [x - half - 4, x + half - 4]) {
          p.contact(px + 4, y + 26, 8, 3, 0.3);
          p.box(px, y - 32, 8, 58, { h: [shade(WOOD_DARK, 0.1), WOOD, WOOD_DARK] }, 3);
          p.ellipse(px + 4, y - 32, 4, 2, WOOD_LIGHT);
        }
      p.stroke("#d9c3a0", 1.4, (c) => {
        c.moveTo(x - half, y - 22);
        c.quadraticCurveTo(x - 50, y - 18, x - 44, y - 12);
        c.moveTo(x + half, y - 22);
        c.quadraticCurveTo(x + 50, y - 18, x + 44, y - 12);
      });
      const cloth = (c: PathPen) => {
        c.moveTo(x - 46, y - 14);
        c.quadraticCurveTo(x, y - 6, x + 46, y - 14);
        c.quadraticCurveTo(x + 40, y + 6, x + 30, y + 14);
        c.quadraticCurveTo(x, y + 22, x - 30, y + 14);
        c.quadraticCurveTo(x - 40, y + 6, x - 46, y - 14);
        c.closePath();
      };
      p.shape({ x: x - 46, y: y - 16, w: 92, h: 36 }, { v: ["#ef6a55", "#e5533d", "#b83a28"] }, cloth);
      p.clip(cloth, () => {
        for (let i = 0; i < 5; i++)
          p.rect(x - 48, y - 12 + i * 7, 96, 2.6, i % 2 ? "rgba(244,241,234,0.85)" : "rgba(233,184,36,0.9)");
        p.rect(x - 48, y + 8, 96, 14, "rgba(60,10,0,0.18)");
      });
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
  } else
    for (let y = 0; y < height; y += 32)
      for (let x = 0; x < width; x += 32) {
        const odd = (Math.floor(x / 32) + Math.floor(y / 32)) % 2 === 1;
        p(x, y, 32, 32, odd ? palette.floorB : palette.floorA);
      }
  const hedge = (x: number, y: number, w: number, h: number) =>
    p.rich ? paintHedge(p, x, y, w, h, palette.wall) : p(x, y, w, h, palette.wallTrim);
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

/** A room's decor painter. `windows` are the painted window frames (room-art.ts `windowBoxes`), for wall pieces that keep off them. */
export type DecorPainter = (p: Paint, room: LobbyRoomDef, palette: Palette, windows: readonly WallBox[]) => void;

/** A patch of terracotta tiles set into a tiled floor, on its grid (`size`), with a pale border. */
function tileZone(p: Paint, x: number, y: number, w: number, h: number, size: number) {
  p.rect(x - 4, y - 4, w + 8, h + 8, "#f8f4ea");
  p.rect(x, y, w, h, "#b9785a");
  for (let ty = y, j = 0; ty < y + h; ty += size, j++)
    for (let tx = x, i = 0; tx < x + w; tx += size, i++)
      p.rect(tx + 1, ty + 1, size - 2, size - 2, (i + j) % 2 ? "#d79a78" : "#cf8f6c");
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
      p.box(from, 14, to - from, 32, { v: ["#f1ece0", "#dcd4c2"] }, 3, 3);
      for (let d = 0; d < doors; d++) {
        p.box(from + d * dw + 2, 16, dw - 4, 28, { v: ["#f7f3ea", "#e6dfd0"] }, 2);
        p.box(from + d * dw + (d % 2 ? 6 : dw - 8), 26, 2, 9, STEEL, 1);
      }
    }
    for (const [from, to] of [
      [40, 200],
      [248, 708],
    ] as const) {
      p.shadow(from, 98, to - from, 50, 3);
      p.box(from, 104, to - from, 44, { v: ["#ece6da", "#d6cebe"] }, [0, 0, 3, 3]);
      for (let x = from + 4; x + 40 <= to; x += 48) {
        if (x > 436 && x < 508) continue;
        p.box(x, 112, 42, 30, { v: ["#f7f3ea", "#e3dccd"] }, 2);
        p.box(x + 18, 120, 6, 2, STEEL_DARK, 1);
      }
      p.rect(from, 144, to - from, 4, "rgba(40,30,20,0.25)");
      p.box(from - 2, 96, to - from + 4, 9, { v: ["#bfc7c4", "#99a29f"] }, 2);
      p.rect(from, 96.5, to - from, 1, "rgba(255,255,255,0.45)");
    }
    // Sink and a swan-neck tap.
    p.box(548, 97, 64, 8, { v: ["#c4cbd1", "#8d959c"] }, 3);
    p.box(553, 98.5, 54, 5, { v: ["#5f6870", "#7d868e"] }, 2);
    p.stroke("#b5bcc1", 2.2, (c) => {
      c.moveTo(580, 98);
      c.lineTo(580, 86);
      c.quadraticCurveTo(580, 82, 584, 82);
      c.quadraticCurveTo(588, 82, 588, 88);
    });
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
    // Clear of the first aid kit's spot under it (v2.43).
    bigPlant(p, 900, 290);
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
    p.box(760, 20, 80, 28, { v: ["#3a4468", "#262d4a"] }, 3, 2);
    p.box(764, 24, 72, 20, { v: ["#dfe7f8", "#c9d6f2"] }, 2);
    p.box(772, 29, 56, 3, "#3f4a73", 1.5);
    p.box(772, 35, 40, 3, "#3f4a73", 1.5);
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
    bigPlant(p, 790, 180);
    // Below the musholla door, not in it (v2.43).
    bigPlant(p, 1080, 716);
    plant(p, 60, 700);
    plant(p, 1080, 160);
  },
  garden(p) {
    // The terrace inside the gate, as on the real roof: slate crazy paving either side of a timber
    // deck walkway, red cushioned chairs round glass tables, the fire-hose cabinet on its column.
    crazyPaving(p, 28, 352, 320, 104);
    crazyPaving(p, 28, 506, 320, 194);
    deckWalk(p, 28, 456, 330, 50);
    terraceSet(p, 256, 406);
    hoseCabinet(p, 36, 192);
    // Paths from the terrace, the pond, trees, a picnic table, flower beds and bushes.
    stonePath(p, { x: 380, y: 482 }, { x: 570, y: 490 });
    stonePath(p, { x: 940, y: 490 }, { x: 1180, y: 380 });
    stonePath(p, { x: 760, y: 600 }, { x: 760, y: 750 });
    // On to the golf course, past the fountain; and a timber deck for the yoga mat.
    stonePath(p, { x: 1330, y: 330 }, { x: 1480, y: 330 });
    deckWalk(p, 956, 622, 98, 128);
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
      [1380, 600],
      [384, 616],
      [1180, 880],
    ] as const)
      shrub(p, x, y);
  },
  office(p) {
    // Ceiling light pools, a runner down the aisle, desk zones, a binder cabinet, the printer, the
    // supervisor's console and plants (the clocks are live objects).
    for (const x of [420, 820]) for (const y of [300, 440, 580]) p.glow(x, y, 120, "#eef4ff", 0.16, 0.6);
    // The red and grey patterned carpet at the lift, as by the real stairs.
    patternCarpet(p, 40, 126, 220, 178);
    // The cream band set into the carpet: up the aisle from the meeting room, curving to the lift
    // above the front row's chairs (v2.43: they sit behind their desks now).
    if (p.rich) {
      const band = (c: PathPen) => {
        c.moveTo(620, 862);
        c.lineTo(620, 280);
        c.quadraticCurveTo(620, 186, 520, 186);
        c.lineTo(250, 186);
      };
      p.stroke("rgba(120,110,95,0.35)", 30, band);
      p.stroke("#ddd5c4", 26, band);
      p.stroke("rgba(255,255,255,0.25)", 2, (c) => {
        c.moveTo(611, 862);
        c.lineTo(611, 280);
        c.quadraticCurveTo(611, 195, 520, 195);
        c.lineTo(250, 195);
      });
    } else p.box(590, 182, 60, 678, "#c9c2b2", 4);
    // Desk zones: each row's chairs (behind the desks) and desks.
    for (const x0 of [270, 670]) for (const y0 of [212, 352, 492]) p.box(x0, y0, 292, 96, "rgba(60,70,90,0.07)", 10);
    // Bench desk runs through each row (the desks paint their own tops over them), blue bins.
    for (const y of [320, 460, 600]) {
      deskRun(p, 276, 556, y);
      deskRun(p, 676, 956, y);
    }
    for (const [x, y] of [
      [570, 476],
      [662, 616],
    ] as const)
      blueBin(p, x, y);
    // A low cabinet of ring binders under the wall screens.
    p.shadow(1040, 106, 160, 36, 3);
    p.box(1040, 104, 160, 38, { v: ["#d9c29a", "#b89c70"] }, 3);
    for (let x = 1044, i = 0; x < 1194; x += 7, i++) {
      const colour = ["#2e5aa8", "#2e5aa8", "#c0392b", "#2e5aa8", "#1f7a5a"][i % 5]!;
      p.box(x, 107, 6, 15, { h: [shade(colour, 0.1), colour, shade(colour, -0.12)] }, 1);
      p.ellipse(x + 3, 118, 1.3, 1.3, "#f4f1ea");
    }
    p.rect(1042, 123, 156, 2, "#9c8058");
    p.box(1044, 127, 74, 13, { v: ["#e6d2ad", "#cdb68a"] }, 2);
    p.box(1122, 127, 74, 13, { v: ["#e6d2ad", "#cdb68a"] }, 2);
    // The breakout corner: a rug under the two sofas and their coffee table, the aquarium beside it.
    rug(p, 1112, 650, 172, 144, ["#2f5d6b", "#3d7383", "#4a8596", "#dff0f2"], 14);
    woodTable(p, 1148, 742, 100, 30, OAK, 6);
    p.box(1162, 750, 20, 13, "#c0392b", 1.5);
    p.box(1166, 752, 20, 13, "#f4f1ea", 1.5);
    mug(p, 1222, 750, "#7ee0ff");
    // The supervisor's console, facing the desks from the right; its middle monitor is the console object itself.
    consoleDesk(p, 1096, 330, 220, [
      [1140, "map"],
      [1262, "chart"],
    ]);
    bigPlant(p, 1420, 220);
    bigPlant(p, 60, 840);
    bigPlant(p, 1420, 840);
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
    rug(p, 378, 326, 524, 362, ["#3b3a4a", "#454456", "#4d4c60", "#c9c2d8"], 12);
    // Side table with a water jug and glasses.
    woodTable(p, 1160, 300, 80, 34, OAK, 5);
    waterJug(p, 1180, 316);
    for (const gx of [1218, 1230]) glassOf(p, gx, 314);
    // The course material on the wall: pipe and valve.
    partPoster(p, "pipe", 848, 18);
    partPoster(p, "valve", 916, 18);
    bigPlant(p, 1220, 200);
    bigPlant(p, 60, 200);
    plant(p, 1220, 780);
    plant(p, 60, 780);
  },
  warehouse(p, room) {
    // Corrugated wall, lane markings, pallets and crates, the forklift and the loading bay.
    const { width, height } = room.size;
    // High-bay lamps pool light down the aisles at night.
    for (let x = 300; x < width - 200; x += 330)
      for (const y of [360, 700]) if (y < height) p.glow(x, y, 150, "#fff3d6", 0.24, 0.6);
    for (let x = 0; x < width; x += 16) p(x, 0, 6, 96, "rgba(0,0,0,0.08)");
    // Steel columns on the wall, yellow with blue base plates, as in the yard sheds.
    if (p.rich)
      for (const x of WAREHOUSE_COLUMNS) {
        p.box(x, 4, 14, 92, { h: ["#c99a12", "#f2c94c", "#d4a418"] }, 2);
        p.box(x - 3, 86, 20, 10, { v: ["#3a6fb5", "#2a5596"] }, 2);
      }
    // Teal-green epoxy aisles with yellow edge lines between the racks (the yard's crate aisle).
    epoxyAisle(p, 780, 236, 60, 520);
    epoxyAisle(p, 340, 362, 950, 60);
    epoxyAisle(p, 340, 562, 950, 60);
    for (let x = 340; x < 1290; x += 40) {
      p(x, 232, 24, 4, "#e9b824");
      p(x, 756, 24, 4, "#e9b824");
    }
    for (let y = 232; y < 740; y += 40) {
      p(332, y, 4, 24, "#e9b824");
      p(1288, y, 4, 24, "#e9b824");
    }
    // The tall crate rack down the left wall, the pipe yard's stacks.
    crateRack(p, WAREHOUSE_CRATE_RACK.x, WAREHOUSE_CRATE_RACK.y, WAREHOUSE_CRATE_RACK.w, WAREHOUSE_CRATE_RACK.h);
    pipeStack(p, 380, 916, 320, 3, ["#2f6fb5", "#c8432f"]);
    pipeStack(p, 740, 916, 320, 3, ["#e9b824", "#2f6fb5"]);
    // Pallets with crates by the racks and in the bay.
    for (const [x, y] of [
      // Stacked above the garage door, out of its way.
      [1440, 640],
      [1490, 640],
      [1490, 690],
    ] as const) {
      p(x - 4, y + 28, 48, 8, "#9a7a52");
      crate(p, x, y);
    }
    crate(p, 1444, 596, 40, 32);
    // The forklift.
    forklift(p, 1328, 862);
    // Loading bay: a striped edge and a roller shutter in the right wall.
    for (let x = 1300; x < 1560; x += 24) {
      p(x, 960, 12, 20, "#e9b824");
      p(x + 12, 960, 12, 20, "#2b2b2b");
    }
    p(width - 14, 720, 14, 200, "#5b6671");
    if (p.rich) {
      // The roller gate: grey slats with a dark bottom rail.
      p.rect(width - 13, 722, 12, 196, { h: ["#8d959c", "#c4cad0"] });
      for (let y = 726; y < 916; y += 6) p.rect(width - 13, y, 12, 1.4, "rgba(40,50,60,0.3)");
    } else for (let y = 724; y < 916; y += 8) p(width - 12, y, 10, 3, "#8d959c");
    // A fire extinguisher and a safety sign.
    extinguisher(p, 260, 44);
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
