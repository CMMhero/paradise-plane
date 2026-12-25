import { drawFountainWater } from "./prop-atrium";
import type { LobbyRoomDef } from "@plaza/contracts";
import { animateFigure, animInput, type HandTargets } from "./figure-anim";
import { drawFigure } from "./figure-draw";
import { canvasFont } from "./lobby-font";
import { RECEPTIONIST_LOOK } from "./npc-looks";
import type { PhotoCache } from "./photo-cache";
import { hash1, lerp, noise1, smoothDamp, smoothstep, spring } from "./procedural";

/**
 * The lobby's receptionist, drawn live behind the reception desk (the desk is the `reception`
 * object's still art). Her day is a loop worked out from the clock, the same in every browser:
 * typing in bursts, a look round the hall, back to typing; one time round she has some tea, another she
 * writes something in her book, another she stretches. When someone comes near she glances up
 * and follows them with her eyes; when they walk up to the desk she stops, leans in and waves, then
 * folds her hands and listens, with another small wave now and then. Reduced motion keeps her still
 * at the keyboard.
 */

export const RECEPTIONIST = { name: "Receptionist", x: 660, y: 226 } as const;

/** Her animation state's key (figure-anim.ts); no real person's `sub` looks like this. */
export const RECEPTIONIST_KEY = "npc:receptionist";

/** Where the desk's counter top starts: she is cut off below it. */
const COUNTER_Y = 238;
/** How close to the desk front someone must be for a wave. */
const WAVE_RANGE = 170;
/** Further off than that, but near enough for her to look up from the keyboard. */
const GLANCE_RANGE = 330;
const DESK_FRONT = { x: 660, y: 330 };
/** She takes a breath and leans back a touch before the hand comes up, ms. */
const NOTICE_MS = 260;
const WAVE_MS = 2_300;
/** Still there after this long, they get another little wave. */
const AGAIN_MS = 11_000;

/** `wave` is above 0 while she waves (how far into it she is), 0 otherwise; `at` the person she minds. */
export type ReceptionistPose = {
  facing: "down" | "left" | "right";
  typing: boolean;
  wave: number;
  /** Where the person she looks at is, sideways from her, or 0. */
  toward: number;
  /** What else she is at, and how far into it, ms. */
  act: "tea" | "write" | "stretch" | null;
  actMs: number;
};
/** How long each of those takes. */
const TEA_MS = 4_600;
const WRITE_MS = 5_200;
const STRETCH_MS = 3_600;
const NOTHING = { act: null, actMs: 0 } as const;

/**
 * What she is doing at `now`, given where people are and how long ago the nearest one came up to the
 * desk (`since`, ms). `was` is the way she faced: she only turns for a clear step to one side. Pure,
 * for tests.
 */
export function receptionistPose(
  now: number,
  people: readonly { x: number; y: number }[],
  still: boolean,
  since = 0,
  was: ReceptionistPose["facing"] = "down",
): ReceptionistPose {
  if (still) return { facing: "down", typing: false, wave: 0, toward: 0, ...NOTHING };
  let near: { x: number; y: number } | null = null;
  let best = GLANCE_RANGE;
  for (const p of people) {
    const d = Math.hypot(p.x - DESK_FRONT.x, p.y - DESK_FRONT.y);
    if (d < best) {
      best = d;
      near = p;
    }
  }
  if (near) {
    const toward = near.x - RECEPTIONIST.x;
    const edge = (side: "left" | "right") => (was === side ? 42 : 60);
    const facing = toward < -edge("left") ? "left" : toward > edge("right") ? "right" : "down";
    if (best >= WAVE_RANGE) return { facing, typing: true, wave: 0, toward, ...NOTHING };
    const into = (since % AGAIN_MS) - NOTICE_MS;
    // She faces front to wave, leaning to their side: turned sideways the arm would cross her face.
    if (into > 0 && into < WAVE_MS) return { facing: "down", typing: false, wave: into, toward, ...NOTHING };
    return { facing, typing: false, wave: 0, toward, ...NOTHING };
  }
  // A 14-second loop: type for 8, look left, look right, type again. Three times out of four she does
  // something else instead of looking round.
  const lap = Math.floor(now / 14_000) % 4;
  const ms = now % 14_000;
  const front = { facing: "down", wave: 0, toward: 0 } as const;
  if (ms < 8_000) return { ...front, typing: true, ...NOTHING };
  const actMs = ms - 8_000;
  const act = (["none", "tea", "write", "stretch"] as const)[lap]!;
  if (act !== "none") {
    const whole = act === "tea" ? TEA_MS : act === "write" ? WRITE_MS : STRETCH_MS;
    return actMs < whole ? { ...front, typing: false, act, actMs } : { ...front, typing: true, ...NOTHING };
  }
  if (ms < 10_000) return { ...front, facing: "left", typing: false, ...NOTHING };
  if (ms < 12_000) return { ...front, facing: "right", typing: false, ...NOTHING };
  return { ...front, typing: true, ...NOTHING };
}

