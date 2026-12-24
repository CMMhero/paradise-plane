import {
  doorSide,
  objectKind,
  type LobbyAvatar,
  type LobbyDrink,
  type LobbyRoomDef,
  type ObjectUse,
  type RoomObject,
} from "@plaza/contracts";
import { cachedThumb, requestThumb, thumbKey } from "./avatar-thumbs";
import { boxInView, type ViewBox } from "./cull";
import { cupHeight, drawCup } from "./drink-art";
import { leaveCup, takeCup } from "./drink-hand";
import { drawFigure } from "./figure-draw";
import { heldHands } from "./item-rig";
import { burst, click, thud, tone } from "./item-sound";
import { canvasFont, FALLBACK_FONT } from "./lobby-font";
import { softOval } from "./light-cast";
import type { DrawPerson } from "./lobby-draw";
import {
  COVER_LINES,
  coverOf,
  during,
  faceBeats,
  fingerBeats,
  firstName,
  gateOpen,
  levelAt,
  pourBeats,
  ranFor,
  scanAt,
  toppedAt,
  type Cover,
  type ScanBeats,
} from "./machine-beats";
import { photoCache } from "./photo-cache";
import { clamp01, easeInOutSine, easeOutBack, easeOutCubic, hash1, lerp, smoothstep } from "./procedural";
import { ESPRESSO, FACE, FILTER, FINGER, GATE, GATE_LANES } from "./room-art-machines";
import { registerStation, stationNow, type Session, type Station, type StationPose } from "./stations";
import { drawSteam } from "./world-ambient";
import type { ObjectHandler, registerObjectHandler } from "./world-objects";
import { over as overObject, playFrame, say } from "./world-play";

/**
 * The live side of the pretend machines (contracts lobby-machines.ts): the fingerprint and face
 * readers, the lobby's gates, the water filter and the espresso machine. No camera, no real print or
 * face, nothing stored, nobody kept out, no XP or coins: a use is the shared `use` event every machine
 * has, and everything here is worked out from it (machine-beats.ts), so the room sees the same story
 * and someone who walks in halfway picks it up there.
 *
 * Each kind has a handler (screens, lamps, streams and cups on the object) and a station (the person
 * steps up, the hand does it). Still art: room-art-machines.ts. Cups: drink-art.ts, drink-hand.ts.
 */

type Ctx = CanvasRenderingContext2D;
type Point = { x: number; y: number };
const TAU = Math.PI * 2;
const BLUE = "#63d2f7";
const GREEN = "#4fe08f";
const AMBER = "#ffb547";
const DIM = "#2f4657";
const PALE = "#dff3fb";

const reduced = () => playFrame()?.reducedMotion ?? false;
const useOf = (o: RoomObject): ObjectUse | null => playFrame()?.objects?.get(o.id) ?? null;
const drawnBy = (sub: string): DrawPerson | undefined =>
  playFrame()?.drawn?.find((one) => one.entry.person.sub === sub);

const oval = (ctx: Ctx, x: number, y: number, rx: number, ry: number, colour: string) => {
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
  ctx.fill();
};
const slot = (ctx: Ctx, x: number, y: number, w: number, h: number, r: number, colour: string) => {
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
};
const write = (ctx: Ctx, text: string, x: number, y: number, size: number, colour: string, weight: 600 | 700 = 700) => {
  ctx.font = canvasFont(playFrame()?.font ?? FALLBACK_FONT, size, weight);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = colour;
  ctx.fillText(text, x, y);
};
/** A tick that draws itself, `k` 0..1. */
function tick(ctx: Ctx, x: number, y: number, r: number, k: number, colour: string, width: number) {
  if (k <= 0) return;
  const a = clamp01(k / 0.38);
  const b = clamp01((k - 0.38) / 0.62);
  ctx.strokeStyle = colour;
  ctx.lineWidth = width;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(x - r, y + r * 0.05);
  ctx.lineTo(x - r + r * 0.72 * a, y + r * (0.05 + 0.65 * a));
  if (b > 0) ctx.lineTo(x - r * 0.28 + r * 1.28 * b, y + r * (0.7 - 1.35 * b));
  ctx.stroke();
}

let clockAt = -1;
let clockWords = "";
/** The device's time as 09:41, made once a minute. */
function clock(now: number): string {
  const minute = Math.floor(now / 60_000);
  if (minute !== clockAt) {
    const d = new Date(now);
    clockAt = minute;
    clockWords = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  }
  return clockWords;
}

// ---------------------------------------------------------------------------------------------
// One use: how far it is, and its sounds and words at the right moment
// ---------------------------------------------------------------------------------------------

type Cue = readonly [at: number, play: (loud: number, o: RoomObject, by: string, now: number) => void];
type Run = { key: string; ms: number };
const runs = new Map<string, Run>();
/** A cue this late is over: someone walking in hears only what comes next. */
const LATE_MS = 350;

/** The use running on `o`, ms into it, or null once it is over. */
function running(o: RoomObject, now: number): { use: ObjectUse; ms: number } | null {
  const use = useOf(o);
  if (!use || use.until <= now) return null;
  return { use, ms: ranFor(o.kind, use, now) };
}

/** Plays the cues passed since the last frame, once per use. */
function playCues(o: RoomObject, use: ObjectUse, ms: number, cues: readonly Cue[], now: number) {
  const key = use.key ?? String(use.until);
  let run = runs.get(o.id);
  if (!run || run.key !== key) {
    run = { key, ms: Math.min(ms, 0) - 1 };
    if (ms > LATE_MS) run.ms = ms - LATE_MS;
    runs.set(o.id, run);
  }
  if (ms <= run.ms) return;
  const frame = playFrame();
  const at = frame?.self;
  const loud = use.by === frame?.you ? 1 : at ? Math.max(0, 0.6 * (1 - Math.hypot(at.x - o.x, at.y - o.y) / 420)) : 0;
  for (const [t, play] of cues) if (t > run.ms && t <= ms && ms - t < LATE_MS) play(loud, o, use.by, now);
  run.ms = ms;
}

const beep: Cue[1] = (loud) => tone(loud, 1_180, 0.09, { type: "triangle", vol: 0.1 });
const good: Cue[1] = (loud) => {
  tone(loud, 880, 0.12, { type: "triangle", vol: 0.11 });
  tone(loud, 1_320, 0.22, { type: "triangle", vol: 0.11, delay: 0.1 });
};
const nope: Cue[1] = (loud) => {
  tone(loud, 330, 0.12, { type: "triangle", vol: 0.1 });
  tone(loud, 262, 0.18, { type: "triangle", vol: 0.1, delay: 0.13 });
};
const greet: Cue[1] = (_loud, o, by, now) => {
  const who = drawnBy(by);
  say(who ? `✅ Welcome, ${firstName(who.entry.person.name)}` : "✅ Welcome", overObject(o), 2_200, now);
};
const swoosh: Cue[1] = (loud) => burst(loud, 420, 0.32, 0.07, { to: 1_100, q: 0.9 });

