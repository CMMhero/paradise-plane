import { TERRACE, TERRACE_TABLES, type LobbyRoomDef } from "@plaza/contracts";
import { gardenGate } from "./prop-gates";
import { terraceTable } from "./prop-office";
import { bedSprigs, climbers } from "./prop-roof";
import { hash, type Paint } from "./room-art-kit";
import { glassSide } from "./room-art-server";
import { crazyPaving } from "./room-art-site";

const SKY_W = (TERRACE.right - TERRACE.x - 10) / 3;
/** The open air over the terrace's railing: the live sky and its weather are drawn there as in a window, without a frame. */
export const TERRACE_SKY = [0, 1, 2].map((i) => ({
  x: TERRACE.x + 10 + i * SKY_W,
  y: 9,
  w: SKY_W,
  h: 34,
  open: true,
}));

/** The terrace beside the cafe: dark stone outside a glass wall, a white railing before the sky, a bed of green along the side. */
export function paintTerrace(p: Paint, room: Pick<LobbyRoomDef, "size" | "walk" | "doors">) {
  const { x, right, doorY0, doorY1 } = TERRACE;
  const { height } = room.size;
  const top = room.walk.minY - 26;
  const x0 = x + 10;
  crazyPaving(p, x0, top, right - x0, height - top - 12, true);
  // The far side: the sky (live, window-sky.ts), the hedge outside, the railing on its kerb.
  if (p.rich) {
    p.rect(x0, 0, right - x0, top, "#a9cfe6");
    p.shape({ x: x0, y: top - 26, w: right - x0, h: 24 }, "#4c8a4c", (c) => {
      for (let i = 1; i * 17 < right - x0; i++) {
        const r = 9 + hash(i, 5) * 5;
        c.moveTo(x0 + i * 17 + r, top - 10);
        c.ellipse(x0 + i * 17, top - 10, r, r * 0.9, 0, 0, Math.PI * 2);
      }
    });
  }
  const rail = "#f2f4f3";
  p.shape({ x: x0, y: top - 32, w: right - x0, h: 30 }, rail, (c) => {
    for (let rx = x0 + 6; rx < right - 10; rx += 11) c.rect(rx, top - 30, 2, 28);
    c.rect(x0, top - 32, right - x0, 3.4);
    c.rect(x0, top - 9, right - x0, 2);
  });
  p.rect(x0, top - 5, right - x0, 6, "#c9cdcc");
  p.rect(x0, top + 1, right - x0, 5, "rgba(24,20,40,0.24)");
  // The glass wall and its opening, the door slid back along it.
  glassSide(p, x, top, doorY0);
  glassSide(p, x, doorY1, height - 14);
  p.box(x + 11, doorY1 - 4, 6, 100, "rgba(200,230,244,0.42)", 2);
  p.box(x + 12, doorY1 + 34, 4, 20, "#b5bcc1", 2);
  p.box(x - 2, doorY0, 14, doorY1 - doorY0, "#80827f", 1);
  p.rect(x + 2, doorY0, 2, doorY1 - doorY0, "#a6a8a5");
  // The bed of green along the open side, behind a low white wall.
  const bed = right - 50;
  p.rect(bed, top, 50, height - top, "#57483a");
  climbers(p, { x: bed + 10, y: top + 4, w: 36, h: height - top - 24 }, 21);
  p.rect(bed - 6, top, 10, height - top - 12, "#eceeec");
  p.rect(bed - 6, top, 1.6, height - top - 12, "#ffffff");
  p.rect(bed + 2.4, top, 1.6, height - top - 12, "#b9c0c4");
  const gate = room.doors.find((door) => door.to === "garden");
  if (gate) gardenGate(p, bed - 6, gate.y, right - bed + 6, gate.h);
  bedSprigs(p, bed + 10, 36, top, (gate?.y ?? height) - 24);
  for (const { x: tx, y } of TERRACE_TABLES) terraceTable(p, tx, y);
}
