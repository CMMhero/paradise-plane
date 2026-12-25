import {
  isStallSeat,
  RESTROOM_PLANS,
  SINK_XS,
  STALL_DEPTH,
  stallObjectId,
  stallSeatId,
  towelsOut,
  type LobbyRoomDef,
  type RestroomId,
  type RestroomPlan,
  type RoomObject,
  type Seat,
  type StallBox,
} from "@plaza/contracts";
import { stopAct } from "./act";
import { DRY_MS, noteTowelsOut, registerRestroomActs, TABLE_MS, tapRuns } from "./act-restroom";
import { celShade } from "./cel";
import { burst, clack, click, tone } from "./item-sound";
import { canvasFont } from "./lobby-font";
import { clamp01, lerp, smoothDamp, smoothstep, spring, type Spring } from "./procedural";
import { registerPropReplay } from "./prop-relay";
import { leafOf, PANEL_H, RESTROOM_LOOKS } from "./room-art-restroom";
import { releaseStation, type Beat, type Session, type Station } from "./stations";
import { sinceTouch } from "./touch";
import { lobbySession } from "./use-lobby-session";
import { onCanvas } from "./wardrobe";
import type { ObjectHandler, registerObjectHandler } from "./world-objects";
import { playFrame, say, sendPlay, switched } from "./world-play";

/**
 * The restrooms live (contracts lobby-restrooms.ts). A stall or a urinal is a seat: who is in one comes from the
 * room's shared state, so every browser shows the same door shut and the same sign red. In a stall the figure
 * walks in, the door closes and all anybody else sees is a pair of shoes under it; to yourself the door is a
 * pane you see through. The name tag goes with them (`Station.veil`). Knocking and answering are prop plays.
 */

type Ctx = CanvasRenderingContext2D;

const planOf = (room: string): RestroomPlan | null => RESTROOM_PLANS[room as RestroomId] ?? null;
const stallOf = (room: string, id: string): StallBox | null =>
  planOf(room)?.stalls[Number(id.split("-")[1]) - 1] ?? null;

// ---------------------------------------------------------------------------------------------
// Doors
// ---------------------------------------------------------------------------------------------

/** A free stall's door stands a little open, as an invitation. */
const AJAR = 0.2;
type Door = { open: Spring; stepped: number };
const doors = new Map<string, Door>();
const doorOf = (id: string): Door => {
  let door = doors.get(id);
  if (!door) doors.set(id, (door = { open: spring(AJAR), stepped: 0 }));
  return door;
};
/** How far the door is open while someone is `k` of the way in: it opens before them and closes behind them. */
export const doorAtK = (k: number): number =>
  k < 0.24 ? lerp(AJAR, 1, smoothstep(k / 0.24)) : 1 - smoothstep((k - 0.7) / 0.26);

/** How loud something at `x` is to you: near it plainly, across the room hardly. */
function heard(x: number): number {
  const self = playFrame()?.self;
  return self ? Math.max(0, 0.75 * (1 - Math.abs(self.x - x) / 460)) : 0;
}

const FRONT = STALL_DEPTH.front;
const TOP = FRONT - PANEL_H;
/** The leaf hangs over a gap: that is where the shoes show. */
const LEAF_H = STALL_DEPTH.sill - TOP;

