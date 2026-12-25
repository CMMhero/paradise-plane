import { MEETING_PLANS, roomById, type LobbyRoomDef, type MeetingPlan, type MeetingRoomId } from "@plaza/contracts";
import { celShade } from "./cel";
import { CHROME, glint } from "./prop-kit";
import { glassDoors } from "./prop-gates";
import { conferenceTable, glassOf, sideboard, tablePlace, waterJug } from "./prop-furniture";
import { ceilingServices } from "./room-art-ground";
import { plant, rgba, rug, shade, type Paint } from "./room-art-kit";

/**
 * The still art of the three meeting rooms, Flange, Valve and Pipe (contracts lobby-meeting.ts), after the real
 * ones: a wall of frameless glass with the room's name in orange and red dots at eye height, oak slats behind the
 * screen, white mesh chairs at a pale table, grey carpet tiles with a few coloured ones (room-finish.ts). Each has
 * the thing it is named after on its slats. The table's screens and the lectern are in room-art-upstairs.ts.
 */

const ORANGE = "#e56a12";
const STEEL = "#aeb8c1";

/** The glass towards the desk hall: tall panes edge to edge, the hall behind them, the name, the dots. */
function glassWall(p: Paint, { x, w }: MeetingPlan["glass"], title: string, at: number) {
  const [top, bottom] = [8, 92];
  const h = bottom - top;
  const n = Math.max(2, Math.round(w / 74));
  const pane = w / n;
  p.shadow(x, top, w, h, 2);
  p.rect(x, top, w, h, "#9fb4bd");
  // Through it: the hall's ceiling light, a row of desks and green chairs, the carpet.
  p.rect(x, top, w, 12, "#d9e3e4");
  p.rect(x, top + 56, w, h - 56, "#6f7a80");
  p.clip(
    (c) => c.rect(x, top, w, h),
    () => {
      for (let i = 0; i * 46 < w; i++) {
        const dx = x + 8 + i * 46;
        p.rect(dx, top + 46, 36, 4, "#d8c7a8");
        p.rect(dx, top + 34, 36, 12, "#c5ced1");
        p.rect(dx + 2, top + 50, 2.4, 14, "#dfe5e6");
        p.rect(dx + 32, top + 50, 2.4, 14, "#dfe5e6");
        p.box(dx + 12, top + 52, 11, 9, "#8fb05a", 2);
      }
    },
  );
  p.rect(x, top, w, h, "rgba(205,228,234,0.42)");
  for (let i = 0; i < n; i++) glint(p, x + i * pane + 1, top + 1, pane - 2, h - 2, 0.2);
  // Panes meet edge to edge: a dark line with its lit side. Steel channels above and below.
  for (let i = 1; i < n; i++) {
    p.rect(x + i * pane - 0.8, top, 0.9, h, "rgba(38,52,66,0.42)");
    p.rect(x + i * pane + 0.1, top, 1, h, "rgba(255,255,255,0.7)");
  }
  p.rect(x, top - 2, w, 3, celShade(STEEL, 0.2));
  p.rect(x, bottom - 1.6, w, 3, STEEL);
  // The dots that keep people from walking into it.
  for (let i = 0; i < n; i++) p.ellipse(x + (i + 0.5) * pane, top + 48, 3, 3, "#cf2f33");
  p.text?.(title, at, top + 27, 14, ORANGE, { width: 86, weight: 800 });
}

/** A flange as it leaves the shop: raised face, the bore, eight bolt holes. */
function flangePiece(p: Paint, x: number, y: number) {
  const r = 33;
  p.contact(x + 2, y + 4, r, r, 0.3);
  p.ellipse(x, y + 1.6, r, r, celShade(STEEL, 0.42));
  p.ellipse(x, y, r, r, STEEL);
  p.ellipse(x - 1, y - 1.2, r - 2.4, r - 2.4, shade(STEEL, 0.1));
  p.ellipse(x, y, 20, 20, celShade(STEEL, 0.22));
  p.ellipse(x - 0.4, y - 0.8, 18.8, 18.8, shade(STEEL, 0.16));
  // The gramophone finish on the face: fine rings.
  p.stroke(rgba(celShade(STEEL, 0.4), 0.4), 0.6, (c) => {
    for (const k of [15.4, 17]) {
      c.moveTo(x + k, y);
      c.arc(x, y, k, 0, Math.PI * 2);
    }
  });
  p.ellipse(x, y, 13, 13, celShade(STEEL, 0.5));
  p.ellipse(x + 0.6, y + 1.4, 11.6, 11.4, "#8a5f3a");
  for (let i = 0; i < 8; i++) {
    const a = (i + 0.5) * (Math.PI / 4);
    const [bx, by] = [x + Math.cos(a) * 26, y + Math.sin(a) * 26];
    p.ellipse(bx, by, 3.4, 3.4, celShade(STEEL, 0.5));
    p.ellipse(bx + 0.3, by + 0.7, 2.6, 2.5, "#8a5f3a");
  }
}

