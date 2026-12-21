import type { LobbyRoomDef, RoomObject } from "@plaza/contracts";
import { hash, shade, sheen, type Paint } from "./room-art-kit";

/**
 * The archive's still art (v2.35), after the office's real archive (CCTV channel 12): grey mobile
 * compact shelving on floor rails, stacks of kraft archive boxes with white labels, red and blue
 * lever-arch folders on a table, an orange chair and the index desk with its card drawers. The
 * shelving units move (they are cranked open), so they are drawn live in annex-draw.ts; this file
 * paints the rails and plinth under them (the `compactor` object's art, so seasonal decor keeps
 * off the bank) and everything that stays put.
 */

const KRAFT = ["#d2a877", "#c69a68", "#b98b58"];
export const FOLDER_RED = "#c8433b";
export const FOLDER_BLUE = "#2f5fa3";

/** The compactor object's still art: the floor plate and the rails the units roll on. */
export function compactorBase(p: Paint, o: RoomObject) {
  const { x, y, w, h } = o;
  if (!p.rich) {
    p(x, y, w, h, "#b9bdbf");
    return;
  }
  p.box(x - 6, y - 2, w + 12, h + 4, { v: ["#c3c7c9", "#b2b6b8"] }, 4);
  for (const ry of [y + 34, y + h * 0.48, y + h - 44]) {
    p.rect(x - 4, ry, w + 8, 4, { v: ["#8d959c", "#5f6870"] });
    p.rect(x - 4, ry, w + 8, 1, "rgba(255,255,255,0.5)");
  }
  // End stops at both ends of the rails.
  for (const ex of [x - 10, x + w + 2]) p.box(ex, y + 20, 8, h - 40, { v: ["#6b737b", "#3a3f46"] }, 2, 2);
}

/** One kraft archive box seen from the front and a little above: lid, face, label and hand hole. */
function archiveBox(p: Paint, x: number, y: number, w: number, h: number, seed: number) {
  const tint = shade(KRAFT[seed % KRAFT.length]!, (hash(seed, 4) - 0.5) * 0.08);
  p.box(x, y, w, 8, { v: [shade(tint, 0.1), shade(tint, 0.02)] }, [2, 2, 0, 0]);
  p.box(x, y + 7, w, h - 7, { v: [tint, shade(tint, -0.1)] }, [0, 0, 2, 2]);
  p.rect(x, y + 7, w, 1.2, "rgba(90,50,20,0.3)");
  // White label with a year and a line, sometimes a red stripe (a closed year).
  p.box(x + w * 0.18, y + 12, w * 0.5, h * 0.36, "#f6f3ec", 1);
  p.rect(x + w * 0.22, y + 15, w * 0.3, 1.6, "#40464c");
  p.rect(x + w * 0.22, y + 19, w * 0.4, 1.2, "rgba(64,70,76,0.6)");
  if (hash(seed, 7) > 0.6) p.rect(x + w * 0.18, y + 12, 3, h * 0.36, "#c8433b");
  p.box(x + w * 0.74, y + h * 0.42, w * 0.14, 5, "rgba(60,30,10,0.45)", 2.5);
}

/** A stack of boxes `cols` wide and `tiers` high, standing on `bottom`; front row only (the back is hidden). */
function boxStack(p: Paint, x: number, bottom: number, cols: number, tiers: number, seed: number, bw = 52, bh = 38) {
  p.contact(x + (cols * bw) / 2, bottom, (cols * bw) / 2 + 4, 7, 0.34);
  for (let t = 0; t < tiers; t++)
    for (let c = 0; c < cols; c++) {
      // Higher tiers sit a little back and askew, like real stacks.
      if (t > 0 && hash(seed + c, t) < 0.18) continue;
      const jitter = (hash(seed + c, t + 9) - 0.5) * 4;
      archiveBox(p, x + c * bw + jitter, bottom - (t + 1) * (bh - 6), bw - 2, bh, seed + c * 7 + t * 31);
    }
}

/** A lever-arch folder lying flat: a coloured cover with the white spine label towards us. */
function folder(p: Paint, x: number, y: number, colour: string, seed: number) {
  const w = 34;
  const tilt = (hash(seed, 2) - 0.5) * 6;
  p.box(x + tilt, y, w, 22, { v: [shade(colour, 0.1), colour, shade(colour, -0.12)] }, 2);
  p.box(x + tilt + 3, y + 16, w - 6, 5, shade(colour, -0.25), 1);
  p.box(x + tilt + w / 2 - 6, y + 17, 12, 3, "#f6f3ec", 1);
}

/** A pile of folders, alternating red and blue, on `y` (the pile's bottom). */
function folderPile(p: Paint, x: number, y: number, n: number, seed: number) {
  for (let i = 0; i < n; i++) folder(p, x, y - 22 - i * 6, hash(seed, i) > 0.45 ? FOLDER_RED : FOLDER_BLUE, seed + i);
}

