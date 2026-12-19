import type { LobbyRoomDef, LobbyRoomId, Seat } from "@plaza/contracts";

/**
 * The still part of each room, painted once into a small canvas at one pixel per `UNIT` lobby
 * units and scaled up without smoothing: that is the pixel look, and it keeps each frame to one
 * `drawImage` for the whole room. Rooms own their colours; they look the same in light and dark.
 */
export const UNIT = 2;

type Paint = (x: number, y: number, w: number, h: number, color: string) => void;

type Palette = {
  floorA: string;
  floorB: string;
  wall: string;
  wallTrim: string;
  window: string;
};

const PALETTES: Record<LobbyRoomId, Palette> = {
  lounge: { floorA: "#c99a68", floorB: "#bb8a5a", wall: "#6d8fb5", wallTrim: "#4d6d93", window: "#bfe3f5" },
  library: { floorA: "#7d8f70", floorB: "#738566", wall: "#5b3f2c", wallTrim: "#432c1e", window: "#f4e4b8" },
  cafe: { floorA: "#eadfcc", floorB: "#d6c5aa", wall: "#e07a5f", wallTrim: "#b85c45", window: "#fff1c9" },
};

const SHADOW = "rgba(0,0,0,0.16)";
const BOOKS = ["#c0392b", "#2e86c1", "#27ae60", "#f1c40f", "#8e44ad", "#e67e22", "#16a085"];

function plant(p: Paint, x: number, y: number) {
  p(x - 10, y + 4, 20, 14, "#a0603a");
  p(x - 8, y + 2, 16, 4, "#b8743f");
  p(x - 14, y - 16, 28, 20, "#3f8f5a");
  p(x - 8, y - 24, 16, 12, "#4fa66b");
  p(x - 18, y - 8, 8, 8, "#357a4c");
}

function seatFurniture(p: Paint, seat: Seat, room: LobbyRoomId) {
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
  }
}

const decor: Record<LobbyRoomId, (p: Paint, room: LobbyRoomDef, palette: Palette) => void> = {
  lounge(p) {
    // The rug, the coffee table, the arcade and its prize shelf, bean bags, plants.
    p(120, 170, 290, 260, "#c8665c");
    p(128, 178, 274, 244, "#d9776b");
    p(140, 190, 250, 220, "#e8a17a");
    p(226, 272, 148, 58, "#7a5434");
    p(232, 266, 136, 54, "#94673f");
    p(258, 278, 18, 12, "#f4f1ea");
    for (const x of [600, 664, 728]) {
      p(x - 22, 106, 44, 76, "#40336b");
      p(x - 16, 114, 32, 26, "#7ee0ff");
      p(x - 16, 146, 32, 10, "#2a2149");
      p(x - 6, 148, 4, 4, "#ff5a7a");
      p(x + 4, 148, 4, 4, "#ffd166");
    }
    for (const x of [620, 712]) p(x - 24, 408, 48, 30, "#e2b04a");
    plant(p, 64, 112);
    plant(p, 470, 112);
    plant(p, 740, 470);
  },
  library(p) {
    // Shelves along the wall, a rug under the desks, the reading nook's lamp and a big plant.
    for (let x = 40; x < 470; x += 64) {
      p(x, 30, 56, 64, "#6e4a31");
      for (let row = 0; row < 3; row++)
        for (let i = 0; i < 6; i++)
          p(x + 4 + i * 8, 34 + row * 20, 6, 16, BOOKS[(x / 8 + i + row * 3) % BOOKS.length]!);
    }
    p(70, 150, 360, 220, "#6a7a5f");
    p(76, 156, 348, 208, "#738566");
    p(560, 248, 30, 30, "#7a5434");
    p(568, 236, 14, 14, "#f2d06b");
    plant(p, 520, 110);
    plant(p, 660, 110);
    plant(p, 40, 440);
  },
  cafe(p) {
    // The counter with its coffee machine, a menu board, round tables and a booth.
    p(40, 110, 280, 40, "#7a4b2a");
    p(40, 104, 280, 12, "#a86f44");
    p(70, 84, 34, 24, "#9aa3ab");
    p(76, 88, 22, 10, "#40464c");
    p(130, 90, 18, 16, "#f4f1ea");
    p(160, 92, 24, 14, "#e2b04a");
    p(360, 20, 120, 50, "#2f3e46");
    for (let i = 0; i < 4; i++) p(372, 30 + i * 10, 60 + ((i * 17) % 30), 4, "#e9f1f2");
    for (const y of [180, 300]) {
      p(422, y - 14, 36, 36, SHADOW);
      p(418, y - 20, 44, 36, "#8a5a2b");
      p(422, y - 16, 36, 28, "#b07b4f");
      p(434, y - 10, 10, 8, "#f4f1ea");
    }
    p(60, 350, 150, 40, "#3d7a74");
    p(64, 300, 142, 22, "#b07b4f");
    plant(p, 590, 110);
    plant(p, 40, 430);
  },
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
  if (room.id !== "library")
    for (let x = 80; x < width - 80; x += 200) {
      p(x, 12, 72, 34, palette.wallTrim);
      p(x + 4, 16, 64, 26, palette.window);
      p(x + 34, 16, 4, 26, palette.wallTrim);
    }
  // Side walls.
  p(0, wallBottom, 12, height, palette.wallTrim);
  p(width - 12, wallBottom, 12, height, palette.wallTrim);
  // The door mat by the spawn area.
  p(room.spawn.x - 10, height - 14, room.spawn.w + 20, 14, "#8a5a2b");

  decor[room.id](p, room, palette);
  for (const seat of room.seats) seatFurniture(p, seat, room.id);
  return canvas;
}
