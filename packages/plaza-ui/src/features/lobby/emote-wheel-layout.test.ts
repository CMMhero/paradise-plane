import { describe, expect, test } from "vite-plus/test";
import {
  deskWheelIndexAt,
  deskWheelLayout,
  farOutside,
  wheelIndexAt,
  wheelLayout,
  type Rect,
} from "./emote-wheel-layout";
import { actionsLayout, joystickLayout } from "./touch-layout";

const COUNT = 10;
const screens = [
  ["phone upright", { width: 390, height: 844 }],
  ["phone on its side", { width: 844, height: 390 }],
  ["small phone on its side", { width: 640, height: 320 }],
  ["small upright phone", { width: 320, height: 568 }],
] as const;

/** Where the Emote button's middle is, as TouchActions puts it: above the main one, at the right edge. */
function emoteButton(stage: { width: number; height: number }) {
  const actions = actionsLayout(joystickLayout(stage, 260, true), true);
  return {
    x: stage.width - actions.right - actions.side / 2,
    y: stage.height - actions.bottom - actions.main - 6 - actions.side / 2,
  };
}
const boundsOf = (stage: { width: number; height: number }, edge = 8): Rect => ({
  left: edge,
  top: edge,
  right: stage.width - edge,
  bottom: stage.height - edge,
});
const polar = (angle: number, reach: number) => ({
  dx: Math.cos(angle) * reach,
  dy: Math.sin(angle) * reach,
});

describe("the wheel's layout", () => {
  test.each(screens)("%s: the whole wheel is inside the screen, every emote a fingertip", (_, stage) => {
    const bounds = boundsOf(stage);
    const layout = wheelLayout(COUNT, bounds, emoteButton(stage));
    expect(layout.cx - layout.outer).toBeGreaterThanOrEqual(bounds.left - 0.01);
    expect(layout.cx + layout.outer).toBeLessThanOrEqual(bounds.right + 0.01);
    expect(layout.cy - layout.outer).toBeGreaterThanOrEqual(bounds.top - 0.01);
    expect(layout.cy + layout.outer).toBeLessThanOrEqual(bounds.bottom + 0.01);
    expect(layout.item).toBeGreaterThanOrEqual(44);
    expect(layout.slots).toHaveLength(COUNT);
    for (const slot of layout.slots) {
      expect(Math.hypot(slot.x, slot.y) + layout.item / 2).toBeLessThanOrEqual(layout.outer);
    }
  });

  test.each(screens)("%s: no emote sits under the thumb on the button", (_, stage) => {
    const button = emoteButton(stage);
    const layout = wheelLayout(COUNT, boundsOf(stage), button);
    for (const slot of layout.slots) {
      expect(Math.hypot(layout.cx + slot.x - button.x, layout.cy + slot.y - button.y)).toBeGreaterThanOrEqual(56);
    }
  });

  test("with room all round, it is centered on the thumb in a full ring with the first emote on top", () => {
    const layout = wheelLayout(COUNT, boundsOf({ width: 800, height: 800 }), { x: 400, y: 400 });
    expect(layout).toMatchObject({ cx: 400, cy: 400, gap: null });
    expect(layout.slots[0]!.x).toBeCloseTo(0, 5);
    expect(layout.slots[0]!.y).toBeLessThan(0);
    expect(layout.slots[0]!.angle).toBeCloseTo(-Math.PI / 2, 5);
    expect(layout.step * COUNT).toBeCloseTo(Math.PI * 2, 5);
  });

  test("near an edge the middle moves in and the arc towards the thumb is left empty", () => {
    const layout = wheelLayout(COUNT, boundsOf({ width: 844, height: 390 }), { x: 800, y: 300 });
    expect(layout.cx).toBeLessThan(800);
    expect(layout.gap).not.toBeNull();
    expect(layout.span).toBeLessThan(Math.PI * 2);
  });

  test("a screen shorter than the wheel shrinks it but never below a fingertip", () => {
    const layout = wheelLayout(COUNT, boundsOf({ width: 640, height: 260 }), { x: 580, y: 160 });
    expect(layout.outer).toBeLessThanOrEqual(126);
    expect(layout.item).toBeGreaterThanOrEqual(44);
  });
});

