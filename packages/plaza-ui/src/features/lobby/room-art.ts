import { doorSide, type LobbyRoomDef, type LobbyRoomId, type Seat } from "@plaza/contracts";
import { bigPlant, partPoster, plant, SHADOW, type Paint, type Palette } from "./room-art-kit";
import {
  OUTDOOR,
  paintObject,
  paintOutdoor,
  paintSideDoor,
  paintWorldSeat,
  WORLD_DECOR,
  WORLD_PALETTES,
  WORLD_WALL_FEATURES,
} from "./room-art-world";

/**
 * The still part of each room, painted once into a small canvas at one pixel per `UNIT` lobby
 * units and scaled up without smoothing: that is the pixel look, and it keeps each frame to one
 * `drawImage` for the whole room. Rooms own their colours; they look the same in light and dark.
 */
export const UNIT = 2;

const PALETTES: Record<LobbyRoomId, Palette> = {
  hallway: { floorA: "#e9dcc4", floorB: "#d9c8a9", wall: "#8f7a9e", wallTrim: "#6c5a7b", window: "#d8ecf7" },
  lounge: { floorA: "#c99a68", floorB: "#bb8a5a", wall: "#6d8fb5", wallTrim: "#4d6d93", window: "#bfe3f5" },
  library: { floorA: "#7d8f70", floorB: "#738566", wall: "#5b3f2c", wallTrim: "#432c1e", window: "#f4e4b8" },
  cafe: { floorA: "#eadfcc", floorB: "#d6c5aa", wall: "#e07a5f", wallTrim: "#b85c45", window: "#fff1c9" },
  ...WORLD_PALETTES,
};

/**
 * Stretches of wall (x from, x to) taken by the fireplace or the menu board, where no window goes.
 * Objects hung on the wall (screens, lifts) keep their stretch free by themselves (`wallTaken`).
 */
const WALL_FEATURES: Partial<Record<LobbyRoomId, [number, number][]>> = {
  lounge: [[590, 770]],
  cafe: [[560, 720]],
  ...WORLD_WALL_FEATURES,
};
/** Rooms without windows: the library has shelves along its wall, the hallway its doors. */
const NO_WINDOWS: ReadonlySet<LobbyRoomId> = new Set(["library", "hallway"]);