const fingerCues = new Map<ScanBeats, readonly Cue[]>();
function cuesOfFinger(beats: ScanBeats): readonly Cue[] {
  let cues = fingerCues.get(beats);
  if (!cues) {
    const list: Cue[] = [
      [beats.scan, beep],
      [beats.ok, good],
      [beats.ok + 60, greet],
      [beats.ok + 160, (loud) => click(loud, 0.7)],
    ];
    if (beats.again !== null)
      list.push(
        [beats.read, nope],
        [beats.read + 1, (_l, o, _by, now) => say("Hmm, once more?", overObject(o), beats.ok - beats.read - 100, now)],
        [beats.again, beep],
      );
    fingerCues.set(beats, (cues = list));
  }
  return cues;
}
const faceCues = new Map<Cover | null, readonly Cue[]>();
function cuesOfFace(cover: Cover | null): readonly Cue[] {
  let cues = faceCues.get(cover);
  if (!cues) {
    const beats = faceBeats(cover);
    const list: Cue[] = [
      [beats.scan, beep],
      [beats.ok, good],
      [beats.ok + 60, greet],
      [beats.ok + 140, swoosh],
    ];
    if (cover && beats.again !== null)
      list.push(
        [beats.read, (loud) => tone(loud, 620, 0.16, { to: 740, type: "triangle", vol: 0.1 })],
        [beats.read + 1, (_l, o, _by, now) => say(COVER_LINES[cover], overObject(o), beats.ok - beats.read - 80, now)],
        [beats.again, beep],
      );
    faceCues.set(cover, (cues = list));
  }
  return cues;
}

const drip: Cue[1] = (loud) => tone(loud, 900, 0.05, { to: 1_500, vol: 0.05 });
const glass: Cue[1] = (loud) => tone(loud, 2_300, 0.05, { to: 1_900, type: "triangle", vol: 0.05 });
const pourCues = new Map<LobbyDrink, readonly Cue[]>();
function cuesOfPour(drink: LobbyDrink): readonly Cue[] {
  let cues = pourCues.get(drink);
  if (cues) return cues;
  const b = pourBeats(drink);
  const secs = (span: readonly [number, number]) => (span[1] - span[0]) / 1000;
  const list: Cue[] = [
    [b.cup, glass],
    [b.press, (loud) => tone(loud, 1_400, 0.06, { type: "triangle", vol: 0.07 })],
    [b.pour[1] + 160, drip],
    [b.take - 200, drip],
    [b.take, glass],
  ];
  const { grind, steam, top } = b;
  if (grind) {
    list.push(
      [
        grind[0],
        (loud) => {
          burst(loud, 260, secs(grind), 0.16, { q: 1.4, to: 330 });
          tone(loud, 96, secs(grind), { to: 118, type: "sawtooth", vol: 0.03 });
        },
      ],
      [grind[1] + 120, (loud) => thud(loud, 0.7)],
      [b.pour[0], (loud) => tone(loud, 58, secs(b.pour), { type: "square", vol: 0.02 })],
    );
  }
  list.push([b.pour[0], (loud) => burst(loud, 760, secs(b.pour), grind ? 0.03 : 0.07, { to: 1_500, q: 0.8 })]);
  if (steam) list.push([steam[0], (loud) => burst(loud, 4_800, secs(steam), 0.07, { to: 3_600, q: 0.7 })]);
  if (top) list.push([top[0], (loud) => burst(loud, 640, secs(top), 0.05, { to: 1_200, q: 0.8 })]);
  pourCues.set(drink, (cues = list));
  return cues;
}

// ---------------------------------------------------------------------------------------------
// Fingerprint reader
// ---------------------------------------------------------------------------------------------

/** The ridges of a print: arcs round one point, each a radius and a sweep. */
const RIDGES = [
  [0.9, 0, TAU],
  [1.9, -2.7, 1.9],
  [2.9, -3.3, 0.5],
  [2.9, 0.95, 2.4],
  [3.9, -2.9, 0.2],
  [3.9, 0.6, 2.7],
] as const;
function print(ctx: Ctx, x: number, y: number, colour: string, alpha: number) {
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = colour;
  ctx.lineWidth = 0.62;
  ctx.lineCap = "round";
  ctx.beginPath();
  for (const [r, a, b] of RIDGES) {
    ctx.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r * 1.16);
    ctx.ellipse(x, y, r, r * 1.16, 0, a, b);
  }
  ctx.stroke();
  ctx.globalAlpha = 1;
}

const nearDoor = new WeakMap<LobbyRoomDef, { x: number; w: number; floor: number } | null>();
/** The top door the reader belongs to: the nearest one in its room. */
function doorOf(room: LobbyRoomDef, o: RoomObject) {
  let found = nearDoor.get(room);
  if (found === undefined) {
    const door = room.doors
      .filter((one) => doorSide(room, one) === "top")
      .sort((a, b) => Math.abs(a.x + a.w / 2 - o.x) - Math.abs(b.x + b.w / 2 - o.x))[0];
    nearDoor.set(room, (found = door ? { x: door.x, w: door.w, floor: room.walk.minY - 26 } : null));
  }
  return found;
}

/** The strip over the door: soft blue at rest, a light running along it while it reads, green once in. */
function doorLight(ctx: Ctx, o: RoomObject, stage: string, k: number, fade: number, now: number, still: boolean) {
  const room = playFrame()?.room;
  const door = room && doorOf(room, o);
  if (!door) return;
  const w = door.w * 0.62;
  const x = door.x + (door.w - w) / 2;
  const y = door.floor - 92.6;
  slot(ctx, x - 1.4, y - 1.2, w + 2.8, 5, 2.4, "#2b2f38");
  const lit = stage === "ok" ? GREEN : stage === "miss" ? AMBER : BLUE;
  ctx.globalAlpha = stage === "idle" ? 0.35 : stage === "scan" ? 0.45 : 0.4 + 0.6 * fade;
  slot(ctx, x, y, w, 2.6, 1.3, lit);
  ctx.globalAlpha = 1;
  if (stage === "scan" && !still) {
    const run = 0.5 - 0.5 * Math.cos(k * TAU * 1.5);
    slot(ctx, x + run * (w - 14), y, 14, 2.6, 1.3, "#e8fbff");
  }
  if (stage === "ok" && fade > 0.01) {
    // The whole frame lights up, and the mat in front of it.
    ctx.globalAlpha = 0.85 * fade;
    slot(ctx, door.x - 5.6, door.floor - 80, 2.4, 78, 1.2, GREEN);
    slot(ctx, door.x + door.w + 3.2, door.floor - 80, 2.4, 78, 1.2, GREEN);
    ctx.globalAlpha = 0.16 * fade;
    oval(ctx, door.x + door.w / 2, door.floor + 12, door.w * 0.62, 15, GREEN);
    ctx.globalAlpha = 1;
  }
  void now;
}

