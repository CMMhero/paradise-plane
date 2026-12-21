import { DEFAULT_AVATAR, LOBBY_SKINS, type LobbyAvatar, type LobbyRoomDef } from "@plaza/contracts";
import { animateFigure, animInput, type HandTargets } from "./figure-anim";
import { drawFigure } from "./figure-draw";
import { canvasFont } from "./lobby-font";
import type { PhotoCache } from "./photo-cache";

/**
 * The lobby's receptionist, drawn live behind the reception desk (the desk is the `reception`
 * object's still art). Her day is a loop worked out from the clock, the same in every browser:
 * typing, a look round the hall, back to typing; when someone walks up to the desk she turns to
 * them and waves. Reduced motion keeps her still at the keyboard.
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
const DESK_FRONT = { x: 660, y: 330 };

/** `wave` swings -1..1 while someone stands at the desk (never exactly 0 then), 0 otherwise. */
export type ReceptionistPose = { facing: "down" | "left" | "right"; typing: boolean; wave: number };

/** What she is doing at `now`, given where people are. Pure, for tests. */
export function receptionistPose(
  now: number,
  people: readonly { x: number; y: number }[],
  still: boolean,
): ReceptionistPose {
  if (still) return { facing: "down", typing: false, wave: 0 };
  let near: { x: number; y: number } | null = null;
  let best = WAVE_RANGE;
  for (const p of people) {
    const d = Math.hypot(p.x - DESK_FRONT.x, p.y - DESK_FRONT.y);
    if (d < best) {
      best = d;
      near = p;
    }
  }
  if (near) {
    const facing = near.x < RECEPTIONIST.x - 60 ? "left" : near.x > RECEPTIONIST.x + 60 ? "right" : "down";
    return { facing, typing: false, wave: Math.sin(now / 140) };
  }
  // A 14-second loop: type for 8, look left, look right, type again.
  const t = (now / 1000) % 14;
  if (t < 8) return { facing: "down", typing: true, wave: 0 };
  if (t < 10) return { facing: "left", typing: false, wave: 0 };
  if (t < 12) return { facing: "right", typing: false, wave: 0 };
  return { facing: "down", typing: true, wave: 0 };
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
  const pose = receptionistPose(now, frame.people, reducedMotion);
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
  input.gestureMs = now;
  input.hands = pose.typing ? typingHands(now) : null;
  // Leaning in to type, eased like the rest so looking up never snaps.
  input.turn = pose.typing ? 0.04 : 0;
  const anim = animateFigure(RECEPTIONIST_KEY, input, 7);
  ctx.save();
  ctx.beginPath();
  ctx.rect(RECEPTIONIST.x - 60, RECEPTIONIST.y - 90, 120, COUNTER_Y - (RECEPTIONIST.y - 90));
  ctx.clip();
  // Typing, she bobs a little over the keys (smoothly: no whole-pixel steps).
  ctx.translate(RECEPTIONIST.x, RECEPTIONIST.y + (pose.typing && !reducedMotion ? Math.sin(now / 90) * 0.6 : 0));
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
    lean: anim.turn,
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

/** Her hands on the keyboard just behind the counter's edge (figure space), tapping out of step. */
export function typingHands(now: number): HandTargets {
  const y = COUNTER_Y - RECEPTIONIST.y - 1.5;
  keys.lx = -7;
  keys.ly = y - Math.max(0, Math.sin(now / 70)) * 1.6;
  keys.rx = 7;
  keys.ry = y - Math.max(0, Math.sin(now / 70 + 1.7)) * 1.6;
  return keys;
}