/** Since when someone has stood at the desk (ms, the frame clock), or null; and the way she last faced. */
const visit = { from: null as number | null, last: 0, facing: "down" as ReceptionistPose["facing"] };

/** How long someone has been at the desk at `now`. A gap of a second in the frames starts afresh. */
function visitFor(now: number, people: readonly { x: number; y: number }[]): number {
  if (now < visit.last || now - visit.last > 1_000) visit.from = null;
  visit.last = now;
  let here = false;
  for (const p of people) if (Math.hypot(p.x - DESK_FRONT.x, p.y - DESK_FRONT.y) < WAVE_RANGE) here = true;
  if (!here) visit.from = null;
  else visit.from ??= now;
  return visit.from === null ? 0 : now - visit.from;
}

/**
 * The receptionist and her name plate. Call before people are
 * drawn, so visitors stand in front of the desk.
 */
export function drawReception(
  ctx: CanvasRenderingContext2D,
  room: LobbyRoomDef,
  frame: {
    now: number;
    reducedMotion: boolean;
    font: string;
    photos: PhotoCache;
    people: readonly { x: number; y: number }[];
    dtMs?: number;
  },
) {
  if (room.id !== "hallway") return;
  const { now, reducedMotion, font } = frame;
  if (!reducedMotion) drawFountainWater(ctx, now);
  const since = visitFor(now, frame.people);
  const pose = receptionistPose(now, frame.people, reducedMotion, since, visit.facing);
  visit.facing = pose.facing;
  // One figure, one pair of arms: typing hands and the wave are the figure's own arms reaching
  // (figure-anim.ts blends them), never a second arm drawn over a resting one.
  const input = animInput(RECEPTIONIST.x, RECEPTIONIST.y, now, frame.dtMs ?? 16, reducedMotion);
  input.gesture = pose.wave !== 0 ? "wave" : null;
  input.gestureMs = pose.wave;
  const listening = since > 0 && !reducedMotion;
  input.hands = pose.act
    ? actHands(pose.act, pose.actMs)
    : pose.typing
      ? typingHands(now)
      : listening
        ? foldedHands(now)
        : null;
  const anim = animateFigure(RECEPTIONIST_KEY, input, 7);
  // Her eyes go where her hands are, or to whoever is there.
  const gaze = headOf(pose, now);
  const step = Math.min(0.1, (frame.dtMs ?? 16) / 1000);
  for (const [i, to] of [
    reducedMotion ? 0 : gaze.x,
    reducedMotion ? 0 : gaze.y,
    reducedMotion ? 0 : gaze.tilt,
  ].entries())
    if (reducedMotion) look[i]!.x = look[i]!.v = 0;
    else smoothDamp(look[i]!, to, 0.13, step);
  anim.pose.lookX = look[0]!.x;
  anim.pose.lookY = look[1]!.x;
  anim.pose.tilt = look[2]!.x;
  if (pose.act === "stretch" && pose.actMs > 900 && pose.actMs < 2_600) anim.pose.shut = true;
  else anim.pose.shut = false;
  // The mug comes up in front of her face.
  anim.pose.over = pose.act === "tea" && teaAt(pose.actMs) > 0.15;
  // Her weight: into the keyboard as she types, back a touch as someone catches her eye, then toward
  // them and with the wave. One slow spring carries all of it, so she never twitches.
  const lean = reducedMotion
    ? 0
    : pose.typing
      ? 0.025 + Math.sin(now / 1_700) * 0.012
      : since > 0 && since < NOTICE_MS
        ? -0.05 * Math.sign(pose.toward || 1)
        : Math.max(-0.075, Math.min(0.075, pose.toward / 1_400)) +
          (pose.wave > 0 ? Math.sin(pose.wave / 300) * 0.018 : 0);
  const dt = Math.min(0.1, (frame.dtMs ?? 16) / 1000);
  if (reducedMotion) {
    weight.x = 0;
    weight.v = 0;
    dip.x = 0;
    dip.v = 0;
  } else {
    smoothDamp(weight, lean, 0.22, dt);
    // Down over the keys in a burst, up straight when she looks up, a nod as she greets.
    const nod = pose.wave > 0 ? Math.max(0, Math.sin(pose.wave / 230)) * Math.exp(-pose.wave / 500) * 1.6 : 0;
    smoothDamp(
      dip,
      (pose.typing || pose.act === "write"
        ? 0.4 + typingBurst(now) * 0.5
        : listening
          ? -0.7
          : pose.act === "stretch"
            ? -1.6 * bump(pose.actMs, STRETCH_MS)
            : 0) + nod,
      0.16,
      dt,
    );
  }
  ctx.save();
  ctx.beginPath();
  ctx.rect(RECEPTIONIST.x - 60, RECEPTIONIST.y - 90, 120, COUNTER_Y - (RECEPTIONIST.y - 90));
  ctx.clip();
  ctx.translate(RECEPTIONIST.x, RECEPTIONIST.y + dip.x);
  drawFigure(ctx, {
    avatar: RECEPTIONIST_LOOK,
    photo: null,
    facing: pose.facing,
    seated: false,
    walking: false,
    now,
    reducedMotion,
    font,
    photos: frame.photos,
    seed: 7,
    lean: weight.x,
    pose: anim.pose,
  });
  const cup = pose.act === "tea" ? teaAt(pose.actMs) : 0;
  // Standing on the counter, the mug is by her right hand; at her mouth it tips.
  if (!reducedMotion || cup === 0)
    mug(ctx, lerp(MUG.x, 2.6, cup), lerp(MUG.y - dip.x, -8.6, cup) - Math.sin(cup * Math.PI) * 2, cup, now);
  ctx.restore();
  // Her nameplate on the counter.
  ctx.save();
  ctx.font = canvasFont(font, 4.2, 700);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#2b2b2b";
  ctx.fillText(RECEPTIONIST.name, 660, 257);
  ctx.restore();
}