const drawFinger: NonNullable<ObjectHandler["draw"]> = (ctx, o, now) => {
  const still = reduced();
  const run = running(o, now);
  const beats = run ? fingerBeats(run.use.key ?? "") : null;
  if (run && beats) playCues(o, run.use, run.ms, cuesOfFinger(beats), now);
  const { stage, k } = run && beats ? scanAt(beats, run.ms) : { stage: "idle" as const, k: 0 };
  const left = run ? run.use.until - now : 0;
  const fade = stage === "ok" ? k * smoothstep(left / 450) : stage === "miss" ? 1 : 0;
  const s = FINGER.screen;
  const sx = o.x + s.x;
  const sy = o.y + s.y;
  const mid = sx + s.w / 2;
  if (stage === "ok") {
    slot(ctx, sx, sy, s.w, s.h, 1.2, "#12402b");
    const pop = still ? 1 : easeOutBack(k);
    const read = left < 450 ? left / 450 : 1;
    ctx.globalAlpha = read;
    tick(ctx, mid, sy + 2.9, 1.9 * pop, k, GREEN, 0.95);
    const who = drawnBy(run!.use.by);
    write(ctx, "Welcome,", mid, sy + 6, 2, PALE, 600);
    write(ctx, who ? firstName(who.entry.person.name) : "come in", mid, sy + 8.2, 2.2, "#ffffff");
    ctx.globalAlpha = 1;
  } else if (stage === "miss") {
    const shake = still ? 0 : Math.sin(k * 30) * (1 - k) * 0.9;
    slot(ctx, sx, sy, s.w, s.h, 1.2, "#4a3413");
    write(ctx, "Try", mid + shake, sy + 3.4, 2.6, AMBER);
    write(ctx, "again", mid + shake, sy + 6.4, 2.6, AMBER);
  } else if (stage === "scan") {
    slot(ctx, sx + 2, sy + 5.6, s.w - 4, 1.5, 0.7, DIM);
    slot(ctx, sx + 2, sy + 5.6, (s.w - 4) * clamp01(k), 1.5, 0.7, BLUE);
    write(ctx, "Reading", mid, sy + 3, 2.4, PALE, 600);
  } else {
    write(ctx, clock(now), mid, sy + 3.7, 4, PALE);
    write(ctx, "Touch below", mid, sy + 7.5, 1.9, BLUE, 600);
  }
  // The sensor: the print breathes at rest, a line runs over it while it reads.
  const pad = FINGER.pad;
  const px = o.x + pad.x;
  const py = o.y + pad.y;
  const tone_ = stage === "ok" ? GREEN : stage === "miss" ? AMBER : BLUE;
  if (stage !== "idle") {
    ctx.globalAlpha = 0.24;
    oval(ctx, px, py, pad.rx, pad.ry, tone_);
    ctx.globalAlpha = 1;
  }
  print(ctx, px, py, tone_, stage === "idle" ? (still ? 0.6 : 0.5 + 0.22 * Math.sin(now / 900)) : 0.95);
  if (stage === "scan") {
    const u = still ? 0.5 : 0.5 - 0.5 * Math.cos(clamp01(k) * TAU);
    const dy = lerp(-pad.ry + 1.2, pad.ry - 1.2, u);
    const half = pad.rx * Math.sqrt(Math.max(0, 1 - (dy / pad.ry) ** 2));
    ctx.fillStyle = "#eafcff";
    ctx.fillRect(px - half, py + dy - 0.45, half * 2, 0.9);
  }
  doorLight(ctx, o, stage, clamp01(k), fade, now, still);
};

// ---------------------------------------------------------------------------------------------
// Face reader and the gates
// ---------------------------------------------------------------------------------------------

/** What the screen shows of someone: their own drawn figure's head, never a photo. */
const FACE_PX = 112;
const faceKeys = new WeakMap<LobbyAvatar, { own: string; bare: string }>();
/** The same look with its face uncovered. */
export function bareFace(look: LobbyAvatar): LobbyAvatar {
  const cover = coverOf(look);
  const bare: LobbyAvatar = { ...look, glasses: "none", face_mask: "none" };
  if (cover === "helmet") bare.hat = "none";
  return bare;
}
function faceImage(look: LobbyAvatar, initials: string, bare: boolean): CanvasImageSource | null {
  let keys = faceKeys.get(look);
  if (!keys) {
    const own = `scan|${thumbKey(look, "head", FACE_PX, 1, initials)}`;
    faceKeys.set(look, (keys = { own, bare: coverOf(look) ? `${own}|bare` : own }));
  }
  const key = bare ? keys.bare : keys.own;
  const hit = cachedThumb(key);
  if (hit) return hit;
  const avatar = bare ? bareFace(look) : look;
  requestThumb(
    key,
    FACE_PX,
    (ctx, side) => {
      const k = side / 46;
      ctx.setTransform(k, 0, 0, k, side / 2, side / 2 + 20 * k);
      drawFigure(ctx, {
        avatar: { ...avatar, pet: "none", aura: "none" },
        initials,
        photo: null,
        facing: "down",
        seated: false,
        walking: false,
        now: 0,
        reducedMotion: true,
        font: FALLBACK_FONT,
        photos: photoCache,
        pool: "thumb",
      });
    },
    () => {},
  );
  return null;
}

/** The four corners of a scan frame round (`x`, `y`). */
function corners(ctx: Ctx, x: number, y: number, rx: number, ry: number, arm: number, colour: string) {
  ctx.strokeStyle = colour;
  ctx.lineWidth = 0.9;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  for (const sx of [-1, 1])
    for (const sy of [-1, 1]) {
      ctx.moveTo(x + sx * (rx - arm), y + sy * ry);
      ctx.lineTo(x + sx * rx, y + sy * ry);
      ctx.lineTo(x + sx * rx, y + sy * (ry - arm));
    }
  ctx.stroke();
}

const coverIn = (who: DrawPerson | undefined): Cover | null => (who ? coverOf(who.entry.person.avatar) : null);

