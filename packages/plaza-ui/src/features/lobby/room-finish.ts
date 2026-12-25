import type { LobbyRoomDef, LobbyRoomId } from "@plaza/contracts";
import { celShade } from "./cel";
import { PLANKS, woodFloor, rgba, shade, type Paint, type Palette, type PathPen } from "./room-art-kit";
import {
  between,
  borderBand,
  carpetSquares,
  chips,
  dadoRail,
  fit,
  framedPanels,
  herringbone,
  inside,
  joints,
  skirting,
  SKIRTING,
  tones,
  uprights,
  wallFace,
  type Area,
  shell,
} from "./finish-kit";

/**
 * Each room's floor and walls: a material that belongs there, so rooms are told apart by what they
 * are made of. The pieces are finish-kit.ts; room-art.ts lays them under everything else. Rooms not
 * in `ROOM_FINISH` (the garage and the warehouse) keep room-art.ts's own floor and wall.
 */

type Finish = {
  floor: (p: Paint, area: Area, palette: Palette) => void;
  wall: (p: Paint, width: number, bottom: number, palette: Palette) => void;
};

/** The lobby: honed terrazzo in brass-edged slabs, a dark stone border and the way in from door to lift. */
const hallway: Finish = {
  floor(p, area, { floorA, floorB }) {
    tones(p, area, 128, 128, floorA, 0.012, 3);
    const stone = shade(floorB, -0.07);
    borderBand(p, area, 16, 20, stone);
    // Dark stone under the runner from the entrance to the lift, with an arm to the reception desk.
    p.rect(884, area.y, 152, area.h, stone);
    p.rect(860, area.y + 126, 26, 132, stone);
    // Marble chips over all of it: three quiet tones and a few brick ones, like the company's red.
    const n = Math.round((area.w * area.h) / 1000);
    chips(p, area, n * 2, 1.9, rgba(celShade(floorB, 0.2), 0.42), 11);
    chips(p, area, n * 2, 2.3, "rgba(255,253,247,0.6)", 23);
    chips(p, area, n, 1.7, "rgba(122,112,104,0.34)", 37);
    chips(p, area, Math.round(n * 0.5), 1.8, "rgba(182,104,78,0.34)", 51);
    joints(p, area, 128, 128, "rgba(176,142,84,0.42)", 0.9);
    // Brass strips where the stones meet.
    const brass = "#c9a765";
    borderBand(p, area, 15, 1.2, brass);
    borderBand(p, area, 36, 1.2, brass);
    for (const x of [883, 1036]) p.rect(x, area.y, 1.2, area.h, brass);
    p.rect(860, area.y + 125, 23, 1.2, brass);
    p.rect(860, area.y + 258, 23, 1.2, brass);
  },
  wall(p, width, bottom, { wall, wallTrim }) {
    // Limestone slabs hung in two courses over a bronze skirting.
    wallFace(p, width, bottom, wall);
    const face = { x: 0, y: 7, w: width, h: bottom - 7 - SKIRTING };
    p.shape(face, shade(wall, 0.03), (c) => {
      for (let x = 14, i = 0; x < width; x += 118, i++) if (i % 3 !== 1) c.rect(x, 14, 118, 42);
    });
    p.shape(face, shade(wall, -0.025), (c) => {
      for (let x = 14, i = 0; x < width; x += 118, i++) if (i % 3 !== 2) c.rect(x, 56, 118, bottom - 56);
    });
    p.stroke(rgba(celShade(wall, 0.5), 0.45), 0.9, (c) => {
      c.moveTo(0, 56);
      c.lineTo(width, 56);
      for (let x = 14; x < width; x += 118) {
        c.moveTo(x, 8);
        c.lineTo(x, bottom - SKIRTING);
      }
    });
    p.stroke("rgba(255,255,255,0.3)", 0.7, (c) => {
      c.moveTo(0, 57);
      c.lineTo(width, 57);
    });
    skirting(p, width, bottom, shade(wallTrim, -0.12));
  },
};

