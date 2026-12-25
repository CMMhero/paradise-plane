import { CASHIER_SPOT, DEFAULT_AVATAR, LOBBY_SKINS, SHOP, type LobbyAvatar, type LobbyRoomDef } from "@plaza/contracts";
import { onShopBuy } from "../../lib/shop-events";
import { drawChatBubble, type BubbleScene } from "./bubble-styles";
import { animateFigure, animInput, type HandTargets } from "./figure-anim";
import { drawFigure } from "./figure-draw";
import { canvasFont } from "./lobby-font";
import type { PhotoCache } from "./photo-cache";
import { noise1, smoothDamp, spring } from "./procedural";

/**
 * The shop's cashier, drawn live behind the counter in the Lobby (the counter is the
 * `cashier` object's still art, prop-access.ts). Her round is worked out from the clock, the same in
 * every browser: wiping the counter, a look at the shelf's order on the till, a look round. She
 * looks up at whoever comes near, waves when they walk up and then waits with her hands on the
 * counter. After a purchase she thanks the buyer: that bubble is only on their own screen. Reduced
 * motion keeps her standing still.
 */

const { x: X, y: Y, counterY: COUNTER_Y, frontY } = CASHIER_SPOT;
const FRONT = { x: X, y: frontY - 8 };
const WAVE_RANGE = 130;
const GLANCE_RANGE = 280;
const NOTICE_MS = 240;
const WAVE_MS = 2_200;
const AGAIN_MS = 13_000;
export const THANKS_MS = 3_600;

export const CASHIER_KEY = "npc:cashier";
const AVATAR: LobbyAvatar = {
  ...DEFAULT_AVATAR,
  color: "#c8322d" as LobbyAvatar["color"],
  face: "drawn",
  outfit: "apron",
  skin: LOBBY_SKINS[3],
  hair: "bob",
  hair_color: "#4a2f1d",
  mouth: "smile",
};

export type CashierDoing = "wipe" | "till" | "look" | "greet" | "wait";
export type CashierPose = {
  facing: "down" | "left" | "right";
  doing: CashierDoing;
  /** How far into the wave she is, ms; 0 when she does not wave. */
  wave: number;
  /** Where the person she minds is, sideways from her. */
  toward: number;
};

/** What she does at `now` with `people` about; `since` is how long someone has stood at the counter. Pure, for tests. */
export function cashierPose(
  now: number,
  people: readonly { x: number; y: number }[],
  still: boolean,
  since = 0,
): CashierPose {
  if (still) return { facing: "down", doing: "wait", wave: 0, toward: 0 };
  let best = GLANCE_RANGE;
  let toward: number | null = null;
  for (const p of people) {
    const d = Math.hypot(p.x - FRONT.x, p.y - FRONT.y);
    if (d < best) {
      best = d;
      toward = p.x - X;
    }
  }
  const idle = idleAt(now);
  if (toward === null) return idle;
  const facing = toward < -70 ? "left" : toward > 70 ? "right" : "down";
  if (best >= WAVE_RANGE) return { ...idle, facing, toward };
  const into = (since % AGAIN_MS) - NOTICE_MS;
  if (into > 0 && into < WAVE_MS) return { facing: "down", doing: "greet", wave: into, toward };
  return { facing, doing: "wait", wave: 0, toward };
}

/** Her 19-second round when nobody is about. */
function idleAt(now: number): CashierPose {
  const t = (now / 1_000) % 19;
  const at = (doing: CashierDoing, facing: CashierPose["facing"] = "down"): CashierPose => ({
    facing,
    doing,
    wave: 0,
    toward: 0,
  });
  if (t < 6) return at("wipe");
  if (t < 8) return at("look", "left");
  if (t < 14) return at("till");
  if (t < 16) return at("look", "right");
  return at("wait");
}

const visit = { from: null as number | null, last: 0 };
/** How long someone has been at the counter; a gap of a second in the frames starts afresh. */
function visitFor(now: number, people: readonly { x: number; y: number }[]): number {
  if (now < visit.last || now - visit.last > 1_000) visit.from = null;
  visit.last = now;
  const here = people.some((p) => Math.hypot(p.x - FRONT.x, p.y - FRONT.y) < WAVE_RANGE);
  visit.from = here ? (visit.from ?? now) : null;
  return visit.from === null ? 0 : now - visit.from;
}

