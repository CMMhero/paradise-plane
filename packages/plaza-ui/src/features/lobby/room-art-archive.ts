import type { LobbyRoomDef, RoomObject } from "@plaza/contracts";
import { extinguisher } from "./prop-appliances";
import { boxStack, folderPile, indexDesk, shelvingRails, steelTable } from "./prop-store";
import { taskChair } from "./prop-seats";
import { airCon, certificate, millPicture, notice } from "./prop-walls";
import { type Paint } from "./room-art-kit";

/**
 * The archive's still art (v2.35), after the office's real archive (CCTV channel 12): grey mobile
 * compact shelving on floor rails, stacks of kraft archive boxes with white labels, red and blue
 * lever-arch folders on a table, an orange chair and the index desk with its card drawers. The
 * shelving units move (they are cranked open), so they are drawn live in annex-draw.ts; this file
 * paints the rails and plinth under them (the `compactor` object's art, so seasonal decor keeps
 * off the bank) and everything that stays put.
 */

const ORANGE_CHAIR = { fabric: "#ee8a3c", frame: "#3a3f47" };
export const FOLDER_RED = "#c8433b";
export const FOLDER_BLUE = "#2f5fa3";

/** The compactor object's still art: the floor plate and the rails the units roll on. */
export function compactorBase(p: Paint, o: RoomObject) {
  const { x, y, w, h } = o;
  if (!p.rich) {
    p(x, y, w, h, "#b9bdbf");
    return;
  }
  shelvingRails(p, o);
}

export function paintArchive(p: Paint, room: LobbyRoomDef) {
  const { width } = room.size;
  const wallBottom = room.walk.minY - 26;
  // The back wall: framed certificates round a picture of the mill, the house rules, a fire extinguisher.
  certificate(p, { x: 110, y: 18, w: 66, h: 56 }, "MILL CERTIFICATE");
  millPicture(p, { x: 212, y: 14, w: 104, h: 64 });
  certificate(p, { x: 352, y: 18, w: 66, h: 56 }, "SAFE WORK AWARD", "#7f98b0");
  notice(
    p,
    { x: 640, y: 16, w: 122, h: 66 },
    "ARCHIVE RULES",
    ["Sign out what you take", "Put it back in its box", "No food or drink here"],
    FOLDER_RED,
  );
  extinguisher(p, width - 58, 38);
  airCon(p, 820, 20);
  // Fluorescent tubes' light falls in strips (the room has no windows).
  for (const lx of [300, 760]) p.glow(lx, wallBottom + 300, 340, "#f4fbff", 0.14, 0.5);

  // Boxes: a tall wall of them on the right, a pile in the corner below.
  boxStack(p, 1002, 400, 2, 7, 11);
  boxStack(p, 902, 730, 4, 3, 41);
  // The folder table: a grey steel table with piles of red and blue folders.
  steelTable(p, 660, 556, 150, 74);
  for (const [fx, fy, n, seed] of [
    [670, 604, 4, 3],
    [714, 606, 6, 17],
    [760, 602, 3, 29],
  ] as const)
    folderPile(p, fx, fy, n, seed, [FOLDER_RED, FOLDER_BLUE]);
  // The orange chair from the archive photo.
  p.contact(836, 622, 15, 5, 0.3);
  taskChair(p, 836, 604, "left", ORANGE_CHAIR, "body");

  indexDesk(p, 820, 200, 150);
}