/** The meeting room: wool carpet squares in a darker border, felt panels and an oak slat wall behind the screen. */
const meeting: Finish = {
  floor(p, area, { floorA, floorB }) {
    carpetSquares(p, area, 48, floorA, 5);
    borderBand(p, area, 0, 30, shade(floorB, -0.09));
    borderBand(p, area, 30, 1.6, rgba("#d9b26a", 0.5));
  },
  wall(p, width, bottom, { wall }) {
    wallFace(p, width, bottom, wall);
    const h = bottom - 14 - SKIRTING;
    // Felt panels with a stitched-in look: a soft lit edge and a deep joint.
    const n = 8;
    const step = (width - 28) / n;
    const area = { x: 0, y: 14, w: width, h };
    p.shape(area, shade(wall, 0.045), (c) => {
      for (let i = 0; i < n; i++) c.roundRect(14 + i * step + 1.4, 14, step - 2.8, h - 1.4, 3);
    });
    p.shape(area, shade(wall, -0.02), (c) => {
      for (let i = 0; i < n; i += 2) c.roundRect(14 + i * step + 2.4, 15.4, step - 4, h - 3.4, 2.4);
    });
    // Oak slats behind the screen and the presenter.
    uprights(p, 262, 634, 7, bottom - 7 - SKIRTING, 7, "#b98f61", 2);
    p.rect(260.6, 7, 1.6, bottom - 7 - SKIRTING, "rgba(40,24,40,0.4)");
    p.rect(634, 7, 2.6, bottom - 7 - SKIRTING, "rgba(40,24,40,0.22)");
    skirting(p, width, bottom, "#8a6a49");
  },
};

/** The library: herringbone oak parquet and walnut wainscot from floor to ceiling. */
const library: Finish = {
  floor(p, area, { floorA }) {
    herringbone(p, area, 13, floorA);
    // A straight border of long boards round the room, a dark strip between it and the herringbone.
    borderBand(p, area, 0, 30, shade(floorA, -0.035));
    borderBand(p, area, 10, 0.8, rgba(celShade(floorA, 0.5), 0.4));
    borderBand(p, area, 20, 0.8, rgba(celShade(floorA, 0.5), 0.4));
    borderBand(p, area, 28, 3, "#5f4028");
  },
  wall(p, width, bottom, { wall }) {
    wallFace(p, width, bottom, wall);
    p.rect(0, 7, width, 4, shade(wall, 0.08));
    p.rect(0, 11, width, 1.4, celShade(wall, 0.34));
    framedPanels(p, width, 17, 43, 84, wall);
    dadoRail(p, width, bottom - 34, shade(wall, 0.08));
    framedPanels(p, width, bottom - 27, 15, 84, wall);
    skirting(p, width, bottom, shade(wall, -0.05));
  },
};

/** The rest room: wide pale boards underfoot, a dusk sky over the hills on the wall and a padded rail. */
const rest: Finish = {
  floor(p, area, { floorA, floorB }) {
    p.rect(area.x, area.y, area.w, area.h, shade(floorB, -0.2));
    woodFloor(p, area, { a: floorA, b: floorB }, { rowH: 30, length: 236 }, 0.45);
  },
  wall(p, width, bottom, { wall }) {
    // The evening in three soft bands, hills along the horizon. The stars are the room's own decor.
    wallFace(p, width, bottom, wall);
    p.rect(0, 38, width, bottom - 38, shade(wall, 0.05));
    p.rect(0, 52, width, bottom - 52, "#6a6397");
    const hills = (y: number, high: number, wave: number, phase: number, colour: string) =>
      p.shape({ x: 0, y, w: width, h: bottom - y }, colour, (c) => {
        c.moveTo(0, bottom);
        for (let x = 0; x <= width; x += 24)
          c.lineTo(
            x,
            y + high * (0.5 + 0.32 * Math.sin(x / wave + phase) + 0.18 * Math.sin(x / (wave * 0.37) + phase)),
          );
        c.lineTo(width, bottom);
        c.closePath();
      });
    hills(50, 16, 74, 0.6, "#544f86");
    hills(58, 14, 52, 2.2, "#41406f");
    // Padded panels at bed height.
    const pad = "#5b618f";
    const top = bottom - 30;
    p.rect(0, top - 2, width, 32, celShade(pad, 0.4));
    const n = Math.round((width - 28) / 46);
    const step = (width - 28) / n;
    p.shape({ x: 0, y: top, w: width, h: 22 }, pad, (c) => {
      for (let i = 0; i < n; i++) c.roundRect(14 + i * step + 0.8, top, step - 1.6, 21, 4);
    });
    p.stroke(rgba(shade(pad, 0.2), 0.6), 1.2, (c) => {
      for (let i = 0; i < n; i++) {
        c.moveTo(14 + i * step + 5, top + 1.8);
        c.lineTo(14 + (i + 1) * step - 6, top + 1.8);
      }
    });
    skirting(p, width, bottom, shade(wall, -0.06));
  },
};