const hands: HandTargets = { lx: 0, ly: 0, rx: 0, ry: 0 };
/** Where her hands are (figure space), for what she does. */
export function cashierHands(doing: CashierDoing, now: number): HandTargets | null {
  const y = COUNTER_Y - Y - 1.8;
  if (doing === "greet") return null;
  hands.lx = -5;
  hands.ly = y;
  hands.rx = 5;
  hands.ry = y;
  if (doing === "wipe") {
    // The right hand draws slow ovals with the cloth, wandering along the counter; the left one steadies her.
    const a = now / 260;
    hands.rx = 6.5 + Math.cos(a) * 3.6 + noise1(now / 900, 4) * 2.4;
    hands.ry = y + Math.sin(a) * 1.1;
    hands.lx = -6.2 + noise1(now / 1_300, 9) * 0.8;
  } else if (doing === "till") {
    // Tapping the till's keys to her left hand side (our right), one finger after the other.
    hands.rx = 9.6 + noise1(now / 420, 2) * 1.6;
    hands.ry = y - Math.max(0, Math.sin(now / 105)) * 1.7;
    hands.lx = -2.4 + noise1(now / 700, 6) * 0.8;
  } else {
    hands.lx = -4.4 + Math.sin(now / 1_800) * 0.3;
    hands.rx = 4.4 + Math.sin(now / 1_800) * 0.3;
  }
  return hands;
}

let thanksUntil = 0;
/** Her thanks wait until you can see her, but not for longer than this. */
const WAIT_MS = 120_000;
let waitsUntil = 0;
/** The item's window, or the shop's sheet on a phone, covers the room. */
const covered = () => typeof document !== "undefined" && document.querySelector('[role="dialog"]') !== null;
/** Something was bought in this browser: she says thank you, if you are in her room. */
export const thankBuyer = (now = Date.now()) => void (waitsUntil = now + WAIT_MS);
export function isThanking(now = Date.now()): boolean {
  if (now < waitsUntil) {
    if (covered()) return true;
    waitsUntil = 0;
    thanksUntil = now + THANKS_MS;
  }
  return now < thanksUntil;
}
onShopBuy(() => thankBuyer());

const weight = spring();
const dip = spring();
const bubble: BubbleScene = { size: 11, width: 0, font: "", now: 0, reducedMotion: false };

/** The cashier and her name plate. Call before people are drawn, so customers stand in front of the counter. */
export function drawCashier(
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
  if (room.id !== SHOP.room) return;
  const { now, reducedMotion, font } = frame;
  const since = visitFor(now, frame.people);
  const pose = cashierPose(now, frame.people, reducedMotion, since);
  const input = animInput(X, Y, now, frame.dtMs ?? 16, reducedMotion);
  input.gesture = pose.wave > 0 ? "wave" : null;
  input.gestureMs = pose.wave;
  input.hands = reducedMotion ? null : cashierHands(pose.doing, now);
  const anim = animateFigure(CASHIER_KEY, input, 5);
  const dt = Math.min(0.1, (frame.dtMs ?? 16) / 1_000);
  if (reducedMotion) weight.x = weight.v = dip.x = dip.v = 0;
  else {
    // Her weight follows the cloth, the till or the person at the counter, on one slow spring.
    const lean =
      pose.doing === "wipe"
        ? Math.cos(now / 260) * 0.018 + 0.02
        : pose.doing === "till"
          ? 0.05
          : Math.max(-0.07, Math.min(0.07, pose.toward / 1_300));
    const nod = pose.wave > 0 ? Math.max(0, Math.sin(pose.wave / 230)) * Math.exp(-pose.wave / 520) * 1.6 : 0;
    smoothDamp(weight, lean, 0.22, dt);
    smoothDamp(dip, (pose.doing === "wipe" ? 0.8 : pose.doing === "till" ? 0.4 : -0.4) + nod, 0.18, dt);
  }
  ctx.save();
  ctx.beginPath();
  ctx.rect(X - 60, Y - 90, 120, COUNTER_Y - (Y - 90));
  ctx.clip();
  ctx.translate(X, Y + dip.x);
  drawFigure(ctx, {
    avatar: AVATAR,
    photo: null,
    facing: pose.facing,
    seated: false,
    walking: false,
    now,
    reducedMotion,
    font,
    photos: frame.photos,
    seed: 5,
    lean: weight.x,
    pose: anim.pose,
  });
  ctx.restore();
  ctx.save();
  ctx.font = canvasFont(font, 4.4, 700);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#2b2b2b";
  ctx.fillText("Cashier", X, COUNTER_Y + 18.4);
  ctx.restore();
}

/** "Thank you!" over her head, for whoever just bought something here. After people, so nobody covers it. */
export function drawCashierThanks(
  ctx: CanvasRenderingContext2D,
  room: LobbyRoomDef,
  scene: Omit<BubbleScene, "width">,
) {
  if (room.id !== SHOP.room || !isThanking(scene.now)) return;
  Object.assign(bubble, scene);
  bubble.width = room.size.width;
  drawChatBubble(ctx, bubble, "classic", "#ffffff", "Thank you! Enjoy it.", X, Y - 46);
}