const drawFaceReader: NonNullable<ObjectHandler["draw"]> = (ctx, o, now) => {
  const still = reduced();
  const run = running(o, now);
  const who = run ? drawnBy(run.use.by) : undefined;
  const cover = coverIn(who);
  const beats = faceBeats(cover);
  if (run) playCues(o, run.use, run.ms, cuesOfFace(cover), now);
  const { stage, k } = run ? scanAt(beats, run.ms) : { stage: "idle" as const, k: 0 };
  const g = FACE.screen;
  const x = o.x + g.x;
  const y = o.y + g.y;
  const mx = x + g.w / 2;
  const my = y + 11.4;
  const lamp = stage === "ok" ? GREEN : stage === "miss" ? AMBER : BLUE;
  // The lamp along the slab's top edge.
  ctx.globalAlpha = run ? 1 : still ? 0.55 : 0.45 + 0.2 * Math.sin(now / 1_100);
  slot(ctx, mx - 5, o.y + 2.3, 10, 1.1, 0.5, lamp);
  ctx.globalAlpha = 1;
  if (!run || !who) {
    // At rest: a friendly outline waits in the frame, the time under it.
    const breath = still ? 0 : Math.sin(now / 900) * 0.5;
    corners(ctx, mx, my, 7.6 + breath, 8.6 + breath, 3, BLUE);
    ctx.strokeStyle = "#8fb6c8";
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.ellipse(mx, my, 4.2, 5.2, 0, 0, TAU);
    ctx.moveTo(mx + 1.8, my + 1.6);
    ctx.arc(mx, my + 1.4, 1.8, 0.1, Math.PI - 0.1);
    ctx.stroke();
    const blink = !still && now % 4_300 < 130 ? 0.2 : 0.75;
    oval(ctx, mx - 1.6, my - 1.2, 0.55, blink, "#8fb6c8");
    oval(ctx, mx + 1.6, my - 1.2, 0.55, blink, "#8fb6c8");
    write(ctx, clock(now), mx, y + 24.3, 4.2, PALE);
    return;
  }
  const { person } = who.entry;
  const bareK = cover
    ? smoothstep((run.ms - beats.read - 450) / 350) * (1 - smoothstep((run.ms - beats.ok - 900) / 400))
    : 0;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, g.w, g.h, 1.6);
  ctx.clip();
  ctx.fillStyle = stage === "ok" ? "#14523a" : "#24404f";
  ctx.fillRect(x, y, g.w, g.h);
  // They come into the frame from below as they step up.
  const come = still ? 1 : easeOutCubic(clamp01(run.ms / 520));
  const size = 25;
  const fy = my - size / 2 + (1 - come) * 14 + (still ? 0 : Math.sin(now / 420) * 0.25);
  const own = faceImage(person.avatar, person.initials, false);
  if (cover && bareK > 0) {
    const bare = faceImage(person.avatar, person.initials, true);
    if (bare) ctx.drawImage(bare, mx - size / 2, fy, size, size);
    ctx.globalAlpha = bare ? 1 - bareK : 1;
  }
  if (own) ctx.drawImage(own, mx - size / 2, fy, size, size);
  ctx.globalAlpha = 1;
  // The band the words go on.
  ctx.fillStyle = stage === "ok" ? "#1f7a53" : "#152833";
  ctx.fillRect(x, y + 21.6, g.w, g.h - 21.6);
  if (stage === "scan" && !still) {
    const u = 0.5 - 0.5 * Math.cos(k * TAU * 1.5);
    const ly = lerp(my - 9.6, my + 9, u);
    ctx.fillStyle = "rgba(99,210,247,0.22)";
    ctx.fillRect(mx - 8.6, Math.min(ly, my), 17.2, Math.abs(ly - my));
    ctx.fillStyle = "#d8f8ff";
    ctx.fillRect(mx - 8.6, ly - 0.4, 17.2, 0.8);
  }
  ctx.restore();
  const snap =
    stage === "idle" ? 1.18 : stage === "scan" && run.ms < beats.read ? lerp(1.18, 1, easeInOutSine(k * 2)) : 1;
  const nod = stage === "ok" && !still ? 1 + 0.08 * Math.sin(clamp01(k) * Math.PI) : 1;
  corners(ctx, mx, my, 8.4 * snap * nod, 9.4 * snap * nod, 3.2, lamp);
  if (stage === "ok") {
    const pop = still ? 1 : easeOutBack(k);
    oval(ctx, mx + 6.4, my + 6.6, 3.5 * pop, 3.5 * pop, GREEN);
    tick(ctx, mx + 6.4, my + 6.5, 1.7, k, "#0e3a26", 0.95);
    write(ctx, firstName(person.name), mx, y + 25.1, 3.6, "#ffffff");
  } else if (stage === "miss")
    write(ctx, cover === "mask" ? "Mask up?" : cover === "helmet" ? "Visor up?" : "Shades up?", mx, y + 25.1, 3, AMBER);
  else write(ctx, "Hold still", mx, y + 25.1, 3, PALE, 600);
};

/** How far each lane's flaps have swung, stepped once a frame. */
const lanes = [0, 0, 0];
let lanesAt = 0;
/** Which lane the face reader stands by. */
const FACE_LANE = 2;

/**
 * The lobby's gates (world-draw.ts calls this for the room): glass flaps between the steel posts. A lane
 * folds open for whoever walks up to it, face shown or not, and the reader's lane after a good scan.
 */
export function drawGates(ctx: Ctx, room: LobbyRoomDef, people: readonly Point[], now: number, seen: ViewBox) {
  if (room.id !== "hallway") return;
  if (!boxInView(seen, { x: 832, y: GATE.y - 14, w: 256, h: 52 }, 4)) return;
  const still = reduced();
  const dt = Math.min(0.1, Math.max(0, (now - lanesAt) / 1000));
  lanesAt = now;
  const reader = room.objects.find((one) => one.kind === "facescan");
  const run = reader ? running(reader, now) : null;
  const scanned =
    run && reader ? gateOpen(faceBeats(coverIn(drawnBy(run.use.by))), run.ms, objectKind(reader.kind).busyMs) : 0;
  for (let i = 0; i < GATE_LANES.length; i++) {
    const x = GATE_LANES[i]!;
    const near = people.some((p) => p.x > x - 6 && p.x < x + GATE.w + 6 && Math.abs(p.y - (GATE.y + 6)) < 52);
    const want = near ? 1 : 0;
    lanes[i] = still ? want : lanes[i]! + (want - lanes[i]!) * (1 - Math.exp(-dt / (want ? 0.09 : 0.2)));
    const open = Math.max(lanes[i]!, i === FACE_LANE ? scanned : 0);
    // They fold into the posts: narrower, and darker as they turn edge on.
    const full = lerp(GATE.flap, 3, open);
    const lean = open * 3;
    for (const side of [0, 1]) {
      const dir = side ? -1 : 1;
      // The face reader stands in front of the last post: that flap comes out from behind its slab.
      const hinge = side ? (i === FACE_LANE && reader ? reader.x : x + GATE.w) : x;
      const w = side && i === FACE_LANE && reader ? Math.max(0, full - (x + GATE.w - reader.x)) : full;
      if (w <= 0) continue;
      ctx.fillStyle = open > 0.5 ? "rgba(168,206,224,0.62)" : "rgba(184,220,236,0.52)";
      ctx.beginPath();
      ctx.moveTo(hinge, GATE.y);
      ctx.lineTo(hinge + dir * Math.max(0, w - 4), GATE.y + lean * 0.4);
      ctx.quadraticCurveTo(hinge + dir * w, GATE.y + lean * 0.4, hinge + dir * w, GATE.y + 5 + lean);
      ctx.lineTo(hinge + dir * w, GATE.y + GATE.h + lean);
      ctx.lineTo(hinge, GATE.y + GATE.h);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.7)";
      ctx.fillRect(Math.min(hinge, hinge + dir * (w - 3)), GATE.y + lean * 0.3, Math.max(0, w - 3), 0.9);
      if (w > 9) {
        ctx.fillStyle = "rgba(255,255,255,0.28)";
        ctx.fillRect(hinge + dir * (w * 0.5) - 1.2, GATE.y + 3, 2.4, GATE.h - 6);
      }
    }
    // The lamp on the post left of the lane: a blue bar, green while it is open.
    ctx.fillStyle = open > 0.35 ? GREEN : "#3f7fa3";
    ctx.fillRect(x - 11.6, GATE.y + 4, 7.2, 1.6);
    if (i !== FACE_LANE) ctx.fillRect(x + GATE.w + 4.4, GATE.y + 4, 7.2, 1.6);
    if (open > 0.05) {
      ctx.globalAlpha = 0.16 * open;
      oval(ctx, x + GATE.w / 2, GATE.y + GATE.h + 8, 27, 7, GREEN);
      ctx.globalAlpha = 1;
    }
  }
}

