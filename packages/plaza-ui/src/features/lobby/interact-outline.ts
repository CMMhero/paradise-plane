import { AVATAR_RADIUS } from "@plaza/contracts";
import type { InteractTarget } from "./interact-targets";

export type OutlineArgs = {
  target: InteractTarget | null;
  now: number;
  reducedMotion: boolean;
  accent: string;
};

/**
 * Rings the selected target in room units: a box round objects and doors, a ring at the feet of
 * people, pets and seats. A soft pulse breathes the line; with reduced motion it is still, and
 * thicker so it reads without the movement. A pale halo under the accent keeps it visible on any floor.
 */
export function drawInteractOutline(ctx: CanvasRenderingContext2D, args: OutlineArgs): void {
  const { target, now, reducedMotion, accent } = args;
  if (!target) return;
  const wave = reducedMotion ? 0 : (Math.sin(now / 260) + 1) / 2;
  const width = reducedMotion ? 4 : 2.5 + wave * 1.5;
  const grow = reducedMotion ? 5 : 4 + wave * 3;
  ctx.save();
  ctx.setLineDash([]);
  ctx.lineJoin = "round";
  const stroke = () => {
    ctx.strokeStyle = "rgba(255,255,255,0.85)";
    ctx.lineWidth = width + 3;
    ctx.stroke();
    ctx.strokeStyle = accent;
    ctx.lineWidth = width;
    ctx.stroke();
  };
  const box = target.rect;
  ctx.beginPath();
  if (box) {
    ctx.roundRect(box.x - grow, box.y - grow, box.w + grow * 2, box.h + grow * 2, 8);
  } else {
    const radius =
      (target.kind === "person" || target.kind === "showcase" ? AVATAR_RADIUS * 1.15 : AVATAR_RADIUS) + grow;
    ctx.ellipse(target.pos.x, target.pos.y, radius, radius * 0.45, 0, 0, Math.PI * 2);
  }
  stroke();
  ctx.restore();
}