function drawDoor(ctx: Ctx, room: string, box: StallBox, open: number, busy: boolean, alpha: number, nr: number) {
  const { leaf } = RESTROOM_LOOKS[room as RestroomId];
  const { x, w } = leafOf(box);
  const a = clamp01(open) * 1.36;
  const across = Math.cos(a) * w;
  const back = Math.sin(a) * w * 0.55;
  ctx.save();
  ctx.globalAlpha *= alpha;
  // The leaf, swung inward on its left hinge: the far edge goes up the screen, away from us.
  const face = (from: number, to: number, y0: number, y1: number, fill: string) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(x + across * from, TOP + LEAF_H * y0 - back * from);
    ctx.lineTo(x + across * to, TOP + LEAF_H * y0 - back * to);
    ctx.lineTo(x + across * to, TOP + LEAF_H * y1 - back * to);
    ctx.lineTo(x + across * from, TOP + LEAF_H * y1 - back * from);
    ctx.closePath();
    ctx.fill();
  };
  const colour = open > 0.12 ? celShade(leaf, 0.1 * Math.min(1, open * 1.6)) : leaf;
  face(0, 1, 0, 1, colour);
  face(0, 1, 0, 0.022, "rgba(255,255,255,0.4)");
  face(0.97, 1, 0, 1, "rgba(24,18,40,0.24)");
  face(0.09, 0.91, 0.1, 0.9, "rgba(255,255,255,0.07)");
  face(0, 1, 0.965, 1, "rgba(24,18,40,0.2)");
  // The wide stall's picture: a wheelchair in a blue square.
  if (box.wide && across > 30) {
    const u = 0.5;
    const sx = x + across * u;
    const sy = TOP + LEAF_H * 0.26 - back * u;
    ctx.fillStyle = "#2f78b5";
    ctx.beginPath();
    ctx.roundRect(sx - 7, sy - 7, 14, 14, 2.4);
    ctx.fill();
    ctx.strokeStyle = "#ffffff";
    ctx.fillStyle = "#ffffff";
    ctx.lineWidth = 1.3;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(sx - 0.7, sy + 1.9, 3.3, -1.9, 2.5, true);
    ctx.moveTo(sx - 1, sy - 2.4);
    ctx.lineTo(sx - 0.4, sy + 1);
    ctx.lineTo(sx + 2.6, sy + 1);
    ctx.lineTo(sx + 4.2, sy + 4.4);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(sx - 1.2, sy - 4.6, 1.2, 0, Math.PI * 2);
    ctx.fill();
  }
  // The lock: a round dial that says so, and its knob.
  if (across > 14) {
    const u = 1 - 11 / w;
    const lx = x + across * u;
    const ly = TOP + LEAF_H * 0.52 - back * u;
    ctx.fillStyle = "#dfe5ea";
    ctx.beginPath();
    ctx.ellipse(lx, ly, 5.4 * (across / w), 5.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = busy ? "#d2453b" : "#3fae6d";
    ctx.beginPath();
    ctx.ellipse(lx, ly, 3.9 * (across / w), 3.9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fbfdfe";
    ctx.fillRect(lx - 2.4 * (across / w), ly - 0.7, 4.8 * (across / w), 1.4);
  }
  ctx.restore();
  // The plate on the rail: its number and the colour again, readable from across the room.
  const cx = box.x + box.w / 2;
  ctx.fillStyle = "#2f363e";
  ctx.beginPath();
  ctx.roundRect(cx - 13, TOP - 8.4, 26, 9, 2);
  ctx.fill();
  ctx.fillStyle = busy ? "#e8574c" : "#4fc383";
  ctx.beginPath();
  ctx.arc(cx - 7.4, TOP - 3.9, 2.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.font = canvasFont(playFrame()?.font ?? "sans-serif", 6.2, 700);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(String(nr), cx + 3.6, TOP - 3.5);
}

/** The door of a free stall. One in use is drawn over its person instead (`inStall.over`). */
const drawStallDoor: NonNullable<ObjectHandler["draw"]> = (ctx, o, now) => {
  const room = playFrame()?.room.id ?? "";
  const seat = stallSeatId(o.id);
  const box = stallOf(room, seat);
  if (!box) return;
  const door = doorOf(`${room}:${seat}`);
  // Someone is on their way in, inside or on their way out: their own `over` draws it.
  if (playFrame()?.drawn?.some((one) => one.station?.object.id === `seat:${seat}`)) return;
  const dt = Math.min(0.1, Math.max(0, (now - door.stepped) / 1000));
  door.stepped = now;
  if (playFrame()?.reducedMotion) door.open.x = AJAR;
  else smoothDamp(door.open, AJAR, 0.16, dt);
  drawDoor(ctx, room, box, door.open.x, false, 1, Number(seat.split("-")[1]));
};

// ---------------------------------------------------------------------------------------------
// In a stall, at a urinal
// ---------------------------------------------------------------------------------------------

type InStall = Station & { room: string; seat: string };
const stations = new Map<string, Station>();
/** Whose lock and flush were heard, by session. */
const told = new WeakMap<Session, { in: boolean; out: boolean }>();
const tellOf = (s: Session) => {
  let t = told.get(s);
  // Someone already inside when we came in made no sound for us.
  if (!t) told.set(s, (t = { in: s.since === 0, out: false }));
  return t;
};

function flush(loud: number) {
  click(loud, 0.7);
  burst(loud, 900, 1.5, 0.07, { to: 320, q: 0.6, delay: 0.06 });
  burst(loud, 2_400, 1.1, 0.025, { to: 900, q: 0.5, delay: 0.1 });
}

const PHONE = "#23272e";
/** A phone in both hands, its light on the page going by. Only its owner ever sees it. */
function drawPhone(ctx: Ctx, s: Session, b: Beat) {
  const { x, y } = s.pose;
  const px = x;
  const py = y - 2;
  ctx.fillStyle = PHONE;
  ctx.beginPath();
  ctx.roundRect(px - 4, py - 7, 8, 13, 1.6);
  ctx.fill();
  ctx.save();
  ctx.beginPath();
  ctx.rect(px - 3.2, py - 6, 6.4, 11);
  ctx.clip();
  ctx.fillStyle = "#eaf4fb";
  ctx.fillRect(px - 3.2, py - 6, 6.4, 11);
  // A flick of the thumb every so often moves the page on.
  const flick = b.still ? 0 : Math.floor(b.t / 2.6) * 5 + 5 * smoothstep(((b.t % 2.6) - 2) / 0.4);
  for (let i = -1; i < 5; i++) {
    const ly = py - 6 + i * 4 - (flick % 4);
    ctx.fillStyle = (i + Math.floor(flick / 4)) % 3 === 0 ? "#6fb0dd" : "#c3d3de";
    ctx.fillRect(px - 2.4, ly, 4.8, 2.4);
  }
  ctx.restore();
}

function stallStation(room: string, seat: Seat, box: StallBox): Station {
  const cx = box.x + box.w / 2 + (box.wide ? 8 : 1);
  const key = `${room}:${seat.id}`;
  const nr = Number(seat.id.split("-")[1]);
  const station: InStall = {
    room,
    seat: seat.id,
    spots: () => [{ x: cx, y: 170 }],
    mountMs: 1_900,
    leaveMs: 1_500,
    veil: true,
    pose(p, s, _rig, b) {
      // In facing the wall, round once inside, down on the lid; out again facing us.
      p.facing = s.on && s.k < 0.7 ? "up" : "down";
      p.ownSit = true;
      p.sit = 1;
      p.hands = p.handsOnBody = true;
      const thumb = b.still ? 0 : smoothstep(((b.t % 2.6) - 2) / 0.3) * (1 - smoothstep(((b.t % 2.6) - 2.3) / 0.3));
      p.lx = -3.4;
      p.ly = 4;
      p.rx = 3.4;
      p.ry = 4 - thumb * 2.4;
      p.floor = 0;
    },
    mount(p, s, from) {
      const door = doorOf(key);
      door.stepped = clockNow();
      door.open.x = doorAtK(s.k);
      door.open.v = 0;
      const u = smoothstep((s.k - 0.22) / 0.42);
      p.x = lerp(from.x, cx, u);
      p.y = lerp(from.y, 170, u);
      const down = smoothstep((s.k - 0.72) / 0.22);
      p.sit = down;
      p.hold = down;
      const heardIt = tellOf(s);
      if (s.on && s.k > 0.95 && !heardIt.in) {
        heardIt.in = true;
        clack(heard(cx), 0.6);
      }
      if (!s.on && !heardIt.out && heardIt.in) {
        heardIt.out = true;
        flush(heard(cx));
      }
    },
    over(ctx, s, _rig, b) {
      const mine = playFrame()?.you === s.sub;
      if (mine && s.k > 0.9) drawPhone(ctx, s, b);
      // From the person themself, not from the door's own memory: right at any frame rate.
      const open = doorAtK(s.k);
      const busy = s.on ? s.k > 0.72 : s.k > 0.9;
      const shut = 1 - clamp01(open * 1.4);
      drawDoor(ctx, room, box, open, busy, mine ? 1 - 0.72 * shut : 1, nr);
    },
  };
  return station;
}

function urinalStation(seat: Seat): Station {
  return {
    spots: () => [{ x: seat.x, y: 134 }],
    mountMs: 620,
    leaveMs: 520,
    pose(p, _s, _rig, b) {
      p.facing = "up";
      // Hands in front of them, out of sight from here; eyes on the wall, politely.
      p.armsFar = true;
      p.hands = p.handsOnBody = true;
      p.lx = -3;
      p.rx = 3;
      p.ly = p.ry = 5.4;
      const drift = b.still ? 0 : Math.sin(b.t / 3.1 + seat.x) * Math.sin(b.t / 1.7);
      if (drift > 0.75) {
        p.look = "right";
        p.lookK = (drift - 0.75) * 0.5;
      }
    },
    mount(_p, s) {
      const t = tellOf(s);
      if (s.on && s.k > 0.9) t.in = true;
      if (s.on || t.out || !t.in) return;
      t.out = true;
      burst(heard(seat.x), 1_300, 1.1, 0.06, { to: 420, q: 0.6 });
      flushed.set(seat.x, clockNow());
      if (playFrame()?.you === s.sub) nudge();
    },
  };
}
const clockNow = () => playFrame()?.now ?? Date.now();
/** When each urinal last flushed, by its x. */
const flushed = new Map<number, number>();

let washedAt = -Infinity;
/** A word over the nearest basin, to you alone, unless you washed a moment ago. */
function nudge() {
  const self = playFrame()?.self;
  const now = clockNow();
  if (!self || now - washedAt < 60_000) return;
  const x = SINK_XS.reduce((best, one) => (Math.abs(one - self.x) < Math.abs(best - self.x) ? one : best), SINK_XS[0]);
  say("Wash your hands?", { x, y: 74 }, 4_200);
}

/** The station of a restroom seat (seat-stations.ts), the same object every frame. */
export function restroomStation(room: { id: string }, seat: Seat): Station | null {
  const key = `${room.id}:${seat.id}`;
  let station = stations.get(key);
  if (station) return station;
  if (isStallSeat(seat)) {
    const box = stallOf(room.id, seat.id);
    if (!box) return null;
    station = stallStation(room.id, seat, box);
  } else station = urinalStation(seat);
  stations.set(key, station);
  return station;
}

// ---------------------------------------------------------------------------------------------
// Knocking
// ---------------------------------------------------------------------------------------------

const KNOCK = "knock";
const OCCUPIED = "occupied";
/** Knocks waiting for an answer, by stall door. */
const knocks = new Map<string, number>();
const ANSWER_MS = 9_000;
/** Raps in a row on one door by you: five make a tune, and the tune wants its ending. */
let raps = { id: "", n: 0, at: 0 };

const seatTaken = (seat: string): boolean => {
  const people = playFrame()?.drawn;
  return people?.some((one) => one.entry.person.seat === seat) ?? false;
};
const overDoor = (o: RoomObject) => ({ x: o.x + o.w / 2, y: TOP - 10 });

/** The door of the stall `seat`, while a knock on it waits for its answer; for the prompt inside. */
export function knockedOn(room: Pick<LobbyRoomDef, "objects">, seat: Seat, now: number): RoomObject | null {
  if (!isStallSeat(seat)) return null;
  const id = stallObjectId(seat.id);
  const at = knocks.get(id);
  return at !== undefined && now - at < ANSWER_MS ? (room.objects.find((one) => one.id === id) ?? null) : null;
}

function rapped(o: RoomObject, now: number) {
  if (seatTaken(stallSeatId(o.id))) knocks.set(o.id, now);
}
function answered(o: RoomObject, now: number) {
  knocks.delete(o.id);
  say("Occupied!", overDoor(o), 2_600, now);
}

/** Takes the seat of a stall's door or a urinal's bowl, without the hand going out to it. */
function take(object: RoomObject) {
  const you = playFrame()?.you;
  if (you) {
    stopAct(you);
    releaseStation(you, object.id);
  }
  lobbySession().seat(stallSeatId(object.id));
}

const runStallDoor: NonNullable<ObjectHandler["run"]> = ({ object }) => {
  const frame = playFrame();
  const now = clockNow();
  const seat = stallSeatId(object.id);
  const mine = frame?.drawn?.some((one) => one.isYou && one.entry.person.seat === seat) ?? false;
  if (mine) {
    answered(object, now);
    sendPlay({ kind: "prop", object: object.id, seed: OCCUPIED });
    return;
  }
  // A click on a free stall's door is a way in, not a knock.
  if (!seatTaken(seat)) return take(object);
  sendPlay({ kind: "prop", object: object.id, seed: KNOCK });
  raps =
    raps.id === object.id && now - raps.at < 6_000
      ? { id: object.id, n: raps.n + 1, at: now }
      : { id: object.id, n: 1, at: now };
  if (raps.n === 5) {
    raps.n = 0;
    twoBits(object, now);
  }
};
/** Shave and a haircut; the door itself knocks back the last two. */
function twoBits(o: RoomObject, now: number) {
  const loud = heard(o.x + o.w / 2);
  tone(loud, 196, 0.12, { vol: 0.16, type: "triangle", delay: 1.1 });
  tone(loud, 262, 0.18, { vol: 0.16, type: "triangle", delay: 1.4 });
  say("♪ two bits ♪", overDoor(o), 2_600, now);
}

// ---------------------------------------------------------------------------------------------
// Water, air, paper, the table, the duck
// ---------------------------------------------------------------------------------------------

const visible = (ctx: Ctx, o: Pick<RoomObject, "x" | "y" | "w" | "h">) =>
  typeof ctx.getTransform !== "function" || onCanvas(ctx.getTransform(), o, ctx.canvas);

const drawSink: NonNullable<ObjectHandler["draw"]> = (ctx, o, now) => {
  const t = sinceTouch(o.id, now);
  if (t > 7_000 || !tapRuns(t) || !visible(ctx, o)) return;
  const x = o.x + o.w / 2;
  const top = o.y + 3;
  const still = playFrame()?.reducedMotion;
  const wob = still ? 0 : Math.sin(now / 60) * 0.3;
  ctx.fillStyle = "rgba(150,210,238,0.9)";
  ctx.beginPath();
  ctx.moveTo(x - 1.2, top);
  ctx.lineTo(x + 1.2, top);
  ctx.lineTo(x + 1.5 + wob, top + 13.6);
  ctx.lineTo(x - 1.5 + wob, top + 13.6);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.8)";
  ctx.fillRect(x - 0.7, top, 0.7, 13);
  for (let i = 0; i < 2; i++) {
    const u = still ? 0.4 : (now / 460 + i / 2) % 1;
    ctx.strokeStyle = `rgba(255,255,255,${0.85 * (1 - u)})`;
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.ellipse(x, top + 14, 2 + u * 7, 0.8 + u * 2.6, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
};

const drawDryer: NonNullable<ObjectHandler["draw"]> = (ctx, o, now) => {
  const t = sinceTouch(o.id, now);
  const on = t > 340 && t < DRY_MS - 420;
  if (!visible(ctx, o)) return;
  // A light that is only on with the air.
  ctx.fillStyle = on ? "#57d28a" : "#7a858e";
  ctx.beginPath();
  ctx.arc(o.x + o.w - 6.4, o.y + 9.6, 1.4, 0, Math.PI * 2);
  ctx.fill();
  if (!on || playFrame()?.reducedMotion) return;
  const y0 = o.y + o.h - 2;
  for (let i = 0; i < 6; i++) {
    const u = (now / 300 + i / 6) % 1;
    const x = o.x + 7 + i * 3 + Math.sin(now / 90 + i * 2) * 0.8;
    ctx.strokeStyle = `rgba(255,255,255,${0.75 * (1 - u)})`;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(x, y0 + u * 22);
    ctx.lineTo(x + Math.sin(i + now / 120) * 1.2, y0 + u * 22 + 6);
    ctx.stroke();
  }
};

/** Whether the dispenser of the room you are in is empty now. */
const outNow = (now: number): boolean => {
  const room = playFrame()?.room.id;
  return room !== undefined && towelsOut(room, now) && !switched("papertowel", now);
};
const drawTowels: NonNullable<ObjectHandler["draw"]> = (ctx, o, now) => {
  const room = playFrame()?.room.id ?? "";
  if (!visible(ctx, o)) return;
  const x = o.x + 6;
  const y = o.y + 6.4;
  if (outNow(now)) {
    noteTowelsOut(room, now);
    ctx.fillStyle = "#e8574c";
    ctx.beginPath();
    ctx.arc(o.x + o.w - 5.4, o.y + 3.4, 1.2, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  // The stack behind its window, one leaf hanging out.
  ctx.fillStyle = "#f7fafb";
  ctx.fillRect(x, y, o.w - 13, 9.4);
  ctx.fillStyle = "#cfd9de";
  for (let i = 1; i < 4; i++) ctx.fillRect(x, y + i * 2.4, o.w - 13, 0.6);
  const t = sinceTouch(o.id, now);
  const pulled = t < 1_500 ? smoothstep((t - 900) / 500) : 1;
  ctx.fillStyle = "#fbfdfd";
  ctx.fillRect(o.x + 7, o.y + o.h - 5.4, o.w - 15, 7 * pulled);
  ctx.fillStyle = "#dbe4e8";
  ctx.fillRect(o.x + 7, o.y + o.h - 5.4 + 6.2 * pulled, o.w - 15, 0.8);
};

const drawTable: NonNullable<ObjectHandler["draw"]> = (ctx, o, now) => {
  const t = sinceTouch(o.id, now);
  if (t > TABLE_MS || !visible(ctx, o)) return;
  const down = smoothstep((t - 300) / 600) * (1 - smoothstep((t - (TABLE_MS - 1_050)) / 620));
  if (down <= 0.01) return;
  // The shell tips out on its lower edge: a padded bed with a strap, on two arms.
  const h = 30 * down;
  const y = o.y + o.h - 4;
  ctx.fillStyle = "rgba(36,22,60,0.2)";
  ctx.fillRect(o.x + 6, y + h + 2, o.w - 8, 6 * down);
  ctx.fillStyle = "#c4d2d8";
  ctx.beginPath();
  ctx.roundRect(o.x, y - 2, o.w, h + 6, 6);
  ctx.fill();
  ctx.fillStyle = "#e9f0f2";
  ctx.beginPath();
  ctx.roundRect(o.x, y - 2, o.w - 1.6, h + 2.6, 6);
  ctx.fill();
  if (h < 12) return;
  ctx.fillStyle = "#9cc6d6";
  ctx.beginPath();
  ctx.roundRect(o.x + 6, y + 2, o.w - 13, h - 5, 5);
  ctx.fill();
  ctx.fillStyle = "#b7d8e4";
  ctx.beginPath();
  ctx.roundRect(o.x + 6, y + 2, o.w - 14.4, h - 7, 5);
  ctx.fill();
  ctx.fillStyle = "#6d7f8b";
  ctx.fillRect(o.x + o.w / 2 - 2.4, y + 2, 4.8, h - 5);
};

/** The duck by the basin: yellow, content, squashed flat for a moment when squeezed. */
const drawDuck: NonNullable<ObjectHandler["draw"]> = (ctx, o, now) => {
  if (!visible(ctx, o)) return;
  const t = sinceTouch(o.id, now) - 330;
  const press = t > 0 && t < 420 ? Math.sin((t / 420) * Math.PI) : 0;
  const x = o.x + o.w / 2;
  const y = o.y + o.h - 1;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1 + press * 0.26, 1 - press * 0.34);
  const part = (dx: number, dy: number, rx: number, ry: number, fill: string) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.ellipse(dx, dy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  };
  part(0, 0.4, 6.4, 1.6, "rgba(36,22,60,0.25)");
  part(0, -3, 6, 3.4, "#dca21f");
  part(-0.4, -3.6, 5.6, 3, "#f7c83a");
  part(3, -7.6, 3.2, 3, "#dca21f");
  part(2.7, -7.9, 2.9, 2.7, "#f7c83a");
  part(6.2, -7.2, 1.7, 0.9, "#ef7f2d");
  part(3.7, -8.4, 0.6, 0.7, "#2b2b33");
  part(-1.4, -3.9, 2.4, 1.5, "#e6b12c");
  ctx.restore();
};

let quacks = { n: 0, at: 0 };
/** Squeezed four times in a row it has had enough and squeaks a whole phrase. */
function squeezed(o: RoomObject, now: number) {
  quacks = now - quacks.at < 3_500 ? { n: quacks.n + 1, at: now } : { n: 1, at: now };
  if (quacks.n < 4) return;
  quacks.n = 0;
  const loud = heard(o.x);
  [784, 988, 1_175, 988, 1_319].forEach((note, i) =>
    tone(loud, note, 0.11, { to: note * 1.12, vol: 0.07, type: "square", delay: 0.7 + i * 0.13 }),
  );
  say("Quack, quack!", { x: o.x + o.w / 2, y: o.y - 8 }, 2_400, now);
}

export function registerRestroomHandlers(register: typeof registerObjectHandler) {
  registerRestroomActs();
  register("prop:sink", {
    verb: () => "Wash your hands",
    run: () => {
      washedAt = clockNow();
    },
    draw: drawSink,
  });
  register("prop:handdryer", { verb: () => "Dry your hands", run: () => {}, draw: drawDryer });
  register("toggle:papertowel", {
    verb: () => (outNow(clockNow()) ? "Refill the paper towels" : "Take a paper towel"),
    draw: drawTowels,
  });
  register("prop:stalldoor", { verb: () => "Knock", run: runStallDoor, draw: drawStallDoor });
  register("prop:urinal", {
    verb: () => "Use the urinal",
    run: ({ object }) => {
      if (!seatTaken(stallSeatId(object.id))) take(object);
    },
  });
  register("prop:changingtable", { verb: () => "Open the changing table", run: () => {}, draw: drawTable });
  register("prop:bathduck", {
    verb: () => "Squeeze the duck",
    run: ({ object }) => squeezed(object, clockNow()),
    draw: drawDuck,
  });
  registerPropReplay("prop:stalldoor", ({ object, seed, now }) => {
    if (seed === KNOCK) rapped(object, now);
    else if (seed === OCCUPIED) answered(object, now);
  });
}

/** For tests. */
export const resetRestrooms = () => {
  doors.clear();
  knocks.clear();
  flushed.clear();
  washedAt = -Infinity;
};
