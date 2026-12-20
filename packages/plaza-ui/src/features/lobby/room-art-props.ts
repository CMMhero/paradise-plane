import type { RoomObject } from "@plaza/contracts";
import { SHADOW, type Paint } from "./room-art-kit";

/**
 * Still art of the playful objects (v2.33): clocks' housings, switches, gym kit, games tables,
 * gadgets and garden things, painted once with the room. Whatever moves (clock hands, a fan's
 * blades, the TV picture, fish) is drawn every frame by world-props.ts on top of this.
 *
 * Keyed by `bind` (falling back to the kind), so a new thing is one row here and one in
 * world-props.ts. Things whose look is already in the room's decor (the lounge's arcade cabinets,
 * the hallway's pictures, the rest area's sign) paint nothing extra.
 */

type Painter = (p: Paint, o: RoomObject) => void;

const WOOD = "#b07b4f";
const WOOD_DARK = "#8a5a2b";
const STEEL = "#9aa3ab";
const STEEL_DARK = "#5f6870";
const INK = "#2b2b33";

const shadow = (p: Paint, o: RoomObject) => p(o.x + 3, o.y + 4, o.w, o.h, SHADOW);

/** A window with its frame: the blinds take the window's place in the wall, so they paint it. */
const windowFrame: Painter = (p, { x, y, w, h }) => {
  p(x, y, w, h, "#4d5566");
  p(x + 4, y + 4, w - 8, h - 8, "#cfe6f5");
  p(x + w / 2 - 2, y + 4, 4, h - 8, "#4d5566");
};