const wallTaken = (room: LobbyRoomDef, wallBottom: number): [number, number][] => [
  ...(WALL_FEATURES[room.id] ?? []),
  ...room.objects.filter((object) => object.y < wallBottom).map((o): [number, number] => [o.x - 16, o.x + o.w + 16]),
];
/** The room's windows in the top wall (none outdoors, in the library or the hallway). Blinds and light shafts use them too. */
export function windowsOf(room: LobbyRoomDef): { x: number; y: number; w: number; h: number }[] {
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

const BOOKS = ["#c0392b", "#2e86c1", "#27ae60", "#f1c40f", "#8e44ad", "#e67e22", "#16a085"];

function seatFurniture(p: Paint, seat: Seat, room: LobbyRoomId, index: number) {
  const { x, y } = seat;
  switch (seat.kind) {
    case "desk": {
      p(x - 34, y - 52, 68, 6, SHADOW);
      p(x - 34, y - 58, 68, 32, "#a87b51");
      p(x - 34, y - 30, 68, 8, "#8a6240");
      p(x - 14, y - 54, 22, 16, "#cfd6dc");
      p(x - 12, y - 52, 18, 11, room === "library" ? "#3c64b1" : "#2f7d5b");
      p(x + 14, y - 58, 4, 16, "#6b6b6b");
      p(x + 10, y - 60, 14, 6, "#f2d06b");
      p(x - 12, y - 6, 24, 18, "#5b4636");
      return;
    }
    case "sofa": {
      const colour = room === "lounge" ? "#5f7fa8" : room === "library" ? "#8b4a4a" : "#3d7a74";
      const dark = room === "lounge" ? "#4a6a92" : room === "library" ? "#6f3838" : "#2e605b";
      if (seat.facing === "down") {
        p(x - 28, y - 26, 56, 18, dark);
        p(x - 28, y - 10, 56, 18, colour);
      } else if (seat.facing === "up") {
        p(x - 28, y - 4, 56, 16, colour);
        p(x - 28, y + 10, 56, 16, dark);
      } else {
        const back = seat.facing === "left" ? x + 10 : x - 26;
        p(x - 18, y - 24, 36, 44, colour);
        p(back, y - 24, 16, 44, dark);
      }
      return;
    }
    case "stool":
      p(x - 10, y + 6, 4, 10, "#5b4636");
      p(x + 6, y + 6, 4, 10, "#5b4636");
      p(x - 12, y - 4, 24, 12, "#c0392b");
      return;
    default:
      // Benches, chairs, beds, hammocks and the presenter's spot.
      paintWorldSeat(p, seat, room, index);
  }
}

const decor: Record<LobbyRoomId, (p: Paint, room: LobbyRoomDef, palette: Palette) => void> = {
  hallway(p) {
    // A long runner from the entrance to the lift, the floor guide, pictures, benches' rugs and plants.
    p(848, 150, 224, 400, "#a14b45");
    p(856, 150, 208, 400, "#b85c50");
    for (let y = 186; y < 550; y += 40) p(948, y, 24, 8, "#e8c07a");
    p(120, 430, 150, 90, "#6c8f7a");
    p(1620, 430, 150, 90, "#6c8f7a");
    // The floor guide beside the lift: one coloured row per floor, top floor first.
    p(1034, 22, 48, 60, "#40464c");
    for (const [i, colour] of ["#8b7fe0", "#e07a2f", "#3c64b1", "#2f9e6e"].entries()) {
      p(1040, 28 + i * 13, 10, 10, colour);
      p(1054, 31 + i * 13, 22, 4, "#e9dcc4");
    }
    // Pictures along the wall, between and beside the doors.
    for (const [x, colour] of [
      [610, "#f4a4a4"],
      [1250, "#b8e0a0"],
    ] as const) {
      p(x, 34, 64, 44, "#8a5a2b");
      p(x + 4, 38, 56, 36, "#e9dcc4");
      p(x + 10, 50, 44, 18, colour);
      p(x + 18, 44, 14, 10, "#f2d06b");
    }
    // The pipe shop's parts on the wall: flange, valve, elbow fitting and pipe.
    for (const [x, kind] of [
      [190, "flange"],
      [330, "valve"],
      [1390, "fitting"],
      [1470, "pipe"],
    ] as const)
      partPoster(p, kind, x, 18);
    plant(p, 60, 150);
    plant(p, 1850, 150);
    plant(p, 60, 540);
    plant(p, 1850, 540);
    bigPlant(p, 1810, 250);
  },
  lounge(p) {
    // The rug and coffee table, the fireplace, the arcade, the board-game table, bean bags, plants.
    p(120, 194, 290, 260, "#c8665c");
    p(128, 202, 274, 244, "#d9776b");
    p(140, 214, 250, 220, "#e8a17a");
    p(226, 296, 148, 58, "#7a5434");
    p(232, 290, 136, 54, "#94673f");
    p(258, 302, 18, 12, "#f4f1ea");
    p(620, 0, 120, 40, "#8a7b70");
    p(590, 36, 180, 8, "#5b4636");
    p(600, 44, 160, 64, "#7b6a5e");
    p(630, 62, 100, 46, "#2b1d16");
    p(648, 82, 64, 26, "#f08a24");
    p(664, 90, 32, 18, "#ffd166");
    p(570, 196, 220, 112, "#8a5a2b");
    p(578, 204, 204, 96, "#b0754a");
    for (const x of [960, 1024, 1088, 1152]) {
      p(x - 22, 106, 44, 76, "#40336b");
      p(x - 16, 114, 32, 26, "#7ee0ff");
      p(x - 16, 146, 32, 10, "#2a2149");
      p(x - 6, 148, 4, 4, "#ff5a7a");
      p(x + 4, 148, 4, 4, "#ffd166");
    }
    p(266, 630, 72, 64, SHADOW);
    p(262, 624, 76, 64, "#8a5a2b");
    p(266, 628, 68, 56, "#b07b4f");
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 3; j++) p(284 + i * 8, 642 + j * 8, 8, 8, (i + j) % 2 ? "#3a3a3a" : "#f4f1ea");
    for (const x of [980, 1080, 1180]) p(x - 24, 704, 48, 30, "#e2b04a");
    plant(p, 64, 112);
    plant(p, 470, 112);
    plant(p, 860, 112);
    plant(p, 1236, 112);
    plant(p, 60, 790);
    plant(p, 1236, 600);
  },
  library(p) {
    // Shelves along the wall, a rug under the desks, the study table, the nook's lamps, plants.
    for (let x = 40; x < 880; x += 64) {
      p(x, 30, 56, 64, "#6e4a31");
      for (let row = 0; row < 3; row++)
        for (let i = 0; i < 6; i++)
          p(x + 4 + i * 8, 34 + row * 20, 6, 16, BOOKS[(x / 8 + i + row * 3) % BOOKS.length]!);
    }
    p(70, 150, 460, 340, "#6a7a5f");
    p(76, 156, 448, 328, "#738566");
    p(712, 222, 84, 164, SHADOW);
    p(706, 214, 88, 160, "#8a5a2b");
    p(710, 218, 80, 152, "#b07b4f");
    p(728, 240, 16, 10, "#c0392b");
    p(752, 300, 16, 10, "#2e86c1");
    p(744, 334, 10, 10, "#f2d06b");
    for (const y of [256, 366]) {
      p(940, y + 12, 30, 30, "#7a5434");
      p(948, y, 14, 14, "#f2d06b");
    }
    plant(p, 900, 110);
    plant(p, 1070, 110);
    plant(p, 40, 720);
    plant(p, 1070, 720);
  },
  cafe(p) {
    // The counter with its coffee machine and radio, a menu board, six tables and a booth.
    p(40, 110, 420, 40, "#7a4b2a");
    p(40, 104, 420, 12, "#a86f44");
    p(70, 84, 34, 24, "#9aa3ab");
    p(76, 88, 22, 10, "#40464c");
    p(130, 90, 18, 16, "#f4f1ea");
    p(160, 92, 24, 14, "#e2b04a");
    for (const x of [220, 250, 280]) p(x, 94, 12, 12, "#f4f1ea");
    p(380, 84, 40, 22, "#40464c");
    p(384, 88, 12, 12, "#9aa3ab");
    p(402, 90, 14, 3, "#e5533d");
    p(560, 20, 160, 50, "#2f3e46");
    for (let i = 0; i < 4; i++) p(572, 30 + i * 10, 80 + ((i * 17) % 40), 4, "#e9f1f2");
    for (const x of [620, 840])
      for (const y of [180, 300, 420]) {
        p(x - 18, y - 14, 36, 36, SHADOW);
        p(x - 22, y - 20, 44, 36, "#8a5a2b");
        p(x - 18, y - 16, 36, 28, "#b07b4f");
        p(x - 6, y - 10, 10, 8, "#f4f1ea");
      }
    p(60, 540, 230, 40, "#3d7a74");
    p(64, 490, 222, 22, "#b07b4f");
    plant(p, 980, 110);
    plant(p, 40, 690);
    plant(p, 980, 690);
  },
  ...WORLD_DECOR,
};