/** The gym: grey rubber tiles with a crumb of colour, light enough to read the machines, a two-tone wall. */
const gym: Finish = {
  floor(p, area, { floorA }) {
    tones(p, area, 80, 80, floorA, 0.012, 9);
    const n = Math.round((area.w * area.h) / 700);
    chips(p, area, n, 1.7, rgba(shade(floorA, 0.22), 0.7), 5);
    chips(p, area, n, 1.7, rgba(celShade(floorA, 0.5), 0.45), 17);
    chips(p, area, Math.round(n * 0.4), 1.7, "rgba(92,176,196,0.6)", 29);
    joints(p, area, 80, 80, rgba(celShade(floorA, 0.6), 0.38), 0.9);
  },
  wall(p, width, bottom, { wall }) {
    wallFace(p, width, bottom, wall);
    // A darker lower half, its edge a pair of stripes, over a rubber kick strip.
    const low = "#3f7f78";
    p.rect(0, 58, width, bottom - 58, low);
    p.rect(0, 52, width, 3, "#f3f1ea");
    p.rect(0, 58, width, 2.4, "#e8873a");
    p.stroke(rgba(celShade(low, 0.5), 0.4), 0.8, (c) => {
      for (let x = 14; x < width; x += 104) {
        c.moveTo(x, 60);
        c.lineTo(x, bottom - 12);
      }
    });
    skirting(p, width, bottom, "#3a4148", 12);
  },
};

/** The training room: carpet planks in one family of blue greys, fabric panels on a warm white wall. */
const training: Finish = {
  floor(p, area, { floorA }) {
    tones(p, area, 96, 32, floorA, 0.015, 13, 48);
    p.stroke(rgba(shade(floorA, 0.18), 0.2), 0.8, (c) => {
      for (let y = area.y + 5; y < area.y + area.h; y += 8)
        for (let x = area.x + ((y * 7) % 40); x < area.x + area.w; x += 58) {
          c.moveTo(x, y);
          c.lineTo(x + 34, y);
        }
    });
    joints(p, area, 96, 32, rgba(celShade(floorA, 0.5), 0.3), 0.6, 48);
  },
  wall(p, width, bottom, { wall, wallTrim }) {
    wallFace(p, width, bottom, wall);
    const h = bottom - 14 - SKIRTING - 24;
    const n = Math.round((width - 28) / 104);
    const step = (width - 28) / n;
    // Fabric panels, two tones of sand, with a shadow gap between.
    for (const odd of [0, 1])
      p.shape({ x: 0, y: 14, w: width, h }, shade(wall, odd ? -0.045 : -0.02), (c) => {
        for (let i = odd; i < n; i += 2) c.roundRect(14 + i * step + 1.6, 14, step - 3.2, h, 2);
      });
    dadoRail(p, width, bottom - SKIRTING - 21, shade(wallTrim, 0.1));
    uprights(p, 0, width, bottom - SKIRTING - 17, 17, 9, shade(wallTrim, 0.06), 0.9);
    skirting(p, width, bottom, wallTrim);
  },
};