// ---------------------------------------------------------------------------------------------
// Pouring: what the filter and the espresso machine share
// ---------------------------------------------------------------------------------------------

/** A falling stream from (`x`, `top`) to `to`: a wavering ribbon, thinner at its ends; `k` 0..1 how open the tap is. */
function stream(
  ctx: Ctx,
  x: number,
  top: number,
  to: number,
  w: number,
  k: number,
  colour: string,
  glint: string,
  t: number,
) {
  if (k <= 0 || to <= top) return;
  const len = (to - top) * clamp01(k * 1.6);
  ctx.fillStyle = colour;
  ctx.beginPath();
  const half = (w / 2) * (0.55 + 0.45 * k);
  const wob = (u: number) => Math.sin(t * 16 + u * 7) * 0.16;
  ctx.moveTo(x - half, top);
  ctx.quadraticCurveTo(x - half * 0.7 + wob(0.5), top + len / 2, x - half * 0.8, top + len);
  ctx.lineTo(x + half * 0.8, top + len);
  ctx.quadraticCurveTo(x + half * 0.7 + wob(0.5), top + len / 2, x + half, top);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = glint;
  ctx.fillRect(x - half * 0.45, top + 0.4, half * 0.5, Math.max(0, len - 0.8));
}
/** How open a tap is over `span`: on quickly, off quickly. */
const flowAt = (ms: number, [a, b]: readonly [number, number]): number =>
  ms < a || ms > b + 140 ? 0 : Math.min(smoothstep((ms - a) / 140), 1 - smoothstep((ms - b) / 140));
/** Drops from a spout after `at`: two, each falling faster. */
function drops(ctx: Ctx, x: number, top: number, floor: number, ms: number, at: number, colour: string) {
  for (const gap of [170, 520]) {
    const t = (ms - at - gap) / 1000;
    if (t < 0) continue;
    const y = top + 260 * t * t;
    if (y < floor) oval(ctx, x, y, 0.7, 0.95, colour);
  }
}
/** Rings and splash where a stream lands. */
function splash(ctx: Ctx, x: number, y: number, now: number, colour: string) {
  ctx.fillStyle = colour;
  for (let i = 0; i < 3; i++) {
    const u = (((now / 260 + i / 3) % 1) + 1) % 1;
    const dir = i === 1 ? -1 : 1;
    ctx.fillRect(x + dir * u * (1.4 + i * 0.5) - 0.3, y - Math.sin(u * Math.PI) * 1.7, 0.6, 0.6);
  }
}

const drinkOf = (use: ObjectUse): LobbyDrink => use.choice as LobbyDrink;
/** Cups nobody took, by machine, until when they stand there. */
const standing = new Map<string, { drink: LobbyDrink; until: number }>();
/** How long what they hold lasts, for a cup left on the tray. */
const LEFT_MS = 12_000;

/** The one thing a pour decides once: whether the person was still there to take the cup. */
const taken = new Map<string, string>();
function settleCup(o: RoomObject, use: ObjectUse, ms: number) {
  const key = use.key ?? String(use.until);
  if (ms < 200) {
    takeCup(use.by);
    standing.delete(o.id);
  }
  if (ms < pourBeats(drinkOf(use)).take || taken.get(o.id) === key) return;
  taken.set(o.id, key);
  if (!drawnBy(use.by) || stationNow(use.by)?.object.id === o.id) return;
  leaveCup(use.by, use.until + objectKind(o.kind).statusMs + 1_000);
  standing.set(o.id, { drink: drinkOf(use), until: use.until + LEFT_MS });
}
const cupTaken = (o: RoomObject, use: ObjectUse, ms: number): boolean =>
  ms >= pourBeats(drinkOf(use)).take && standing.get(o.id) === undefined;

function cupAt(ctx: Ctx, x: number, y: number, drink: LobbyDrink, level: number, top: number) {
  softOval(ctx, x + 0.8, y, 4.4, 1.3, 0.6);
  ctx.translate(x, y);
  drawCup(ctx, drink, level, top);
  ctx.translate(-x, -y);
}
/** A cup someone walked away from, steaming to itself. */
function leftCup(ctx: Ctx, o: RoomObject, x: number, y: number, now: number) {
  const cup = standing.get(o.id);
  if (!cup) return;
  if (cup.until <= now) {
    standing.delete(o.id);
    return;
  }
  ctx.globalAlpha = smoothstep((cup.until - now) / 500);
  cupAt(ctx, x, y, cup.drink, 1, 1);
  ctx.globalAlpha = 1;
}

// ---------------------------------------------------------------------------------------------
// Water filter
// ---------------------------------------------------------------------------------------------

const WATER_LOOK = {
  "water-hot": { word: "Hot", temp: "88°", colour: "#ff7d6b", stream: "#a9def5" },
  "water-normal": { word: "Normal", temp: "24°", colour: "#dff3fb", stream: "#8fd3f2" },
  "water-cold": { word: "Cold", temp: "6°", colour: "#63b8ff", stream: "#74c3f0" },
} as const;
const tapX = (drink: LobbyDrink): number => FILTER.taps[drink] ?? 21;