const keys: HandTargets = { lx: 0, ly: 0, rx: 0, ry: 0 };

/** Her head's drift to one side, up or down, and its tilt. */
const look = [spring(), spring(), spring()];
const gaze = { x: 0, y: 0, tilt: 0 };
/** Up and down again over `ms`. */
const bump = (at: number, ms: number) => smoothstep(at / (ms * 0.3)) * smoothstep((ms - at) / (ms * 0.3));

/** Where her head goes for what she does. */
function headOf(pose: ReceptionistPose, now: number): typeof gaze {
  gaze.x = Math.max(-1.1, Math.min(1.1, pose.toward / 90));
  gaze.y = 0;
  gaze.tilt = pose.wave > 0 ? 0.06 * Math.sign(pose.toward || 1) : 0;
  if (pose.typing && pose.toward === 0) {
    // Reading the line she just wrote, then the keys again.
    gaze.x = noise1(now / 1_400, 21) * 0.9;
    gaze.y = 0.5 + typingBurst(now) * 0.4;
  } else if (pose.act === "write") {
    gaze.x = 0.9;
    gaze.y = 1.3 * bump(pose.actMs, WRITE_MS);
    gaze.tilt = 0.05;
  } else if (pose.act === "tea") gaze.y = -0.5 * teaAt(pose.actMs);
  else if (pose.act === "stretch") {
    gaze.y = -1.1 * bump(pose.actMs, STRETCH_MS);
    gaze.tilt = Math.sin((pose.actMs / STRETCH_MS) * Math.PI * 2) * 0.09;
  }
  return gaze;
}

const MUG = { x: 14.6, y: COUNTER_Y - RECEPTIONIST.y - 1.2 };
/** How near her mouth the mug is, 0 on the counter: a reach, a sip, another, and down. */
function teaAt(ms: number): number {
  const up = smoothstep((ms - 520) / 620) * smoothstep((TEA_MS - 560 - ms) / 620);
  return up * (0.93 + 0.07 * Math.sin(ms / 330));
}