describe("pointing at an emote", () => {
  const stage = { width: 800, height: 800 };
  const open = wheelLayout(COUNT, boundsOf(stage), { x: 400, y: 400 });
  const edge = wheelLayout(COUNT, boundsOf({ width: 844, height: 390 }), { x: 800, y: 300 });

  test.each([open, edge])(
    "the direction of each emote's own circle picks it, near or far past the middle",
    (layout) => {
      layout.slots.forEach((slot, i) => {
        for (const reach of [layout.dead + 6, layout.ring, layout.outer * 2]) {
          const { dx, dy } = polar(slot.angle, reach);
          expect(wheelIndexAt(layout, dx, dy, null)).toBe(i);
        }
      });
    },
  );

  test("inside the middle picks nothing, and a pick is kept a little way in, not all the way", () => {
    expect(wheelIndexAt(open, 0, -(open.dead - 2), null)).toBeNull();
    expect(wheelIndexAt(open, 0, -(open.dead + 2), null)).toBe(0);
    expect(wheelIndexAt(open, 0, -(open.dead * 0.9), 0)).toBe(0);
    expect(wheelIndexAt(open, 0, -(open.dead * 0.5), 0)).toBeNull();
  });

  test("the empty arc round the thumb picks nothing, so staying put is a cancel", () => {
    const gap = edge.gap!;
    for (const along of [-0.8, 0, 0.8]) {
      const { dx, dy } = polar(gap.angle + gap.half * along, 90);
      expect(wheelIndexAt(edge, dx, dy, null)).toBeNull();
      expect(wheelIndexAt(edge, dx, dy, 3)).toBeNull();
    }
  });

  test("on a border between two wedges the current one holds until the finger is clearly past it", () => {
    const border = open.start + open.step * 3;
    const wiggle = (past: number, current: number | null) => {
      const { dx, dy } = polar(border + past, 80);
      return wheelIndexAt(open, dx, dy, current);
    };
    // Wedge 2 is before the border, 3 after it.
    expect(wiggle(0.02, 2)).toBe(2);
    expect(wiggle(-0.02, 3)).toBe(3);
    expect(wiggle(0.02, null)).toBe(3);
    expect(wiggle(0.3, 2)).toBe(3);
    expect(wiggle(-0.3, 3)).toBe(2);
  });

  test("the last wedge reaches round to the first without a jump", () => {
    const { dx, dy } = polar(open.start + 0.01, 80);
    expect(wheelIndexAt(open, dx, dy, null)).toBe(0);
    const back = polar(open.start - 0.01, 80);
    expect(wheelIndexAt(open, back.dx, back.dy, null)).toBe(COUNT - 1);
  });
});

test("far off the screen is a cancel, the edge itself is not", () => {
  const screen = { left: 0, top: 0, right: 390, bottom: 844 };
  expect(farOutside({ x: 389, y: 843 }, screen)).toBe(false);
  expect(farOutside({ x: 400, y: 400 }, screen)).toBe(false);
  expect(farOutside({ x: 430, y: 400 }, screen)).toBe(true);
  expect(farOutside({ x: 200, y: -30 }, screen)).toBe(true);
});

describe("the wheel with a mouse", () => {
  const stage = { width: 1000, height: 700 };
  const bounds = boundsOf(stage);
  test("opens round the pointer, whole, and a small move picks by direction", () => {
    const from = { x: 500, y: 350 };
    const layout = deskWheelLayout(COUNT, bounds, from);
    expect([layout.cx, layout.cy, layout.gap]).toEqual([500, 350, null]);
    expect(deskWheelIndexAt(layout, from, { x: 510, y: 350 }, null)).toBeNull();
    layout.slots.forEach(({ angle }, i) => {
      const { dx, dy } = polar(angle, 30);
      expect(deskWheelIndexAt(layout, from, { x: from.x + dx, y: from.y + dy }, null)).toBe(i);
    });
  });
  test("pushed in from a corner: nothing is picked till the mouse moves, then what it is on", () => {
    const from = { x: 995, y: 695 };
    const layout = deskWheelLayout(COUNT, bounds, from);
    expect(layout.gap).toBeNull();
    expect(layout.cx + layout.outer).toBeLessThanOrEqual(bounds.right + 0.01);
    expect(layout.cy + layout.outer).toBeLessThanOrEqual(bounds.bottom + 0.01);
    expect(deskWheelIndexAt(layout, from, from, null)).toBeNull();
    layout.slots.forEach((slot, i) =>
      expect(deskWheelIndexAt(layout, from, { x: layout.cx + slot.x, y: layout.cy + slot.y }, null)).toBe(i),
    );
    expect(deskWheelIndexAt(layout, from, { x: layout.cx, y: layout.cy }, 3)).toBeNull();
  });
});