/** The pantry: small glazed squares with their grout, tongue-and-groove boards on the wall. */
const pantry: Finish = {
  floor(p, area, { floorA, floorB }) {
    const room = inside(area);
    const w = fit(room.w, 24);
    const h = fit(room.h, 24);
    tones(p, room, w, h, floorA, 0.008, 21);
    // A darker square where four meet, every other row: an old kitchen floor.
    p.shape(room, shade(floorB, 0.02), (c) => {
      for (let j = 0; j * h < room.h - 1; j += 2)
        for (let i = j % 4 ? 3 : 1; i * w < room.w - 1; i += 4) c.rect(room.x + i * w, room.y + j * h, w, h);
    });
    joints(p, room, w, h, rgba(celShade(floorB, 0.4), 0.42), 0.9);
    borderBand(p, area, 0, h, shade(floorB, -0.05));
    borderBand(p, area, h, 1.2, rgba(celShade(floorB, 0.4), 0.5));
  },
  wall(p, width, bottom, { wall, wallTrim }) {
    wallFace(p, width, bottom, wall);
    dadoRail(p, width, 49, shade(wallTrim, 0.2));
    uprights(p, 0, width, 53, bottom - 53 - SKIRTING, 11, shade(wallTrim, 0.07), 0.9);
    skirting(p, width, bottom, shade(wallTrim, -0.03));
  },
};

/** The cafe: patterned cement tiles by the counter (the seats stand on timber), beadboard under a painted wall. */
const cafe: Finish = {
  floor(p, area, { floorA, floorB }) {
    const room = inside(area);
    const s = fit(room.w, 32);
    p.rect(area.x, area.y, area.w, area.h, floorA);
    const each = (draw: (x: number, y: number) => void) => {
      for (let y = room.y; y < area.y + area.h; y += s) for (let x = room.x; x < area.w; x += s) draw(x, y);
    };
    // Quarter rounds in the corners make a ring where four tiles meet; a small star in the middle.
    p.shape(area, between(floorA, floorB, 0.5), (c) =>
      each((x, y) => {
        c.moveTo(x + 11, y);
        c.arc(x, y, 11, 0, Math.PI * 2);
        c.closePath();
      }),
    );
    p.shape(area, floorA, (c) =>
      each((x, y) => {
        c.moveTo(x + 6.5, y);
        c.arc(x, y, 6.5, 0, Math.PI * 2);
        c.closePath();
      }),
    );
    p.shape(area, "rgba(150,164,146,0.4)", (c) =>
      each((x, y) => {
        const mx = x + s / 2;
        const my = y + s / 2;
        c.moveTo(mx, my - 8);
        c.quadraticCurveTo(mx, my, mx + 8, my);
        c.quadraticCurveTo(mx, my, mx, my + 8);
        c.quadraticCurveTo(mx, my, mx - 8, my);
        c.quadraticCurveTo(mx, my, mx, my - 8);
      }),
    );
    joints(p, room, s, s, "rgba(120,100,80,0.2)", 0.7);
    borderBand(p, area, 0, s / 2, shade(floorB, -0.02));
    borderBand(p, area, s / 2, 1.2, "rgba(120,100,80,0.3)");
  },
  wall(p, width, bottom, { wall, wallTrim }) {
    wallFace(p, width, bottom, wall);
    dadoRail(p, width, 41, shade(wallTrim, 0.16));
    uprights(p, 0, width, 45, bottom - 45 - SKIRTING, 10, shade(wallTrim, 0.05), 0.9);
    skirting(p, width, bottom, shade(wallTrim, -0.03));
  },
};

/** The office: blue-grey carpet squares, wide painted panels with shadow gaps and an oak rail. */
const office: Finish = {
  floor(p, area, { floorA, floorB }) {
    carpetSquares(p, area, 48, floorA, 31);
    borderBand(p, area, 0, 22, shade(floorB, -0.07));
  },
  wall(p, width, bottom, { wall }) {
    wallFace(p, width, bottom, wall);
    framedPanels(p, width, 14, bottom - 14 - SKIRTING - 28, 128, shade(wall, 0.02), 6);
    dadoRail(p, width, bottom - SKIRTING - 24, "#a9825a");
    framedPanels(p, width, bottom - SKIRTING - 18, 14, 128, wall, 6);
    skirting(p, width, bottom, shade(wall, -0.07));
  },
};

