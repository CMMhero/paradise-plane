import { DEFAULT_AVATAR, LOBBY_SKINS, type LobbyAvatar, type LobbyRoomDef } from "@plaza/contracts";
import { drawFigure } from "./figure-draw";
import { canvasFont } from "./lobby-font";
import type { PhotoCache } from "./photo-cache";

/**
 * The lobby's receptionist, drawn live behind the reception desk (the desk is the `reception`
 * object's still art). Her day is a loop worked out from the clock, the same in every browser:
 * typing, a look round the hall, back to typing; when someone walks up to the desk she turns to
 * them and waves. Reduced motion keeps her still at the keyboard.
 */

export const RECEPTIONIST = { name: "Sari", x: 660, y: 226 } as const;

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

/** Where the desk's counter top starts: she is cut off below it. */
const COUNTER_Y = 238;
/** How close to the desk front someone must be for a wave. */
const WAVE_RANGE = 170;
const DESK_FRONT = { x: 660, y: 330 };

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

  ctx.save();
  ctx.beginPath();
  ctx.rect(RECEPTIONIST.x - 60, RECEPTIONIST.y - 90, 120, COUNTER_Y - (RECEPTIONIST.y - 90));
  ctx.clip();
  ctx.translate(RECEPTIONIST.x, RECEPTIONIST.y + (pose.typing ? Math.round(Math.sin(now / 90) * 0.6) : 0));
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
    lean: pose.typing ? 0.04 : 0,
  });
  ctx.restore();
  // Hands: tapping at the keyboard, or one up and waving.
  ctx.fillStyle = AVATAR.skin ?? "#e8b88a";
  if (pose.typing) {
    for (const [dx, phase] of [
      [-9, 0],
      [9, 1.7],
    ] as const) {
      const tap = Math.max(0, Math.sin(now / 70 + phase)) * 1.6;
      ctx.beginPath();
      ctx.arc(RECEPTIONIST.x + dx, COUNTER_Y + 1 - tap, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (pose.wave !== 0) {
    const side = pose.facing === "left" ? -1 : 1;
    const hx = RECEPTIONIST.x + side * (20 + pose.wave * 5);
    const hy = RECEPTIONIST.y - 34 - Math.abs(pose.wave) * 2;
    ctx.strokeStyle = AVATAR.color;
    ctx.lineWidth = 5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(RECEPTIONIST.x + side * 11, RECEPTIONIST.y - 14);
    ctx.lineTo(hx, hy + 4);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(hx, hy, 3.6, 0, Math.PI * 2);
    ctx.fill();
  }
  // Her nameplate on the counter.
  ctx.save();
  ctx.font = canvasFont(font, 4.2, 700);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#2b2b2b";
  ctx.fillText(`${RECEPTIONIST.name} · Reception`, 660, 257);
  ctx.restore();
}