const drawFilter: NonNullable<ObjectHandler["draw"]> = (ctx, o, now) => {
  const still = reduced();
  const run = running(o, now);
  const drink = run ? drinkOf(run.use) : null;
  const look = drink && drink in WATER_LOOK ? WATER_LOOK[drink as keyof typeof WATER_LOOK] : null;
  const s = FILTER.screen;
  const sx = o.x + s.x;
  const sy = o.y + s.y;
  const beats = drink ? pourBeats(drink) : null;
  const pouring = run && beats ? flowAt(run.ms, beats.pour) : 0;
  if (run && look && beats && run.ms >= beats.press) {
    const level = levelAt(beats, run.ms);
    write(ctx, look.temp, sx + 7.4, sy + 6.6, 6, look.colour);
    write(ctx, level >= 1 ? "Ready" : look.word, sx + 21, sy + 4.4, 3.4, PALE);
    slot(ctx, sx + 14, sy + 8.2, 14, 1.8, 0.9, DIM);
    slot(ctx, sx + 14, sy + 8.2, 14 * level, 1.8, 0.9, level >= 1 ? GREEN : look.colour);
  } else {
    write(ctx, clock(now), sx + 10, sy + 5.2, 5.6, PALE);
    write(ctx, "Filter OK", sx + 9.6, sy + 10, 2.4, GREEN, 600);
    // A drop turning over on the right.
    const bob = still ? 0 : Math.sin(now / 700) * 0.5;
    ctx.fillStyle = BLUE;
    ctx.beginPath();
    ctx.moveTo(sx + 24, sy + 2.2 + bob);
    ctx.quadraticCurveTo(sx + 27.8, sy + 6.6 + bob, sx + 26.9, sy + 8.4 + bob);
    ctx.arc(sx + 24, sy + 8 + bob, 2.9, 0.1, Math.PI - 0.1);
    ctx.quadraticCurveTo(sx + 20.2, sy + 6.6 + bob, sx + 24, sy + 2.2 + bob);
    ctx.fill();
    oval(ctx, sx + 22.9, sy + 8.2 + bob, 0.6, 1, "#e9fbff");
  }
  // The lamps over the cartridges run in turn while water goes through them.
  FILTER.lamps.xs.forEach((x, i) => {
    const wave = still
      ? 1
      : pouring > 0
        ? 0.5 + 0.5 * Math.sin(now / 130 - i * 1.6)
        : 0.72 + 0.2 * Math.sin(now / 1_300 - i);
    ctx.globalAlpha = wave;
    oval(ctx, o.x + x, o.y + FILTER.lamps.y, 1.1, 1.1, i === 1 && pouring <= 0 ? "#9be6b8" : GREEN);
  });
  ctx.globalAlpha = 1;
  // Bubbles up the cartridges: a slow one now and then, a run of them while it pours.
  const { tubes } = FILTER;
  if (!still)
    tubes.xs.forEach((x, i) => {
      const n = pouring > 0.2 ? 3 : 1;
      const period = pouring > 0.2 ? 620 : 3_600 + i * 900;
      for (let j = 0; j < n; j++) {
        const turn = now / period + j / n + i * 0.37;
        const u = turn - Math.floor(turn);
        const side = hash1(Math.floor(turn), i) - 0.5;
        ctx.globalAlpha = Math.sin(u * Math.PI) * 0.8;
        oval(ctx, o.x + x + side * 3.4, o.y + tubes.y + tubes.h - 3 - u * (tubes.h - 5), 0.6, 0.6, "#ffffff");
      }
    });
  ctx.globalAlpha = 1;
  const foot = o.y + FILTER.cup;
  if (!run || !beats || !look || !drink) {
    leftCup(ctx, o, o.x + 21, foot, now);
    return;
  }
  playCues(o, run.use, run.ms, cuesOfPour(drink), now);
  settleCup(o, run.use, run.ms);
  const x = o.x + tapX(drink);
  // The chosen tap's own lamp.
  if (run.ms >= beats.press) oval(ctx, x, o.y + 32.6, 1.5, 0.9, look.colour);
  const level = levelAt(beats, run.ms);
  const h = cupHeight(drink);
  const surface = foot - h * (0.09 + 0.77 * level);
  if (run.ms >= beats.cup && !cupTaken(o, run.use, run.ms)) {
    cupAt(ctx, x, foot, drink, level, 0);
  }
  stream(ctx, x, o.y + FILTER.spout, surface, 1.9, pouring, look.stream, "#eafaff", still ? 0 : now / 1000);
  if (pouring > 0.6 && !still) splash(ctx, x, surface, now, "#eafaff");
  if (!still) drops(ctx, x, o.y + FILTER.spout, foot - h * 0.86, run.ms, beats.pour[1], look.stream);
  if (drink === "water-hot" && run.ms > beats.pour[0] + 300 && !cupTaken(o, run.use, run.ms))
    drawSteam(ctx, x, foot - h, still ? 600 : now, 0.9);
};

// ---------------------------------------------------------------------------------------------
// Espresso machine
// ---------------------------------------------------------------------------------------------

const DRINK_AT: Partial<Record<LobbyDrink, number>> = { espresso: 0, americano: 1, latte: 2, cappuccino: 3 };

/** The beans on top of the hopper: still, or dancing and sinking while it grinds. */
function beans(ctx: Ctx, o: RoomObject, now: number, shake: number, sunk: number) {
  const b = ESPRESSO.hopper;
  for (let i = 0; i < 9; i++) {
    const jx = shake > 0 ? Math.sin(now / 21 + i * 2.1) * 0.6 * shake : 0;
    const jy = shake > 0 ? Math.abs(Math.sin(now / 27 + i * 1.7)) * 1.2 * shake : 0;
    const x = o.x + b.x + 3 + i * 1.75 + jx;
    const y = o.y + b.y + 2.7 + (i % 3) * 1.5 - jy + sunk;
    oval(ctx, x, y, 1.25, 0.85, i % 2 ? "#7a4a2c" : "#8f5a36");
  }
}

