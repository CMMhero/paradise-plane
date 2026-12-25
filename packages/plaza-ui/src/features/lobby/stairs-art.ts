import { WELL, WELL_FLIGHTS, WELL_FLOORS, type LobbyRoomDef, type RoomDoor } from "@plaza/contracts";
import { celShade } from "./cel";
import { extinguisher } from "./prop-appliances";
import { hoseBox } from "./prop-office";
import { shade, type Paint } from "./room-art-kit";

/**
 * What the fire stairs look like (contracts lobby-stairs.ts): the fire doors with their lit signs, and the bare
 * stairwell behind them. How people are drawn on the steps is stairs.ts.
 */

const STEEL_DARK = "#87919a";
const YELLOW = "#f0bf2e";
const EXIT = "#1f9d58";

// ---------------------------------------------------------------------------------------------
// Fire doors
// ---------------------------------------------------------------------------------------------

/** The green sign with the running man, `w` wide. */
export function exitSign(p: Paint, x: number, y: number, w: number) {
  const h = w * 0.44;
  p.box(x, y, w, h, celShade(EXIT, 0.24), 1.6);
  p.box(x, y, w - 1, h - 1, EXIT, 1.6);
  const s = h / 13;
  const [mx, my] = [x + w * 0.3, y + h * 0.5];
  p.ellipse(mx + 1.6 * s, my - 3.9 * s, 1.3 * s, 1.3 * s, "#ffffff");
  p.stroke("#ffffff", 1.5 * s, (c) => {
    c.moveTo(mx + 0.8 * s, my - 2 * s);
    c.lineTo(mx - 0.6 * s, my + 1.2 * s);
    c.lineTo(mx + 2.2 * s, my + 2.4 * s);
    c.lineTo(mx + 1.6 * s, my + 5 * s);
    c.moveTo(mx - 0.6 * s, my + 1.2 * s);
    c.lineTo(mx - 1.8 * s, my + 3.4 * s);
    c.lineTo(mx - 4.4 * s, my + 3.4 * s);
    c.moveTo(mx + 0.4 * s, my - 1.4 * s);
    c.lineTo(mx + 3.2 * s, my - 0.2 * s);
    c.moveTo(mx + 0.4 * s, my - 1.4 * s);
    c.lineTo(mx - 2.6 * s, my - 0.6 * s);
  });
  // The door he runs to.
  p.rect(x + w * 0.62, y + h * 0.2, w * 0.2, h * 0.62, "#ffffff");
  p.rect(x + w * 0.68, y + h * 0.28, w * 0.14, h * 0.54, EXIT);
}

/** A fire door in the back wall: steel leaf, wired glass, push bar, the lit sign over it. */
export function paintFireDoor(p: Paint, door: RoomDoor, wallBottom: number): void {
  const { x, w } = door;
  const h = Math.min(66, wallBottom - 16);
  const y = wallBottom - h;
  p.box(x - 3, y - 3, w + 6, h + 4, celShade(STEEL_DARK, 0.2), [2, 2, 0, 0]);
  p.box(x - 3, y - 3, w + 5, h + 3, STEEL_DARK, [2, 2, 0, 0]);
  p.rect(x + 1, y + 1, w - 2, h, celShade("#c9cdd0", 0.12));
  p.rect(x + 1, y + 1, w - 4, h - 1, "#cfd4d8");
  p.box(x + w - 17, y + 8, 9, 22, "#5d6b78", 1);
  p.box(x + w - 16, y + 9, 7, 20, "#a9c7d3", 0.8);
  p.stroke("rgba(60,70,84,0.5)", 0.5, (c) => {
    for (let i = 0; i < 4; i++) {
      c.moveTo(x + w - 16, y + 12 + i * 5);
      c.lineTo(x + w - 9, y + 9 + i * 5);
    }
  });
  p.box(x + 4, y + h * 0.56, w - 9, 5, celShade("#c22a36", 0.24), 2);
  p.box(x + 4, y + h * 0.56, w - 9, 3.6, "#d63a45", 2);
  p.rect(x + 1, y + h - 7, w - 3, 6, "#9aa4ad");
  const sign = wallBottom < 80 ? 26 : Math.min(40, w - 6);
  exitSign(p, x + w / 2 - sign / 2, y - 4 - sign * 0.44, sign);
  p.glow(x + w / 2, y - 6, 26, "#8ff0b8", 0.2, 0.6);
}