const PAINTERS: Record<string, Painter> = {
  // Clocks: the face and digits are drawn live, crisp at any zoom; the wall gets a shadow and a housing.
  analog: (p, o) => p(o.x + 3, o.y + 4, o.w, o.h, SHADOW),
  digital: (p, o) => {
    shadow(p, o);
    p(o.x, o.y, o.w, o.h, "#1a1d24");
    p(o.x + 3, o.y + 3, o.w - 6, o.h - 6, "#0c0f14");
  },
  lights: (p, { x, y, w, h }) => {
    p(x, y, w, h, "#e9e4d8");
    p(x + 1, y + h - 2, w - 2, 2, "#c4bba8");
    p(x + w / 2 - 2, y + 4, 4, h - 8, "#9aa3ab");
  },
  blinds: windowFrame,
  fan: (p, { x, y, w, h }) => {
    p(x + w / 2 - 2, y + h * 0.5, 4, h * 0.4, STEEL_DARK);
    p(x + 2, y + h - 3, w - 4, 3, INK);
  },
  tv: (p, { x, y, w, h }) => {
    p(x + 4, y + 5, w, h, SHADOW);
    p(x, y, w, h, "#15171c");
    p(x + w / 2 - 10, y + h, 20, 4, "#15171c");
  },
  treadmill: (p, { x, y, w, h }) => {
    p(x + 3, y + 6, w, h, SHADOW);
    p(x + 6, y + 14, w - 12, h - 16, "#2b2f34");
    p(x + 10, y + 18, w - 20, h - 24, "#40464c");
    p(x, y, w, 10, STEEL_DARK);
    p(x + w / 2 - 10, y + 2, 20, 6, "#1b1f27");
    p(x + 4, y + 8, 4, 22, STEEL);
    p(x + w - 8, y + 8, 4, 22, STEEL);
  },
  punchbag: (p, { x, y, w }) => {
    p(x - 10, y - 4, w + 20, 6, STEEL_DARK);
    p(x + w / 2 - 1, y, 2, 14, "#8d959c");
    p(x - 4, y + 72, w + 8, 8, SHADOW);
  },
  yoga: (p, { x, y, w, h }) => {
    p(x, y, w, h, "#8b7fe0");
    p(x + 3, y + 3, w - 6, h - 6, "#a397ea");
    p(x, y, w, 6, "#6f62c9");
  },
  pullup: (p, { x, y, w, h }) => {
    p(x + 2, y + h - 4, w, 8, SHADOW);
    p(x, y, 6, h, STEEL_DARK);
    p(x + w - 6, y, 6, h, STEEL_DARK);
    p(x, y + 6, w, 4, STEEL);
    p(x - 4, y + h - 4, 14, 4, INK);
    p(x + w - 10, y + h - 4, 14, 4, INK);
  },
  pingpong: (p, { x, y, w, h }) => {
    shadow(p, { x, y, w, h } as RoomObject);
    p(x, y, w, h, "#1f6f50");
    p(x + 3, y + 3, w - 6, h - 6, "#2f9e6e");
    p(x + w / 2 - 1, y + 3, 2, h - 6, "#f4f1ea");
    p(x + 3, y + h / 2 - 1, w - 6, 2, "#e6efe9");
    p(x + w / 2 - 2, y - 2, 4, h + 4, "#e9e4d8");
  },
  foosball: (p, { x, y, w, h }) => {
    p(x + 3, y + 5, w, h, SHADOW);
    p(x, y, w, h, WOOD_DARK);
    p(x + 5, y + 5, w - 10, h - 10, "#3f8f5a");
    p(x + w / 2 - 1, y + 5, 2, h - 10, "#e9f1e9");
    p(x + 5, y + h / 2 - 6, 3, 12, "#f4f1ea");
    p(x + w - 8, y + h / 2 - 6, 3, 12, "#f4f1ea");
  },
  cctv: (p, { x, y, w }) => p(x + w / 2 - 2, y, 4, 6, STEEL_DARK),
  "cctv-wall": (p, { x, y, w, h }) => {
    p(x + 4, y + 6, w, h, SHADOW);
    p(x, y + h * 0.55, w, h * 0.45, "#40464c");
    p(x + 2, y + h * 0.55 + 2, w - 4, 6, "#5a6168");
    for (let i = 0; i < 4; i++) {
      const mx = x + 4 + i * ((w - 8) / 4);
      p(mx, y, (w - 8) / 4 - 4, h * 0.52, "#1b1f27");
      p(mx + 2, y + 2, (w - 8) / 4 - 8, h * 0.52 - 6, "#24323a");
    }
  },
  drawing: (p, { x, y, w, h }) => {
    p(x + 4, y + h - 2, w - 8, 8, SHADOW);
    p(x + 10, y + h - 6, 4, 30, STEEL_DARK);
    p(x + w - 14, y + h - 6, 4, 30, STEEL_DARK);
    p(x, y, w, h, "#b5bcc1");
    p(x + 4, y + 4, w - 8, h - 10, "#fbfbf8");
    p(x + 8, y + h - 6, w - 16, 4, "#7a8188");
  },
  jukebox: (p, { x, y, w, h }) => {
    shadow(p, { x, y, w, h } as RoomObject);
    p(x, y + 10, w, h - 10, "#7a2e4a");
    p(x + 4, y, w - 8, 16, "#b2477d");
    p(x + 6, y + 18, w - 12, 20, "#f2d06b");
    p(x + 6, y + 42, w - 12, 4, "#e9e4d8");
    p(x + 8, y + 50, w - 16, h - 58, "#4a1c2e");
  },
  dartboard: (p, { x, y, w, h }) => {
    p(x + 2, y + 2, w, h, SHADOW);
    p(x + 4, y, w - 8, h, INK);
    p(x, y + 4, w, h - 8, INK);
    p(x + 6, y + 4, w - 12, h - 8, "#e9e4d8");
    p(x + 4, y + 6, w - 8, h - 12, "#e9e4d8");
    p(x + 10, y + 10, w - 20, h - 20, "#c81e2c");
    p(x + 14, y + 14, w - 28, h - 28, "#2f9e6e");
    p(x + w / 2 - 2, y + h / 2 - 2, 4, 4, "#c81e2c");
  },
  photobooth: (p, { x, y, w, h }) => {
    p(x + 4, y + 6, w, h, SHADOW);
    p(x, y, w, h, "#3c64b1");
    p(x, y, w, 12, "#2b4a86");
    p(x + 8, y + 16, w * 0.55, h - 22, "#c81e2c");
    p(x + 8, y + 16, w * 0.55, 6, "#a0161f");
    p(x + w * 0.7, y + 20, w * 0.2, 14, "#1b1f27");
    p(x + w * 0.7, y + 40, w * 0.2, 30, "#f4f1ea");
  },
  rccar: (p, { x, y, w, h }) => {
    // A play mat with a little road loop on it; the car drives it live.
    p(x, y, w, h, "#d9cfa8");
    p(x + 8, y + 8, w - 16, h - 16, "#6b7480");
    p(x + 18, y + 18, w - 36, h - 36, "#d9cfa8");
    for (let i = x + 14; i < x + w - 14; i += 12) p(i, y + 11, 6, 2, "#f4f1ea");
  },
  remote: (p, { x, y, w, h }) => {
    p(x, y, w, h, INK);
    p(x + 2, y + 2, 3, 3, "#c81e2c");
    p(x + 7, y + 2, 2, 2, STEEL);
    p(x + 10, y + 2, 2, 2, STEEL);
  },
  piano: (p, { x, y, w, h }) => {
    p(x + 3, y + 5, w, h, SHADOW);
    p(x, y, w, h, "#1b1b1f");
    p(x + 4, y + 10, w - 8, h - 14, "#f4f1ea");
    for (let i = x + 4; i < x + w - 6; i += 8) p(i + 7, y + 10, 1, h - 14, "#b5bcc1");
    for (let i = x + 9; i < x + w - 8; i += 8)
      if (((i - x) / 8) % 7 !== 2 && ((i - x) / 8) % 7 !== 6) p(i, y + 10, 4, (h - 14) * 0.6, INK);
    p(x + 6, y + 3, 10, 4, "#3fb68b");
  },
  book: (p, { x, y, w, h }) => {
    // One red book sticking out of the shelf, a little crooked.
    p(x - 1, y, w + 2, h, "#8a1520");
    p(x, y + 1, w, h - 2, "#c0392b");
    p(x + 1, y + 4, w - 2, 2, "#f2d06b");
  },
  globe: (p, { x, y, w, h }) => {
    p(x + w / 2 - 5, y + h - 4, 10, 4, WOOD_DARK);
    p(x + w / 2 - 1, y + h - 8, 2, 5, WOOD_DARK);
  },
  laptop: (p, { x, y, w, h }) => {
    p(x, y + h * 0.65, w, h * 0.35, "#9aa3ab");
    p(x + 2, y + h * 0.7, w - 4, 2, "#5f6870");
    p(x + 1, y, w - 2, h * 0.62, "#2b2f34");
  },
  mailbox: (p, { x, y, w, h }) => {
    p(x + 2, y + 3, w, h, SHADOW);
    p(x, y, w, h, "#c81e2c");
    p(x, y, w, 6, "#a0161f");
    p(x + 4, y + 10, w - 8, 3, INK);
    p(x + 6, y + 18, w - 12, 10, "#f4f1ea");
  },
  inbox: (p, { x, y, w, h }) => {
    p(x + 1, y + h - 3, w, 4, SHADOW);
    p(x, y + h - 6, w, 6, WOOD_DARK);
    p(x + 1, y + 5, w - 2, 3, "#f4f1ea");
    p(x + 2, y + 2, w - 4, 3, "#dbe7f3");
    p(x, y + 8, w, h - 12, "#8a96a3");
    p(x + 2, y + 10, w - 4, 2, INK);
  },
  piggy: (p, { x, y, w, h }) => {
    p(x + 2, y + h - 3, w, 4, SHADOW);
    p(x + 2, y + 3, w - 4, h - 6, "#f4a4b4");
    p(x, y + 5, w, h - 10, "#f4a4b4");
    p(x + w - 3, y + 6, 3, 4, "#e879a8");
    p(x + 4, y + h - 3, 3, 3, "#e879a8");
    p(x + w - 7, y + h - 3, 3, 3, "#e879a8");
    p(x + w / 2 - 3, y + 2, 6, 2, INK);
  },
  fishtank: (p, { x, y, w, h }) => {
    p(x + 4, y + 6, w, h, SHADOW);
    p(x - 2, y + h - 4, w + 4, 10, WOOD_DARK);
    p(x, y, w, h, "#3d84bb");
    p(x + 3, y + 3, w - 6, h - 6, "#5fb0e0");
    p(x + 3, y + h - 12, w - 6, 9, "#e2cf9a");
    p(x + 12, y + h - 26, 3, 16, "#3f8f5a");
    p(x + 18, y + h - 22, 3, 12, "#4fa66b");
    p(x + w - 20, y + h - 24, 3, 14, "#3f8f5a");
    p(x, y, w, 3, "#e6f6ff");
  },
  planter: (p, { x, y, w, h }) => {
    p(x + 3, y + 5, w, h, SHADOW);
    p(x, y + h * 0.35, w, h * 0.65, WOOD);
    p(x, y + h * 0.35, w, 4, "#c99a68");
    p(x + 4, y + h * 0.35 + 4, w - 8, 6, "#5b3a22");
  },
  pondfeed: (p, { x, y, w, h }) => {
    p(x + w / 2 - 2, y + 10, 4, h - 10, WOOD_DARK);
    p(x, y, w, 12, "#e9b824");
    p(x + 3, y + 3, w - 6, 3, "#7a5434");
  },
  feeder: (p, { x, y, w, h }) => {
    p(x + w / 2 - 2, y + 18, 4, h - 18, WOOD_DARK);
    p(x - 4, y + 4, w + 8, 6, "#c0392b");
    p(x, y + 10, w, 10, WOOD);
    p(x + 4, y + 12, w - 8, 5, "#5b3a22");
    p(x - 4, y + 20, w + 8, 3, WOOD_DARK);
  },
  gnome: (p, { x, y, w, h }) => {
    p(x, y + h - 3, w, 4, SHADOW);
    p(x + 2, y + 10, w - 4, h - 12, "#2e86c1");
    p(x + 4, y + 6, w - 8, 6, "#f2c9a0");
    p(x + 3, y + 10, w - 6, 6, "#f4f1ea");
    p(x + 4, y, w - 8, 7, "#c0392b");
    p(x + 6, y - 3, w - 12, 4, "#c0392b");
  },
  vane: (p, { x, y, w, h }) => {
    p(x + w / 2 - 6, y + h - 4, 12, 6, SHADOW);
    p(x + w / 2 - 1, y + 14, 3, h - 14, STEEL_DARK);
  },
  fern: (p, { x, y, w, h }) => {
    p(x + 6, y + h - 22, w - 12, 20, "#8a5a2b");
    p(x + 8, y + h - 24, w - 16, 4, "#a0703f");
  },
  lavalamp: (p, { x, y, w, h }) => {
    p(x + 3, y + h - 5, w - 6, 5, STEEL_DARK);
    p(x + 4, y, w - 8, 3, STEEL_DARK);
    p(x + 4, y + 3, w - 8, h - 8, "#3b2240");
  },
  newton: (p, { x, y, w, h }) => {
    p(x, y + h - 3, w, 3, WOOD_DARK);
    p(x + 1, y, 2, h - 3, STEEL);
    p(x + w - 3, y, 2, h - 3, STEEL);
    p(x + 1, y, w - 2, 2, STEEL);
  },
  spinner: () => {},
  calendar: (p, { x, y, w, h }) => {
    p(x, y + 2, w, h - 2, "#f4f1ea");
    p(x, y + 2, w, 5, "#c81e2c");
    p(x + 3, y, 2, 4, INK);
    p(x + w - 5, y, 2, 4, INK);
  },
  wallcalendar: (p, { x, y, w, h }) => {
    p(x + 2, y + 3, w, h, SHADOW);
    p(x, y + 2, w, h - 2, "#f4f1ea");
    p(x, y + 2, w, 12, "#c81e2c");
    p(x + w / 2 - 2, y, 4, 4, INK);
    p(x + 4, y + h - 8, w - 8, 2, "#d5dadd");
  },
  snowglobe: (p, { x, y, w, h }) => {
    p(x + 1, y + h - 5, w - 2, 5, WOOD_DARK);
    p(x + 2, y + 2, w - 4, h - 7, "#d8ecf7");
    p(x + 1, y + 4, w - 2, h - 11, "#d8ecf7");
    p(x + w / 2 - 2, y + h - 10, 4, 4, "#3f8f5a");
  },
  radio: (p, { x, y, w, h }) => {
    p(x, y + 4, w, h - 4, "#a86f44");
    p(x + 2, y + 6, w * 0.45, h - 8, "#5b4636");
    p(x + w * 0.6, y + 7, w * 0.3, 3, "#f2d06b");
    p(x + w - 4, y, 1, 5, STEEL_DARK);
  },
  miniplant: (p, { x, y, w, h }) => {
    p(x + 3, y + h - 7, w - 6, 7, "#c8665c");
    p(x + 4, y + h - 8, w - 8, 2, "#d9776b");
  },
  planes: (p, { x, y, w, h }) => {
    p(x + 2, y + 2, w, h, SHADOW);
    p(x, y, w, h, "#f4f1ea");
    p(x + 2, y + 2, w - 4, h - 4, "#fbfbf8");
    p(x + 4, y + h / 2 - 1, w - 8, 2, "#d5dadd");
  },
  // Painted by the room's own decor, or entirely live.
  arcade: () => {},
  painting: () => {},
  tips: () => {},
  duck: () => {},
  rubik: () => {},
};

/** Paints a playful object's still art. True when it knew the object. */
export function paintThing(p: Paint, object: RoomObject): boolean {
  const painter = PAINTERS[object.bind ?? object.kind];
  if (!painter) return false;
  painter(p, object);
  return true;
}

/** Binds with still art, for tests. */
export const THING_ART = Object.keys(PAINTERS);
