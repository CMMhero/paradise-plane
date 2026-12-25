import type { LobbyRoomId } from "./lobby.ts";
import type { RoomObject } from "./lobby-objects.ts";

/**
 * Ways into Plaza's pages from inside the lobby (v2.48): the shop's cashier, the "Go to" screens by
 * the lifts and a wall piece for each page that had no place of its own (docs/lobby-access.md lists
 * every page and its spot). All are local `prop` objects; what they open is in plaza-ui
 * (`world-access.ts`), their art in `prop-access.ts`, the cashier herself in `cashier-draw.ts`.
 *
 * Placements are kept here, apart from the room tables (like lobby-office-kit.ts), so a room's
 * layout can move without touching them; the room tables only spread `accessObjects(id)`. What of
 * them is solid is in lobby-solids.ts, by `bind`. The contracts tests check every `stand` is on free floor and that E picks it.
 */

export const ACCESS_BINDS = [
  "cashier",
  "gokiosk",
  "staffwall",
  "levelchart",
  "saplab",
  "seasonposter",
  "trophyshelf",
  "displaytablet",
] as const;
export type AccessBind = (typeof ACCESS_BINDS)[number];

const item = (
  bind: AccessBind,
  label: string,
  [x, y, w, h]: readonly [number, number, number, number],
  stand: { x: number; y: number },
): RoomObject => ({ id: bind, kind: "prop", bind, label, x, y, w, h, stand });

/** The shop, on the open floor of the ground-floor Lobby: everyone passes it on the way in. */
export const SHOP: { room: LobbyRoomId; x: number; y: number; w: number; h: number } = {
  room: "hallway",
  x: 250,
  y: 384,
  w: 180,
  h: 166,
};
/** Where the cashier stands, the top edge of the counter in front of her, and where customers stand. */
export const CASHIER_SPOT = { x: SHOP.x + 90, y: SHOP.y + 108, counterY: SHOP.y + 120, frontY: SHOP.y + 198 } as const;

/** A "Go to" screen on its stand: 36 wide, its foot at the bottom of the box. */
const kiosk = (x: number, y: number, stand: { x: number; y: number }) =>
  item("gokiosk", "Go to screen", [x, y, 36, 58], stand);

const OBJECTS: Partial<Record<LobbyRoomId, readonly RoomObject[]>> = {
  // Between the benches by the left wall and the reception, facing the room.
  [SHOP.room]: [
    item("cashier", "Shop", [SHOP.x, SHOP.y, SHOP.w, SHOP.h], { x: CASHIER_SPOT.x, y: CASHIER_SPOT.frontY }),
  ],
  office: [
    // Right of the lift, past the sanitizer.
    kiosk(236, 92, { x: 250, y: 214 }),
    // On the wall over the filing cabinet, right of the window.
    item("staffwall", "Staff wall", [1180, 20, 66, 56], { x: 1204, y: 176 }),
  ],
  // In front of the lift, beside the hammocks' rug.
  rest: [kiosk(792, 222, { x: 810, y: 304 })],
  training: [
    // Left of the presenter screen: the ladder of levels.
    item("levelchart", "Level chart", [182, 18, 60, 68], { x: 212, y: 172 }),
    // Past the course prints, where the clock hung: the corner plant stands in front of the wall beyond.
    item("saplab", "SAP Lab poster", [1098, 18, 52, 68], { x: 1122, y: 160 }),
  ],
  lounge: [
    // Level 2's landing: between the lift and the TV.
    kiosk(190, 74, { x: 208, y: 156 }),
    // Between the jukebox and the hearth, and past the hose box by the arcade.
    item("seasonposter", "Season poster", [553, 14, 42, 48], { x: 574, y: 140 }),
    item("trophyshelf", "Trophy shelf", [1218, 12, 52, 44], { x: 1206, y: 104 }),
  ],
  // On the plain wall by the light switch, like a room booking tablet.
  meeting: [item("displaytablet", "Display tablet", [738, 46, 46, 32], { x: 762, y: 172 })],
};

/** The access points of room `id`, spread into its `objects`. */
export const accessObjects = (id: LobbyRoomId): readonly RoomObject[] => OBJECTS[id] ?? [];