/** The orange swivel chair from the archive photo. */
function orangeChair(p: Paint, x: number, y: number) {
  p.contact(x, y + 18, 16, 5, 0.3);
  p.stroke("#3a3f46", 2, (pen) => {
    for (const dx of [-12, 0, 12]) {
      pen.moveTo(x, y + 8);
      pen.lineTo(x + dx, y + 18);
    }
  });
  p.ellipse(x, y + 2, 15, 9, { v: ["#ffab5e", "#f2832f", "#c9621c"] });
  p.box(x - 13, y - 14, 26, 12, { v: ["#ffab5e", "#e2742a"] }, 6);
  p.ellipse(x - 4, y - 1, 5, 1.6, "rgba(255,255,255,0.35)");
}

/** The index desk: a pale desk under the terminal, a card catalogue on its left, a tray of cards. */
function indexDesk(p: Paint, x: number, y: number, w: number) {
  p.contact(x + w / 2, y + 48, w * 0.55, 8, 0.3);
  p.box(x, y, w, 40, { v: ["#ecdcbc", "#dcc69e", "#c9b087"] }, 3, 5);
  p.rect(x + 2, y + 1, w - 4, 1, "rgba(255,255,255,0.5)");
  p.box(x, y + 38, w, 7, { v: ["#bfa57a", "#a88d62"] }, [0, 0, 3, 3]);
  // Card catalogue: a block of small wooden drawers with brass pulls.
  p.box(x + 4, y - 30, 36, 40, { v: ["#9a6a3a", "#7a4e26"] }, 3, 3);
  for (let r = 0; r < 4; r++)
    for (let c = 0; c < 2; c++) {
      p.box(x + 7 + c * 16, y - 27 + r * 9, 14, 7, { v: ["#b07b4f", "#94643c"] }, 1);
      p.rect(x + 12 + c * 16, y - 24 + r * 9, 4, 1.4, "#e0b65a");
    }
  p.box(x + w - 40, y + 8, 30, 18, "#f6f3ec", 2);
  for (let i = 0; i < 4; i++) p.rect(x + w - 37, y + 11 + i * 3.4, 24, 1.2, "rgba(64,70,76,0.4)");
}

export function paintArchive(p: Paint, room: LobbyRoomDef) {
  const { width } = room.size;
  const wallBottom = room.walk.minY - 26;
  // The back wall: a long notice of the retention rules, a fire extinguisher, a vent.
  p.box(640, 20, 120, 56, "#ffffff", 3, 1);
  p.rect(640, 20, 120, 10, FOLDER_RED);
  for (let i = 0; i < 5; i++) p.rect(650, 36 + i * 7, 70 + hash(i, 5) * 30, 2, "rgba(64,70,76,0.55)");
  p.box(width - 60, 36, 18, 40, { h: ["#b3262f", "#e0484f", "#a51f28"] }, [8, 8, 3, 3], 2);
  p.box(width - 56, 30, 10, 8, "#3a3f46", 2);
  p.box(790, 24, 60, 24, { v: ["#e9ecee", "#cdd2d6"] }, 2);
  for (let i = 0; i < 4; i++) p.rect(794, 28 + i * 5, 52, 2, "rgba(40,50,60,0.25)");
  // Fluorescent tubes' light falls in strips (the room has no windows).
  for (const lx of [300, 760]) p.glow(lx, wallBottom + 300, 340, "#f4fbff", 0.14, 0.5);

  // Boxes: a tall wall of them on the right, two piles in the bottom corners.
  boxStack(p, 1002, 400, 2, 7, 11);
  boxStack(p, 902, 730, 4, 3, 41);
  boxStack(p, 52, 730, 5, 3, 73);
  // Loose boxes by the shelving's end and an open one with folders sticking out.
  boxStack(p, 640, 470, 1, 2, 97);
  archiveBox(p, 700, 432, 50, 38, 113);
  for (let i = 0; i < 4; i++) p.box(708 + i * 9, 420 - (i % 2) * 3, 7, 18, i % 2 ? FOLDER_BLUE : FOLDER_RED, 1);

  // The folder table: a grey steel table with piles of red and blue folders.
  p.contact(735, 634, 82, 10, 0.32);
  p.box(660, 560, 150, 70, { v: ["#c9ced2", "#aeb4b9", "#969da3"] }, 4, 5);
  p.rect(664, 562, 142, 1.4, "rgba(255,255,255,0.55)");
  folderPile(p, 668, 612, 4, 3);
  folderPile(p, 712, 616, 6, 17);
  folderPile(p, 758, 610, 3, 29);
  orangeChair(p, 846, 612);

  indexDesk(p, 820, 200, 150);
  // A step stool for the top shelves.
  p.contact(640, 548, 16, 4, 0.3);
  p.box(624, 520, 32, 26, { v: ["#5f6870", "#3a3f46"] }, 4, 2);
  p.rect(628, 524, 24, 3, "#8d959c");
  if (p.rich) sheen(p, 660, 560, 150, 70, 0.08);
}