/** The archive: sealed vinyl in sheets with its marked aisles, painted blockwork on the wall. */
const archive: Finish = {
  floor(p, area, { floorA, floorB }) {
    p.rect(area.x, area.y, area.w, area.h, floorA);
    const n = Math.round((area.w * area.h) / 420);
    chips(p, area, n, 1.8, rgba(shade(floorA, 0.14), 0.7), 41);
    chips(p, area, n, 1.8, rgba(celShade(floorB, 0.34), 0.34), 43);
    joints(p, area, 192, area.h * 2, rgba(celShade(floorB, 0.5), 0.34), 0.8);
    borderBand(p, area, 0, 10, shade(floorB, -0.09));
    // The aisle: a pale lane from the door along the front of the shelving, edged in blue.
    const lane = shade(floorA, 0.06);
    p.rect(24, 520, area.w - 48, 34, rgba(lane, 0.75));
    for (const y of [517, 554]) p.rect(24, y, area.w - 48, 3, "rgba(74,120,176,0.55)");
  },
  wall(p, width, bottom, { wall, wallTrim }) {
    wallFace(p, width, bottom, wall);
    const area = { x: 0, y: 8, w: width, h: bottom - 8 - SKIRTING };
    p.rect(0, 62, width, bottom - 62, shade(wallTrim, 0.07));
    joints(p, area, 44, 18, "rgba(70,80,74,0.17)", 0.8, 22);
    p.rect(0, 60, width, 2.4, "#5f86b0");
    skirting(p, width, bottom, shade(wallTrim, -0.14));
  },
};

/** The server room: raised access tiles on their steel frame, ribbed metal panels on the wall. */
const server: Finish = {
  floor(p, area, { floorA }) {
    tones(p, area, 64, 64, floorA, 0.012, 51);
    // Each tile's lit upper edge, the frame between tiles and the corner screws.
    p.shape(area, rgba(shade(floorA, 0.18), 0.7), (c) => {
      for (let y = area.y; y < area.y + area.h; y += 64) c.rect(area.x, y + 1, area.w, 1.2);
    });
    joints(p, area, 64, 64, rgba(celShade(floorA, 0.7), 0.6), 1.2);
    p.shape(area, rgba(celShade(floorA, 0.6), 0.5), (c) => {
      for (let y = area.y; y < area.y + area.h; y += 64)
        for (let x = area.x; x < area.x + area.w; x += 64)
          for (const [dx, dy] of [
            [5, 5],
            [59, 5],
            [5, 59],
            [59, 59],
          ] as const) {
            c.moveTo(x + dx + 1.1, y + dy);
            c.arc(x + dx, y + dy, 1.1, 0, Math.PI * 2);
          }
    });
  },
  wall(p, width, bottom, { wall, wallTrim }) {
    wallFace(p, width, bottom, wall);
    framedPanels(p, width, 20, bottom - 20 - SKIRTING - 6, 96, shade(wall, 0.05), 5);
    skirting(p, width, bottom, shade(wallTrim, 0.05));
  },
};

/** The lounge: the warm plank floor, a papered wall over panelled wainscot. */
const lounge: Finish = {
  floor(p, area, { floorA, floorB }) {
    p.rect(area.x, area.y, area.w, area.h, shade(floorB, -0.2));
    woodFloor(p, area, { a: floorA, b: floorB }, PLANKS, 0.6);
  },
  wall(p, width, bottom, { wall }) {
    wallFace(p, width, bottom, wall);
    // The paper: a small leaf every 16, half a step along on every other row.
    p.shape({ x: 0, y: 8, w: width, h: 34 }, rgba(shade(wall, 0.12), 0.7), (c) => {
      for (let y = 15, j = 0; y < 40; y += 9, j++)
        for (let x = 22 + (j % 2 ? 8 : 0); x < width - 14; x += 16) {
          c.moveTo(x, y - 3);
          c.quadraticCurveTo(x + 2.6, y, x, y + 3);
          c.quadraticCurveTo(x - 2.6, y, x, y - 3);
        }
    });
    const low = "#e4dccb";
    p.rect(0, 42, width, bottom - 42, low);
    dadoRail(p, width, 40, shade(low, 0.04));
    framedPanels(p, width, 46, bottom - 46 - SKIRTING - 1, 62, low, 8);
    skirting(p, width, bottom, shade(low, -0.05), 8);
  },
};