export function paintRoom(room: LobbyRoomDef): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(room.size.width / UNIT);
  canvas.height = Math.ceil(room.size.height / UNIT);
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  const p: Paint = (x, y, w, h, color) => {
    ctx.fillStyle = color;
    ctx.fillRect(
      Math.round(x / UNIT),
      Math.round(y / UNIT),
      Math.max(1, Math.round(w / UNIT)),
      Math.max(1, Math.round(h / UNIT)),
    );
  };
  const palette = PALETTES[room.id];
  const { width, height } = room.size;
  const wallBottom = room.walk.minY - 26;

  if (OUTDOOR.has(room.id)) {
    paintOutdoor(p, room, palette);
    decor[room.id](p, room, palette);
    for (const object of room.objects) paintObject(p, object);
    room.seats.forEach((seat, i) => seatFurniture(p, seat, room.id, i));
    return canvas;
  }

  // Floor: planks or tiles, 32 units each.
  for (let y = wallBottom; y < height; y += 32)
    for (let x = 0; x < width; x += 32) {
      const odd = (Math.floor(x / 32) + Math.floor(y / 32)) % 2 === 1;
      p(x, y, 32, 32, odd ? palette.floorB : palette.floorA);
      if (room.id === "lounge") p(x, y + 30, 32, 2, palette.floorB);
    }
  // Wall with a trim, windows and a skirting shadow.
  p(0, 0, width, wallBottom, palette.wall);
  p(0, wallBottom - 8, width, 8, palette.wallTrim);
  p(0, wallBottom, width, 6, SHADOW);
  for (const { x, w } of windowsOf(room)) {
    if (room.objects.some((object) => object.bind === "blinds" && object.x === x)) continue;
    p(x, 12, w, 34, palette.wallTrim);
    p(x + 4, 16, w - 8, 26, palette.window);
    p(x + 34, 16, 4, 26, palette.wallTrim);
  }
  // Side walls.
  p(0, wallBottom, 12, height, palette.wallTrim);
  p(width - 12, wallBottom, 12, height, palette.wallTrim);
  // Doors: an opening in the top wall with a frame and a mat, or a doorway in the bottom wall.
  for (const door of room.doors) {
    const side = doorSide(room, door);
    if (side === "left" || side === "right") {
      paintSideDoor(p, room, door, palette);
    } else if (side === "top") {
      p(door.x - 8, wallBottom - 92, door.w + 16, 92, palette.wallTrim);
      p(door.x, wallBottom - 84, door.w, 84, "#2b2230");
      p(door.x + 6, wallBottom - 78, door.w - 12, 78, "#3b3042");
      p(door.x + door.w / 2 - 2, wallBottom - 78, 4, 78, "#2b2230");
      p(door.x, wallBottom, door.w, 12, "#8a5a2b");
    } else {
      p(door.x - 10, height - 14, door.w + 20, 14, "#3b3042");
      p(door.x, height - 26, door.w, 12, "#8a5a2b");
    }
  }
  // A room with no door and no lift still shows where people come in.
  if (room.doors.length === 0 && room.objects.every((object) => object.kind !== "lift"))
    p(room.spawn.x - 10, height - 14, room.spawn.w + 20, 14, "#8a5a2b");

  decor[room.id](p, room, palette);
  for (const object of room.objects) paintObject(p, object);
  room.seats.forEach((seat, i) => seatFurniture(p, seat, room.id, i));
  return canvas;
}