const drawEspresso: NonNullable<ObjectHandler["draw"]> = (ctx, o, now) => {
  const still = reduced();
  const t = still ? 0 : now / 1000;
  const run = running(o, now);
  const drink = run ? drinkOf(run.use) : null;
  const beats = drink ? pourBeats(drink) : null;
  const ms = run?.ms ?? 0;
  const s = ESPRESSO.screen;
  const sx = o.x + s.x;
  const sy = o.y + s.y;
  const picked = drink ? (DRINK_AT[drink] ?? 0) : -1;
  const pressed = run && beats && ms >= beats.press;
  // The buttons: warm at rest, the picked one bright; each has its cup's mark.
  ESPRESSO.buttons.xs.forEach((bx, i) => {
    const x = o.x + bx;
    const y = o.y + ESPRESSO.buttons.y;
    const on = pressed && picked === i;
    ctx.globalAlpha = on ? 1 : pressed ? 0.35 : still ? 0.8 : 0.72 + 0.16 * Math.sin(now / 1_000 - i * 0.8);
    oval(ctx, x, y, 2.6, 2.6, on ? "#ffffff" : "#ffd89a");
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#6b4423";
    const h = [1.1, 1.5, 2.1, 1.5][i]!;
    const w = [1.5, 1.7, 1.5, 2.3][i]!;
    ctx.fillRect(x - w / 2, y + 1 - h, w, h);
  });
  if (run && beats && pressed) {
    const word = during(ms, beats.grind)
      ? "Grinding"
      : ms < beats.pour[0]
        ? "Tamping"
        : during(ms, beats.steam)
          ? "Steaming"
          : ms >= beats.take - 350
            ? "Enjoy!"
            : during(ms, beats.top) && drink !== "americano"
              ? "Milk"
              : "Pouring";
    write(ctx, word, sx + s.w / 2, sy + 2.6, 3, "#ffe2b5", 700);
    slot(ctx, sx + 2, sy + 4.9, s.w - 4, 1.1, 0.5, DIM);
    slot(
      ctx,
      sx + 2,
      sy + 4.9,
      (s.w - 4) * clamp01((ms - beats.press) / (beats.take - beats.press)),
      1.1,
      0.5,
      "#ffc061",
    );
  } else write(ctx, clock(now), sx + s.w / 2, sy + 3.7, 4.4, "#ffe2b5");
  const grind = beats?.grind ?? null;
  const grinding = grind && during(ms, grind) ? Math.min(1, (ms - grind[0]) / 120, (grind[1] - ms) / 160) : 0;
  beans(
    ctx,
    o,
    now,
    still ? 0 : grinding,
    grind && ms > grind[0]
      ? 0.9 * clamp01((ms - grind[0]) / 1_100) * smoothstep((run ? run.use.until - now : 0) / 500)
      : 0,
  );
  if (grinding > 0 && !still) {
    // It hums: a thin blur either side of the hopper.
    ctx.fillStyle = `rgba(255,255,255,${0.32 * grinding})`;
    const side = Math.floor(now / 45) % 2 ? -2.6 : ESPRESSO.hopper.w + 1.8;
    ctx.fillRect(o.x + ESPRESSO.hopper.x + side, o.y + 4, 0.8, 7);
  }
  const x = o.x + ESPRESSO.spout.x;
  const foot = o.y + ESPRESSO.cup;
  if (!run || !beats || !drink) {
    leftCup(ctx, o, x, foot, now);
    // At rest the wand lets off a wisp now and then.
    if (!still && now % 11_000 < 2_600) {
      ctx.globalAlpha = Math.sin(((now % 11_000) / 2_600) * Math.PI) * 0.7;
      drawSteam(ctx, o.x + ESPRESSO.wand.x, o.y + ESPRESSO.wand.y - 3, now, 0.7);
      ctx.globalAlpha = 1;
    }
    return;
  }
  playCues(o, run.use, ms, cuesOfPour(drink), now);
  settleCup(o, run.use, ms);
  const level = levelAt(beats, ms);
  const h = cupHeight(drink);
  const surface = foot - h * (0.09 + 0.77 * level);
  if (ms >= beats.cup && !cupTaken(o, run.use, ms)) cupAt(ctx, x, foot, drink, level, toppedAt(beats, ms));
  const lip = o.y + ESPRESSO.spout.y;
  const flow = flowAt(ms, beats.pour);
  // Two thin threads of coffee: dark at first, honey towards the end.
  const late = clamp01((ms - beats.pour[0]) / (beats.pour[1] - beats.pour[0])) > 0.55;
  for (const dx of [-1.6, 1.6])
    stream(ctx, x + dx, lip, surface, 1, flow, late ? "#a8672f" : "#5b3118", late ? "#d79a55" : "#8a5230", t + dx);
  if (beats.top) {
    const milk = drink !== "americano";
    stream(ctx, x, lip, surface, 1.8, flowAt(ms, beats.top), milk ? "#fbf3e6" : "#a9def5", "#ffffff", t);
  }
  if (!still) drops(ctx, x, lip, foot - h * 0.86, ms, (beats.top ?? beats.pour)[1], beats.top ? "#fbf3e6" : "#7a4520");
  if (during(ms, beats.steam)) {
    const wx = o.x + ESPRESSO.wand.x;
    const wy = o.y + ESPRESSO.wand.y;
    // A little steel jug under the wand, milk turning in it.
    slot(ctx, wx - 4, wy - 1.4, 8, 8.6, 1.8, "#8b949d");
    slot(ctx, wx - 4, wy - 1.4, 5, 8.6, 1.6, "#d3dae0");
    oval(ctx, wx, wy - 1.2, 3.7, 1.2, "#fffaf0");
    if (!still)
      for (let i = 0; i < 4; i++) {
        const u = (((now / 620 + i / 4) % 1) + 1) % 1;
        ctx.globalAlpha = (1 - u) * 0.6;
        oval(
          ctx,
          wx + Math.sin(i * 2.4 + now / 300) * (1 + u * 4),
          wy - 3 - u * 15,
          1.2 + u * 3,
          1 + u * 2.4,
          "#ffffff",
        );
      }
    ctx.globalAlpha = 1;
  }
  if (ms > beats.pour[0] + 200 && !cupTaken(o, run.use, ms)) drawSteam(ctx, x, foot - h, still ? 600 : now, 0.95);
};

// ---------------------------------------------------------------------------------------------
// The person at the machine
// ---------------------------------------------------------------------------------------------

/** The arm at the side, from the ground point. */
const REST = { x: 11.3, y: 5.6 } as const;
/** They stand this far left of what the right hand does, so their head does not hide it. */
const SIDE = 17;

type Hand = { t: number; x: number; y: number; rest?: boolean };
/** Sets the right hand along `keys` (points in the room, or at the side) at `ms`. */
function reach(p: StationPose, keys: readonly Hand[], ms: number) {
  let i = 0;
  while (i < keys.length - 1 && keys[i + 1]!.t <= ms) i += 1;
  const a = keys[i]!;
  const b = keys[i + 1] ?? a;
  const k = a === b ? 1 : smoothstep((ms - a.t) / Math.max(1, b.t - a.t));
  const ax = a.rest ? REST.x : a.x - p.x;
  const ay = a.rest ? REST.y : a.y - p.y;
  const bx = b.rest ? REST.x : b.x - p.x;
  const by = b.rest ? REST.y : b.y - p.y;
  p.rx = lerp(ax, bx, k);
  p.ry = lerp(ay, by, k);
  p.lx = -REST.x;
  p.ly = REST.y;
  p.hands = true;
  p.armStretch = 3;
}
/** The use as the person's own pose sees it: also for the moment after it ends, while they step back. */
const last = new WeakMap<Session, { use: ObjectUse; ms: number }>();
function mine(s: Session, now: number): { use: ObjectUse; ms: number } | null {
  const use = useOf(s.object);
  const kept = last.get(s);
  if (use && use.by === s.sub && (use.until > now || !kept)) {
    const ms = ranFor(s.object.kind, use, now);
    if (kept) {
      kept.use = use;
      kept.ms = ms;
      return kept;
    }
    const fresh = { use, ms };
    last.set(s, fresh);
    return fresh;
  }
  if (kept) kept.ms = ranFor(s.object.kind, kept.use, now);
  return kept ?? null;
}

