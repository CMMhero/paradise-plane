import { celShade } from "./cel";
import { rgba, shade, type Fill, type Paint, type Radius } from "./room-art-kit";

/**
 * The few forms every furniture painter builds from (prop-seats.ts, prop-desk.ts, prop-appliances.ts,
 * prop-green.ts), so chairs, desks and machines share one view: seen from in front and above, a thing
 * shows its top face and, under it, its front face one hard shade step darker. Light comes from the
 * upper left, so edges facing it carry a thin pale line and the right side a darker rim. Fills are
 * flat colours: the shading is laid on here, not by gradients.
 */

export const OAK = "#dcc39a";
export const PINE = "#b8824f";
export const WALNUT = "#8a5c3a";
export const IRON = "#3a3f47";
export const RUBBER = "#24272c";
export const CHROME = "#c3cad1";
export const PLASTIC = "#eceff2";

/** The pale line along an edge that faces the light. */
export const EDGE = "rgba(255,255,255,0.38)";
/** A seam or gap between two parts. */
export const SEAM = "rgba(34,22,40,0.28)";

/** The front face of a thing whose top is `colour`. */
export const under = (colour: string, by = 0.2): string => celShade(colour, by);

/**
 * A slab seen from in front and above: a top face `d` deep and a front face `h` high under it, with
 * the lit back edge and the shaded right end. `r` rounds the corners.
 */
export function slab(
  p: Paint,
  x: number,
  y: number,
  w: number,
  d: number,
  h: number,
  top: string,
  r = 3,
  front = under(top),
) {
  p.box(x, y, w, d + h, front, r);
  p.box(x + w - 2, y + r, 2, d + h - r * 2, celShade(front, 0.14), 1);
  // A round-cornered top keeps its curve over the lip; a square one meets it in a line.
  const near = r > 5 ? r : Math.min(r, 2);
  p.box(x, y, w, d, top, [r, r, near, near]);
  if (w > r * 2 + 2) p.rect(x + r, y + 0.5, w - r * 2, 0.9, EDGE);
}

/** An upright panel seen from the front with a thin lit top (`d` deep): a cabinet, a chair back, a door. */
export function panel(p: Paint, x: number, y: number, w: number, h: number, colour: string, d = 3, r: Radius = 3) {
  p.box(x, y, w, h, colour, r);
  const rr = typeof r === "number" ? r : r[0];
  p.box(x + w - 2.4, y + rr, 2.4, Math.max(0, h - rr * 1.6), celShade(colour), 1);
  p.box(x, y, w, d, shade(colour, 0.09), [rr, rr, 0, 0]);
}

/** Long loose grain lines on a wooden face. */
export function grain(p: Paint, x: number, y: number, w: number, h: number, wood: string, lines = 3) {
  p.stroke(rgba(shade(wood, -0.24), 0.3), 0.7, (c) => {
    for (let i = 0; i < lines; i++) {
      const gy = y + ((i + 0.6) / lines) * h;
      const from = x + ((i * 37) % 11) * 0.02 * w;
      const to = x + w * (0.78 + ((i * 29) % 7) * 0.03);
      c.moveTo(from, gy);
      c.bezierCurveTo(x + w * 0.3, gy - 1.1, x + w * 0.55, gy + 1.2, to, gy);
    }
  });
}

/** A rod from one point to another with round ends and, when thick enough, its lit side. */
export function rod(p: Paint, x0: number, y0: number, x1: number, y1: number, width: number, colour: string) {
  p.stroke(colour, width, (c) => {
    c.moveTo(x0, y0);
    c.lineTo(x1, y1);
  });
  if (width < 1.8) return;
  p.stroke(shade(colour, 0.16), width * 0.35, (c) => {
    c.moveTo(x0 - width * 0.2, y0);
    c.lineTo(x1 - width * 0.2, y1);
  });
}

/** A hard diagonal glint across glass. */
export function glint(p: Paint, x: number, y: number, w: number, h: number, a = 0.16) {
  const band = (from: number, to: number, alpha: number): void =>
    p.shape({ x, y, w, h }, `rgba(255,255,255,${alpha})` as Fill, (c) => {
      const lean = Math.min(w * 0.3, h * 0.6);
      c.moveTo(x + w * from + lean, y);
      c.lineTo(x + w * to + lean, y);
      c.lineTo(x + w * to, y + h);
      c.lineTo(x + w * from, y + h);
      c.closePath();
    });
  band(0.06, 0.26, a);
  band(0.32, 0.38, a * 0.8);
}