/** Beside a fire door in a side wall: its sign, on the wall over the doorway. */
export function paintFireSide(p: Paint, room: LobbyRoomDef, door: RoomDoor): void {
  const left = door.x + door.w / 2 < room.size.width / 2;
  const x = left ? 0.6 : room.size.width - 27;
  exitSign(p, x, door.y - 25, 26);
  // On the stairwell's landings only the lowest has the wall for one.
  if (!room.flights || door.y > room.size.height - 160)
    extinguisher(p, left ? 15 : room.size.width - 27, door.y + door.h + 6);
}

// ---------------------------------------------------------------------------------------------
// The stairwell
// ---------------------------------------------------------------------------------------------

/** A wall lamp behind a cage, and its light. */
function wallLamp(p: Paint, x: number, y: number) {
  p.box(x - 9, y - 4, 18, 8, "#6d7278", 3);
  p.box(x - 7, y - 2.6, 14, 5.2, "#fff3cf", 2.4);
  p.glow(x, y + 14, 74, "#ffe9b8", 0.34, 0.8);
}

/** The wall beside a flight, from the landing above down to the one below: a lit coping, a painted dado. */
function wallPiece(p: Paint, x: number, top: number, w: number) {
  p.box(x, top + 6, w, WELL.flight - 6, celShade("#9b9a95", 0.16), 2);
  p.box(x, top + 6, w, WELL.flight - 10, "#a4a39e", 2);
  p.rect(x, top + 6, w, 5, "#c7c6c1");
  p.rect(x, top + WELL.flight - 38, w, 32, "#7f8f86");
  p.rect(x, top + WELL.flight - 40, w, 2, "#e9e6dc");
}

export function paintStairwell(p: Paint, room: LobbyRoomDef): void {
  const { width } = room.size;
  const inner = { x: 14, w: width - 28 };
  WELL_FLOORS.forEach(({ floor, y }, i) => {
    const f = WELL_FLIGHTS[i];
    if (f) {
      // The wall beside the flight, with the number of the floor it leads up to.
      // Under the soles, which are lower on the screen than a person's place.
      const top = y + WELL.landing + 12;
      const solid =
        f.foot.x < width / 2 ? { x: f.foot.x + 52, x1: inner.x + inner.w } : { x: inner.x, x1: f.foot.x - 52 };
      const w = solid.x1 - solid.x;
      wallPiece(p, solid.x, top, w);
      const below = WELL_FLOORS[i + 1]!.floor;
      p.text?.(below, solid.x + w / 2, top + 54, 54, "#f4f1ea", { weight: 800 } as never);
      p.text?.(`${floor}  ▲      ▼  ${below}`, solid.x + w / 2, top + 96, 11, "#e9e6dc", { weight: 700 } as never);
      wallLamp(p, solid.x + 26, top + 22);
      wallLamp(p, solid.x + w - 26, top + 22);
      // ...and the strip of wall on its other side.
      if (f.foot.x < width / 2) wallPiece(p, inner.x, top, f.foot.x - 52 - inner.x);
      else wallPiece(p, f.foot.x + 52, top, inner.x + inner.w - f.foot.x - 52);
      // The steps, a yellow edge on each, going up away from us.
      const n = f.steps;
      const sx = f.foot.x - f.half - 6;
      const sw = f.half * 2 + 12;
      p.rect(sx, top, sw, WELL.flight, "#8d8c87");
      for (let s = 0; s < n; s++) {
        const sy = top + (WELL.flight * s) / n;
        const sh = WELL.flight / n;
        p.rect(sx, sy, sw, sh * 0.56, shade("#c3c2bd", -0.012 * s));
        p.rect(sx, sy + sh * 0.56, sw, sh * 0.44, shade("#8b8a86", -0.012 * s));
        p.rect(sx, sy + sh * 0.44, sw, 2, YELLOW);
      }
      for (const [rx, light] of [
        [sx - 1, "#c43c44"],
        [sx + sw - 3, "#c43c44"],
      ] as const) {
        p.box(rx, top - 18, 4, WELL.flight + 14, celShade(light, 0.3), 2);
        p.box(rx, top - 18, 2.4, WELL.flight + 14, light, 2);
      }
    }
    // A worn yellow line where the landing ends, and what the wall by the door says.
    p.rect(inner.x + 6, y + WELL.landing - 5, inner.w - 12, 1.6, "rgba(240,191,46,0.5)");
  });
  // On the back wall at the top: where you are, a hose box.
  p.text?.("FIRE STAIRS", width / 2, 40, 12, "#5a5f66", { weight: 800 } as never);
  p.text?.("3", width / 2, 70, 30, "#5a5f66", { weight: 800 } as never);
  hoseBox(p, 58, 40);
  extinguisher(p, 98, 46);
  wallLamp(p, width - 90, 42);
}
