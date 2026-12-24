/**
 * The emote wheel held over the Emote button on a phone: where its middle goes so all of it stays on
 * the screen, where each emote sits, and which one a finger is pointing at. Pure, so portrait,
 * landscape, an edge and the angle maths are tested without a phone.
 *
 * Angles are radians as `Math.atan2(dy, dx)` gives them on a screen (y down): 0 is right, a quarter
 * turn is down, and growing angles go clockwise.
 */

export type Point = { x: number; y: number };
export type Rect = { left: number; top: number; right: number; bottom: number };

/** Distance from the wheel's middle to an emote's middle, at full size. */
const RING = 104;
/** An emote's circle: a fingertip and a bit. */
const ITEM = 48;
const ITEM_MIN = 44;
/** Room between the emote circles and the backdrop's rim. */
const RIM = 8;
/** The middle: pointing inside it picks nothing, and it shows the name or "Cancel". */
const DEAD = 40;
/** Once a pick is made the middle is a little smaller, so a small move back does not drop it. */
const DEAD_HELD = 0.85;
/** The thumb rests at the button; when the wheel's middle had to move away from it by more than this, the arc round the thumb stays empty. */
const GAP_FROM = 36;
const GAP_HALF = (38 * Math.PI) / 180;
/** A wedge keeps the pick until the finger is this far past its border. */
const HYSTERESIS = (6 * Math.PI) / 180;
/** Past this far outside the screen's edge a release does nothing. */
export const WHEEL_EDGE_SLACK = 24;

const TAU = Math.PI * 2;
const mod = (value: number, by: number) => ((value % by) + by) % by;
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const turn = (from: number, to: number) => mod(to - from + Math.PI, TAU) - Math.PI;

export type WheelSlot = {
  /** Offset of the circle's middle from the wheel's middle. */
  x: number;
  y: number;
  /** Direction from the wheel's middle, for stepping the picked one outwards. */
  angle: number;
};

export type WheelLayout = {
  /** The wheel's middle, in the same space as the bounds given. */
  cx: number;
  cy: number;
  /** Radius of the backdrop disc. */
  outer: number;
  ring: number;
  item: number;
  dead: number;
  count: number;
  /** Where wedge 0 starts, and how far each goes and how much of the circle they cover together. */
  start: number;
  step: number;
  span: number;
  /** The empty arc round the thumb, when the wheel sits off the button. */
  gap: { angle: number; half: number } | null;
  slots: WheelSlot[];
};

/**
 * `count` emotes round a wheel that is centred on `button` (the thumb) if there is room, and
 * otherwise pushed inside `bounds` (the screen less its safe areas). When pushed, the thumb ends up
 * off the middle, and an arc round it is left empty so the finger never hides an emote; nothing is
 * picked there, so staying put is a cancel. It shrinks to fit a short screen, never below fingertip size.
 */
export function wheelLayout(count: number, bounds: Rect, button: Point): WheelLayout {
  const room = Math.min(bounds.right - bounds.left, bounds.bottom - bounds.top) / 2;
  const full = RING + ITEM / 2 + RIM;
  const scale = Math.min(1, room / full);
  const item = Math.max(ITEM_MIN, Math.round(ITEM * scale));
  const ring = Math.round(RING * scale);
  const outer = Math.min(room, ring + item / 2 + RIM);
  const cx = clamp(button.x, bounds.left + outer, Math.max(bounds.left + outer, bounds.right - outer));
  const cy = clamp(button.y, bounds.top + outer, Math.max(bounds.top + outer, bounds.bottom - outer));
  const away = Math.hypot(button.x - cx, button.y - cy);
  const gap = away > GAP_FROM ? { angle: Math.atan2(button.y - cy, button.x - cx), half: GAP_HALF } : null;
  const span = gap ? TAU - gap.half * 2 : TAU;
  const step = span / Math.max(1, count);
  // Without a gap the first emote is straight up, as on a clock.
  const start = gap ? gap.angle + gap.half : -Math.PI / 2 - step / 2;
  const slots = Array.from({ length: count }, (_, i) => {
    const angle = start + step * (i + 0.5);
    return { x: Math.cos(angle) * ring, y: Math.sin(angle) * ring, angle };
  });
  return {
    cx,
    cy,
    outer,
    ring,
    item,
    dead: Math.round(DEAD * Math.max(scale, 0.85)),
    count,
    start,
    step,
    span,
    gap,
    slots,
  };
}

/**
 * The emote a finger at (`dx`, `dy`) from the wheel's middle points at, or null for none. Only the
 * angle counts once it is past the middle, so a flick is enough. `current` is the one picked now: it
 * is kept a little past its border, so a finger on the line does not flicker between two.
 */
export function wheelIndexAt(layout: WheelLayout, dx: number, dy: number, current: number | null): number | null {
  const reach = Math.hypot(dx, dy);
  if (reach < layout.dead * (current === null ? 1 : DEAD_HELD)) return null;
  const angle = Math.atan2(dy, dx);
  const rel = mod(angle - layout.start, TAU);
  if (rel >= layout.span) return null;
  if (current !== null && current >= 0 && current < layout.count) {
    const middle = (current + 0.5) * layout.step;
    if (Math.abs(turn(middle, rel)) <= layout.step / 2 + HYSTERESIS) return current;
  }
  return Math.min(layout.count - 1, Math.floor(rel / layout.step));
}

/** With a mouse the wheel opens round the pointer: it picks once it has moved this far, in CSS pixels. */
const DESK_DEAD = 22;

/** The wheel for a mouse or the keys: whole, round `at`, pushed inside `bounds`, with no thumb to keep clear of. */
export function deskWheelLayout(count: number, bounds: Rect, at: Point): WheelLayout {
  const { cx, cy } = wheelLayout(count, bounds, at);
  return wheelLayout(count, bounds, { x: cx, y: cy });
}

/**
 * The emote the mouse at `at` points at, having been at `from` when the wheel opened. Round the pointer
 * that is the way it moved. Where the wheel had to open somewhere else (an edge, round your character),
 * a pointer that is on the wheel picks what it is on, and one beside it still picks by the way it moved.
 */
export function deskWheelIndexAt(layout: WheelLayout, from: Point, at: Point, current: number | null): number | null {
  const dx = at.x - from.x;
  const dy = at.y - from.y;
  const k = layout.dead / DESK_DEAD;
  const onWheel = Math.hypot(at.x - layout.cx, at.y - layout.cy) <= layout.outer;
  const round = Math.hypot(from.x - layout.cx, from.y - layout.cy) < 4;
  if (round || !onWheel) return wheelIndexAt(layout, dx * k, dy * k, current);
  if (current === null && Math.hypot(dx, dy) < DESK_DEAD / 2) return null;
  return wheelIndexAt(layout, at.x - layout.cx, at.y - layout.cy, current);
}

/** True when the finger is well off the screen: letting go there is a change of mind. */
export function farOutside(point: Point, screen: Rect, slack = WHEEL_EDGE_SLACK): boolean {
  return (
    point.x < screen.left - slack ||
    point.x > screen.right + slack ||
    point.y < screen.top - slack ||
    point.y > screen.bottom + slack
  );
}
