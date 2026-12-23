import { DEFAULT_AVATAR, LOBBY_SKINS, type LobbyAvatar, type LobbyRoomDef } from "@plaza/contracts";
import { animateFigure, animInput, type HandTargets } from "./figure-anim";
import { drawFigure } from "./figure-draw";
import { canvasFont } from "./lobby-font";
import type { PhotoCache } from "./photo-cache";
import { hash1, noise1, smoothDamp, smoothstep, spring } from "./procedural";

/**
 * The lobby's receptionist, drawn live behind the reception desk (the desk is the `reception`
 * object's still art). Her day is a loop worked out from the clock, the same in every browser:
 * typing in bursts, a look round the hall, back to typing. When someone comes near she glances up
 * and follows them with her eyes; when they walk up to the desk she stops, leans in and waves, then
 * folds her hands and listens, with another small wave now and then. Reduced motion keeps her still
 * at the keyboard.
 */

export const RECEPTIONIST = { name: "Receptionist", x: 660, y: 226 } as const;

const AVATAR: LobbyAvatar = {
  ...DEFAULT_AVATAR,
  color: "#2f9e8e" as LobbyAvatar["color"],
  face: "drawn",
  outfit: "shirt",
  skin: LOBBY_SKINS[2],
  hair: "bun",
  hair_color: "#3b2a1f",
  mouth: "smile",
};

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
};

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
  if (still) return { facing: "down", typing: false, wave: 0, toward: 0 };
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
    if (best >= WAVE_RANGE) return { facing, typing: true, wave: 0, toward };
    const into = (since % AGAIN_MS) - NOTICE_MS;
    // She faces front to wave, leaning to their side: turned sideways the arm would cross her face.
    if (into > 0 && into < WAVE_MS) return { facing: "down", typing: false, wave: into, toward };
    return { facing, typing: false, wave: 0, toward };
  }
  // A 14-second loop: type for 8, look left, look right, type again.
  const t = (now / 1000) % 14;
  if (t < 8) return { facing: "down", typing: true, wave: 0, toward: 0 };
  if (t < 10) return { facing: "left", typing: false, wave: 0, toward: 0 };
  if (t < 12) return { facing: "right", typing: false, wave: 0, toward: 0 };
  return { facing: "down", typing: true, wave: 0, toward: 0 };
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
 * The receptionist, the company name on the logo wall and her nameplate. Call before people are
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
  const since = visitFor(now, frame.people);
  const pose = receptionistPose(now, frame.people, reducedMotion, since, visit.facing);
  visit.facing = pose.facing;
  // The name on the logo wall, in brushed gold.
  ctx.save();
  ctx.font = canvasFont(font, 13, 800);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "rgba(60,40,10,0.35)";
  ctx.fillText("PARADISE PERKASA", 661, 64);
  ctx.fillStyle = "#c99a3c";
  ctx.fillText("PARADISE PERKASA", 660, 63);
  ctx.font = canvasFont(font, 6, 600);
  ctx.fillStyle = "#6b4a1e";
  ctx.fillText("PIPES · FLANGES · FITTINGS", 660, 78);
  ctx.restore();

  // One figure, one pair of arms: typing hands and the wave are the figure's own arms reaching
  // (figure-anim.ts blends them), never a second arm drawn over a resting one.
  const input = animInput(RECEPTIONIST.x, RECEPTIONIST.y, now, frame.dtMs ?? 16, reducedMotion);
  input.gesture = pose.wave !== 0 ? "wave" : null;
  input.gestureMs = pose.wave;
  const listening = since > 0 && !reducedMotion;
  input.hands = pose.typing ? typingHands(now) : listening ? foldedHands(now) : null;
  const anim = animateFigure(RECEPTIONIST_KEY, input, 7);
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
    smoothDamp(dip, (pose.typing ? 0.4 + typingBurst(now) * 0.5 : listening ? -0.7 : 0) + nod, 0.16, dt);
  }
  ctx.save();
  ctx.beginPath();
  ctx.rect(RECEPTIONIST.x - 60, RECEPTIONIST.y - 90, 120, COUNTER_Y - (RECEPTIONIST.y - 90));
  ctx.clip();
  ctx.translate(RECEPTIONIST.x, RECEPTIONIST.y + dip.x);
  drawFigure(ctx, {
    avatar: AVATAR,
    initials: "SA",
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
