import type { FigurePose } from "./figure-draw";

/**
 * The pose each person was drawn in this frame (lobby-draw.ts notes it), for whoever shows them a second
 * time: a mirror (world-wardrobe.tsx) gives back the hand in the hair, not only the haircut.
 */
const poses = new Map<string, { pose: FigurePose; at: number }>();

export function notePose(sub: string, pose: FigurePose, now: number) {
  let one = poses.get(sub);
  if (!one) {
    if (poses.size > 96) poses.clear();
    poses.set(sub, (one = { pose, at: now }));
  }
  one.pose = pose;
  one.at = now;
}
/** Mirrors are drawn before people, so the frame before counts too. */
export const poseNow = (sub: string, now: number): FigurePose | undefined => {
  const one = poses.get(sub);
  return one && now - one.at < 120 ? one.pose : undefined;
};
