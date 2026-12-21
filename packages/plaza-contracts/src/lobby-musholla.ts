import type { LobbyRoomDef } from "./lobby.ts";
import type { RoomObject } from "./lobby-objects.ts";
import { lightSwitch, seatRow, sideDoor, thing, wallClock } from "./lobby-rooms.ts";
import { wardrobeObjects } from "./lobby-wardrobe.ts";

/**
 * The musholla (v2.36): a quiet prayer room on Level 3, through the rest area's right wall.
 *
 * - A tiled entrance with a shoe rack (shoes come off at the door), a carpeted prayer hall with
 *   three rows (shaf) of five sajadah, and a separate wudhu area with taps behind a low tiled wall.
 * - The mihrab niche on the back (top) wall is the Kiblat wall: the rugs face it. For Jakarta the
 *   Qibla bearing is about 295 degrees, west-north-west; the lobby has no compass, so the room is
 *   drawn with the Kiblat wall at the top. Only the art would change if the office's real heading
 *   asks for something else.
 * - A shelf with Qur'an, mukena and peci, a wall clock, a wall calendar and a jadwal sholat board
 *   (static, approximate times for Jakarta).
 * - No radio, jukebox, piano or TV: the room is silent on purpose. The rugs are `stool` seats whose
 *   furniture art is skipped (room-art.ts); the rugs themselves are painted by the room's decor.
 *
 * This file imports only types from lobby.ts, so lobby.ts can import it.
 */

export const MUSHOLLA_WALK = { minX: 34, minY: 124, maxX: 1054, maxY: 678 };

/** The Qibla bearing from Jakarta, in degrees clockwise from north (west-north-west). */
export const QIBLA_BEARING_JAKARTA = 295;

/** A sajadah (prayer rug) is this big, lobby units. */
export const RUG_SIZE = { w: 44, h: 88 } as const;
/** Three rows (shaf) of five rugs, centred on the mihrab at x 505: row tops and rug centres. */
export const SHAF_TOPS = [196, 296, 396] as const;
export const RUG_XS = [345, 425, 505, 585, 665] as const;

/** The wudhu area: walled off from the hall on its left (`wallX`) and below (`frontY`), open at `gapY0` to `gapY1`. */
export const WUDHU = { x: 798, wallX: 786, frontY: 392, gapY0: 330, gapY1: 392 } as const;
/** Three wudhu stools in front of the taps (drawn by the room's decor; they are not seats). */
export const WUDHU_STOOLS = [
  { x: 850, y: 156 },
  { x: 920, y: 156 },
  { x: 990, y: 156 },
] as const;

/**
 * Prayer times shown on the jadwal board: fixed and approximate for Jakarta (they move about
 * ten minutes through the year), so the board says "perkiraan" and points to the official
 * schedule. Minutes after midnight.
 */
export const PRAYER_TIMES = [
  { id: "subuh", name: "Subuh", minutes: 4 * 60 + 25 },
  { id: "dzuhur", name: "Dzuhur", minutes: 11 * 60 + 55 },
  { id: "ashar", name: "Ashar", minutes: 15 * 60 + 15 },
  { id: "maghrib", name: "Maghrib", minutes: 18 * 60 + 5 },
  { id: "isya", name: "Isya", minutes: 19 * 60 + 15 },
] as const;
export type PrayerTime = (typeof PRAYER_TIMES)[number];

/** "04.25", the Indonesian way of writing a clock time. */
export const prayerClock = (minutes: number): string =>
  `${String(Math.floor(minutes / 60)).padStart(2, "0")}.${String(minutes % 60).padStart(2, "0")}`;

/** The next prayer after `minutes` past midnight (the day's first one once Isya has passed). */
export function nextPrayer(minutes: number): PrayerTime {
  return PRAYER_TIMES.find((prayer) => prayer.minutes > minutes) ?? PRAYER_TIMES[0];
}

const mushollaObjects = (): RoomObject[] => [
  // The mihrab niche in the middle of the back wall: the Kiblat marker.
  thing("prop", "kiblat", "Kiblat", [452, 8, 106, 88], { x: 505, y: 164 }, "kiblat"),
  // Qur'an on a stand, prayer caps and mukena, on the wall shelf left of the mihrab.
  thing("prop", "quranshelf", "Qur'an and mukena shelf", [238, 20, 150, 76], { x: 313, y: 164 }, "quranshelf"),
  wallClock("clock", 596, 52, 190),
  thing("prop", "wallcalendar", "Wall calendar", [626, 32, 44, 56], { x: 648, y: 190 }),
  thing("prop", "prayertimes", "Jadwal sholat", [690, 20, 88, 72], { x: 734, y: 190 }, "prayertimes"),
  // The taps along the wudhu area's back wall.
  thing("prop", "wudhu", "Wudhu taps", [816, 46, 224, 62], { x: 930, y: 236 }, "wudhu"),
  // The shoe rack by the door, where shoes come off (lobby-wardrobe.ts).
  ...wardrobeObjects("musholla"),
  lightSwitch(56, { x: 100, y: 190 }),
];

export const MUSHOLLA_ROOMS: readonly LobbyRoomDef[] = [
  {
    id: "musholla",
    name: "Musholla",
    emoji: "🕌",
    blurb: "A quiet prayer room: shoes off at the door, wudhu taps, rows of sajadah facing the Kiblat.",
    capacity: 16,
    layout: 1,
    size: { width: 1088, height: 704 },
    walk: MUSHOLLA_WALK,
    spawn: { x: 90, y: 450, w: 100, h: 90 },
    // Level 3, through the rest area's right wall (its door there is the one at y 560).
    doors: [sideDoor("rest", "left", MUSHOLLA_WALK, 440)],
    seats: SHAF_TOPS.flatMap((top, row) =>
      seatRow(`rug-${"abc"[row]}`, "stool", "up", top + RUG_SIZE.h / 2 + 10, [...RUG_XS]),
    ),
    areas: [
      { id: "entrance", name: "Shoes off", emoji: "👞", x: 40, y: 400, w: 190, h: 260, link: null },
      { id: "hall", name: "Prayer hall", emoji: "🕌", x: 250, y: 130, w: 510, h: 420, link: null },
      { id: "wudhu", name: "Wudhu", emoji: "💧", x: 800, y: 126, w: 250, h: 262, link: null },
    ],
    objects: mushollaObjects(),
    blocks: [
      // The wudhu area's tiled wall (left of it, and below it, leaving a doorway into the hall).
      { x: WUDHU.wallX, y: 124, w: 12, h: WUDHU.gapY0 - 124 },
      { x: WUDHU.wallX, y: WUDHU.frontY, w: MUSHOLLA_WALK.maxX - WUDHU.wallX, h: 10 },
      // The shoe rack.
      { x: 50, y: 600, w: 112, h: 42 },
    ],
    pomodoro: false,
  },
];