/** The musholla: cream marble squares with a small green stone where the corners meet, arched panels on the wall. */
const musholla: Finish = {
  floor(p, area, { floorA, floorB }) {
    const room = inside(area);
    const w = fit(room.w, 48);
    const h = fit(room.h, 48);
    tones(p, room, w, h, floorA, 0.014, 61);
    joints(p, room, w, h, rgba(celShade(floorB, 0.4), 0.36), 0.8);
    const star = (c: PathPen, x: number, y: number) => {
      c.moveTo(x, y - 6);
      c.lineTo(x + 6, y);
      c.lineTo(x, y + 6);
      c.lineTo(x - 6, y);
      c.closePath();
    };
    p.shape(area, "#a9bda4", (c) => {
      for (let y = room.y + h; y < room.y + room.h - 1; y += h)
        for (let x = room.x + w; x < room.x + room.w - 1; x += w) star(c, x, y);
    });
    borderBand(p, area, 0, 12, "#b9c9b2");
  },
  wall(p, width, bottom, { wall, wallTrim }) {
    wallFace(p, width, bottom, wall);
    // A row of pointed arches pressed into the plaster, up to the gold rail (room-art-musholla.ts).
    const step = 44;
    const arches = (c: PathPen, d: number) => {
      for (let x = 14 + step / 2; x < width - 14; x += step) {
        const w = 15 - d;
        c.moveTo(x - w, 60);
        c.lineTo(x - w, 32 + d);
        c.quadraticCurveTo(x - w, 20 + d, x, 13 + d);
        c.quadraticCurveTo(x + w, 20 + d, x + w, 32 + d);
        c.lineTo(x + w, 60);
        c.closePath();
      }
    };
    const area = { x: 0, y: 12, w: width, h: 48 };
    p.shape(area, celShade(wall, 0.12), (c) => arches(c, 0));
    p.shape(area, shade(wall, 0.035), (c) => arches(c, 1.6));
    p.rect(0, 64, width, bottom - 64, shade(wallTrim, 0.06));
    framedPanels(p, width, 69, bottom - 69 - SKIRTING - 3, 88, shade(wallTrim, 0.06), 8);
    skirting(p, width, bottom, shade(wallTrim, -0.05));
  },
};

/** The restrooms: honed squares under a darker border, glazed tiles half way up the wall. */
const restroom: Finish = {
  floor(p, area, { floorA, floorB }) {
    const room = inside(area);
    const w = fit(room.w, 32);
    const h = fit(room.h, 32);
    tones(p, room, w, h, floorA, 0.014, 77);
    joints(p, room, w, h, rgba(celShade(floorB, 0.5), 0.34), 0.8);
    borderBand(p, area, 0, 10, shade(floorB, -0.1));
  },
  wall(p, width, bottom, { wall, wallTrim }) {
    wallFace(p, width, bottom, wall);
    const top = 34;
    const area = { x: 0, y: top, w: width, h: bottom - top - SKIRTING };
    const tile = "#f1f4f2";
    tones(p, area, 18, 9, tile, 0.016, 83, 9);
    joints(p, area, 18, 9, rgba(celShade(wallTrim, 0.2), 0.3), 0.7, 9);
    dadoRail(p, width, top - 3, wallTrim);
    skirting(p, width, bottom, shade(wallTrim, -0.03));
  },
};

const FINISHES: Partial<Record<LobbyRoomId, Finish>> = {
  hallway,
  meeting,
  library,
  rest,
  gym,
  training,
  pantry,
  cafe,
  office,
  archive,
  server,
  lounge,
  musholla,
  "restroom-men": restroom,
  "restroom-women": restroom,
};

/** Lays the room's floor and walls; false for a room that has none here. */
export function paintFinish(p: Paint, room: LobbyRoomDef, palette: Palette): boolean {
  const finish = FINISHES[room.id];
  if (!finish) return false;
  const { width, height } = room.size;
  const bottom = room.walk.minY - 26;
  finish.floor(p, { x: 0, y: bottom, w: width, h: height - bottom }, palette);
  finish.wall(p, width, bottom, palette);
  shell(p, room, bottom, palette);
  return true;
}