/** A gate valve's handwheel: a red rim on five spokes, the nut in the middle. */
function handwheelPiece(p: Paint, x: number, y: number) {
  const red = "#d2372f";
  const r = 30;
  const rim = (colour: string, width: number, dy = 0) =>
    p.stroke(colour, width, (c) => {
      c.moveTo(x + r, y + dy);
      c.arc(x, y + dy, r, 0, Math.PI * 2);
    });
  const spokes = (colour: string, width: number, dy = 0) =>
    p.stroke(colour, width, (c) => {
      for (let i = 0; i < 5; i++) {
        const a = -Math.PI / 2 + (i * Math.PI * 2) / 5;
        c.moveTo(x, y + dy);
        c.lineTo(x + Math.cos(a) * r, y + dy + Math.sin(a) * r);
      }
    });
  rim("rgba(36,22,60,0.28)", 8, 3.6);
  spokes("rgba(36,22,60,0.28)", 6, 3.6);
  spokes(celShade(red, 0.34), 6, 0.8);
  spokes(red, 4);
  rim(celShade(red, 0.34), 8, 0.8);
  rim(red, 6.4);
  p.stroke(shade(red, 0.2), 1.6, (c) => {
    c.moveTo(x - 25, y - 18.6);
    c.arc(x, y, r + 1.2, Math.PI * 1.2, Math.PI * 1.72);
  });
  p.ellipse(x, y + 0.8, 8.4, 8.4, celShade(red, 0.4));
  p.ellipse(x, y, 8, 8, red);
  p.box(x - 4, y - 4, 8, 8, celShade(STEEL, 0.3), 1.4);
  p.box(x - 4, y - 4, 7, 7, STEEL, 1.4);
}

/** A run of pipe on the wall: down, an elbow, along, an elbow, down, with a flanged joint in it. */
function pipePiece(p: Paint, x: number, y: number) {
  const run = (colour: string, width: number, dx = 0, dy = 0) =>
    p.stroke(colour, width, (c) => {
      c.moveTo(x - 24 + dx, y - 40 + dy);
      c.lineTo(x - 24 + dx, y - 14 + dy);
      c.quadraticCurveTo(x - 24 + dx, y + dy, x - 10 + dx, y + dy);
      c.lineTo(x + 10 + dx, y + dy);
      c.quadraticCurveTo(x + 24 + dx, y + dy, x + 24 + dx, y + 14 + dy);
      c.lineTo(x + 24 + dx, y + 38 + dy);
    });
  run("rgba(36,22,60,0.26)", 14, 3, 4);
  run(celShade(STEEL, 0.44), 14);
  run(STEEL, 11.4, -0.8, -0.8);
  run(shade(STEEL, 0.24), 3, -3, -3);
  // The joint in the middle, and a collar at each end by the brackets.
  for (const [cx, cy, w, h] of [
    [x - 4.6, y - 11, 4.4, 22],
    [x + 0.4, y - 11, 4.4, 22],
    [x - 34, y - 34, 20, 4],
    [x + 14, y + 28, 20, 4],
  ] as const) {
    p.box(cx, cy, w, h, celShade(CHROME, 0.4), 1);
    p.box(cx, cy, w - 1, h - 1, CHROME, 1);
  }
  for (const dy of [-7.6, 6]) p.box(x - 6.4, y + dy, 13, 2.2, "#59636d", 0.8);
}

const PIECES: Record<MeetingRoomId, (p: Paint, x: number, y: number) => void> = {
  meeting: flangePiece,
  "meeting-valve": handwheelPiece,
  "meeting-pipe": pipePiece,
};

export function paintMeeting(p: Paint, room: LobbyRoomDef) {
  const plan = MEETING_PLANS[room.id as MeetingRoomId];
  const { table, credenza, chairs } = plan;
  ceilingServices(p, plan.width, [plan.aircon]);
  // The name on the wider pane beside the door.
  const { x, w } = plan.glass;
  const left = plan.door - 56 - x;
  const right = x + w - plan.door - 56;
  glassWall(p, plan.glass, plan.title, left > right ? x + left / 2 : x + w - right / 2);
  const door = room.doors[0]!;
  glassDoors(p, plan.door, door.w, 8, 98, roomById(door.to).name.replace("Monitor ", ""));
  PIECES[plan.id](p, plan.piece.x, plan.piece.y);
  // A quiet rug under the table.
  const cx = table.x + table.w / 2;
  rug(p, table.x - 88, table.y - 30, table.w + 176, table.h + 64, ["#565c64", "#626972", "#6d757e", "#d8dde1"], 12);
  conferenceTable(p, table.x, table.y, table.w, table.h);
  // A notepad and a water glass at each place, on both sides.
  for (const y of chairs)
    for (const to of [-1, 1] as const) {
      const px = cx + to * (table.w / 2 - 18);
      tablePlace(p, px, y, to);
      glassOf(p, px - to * 17, y - 3);
    }
  // The credenza with a water jug and glasses.
  sideboard(p, credenza.x, credenza.y, credenza.w, credenza.h);
  waterJug(p, credenza.x + 24, credenza.y + 12);
  for (const dx of [50, 64, 78]) glassOf(p, credenza.x + dx, credenza.y + 13);
  p.glow(cx, table.y + table.h / 2, table.w * 1.5, "#fff1d6", 0.2, 0.45);
  for (const { x, y } of plan.plants) plant(p, x, y);
}
