import type { RoomObject } from "@plaza/contracts";
import { playFrame } from "./world-play";
import type { ObjectHandler, registerObjectHandler } from "./world-objects";

/**
 * The gym's newer machines (v2.35): what E says on each, what moves on the machine while someone
 * uses it (a bike's flywheel, a rower's seat and flywheel, a bar going up and down, swinging
 * kettlebells), and the body motion of the person using it (`gymMotion`, read by world-fx.ts's
 * `activityMotion`). The treadmill, punching bag, yoga mats and pull-up bar keep their handlers in
 * world-props.ts.
 */

const TAU = Math.PI * 2;

/** How far into a running use the object is (ms since it started), or null when idle. */
function inUse(object: RoomObject, now: number): number | null {
  const frame = playFrame();
  const use = frame?.objects?.get(object.id);
  if (!use || use.until <= now) return null;
  return frame?.reducedMotion ? 0 : 8_000 - (use.until - now);
}

/** A spinning wheel: spokes turned by `angle`, a red rim. */
function spinner(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, angle: number, rim: string) {
  ctx.strokeStyle = rim;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.stroke();
  ctx.strokeStyle = "rgba(255,255,255,0.75)";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  for (let i = 0; i < 3; i++) {
    const a = angle + (i * TAU) / 3;
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  ctx.stroke();
}

const drawBike = (ctx: CanvasRenderingContext2D, o: RoomObject, now: number) => {
  const ms = inUse(o, now);
  // The flywheel spins up over the first second and keeps going while the ride lasts.
  const angle = ms === null ? 0 : (ms / 1000) * Math.min(1, ms / 1000) * 14;
  spinner(ctx, o.x + o.w * 0.72, o.y + o.h * 0.62, 7, angle, "#ff7a5c");
};

const drawRower = (ctx: CanvasRenderingContext2D, o: RoomObject, now: number) => {
  const ms = inUse(o, now);
  const stroke = ms === null ? 0 : (1 - Math.cos((ms / 1600) * TAU)) / 2;
  spinner(ctx, o.x + o.w - 14, o.y + o.h / 2, 8, ms === null ? 0 : (ms / 1000) * 9, "#4f9fd6");
  // The seat slides with the stroke and the handle's cord pays out.
  const seatX = o.x + 18 + stroke * 34;
  ctx.fillStyle = "#1b1f27";
  ctx.beginPath();
  ctx.roundRect(seatX, o.y + o.h / 2 - 7, 20, 10, 4);
  ctx.fill();
  if (ms !== null) {
    ctx.strokeStyle = "#9aa3ab";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(o.x + o.w - 28, o.y + o.h / 2);
    ctx.lineTo(seatX + 22 - stroke * 4, o.y + o.h / 2 - 4);
    ctx.stroke();
  }
};

/** A loaded bar going up and down with each rep (bench press and squat). */
const drawBar =
  (lowY: number, travel: number, period: number) => (ctx: CanvasRenderingContext2D, o: RoomObject, now: number) => {
    const ms = inUse(o, now);
    if (ms === null) return;
    const up = (1 - Math.cos((ms / period) * TAU)) / 2;
    const y = o.y + lowY - up * travel;
    ctx.fillStyle = "#d8dde1";
    ctx.fillRect(o.x - 8, y, o.w + 16, 3);
    ctx.fillStyle = "#1e1f22";
    for (const x of [o.x - 6, o.x + o.w + 2]) {
      ctx.beginPath();
      ctx.ellipse(x + 2, y + 1.5, 4, 12, 0, 0, TAU);
      ctx.fill();
    }
  };

const drawKettlebell = (ctx: CanvasRenderingContext2D, o: RoomObject, now: number) => {
  const ms = inUse(o, now);
  if (ms === null) return;
  // One bell swings on an arc in front, like a pendulum that is kept going.
  const a = Math.sin((ms / 900) * Math.PI) * 0.9;
  const cx = o.x + o.w / 2;
  const cy = o.y - 26;
  ctx.fillStyle = "#e9b824";
  ctx.beginPath();
  ctx.arc(cx + Math.sin(a) * 22, cy + Math.cos(a) * 22, 6, 0, TAU);
  ctx.fill();
};

const drawCross = (ctx: CanvasRenderingContext2D, o: RoomObject, now: number) => {
  const ms = inUse(o, now);
  if (ms === null) return;
  const s = Math.sin((ms / 700) * TAU);
  ctx.strokeStyle = "#d8dde1";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(o.x + o.w / 2 - 14 + s * 4, o.y + 6);
  ctx.lineTo(o.x + o.w / 2 - 8 - s * 3, o.y + o.h - 30);
  ctx.moveTo(o.x + o.w / 2 + 14 - s * 4, o.y + 6);
  ctx.lineTo(o.x + o.w / 2 + 8 + s * 3, o.y + o.h - 30);
  ctx.stroke();
};

const step = (value: number, size: number) => Math.round(value / size) * size;

/**
 * The body motion of someone on one of the newer machines: pedalling, a rowing stroke, reps, a
 * kettlebell swing. Null for anything else (world-fx.ts falls back to its own table).
 */
export function gymMotion(bind: string | undefined, now: number): { lift: number; turn: number } | null {
  switch (bind) {
    case "bike":
      return { lift: step(Math.abs(Math.sin(now / 160)) * 2, 1), turn: step(Math.sin(now / 160) * 0.06, 0.03) };
    case "crosstrainer":
      return { lift: step(Math.abs(Math.sin(now / 220)) * 3, 1), turn: step(Math.sin(now / 220) * 0.08, 0.04) };
    case "rower":
      return { lift: 0, turn: step((Math.cos((now / 1600) * TAU) - 1) * 0.18, 0.06) };
    case "benchpress":
    case "squat":
      return { lift: step(((1 - Math.cos((now / 1800) * TAU)) / 2) * 6, 1), turn: 0 };
    case "kettlebell":
      return {
        lift: step(Math.max(0, Math.sin((now / 900) * Math.PI)) * 4, 1),
        turn: step(Math.sin((now / 1800) * TAU) * 0.12, 0.04),
      };
    default:
      return null;
  }
}

export function gymHandlers() {
  return {
    "exercise:bike": { verb: () => "Ride the bike", draw: drawBike },
    "exercise:crosstrainer": { verb: () => "Use the cross-trainer", draw: drawCross },
    "exercise:rower": { verb: () => "Row a few strokes", draw: drawRower },
    "exercise:benchpress": { verb: () => "Do a few bench presses", draw: drawBar(11, 18, 1800) },
    "exercise:squat": { verb: () => "Do some squats", draw: drawBar(23, 26, 1800) },
    "exercise:kettlebell": { verb: () => "Swing a kettlebell", draw: drawKettlebell },
  } satisfies Record<string, ObjectHandler>;
}

/** Plugs the gym's handlers in through `register` (no run-time import of the registry). */
export function registerGymHandlers(register: typeof registerObjectHandler): () => void {
  const offs = Object.entries(gymHandlers()).map(([key, handler]) =>
    register(key as Parameters<typeof registerObjectHandler>[0], handler),
  );
  return () => offs.forEach((off) => off());
}