/** A white mug with the company's red band, its handle toward her hand; `k` 1 tipped at her mouth. */
function mug(ctx: CanvasRenderingContext2D, x: number, y: number, k: number, now: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.5 * k);
  ctx.strokeStyle = "#cfd0d8";
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.arc(2.5, -2.3, 1.3, -1.3, 1.5);
  ctx.stroke();
  ctx.beginPath();
  ctx.roundRect(-2.4, -4.8, 4.9, 4.9, [0.4, 0.4, 1.3, 1.3]);
  ctx.fillStyle = "#d3d3dd";
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(-2.4, -4.8, 3.7, 4.8, [0.4, 0.4, 0.6, 1.3]);
  ctx.fillStyle = "#fbfaf6";
  ctx.fill();
  ctx.fillStyle = "#d3122a";
  ctx.fillRect(-2.4, -2.9, 4.9, 1.1);
  ctx.fillStyle = "#7a4a2a";
  ctx.beginPath();
  ctx.ellipse(0.05, -4.7, 2.2, 0.55, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  if (k > 0.3) return;
  // Still warm.
  ctx.strokeStyle = "rgba(255,255,255,0.5)";
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  for (const s of [-0.9, 0.9]) {
    const w = Math.sin(now / 700 + s) * 0.8;
    ctx.moveTo(x + s, y - 5.8);
    ctx.quadraticCurveTo(x + s + w, y - 7.6, x + s - w * 0.6, y - 9.4);
  }
  ctx.stroke();
}

/** Her hands at what she does between two rushes of typing. */
function actHands(act: "tea" | "write" | "stretch", ms: number): HandTargets {
  const y = COUNTER_Y - RECEPTIONIST.y - 1.8;
  if (act === "tea") {
    // The right hand goes to the mug's handle, up with it and back; the other rests by the keys.
    const near = smoothstep(ms / 480) * smoothstep((TEA_MS - ms) / 480);
    const up = teaAt(ms);
    keys.lx = -5.4;
    keys.ly = y;
    keys.rx = lerp(lerp(6.4, MUG.x + 1.6, near), 5.8, up);
    keys.ry = lerp(y, -9.4, up) - Math.sin(up * Math.PI) * 2;
  } else if (act === "write") {
    // Along the line in small loops, and back for the next one.
    const line = (ms % 1_300) / 1_300;
    const pen = smoothstep(ms / 400) * smoothstep((WRITE_MS - ms) / 400);
    keys.lx = -2.6;
    keys.ly = y + 0.3;
    keys.rx = lerp(6.4, 3 + (line < 0.84 ? line / 0.84 : (1 - line) / 0.16) * 6, pen);
    keys.ry = y - Math.abs(Math.sin(ms / 74)) * 0.8 * pen;
  } else {
    // Both arms up and out over her head, held, and down slowly.
    const k = bump(ms, STRETCH_MS);
    const sway = Math.sin(ms / 420) * 0.8 * k;
    keys.lx = lerp(-6.4, -13.5, Math.sin(k * Math.PI * 0.62)) + sway;
    keys.rx = lerp(6.4, 13.5, Math.sin(k * Math.PI * 0.62)) + sway;
    keys.ly = lerp(y, -27, k);
    keys.ry = lerp(y, -28, k);
  }
  return keys;
}

/** Her leaning and dipping, eased (this browser). */
const weight = spring();
const dip = spring();

/** How hard she types at `now`, 0..1: a line in a rush, a pause to read it, the next. */
export function typingBurst(now: number): number {
  const slot = Math.floor(now / 1_900);
  const at = now - slot * 1_900;
  return smoothstep(at / 160) * smoothstep((1_050 + hash1(slot % 9_973) * 750 - at) / 180);
}

/** Her hands on the keyboard just behind the counter's edge (figure space), tapping out of step. */
export function typingHands(now: number): HandTargets {
  const y = COUNTER_Y - RECEPTIONIST.y - 1.5;
  const burst = typingBurst(now);
  // Each hand has its own rhythm and wanders over its half of the keys; between lines both rest.
  const left = Math.max(0, Math.sin(now / 62) * 0.7 + Math.sin(now / 41 + 1) * 0.4);
  const right = Math.max(0, Math.sin(now / 57 + 1.7) * 0.7 + Math.sin(now / 37) * 0.4);
  keys.lx = -6.4 + noise1(now / 310, 3) * 1.7 * burst;
  keys.ly = y - left * 1.9 * burst;
  keys.rx = 6.4 + noise1(now / 270, 8) * 1.7 * burst;
  keys.ry = y - right * 1.9 * burst;
  return keys;
}

/** Hands folded on the counter while she listens, a thumb moving now and then. */
function foldedHands(now: number): HandTargets {
  const y = COUNTER_Y - RECEPTIONIST.y - 2.2;
  keys.lx = -2.3 + Math.sin(now / 1_900) * 0.25;
  keys.ly = y;
  keys.rx = 2.3 + Math.sin(now / 1_900) * 0.25;
  keys.ry = y - 0.5 + Math.sin(now / 1_300) * 0.2;
  return keys;
}
