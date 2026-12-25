import type { RoomObject } from "@plaza/contracts";
import { facesAway } from "./desk-side";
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
/** The same two for a phone turned to a sitter who faces us: the handset is at their left, on our right. */
export const cradleX = (o: RoomObject): number => (facesAway(o) ? o.w - CRADLE.x - CRADLE.w : CRADLE.x);
export const callLightX = (o: RoomObject): number => (facesAway(o) ? o.w - CALL_LIGHT.x : CALL_LIGHT.x);

/** Seen from behind: the raised back of the wedge with its sockets, over it the cradle and the back of the display. */
function phoneBack(p: Paint, o: RoomObject) {
  const { x, y, w, h } = o;
  p.box(x + 0.5, y + 3.5, w - 1, h - 3.5, "#1f2227", [2.5, 2.5, 3, 3]);
  p.box(x + 0.5, y + 3.5, w - 2, h - 5, "#3a3f47", [2.5, 2.5, 3, 2]);
  // The top face, running away from us.
  p.box(x + 1.5, y + 3.8, w - 3, 3.6, "#565c66", 1.4);
  p.box(x + cradleX(o) + 0.5, y + 4.4, CRADLE.w - 1, 2.8, "#1a1d21", 1.2);
  // The display stands up at an angle: its housing from behind.
  p.box(x + 2, y + 1.8, 6.4, 3.4, "#2a2e34", 0.9);
  p.box(x + 2, y + 1.8, 5.8, 2.8, "#4a5058", 0.9);
  // The back wall: two sockets, vents, a sticker.
  p.box(x + 3.4, y + 10, 2.4, 2, "#15171a", 0.4);
  p.box(x + 6.8, y + 10, 2.4, 2, "#15171a", 0.4);
  for (let i = 0; i < 4; i++) p.box(x + 12.2 + i * 1.7, y + 9.6, 0.8, 3, "#24282d", 0.4);
  p.ellipse(x + callLightX(o), y + CALL_LIGHT.y, 0.9, 0.9, "#5a3a3a");
}

const deskPhone: Painter = (p, o) => {
  const { x, y, w, h } = o;
  p.contact(x + w / 2, y + h - 0.5, w * 0.55, 2.4, 0.32);
  if (facesAway(o)) return phoneBack(p, o);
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