const finger: Station = {
  spots: (o) => [{ x: o.x + FINGER.pad.x - SIDE, y: o.y + o.h + 22 }],
  mountMs: 460,
  leaveMs: 320,
  tagBelow: true,
  pose(p, s, _rig, b) {
    const run = mine(s, b.now);
    if (!run) return;
    const beats = fingerBeats(run.use.key ?? "");
    p.facing = "up";
    const x = s.object.x + FINGER.pad.x;
    const y = s.object.y + FINGER.pad.y + 3;
    const keys: Hand[] = [
      { t: 180, x: 0, y: 0, rest: true },
      { t: beats.scan, x, y },
    ];
    if (beats.again !== null)
      keys.push({ t: beats.read + 60, x, y }, { t: beats.read + 330, x: x + 2, y: y + 9 }, { t: beats.again, x, y });
    keys.push({ t: beats.ok + 160, x, y }, { t: beats.ok + 620, x: 0, y: 0, rest: true });
    reach(p, keys, run.ms);
  },
  ends: (use) => fingerBeats(use.key ?? "").ok + 900,
};

const face: Station = {
  spots: (o) => [{ x: o.x + 14, y: o.y + o.h + 24 }],
  mountMs: 420,
  leaveMs: 300,
  tagBelow: true,
  pose(p, s, _rig, b) {
    const run = mine(s, b.now);
    if (!run) return;
    const cover = coverIn(drawnBy(s.sub));
    const beats = faceBeats(cover);
    p.facing = "up";
    // Up on the toes to get into the frame.
    if (!b.still) p.lift = 1.6 * smoothstep((run.ms - 250) / 300) * (1 - smoothstep((run.ms - beats.ok) / 300));
    if (!cover) return;
    // Both hands to the face to lift what covers it, held there for the second look.
    const k = smoothstep((run.ms - beats.read - 250) / 380) * (1 - smoothstep((run.ms - beats.ok - 250) / 420));
    p.hands = true;
    p.armStretch = 2;
    const up = cover === "helmet" ? -27 : cover === "shades" ? -24 : -13;
    p.rx = lerp(REST.x, 11.5, k);
    p.ry = lerp(REST.y, up, k);
    p.lx = -p.rx;
    p.ly = p.ry;
  },
  ends: (use) => faceBeats(coverIn(drawnBy(use.by))).ok + 800,
};

const PUT_MS = 170;
const TAKE_MS = 190;
/** Where a cup stands under its spout. */
const trayOf = (o: RoomObject, drink: LobbyDrink): Point =>
  o.kind === "filter"
    ? { x: o.x + tapX(drink), y: o.y + FILTER.cup }
    : { x: o.x + ESPRESSO.spout.x, y: o.y + ESPRESSO.cup };

const heldL: Point = { x: 0, y: 0 };
const heldR: Point = { x: 0, y: 0 };
/** The cup in the hand while they are at the machine: brought empty, taken away full. */
function cupInHand(ctx: Ctx, s: Session, now: number) {
  const run = last.get(s);
  if (!run) return;
  const drink = drinkOf(run.use);
  const beats = pourBeats(drink);
  const full = run.ms >= beats.take && s.object.kind !== undefined && !standing.has(s.object.id);
  if (!full && !(run.ms > 60 && run.ms < beats.cup)) return;
  // Once the machine is done the status says what they hold (drink-hand.ts), from the same hand.
  if (full && now > run.use.until + 600) return;
  heldHands(heldL, heldR);
  const h = cupHeight(drink);
  // Off the tray into the hand, and out of it onto the tray: a short glide, never a jump.
  const tray = trayOf(s.object, drink);
  const k = full
    ? easeOutCubic((run.ms - beats.take) / TAKE_MS)
    : 1 - easeInOutSine((run.ms - beats.cup + PUT_MS) / PUT_MS);
  ctx.save();
  ctx.translate(lerp(tray.x, s.pose.x + heldR.x, k), lerp(tray.y, s.pose.y - s.pose.lift + heldR.y + h * 0.3, k));
  drawCup(ctx, drink, full ? 1 : 0);
  ctx.restore();
}

function pourPose(p: StationPose, s: Session, now: number, cupX: number, cupY: number, button: Point, front: number) {
  const run = mine(s, now);
  if (!run) return;
  const beats = pourBeats(drinkOf(run.use));
  p.facing = "up";
  p.x = cupX - SIDE;
  p.y = front;
  // Up on the toes for the button and the cup.
  if (reduced() === false)
    p.lift =
      3.2 *
      Math.max(
        smoothstep((run.ms - 150) / 260) * (1 - smoothstep((run.ms - beats.press - 120) / 300)),
        smoothstep((run.ms - beats.take + 330) / 300) * (1 - smoothstep((run.ms - beats.take - 80) / 320)),
      );
  const grip = cupY - cupHeight(drinkOf(run.use)) * 0.3;
  reach(
    p,
    [
      { t: 60, x: 0, y: 0, rest: true },
      { t: beats.cup, x: cupX, y: grip },
      { t: beats.press - 40, x: button.x, y: button.y + 1.6 },
      { t: beats.press + 90, x: button.x, y: button.y },
      { t: beats.press + 480, x: 0, y: 0, rest: true },
      { t: beats.take - 420, x: 0, y: 0, rest: true },
      { t: beats.take, x: cupX, y: grip },
      { t: beats.take + 420, x: cupX - SIDE + 9, y: front + 1.4 },
    ],
    run.ms,
  );
}

const filter: Station = {
  spots: (o) => [{ x: o.x + 21 - SIDE, y: o.y + o.h - 12 }],
  mountMs: 420,
  leaveMs: 300,
  tagBelow: true,
  pose(p, s, _rig, b) {
    const { object: o } = s;
    const use = useOf(o) ?? last.get(s)?.use;
    const x = o.x + tapX(use ? drinkOf(use) : "water-normal");
    pourPose(p, s, b.now, x, o.y + FILTER.cup, { x, y: o.y + 33 }, o.y + o.h - 12);
  },
  over: (ctx, s, _rig, b) => cupInHand(ctx, s, b.now),
};

const espresso: Station = {
  // The counter's front is 46 below the machine's foot; they lean against it.
  spots: (o) => [{ x: o.x + ESPRESSO.spout.x - SIDE, y: o.y + o.h + 26 }],
  mountMs: 420,
  leaveMs: 300,
  tagBelow: true,
  pose(p, s, _rig, b) {
    const { object: o } = s;
    const use = useOf(o) ?? last.get(s)?.use;
    const at = use ? (DRINK_AT[drinkOf(use)] ?? 0) : 0;
    const button = { x: o.x + ESPRESSO.buttons.xs[at]!, y: o.y + ESPRESSO.buttons.y + 2 };
    pourPose(p, s, b.now, o.x + ESPRESSO.spout.x, o.y + ESPRESSO.cup, button, o.y + o.h + 26);
  },
  over: (ctx, s, _rig, b) => cupInHand(ctx, s, b.now),
};

export function registerMachineHandlers(register: typeof registerObjectHandler) {
  registerStation("fingerprint:", finger);
  registerStation("facescan:", face);
  registerStation("filter:", filter);
  registerStation("espresso:", espresso);
  register("fingerprint", { draw: drawFinger });
  register("facescan", { draw: drawFaceReader });
  register("filter", { draw: drawFilter });
  register("espresso", { draw: drawEspresso });
}
