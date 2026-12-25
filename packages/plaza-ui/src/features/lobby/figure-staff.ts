import type { LobbyAvatar, LobbyFacing } from "@plaza/contracts";
import { shade } from "./figure-kit";
import { hatBand, hatBrim, sidePeak } from "./figure-wear";

/**
 * Pieces only the building's own people wear (npc-looks.ts). They are in no wardrobe and no table of unlocks, so
 * no player can own or send one; the figure draws them like any other piece.
 */
export type StaffHat = "guard-cap";
export type StaffExtra = "guard-kit";
/** A staff piece where a player's would be. */
export const staffHat = (hat: StaffHat) => hat as unknown as LobbyAvatar["hat"];
export const staffExtra = (extra: StaffExtra) => extra as unknown as LobbyAvatar["extra"];

type Ctx = CanvasRenderingContext2D;
export const GUARD_NAVY = "#1b2740";
const PEAK = "#0f141f";
export const BADGE = "#d9dfe8";

/** A small shield, its point down. */
export function badgeShield(c: Ctx, x: number, y: number, s: number, fill: string) {
  c.fillStyle = fill;
  c.beginPath();
  c.moveTo(x, y - s);
  c.quadraticCurveTo(x + s * 0.5, y - s * 0.7, x + s * 0.86, y - s * 0.74);
  c.quadraticCurveTo(x + s * 0.92, y + s * 0.5, x, y + s * 1.1);
  c.quadraticCurveTo(x - s * 0.92, y + s * 0.5, x - s * 0.86, y - s * 0.74);
  c.quadraticCurveTo(x - s * 0.5, y - s * 0.7, x, y - s);
  c.fill();
}

export const STAFF_HATS: Record<StaffHat, (c: Ctx, r: number, side: number, facing: LobbyFacing) => void> = {
  "guard-cap"(c, r, side, facing) {
    // A service cap: a wide flat crown that stands up at the front, a dark band, a short polished peak.
    const s = facing === "left" || facing === "right" ? side : 0;
    // Side on the front is where it looks, and that is the high end.
    const lift = (x: number) => r * (s === 0 ? 0 : 0.1 * s * Math.sign(x));
    const high = facing === "up" ? 1.42 : 1.56;
    c.fillStyle = GUARD_NAVY;
    c.beginPath();
    c.moveTo(-r * 0.98, -r * 0.7);
    c.quadraticCurveTo(-r * 1.4, -r * 0.92 - lift(-1), -r * 1.24, -r * 1.12 - lift(-1));
    c.quadraticCurveTo(-r * 0.6, -r * high - lift(-1) * 0.5, 0, -r * high);
    c.quadraticCurveTo(r * 0.6, -r * high - lift(1) * 0.5, r * 1.24, -r * 1.12 - lift(1));
    c.quadraticCurveTo(r * 1.4, -r * 0.92 - lift(1), r * 0.98, -r * 0.7);
    c.closePath();
    c.fill();
    // The flat top, seen a little from above.
    c.fillStyle = shade(GUARD_NAVY, 0.09);
    c.beginPath();
    c.ellipse(0, -r * 1.2, r * 1.14, r * 0.25, -0.09 * s, 0, Math.PI * 2);
    c.fill();
    hatBand(c, r, -r * 0.86, 0.32, 1, PEAK);
    if (facing === "up") return;
    // The cord over the peak, the badge above it.
    c.strokeStyle = BADGE;
    c.lineWidth = r * 0.06;
    c.lineCap = "round";
    c.beginPath();
    if (s === 0) {
      c.moveTo(-r * 0.86, -r * 0.6);
      c.quadraticCurveTo(0, -r * 0.44, r * 0.86, -r * 0.6);
    } else {
      c.moveTo(-s * r * 0.1, -r * 0.6);
      c.lineTo(s * r * 0.9, -r * 0.6);
    }
    c.stroke();
    if (s === 0) hatBrim(c, r, -r * 0.44, 0.84, 0.17, PEAK);
    else sidePeak(c, r, s, -r * 0.56, PEAK, 1.42);
    badgeShield(c, s * r * 0.62, -r * 0.94, r * 0.24, BADGE);
    badgeShield(c, s * r * 0.62, -r * 0.94, r * 0.12, "#3c64b1");
  },
};
