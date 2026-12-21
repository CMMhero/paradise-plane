import type { RoomObject } from "@plaza/contracts";
import type { Paint } from "./room-art-kit";

/**
 * Still art of the desk phones (v2.35), painted once with the room and spread into
 * room-art-props.ts's painters by `bind`: a charcoal office phone seen from above at a slant, with
 * an empty cradle on the left, a small green-lit display and a keypad on the right, and a speaker
 * grille. The handset, its coiled cord, the call light and the ring are drawn live by
 * world-phone.tsx (`drawDeskPhone`), so the handset can lift off the cradle.
 */

type Painter = (p: Paint, o: RoomObject) => void;

/** Where the handset rests, relative to the phone's corner; world-phone.tsx draws it there. */
export const CRADLE = { x: 1.5, y: 1.2, w: 12.5, h: 5 } as const;
/** The call light, relative to the phone's corner. */
export const CALL_LIGHT = { x: 19.4, y: 6.2 } as const;

const deskPhone: Painter = (p, o) => {
  const { x, y, w, h } = o;
  p.contact(x + w / 2, y + h - 0.5, w * 0.55, 2.4, 0.32);
  // The body: a low wedge, darker at the front.
  p.box(x + 0.5, y + 3.5, w - 1, h - 3.5, { v: ["#4d535c", "#33373e", "#1f2227"] }, [3.5, 3.5, 2.5, 2.5], 1);
  // The sloped top face.
  p.box(x + 1.5, y + 4.4, w - 3, 6.8, { v: ["#626872", "#4a5058"] }, 2.2);
  // The empty cradle under the handset: two rests and the hook switch between them.
  p.box(x + CRADLE.x + 0.5, y + 4.6, CRADLE.w - 1, 3.4, "#1a1d21", 1.6);
  p.box(x + CRADLE.x + 5.4, y + 5.2, 1.8, 1.4, "#8b929b", 0.5);
  // The display, softly lit.
  p.box(x + 14.2, y + 7.6, 5.6, 2.6, { h: ["#a8e3cf", "#6fbfa9"] }, 0.6);
  if (p.rich) p.box(x + 14.6, y + 8, 2.4, 0.7, "rgba(255,255,255,0.45)", 0.3);
  // The keypad: three by three, pale keys with a shade under each.
  for (let row = 0; row < 3; row++)
    for (let col = 0; col < 3; col++) {
      const kx = x + 14.1 + col * 2.05;
      const ky = y + 11 + row * 1.6;
      p.box(kx, ky + 0.35, 1.5, 1.05, "#1d2024", 0.35);
      p.box(kx, ky, 1.5, 1.05, "#dfe3e8", 0.35);
    }
  // The speaker grille in front of the cradle.
  for (let i = 0; i < 4; i++) p.box(x + 3 + i * 2.3, y + 10.4, 1.2, 3.6, "#24282d", 0.5);
  // The call light, off (world-phone.tsx lights it).
  p.ellipse(x + CALL_LIGHT.x, y + CALL_LIGHT.y, 0.9, 0.9, "#5a3a3a");
};

/** The phones' painters by `bind`, spread into room-art-props.ts's table. */
export const PHONE_ART: Record<string, Painter> = { deskphone: deskPhone };
