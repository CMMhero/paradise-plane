import { describe, expect, test } from "vite-plus/test";
import { actionsLayout, BAR_HEIGHT, joystickLayout } from "./touch-layout";

describe("joystick layout", () => {
  test("in a page (not full screen) it stays the small stick just above the bar", () => {
    const layout = joystickLayout({ width: 390, height: 600 }, 380, false);
    expect(layout).toMatchObject({ size: 104, left: 12, bottom: BAR_HEIGHT, aboveBar: true });
  });

  test("full screen portrait phone: big stick, inset from the left, above the full-width bar", () => {
    const layout = joystickLayout({ width: 390, height: 844 }, 378, true);
    expect(layout.size).toBeGreaterThanOrEqual(140);
    expect(layout.size).toBeLessThanOrEqual(160);
    expect(layout.knob).toBeGreaterThanOrEqual(58);
    expect(layout.knob).toBeLessThanOrEqual(68);
    expect(layout.left).toBeGreaterThanOrEqual(24);
    expect(layout).toMatchObject({ aboveBar: true, barAlign: "center" });
    expect(layout.bottom).toBeGreaterThan(BAR_HEIGHT);
  });

  test("full screen landscape phone: beside the centered bar, lifted off the bottom edge", () => {
    const layout = joystickLayout({ width: 844, height: 390 }, 400, true);
    expect(layout).toMatchObject({ aboveBar: false, barAlign: "center" });
    expect(layout.bottom).toBeGreaterThanOrEqual(28);
    expect(layout.bottom).toBeLessThanOrEqual(40);
    expect(layout.left).toBeGreaterThanOrEqual(24);
    expect(layout.left + layout.size).toBeLessThanOrEqual((844 - 400) / 2);
  });

  test("a small phone on its side pushes the bar right so the stick still sits beside it", () => {
    const layout = joystickLayout({ width: 667, height: 375 }, 420, true);
    expect(layout).toMatchObject({ aboveBar: false, barAlign: "end" });
    expect(layout.left + layout.size + 12 + 420).toBeLessThanOrEqual(667);
  });

  test("a bar too wide for either goes back to centered with the stick above it", () => {
    expect(joystickLayout({ width: 600, height: 375 }, 520, true)).toMatchObject({
      aboveBar: true,
      barAlign: "center",
    });
  });

  test("an unmeasured bar counts as in the way", () => {
    expect(joystickLayout({ width: 844, height: 390 }, 0, true).aboveBar).toBe(true);
  });

  test("size follows the short side but stays between 140 and 160", () => {
    expect(joystickLayout({ width: 320, height: 568 }, 0, true).size).toBe(140);
    expect(joystickLayout({ width: 1024, height: 1366 }, 0, true).size).toBe(160);
  });

  test("the safe-area insets are added, so a home indicator or notch never clips it", () => {
    const { css, clearLeft, left, size } = joystickLayout({ width: 390, height: 844 }, 378, true);
    expect(css.left).toContain("env(safe-area-inset-left");
    expect(css.bottom).toContain("env(safe-area-inset-bottom");
    expect(clearLeft).toContain(`${left + size + 12}px`);
  });
});

describe("action buttons", () => {
  test.each([
    ["in a page", { width: 360, height: 600 }, 350, false],
    ["portrait", { width: 390, height: 844 }, 378, true],
    ["landscape", { width: 844, height: 390 }, 400, true],
    ["small landscape, bar pushed right", { width: 667, height: 375 }, 420, true],
  ] as const)("%s: clear of the stick and of the bar, thumb-sized", (_, stage, bar, full) => {
    const stick = joystickLayout(stage, bar, full);
    const actions = actionsLayout(stick, full);
    expect(stick.left + stick.size + actions.width + 20).toBeLessThan(stage.width);
    expect(actions.side).toBeGreaterThanOrEqual(44);
    const bottom = Number(/calc\((\d+)px/.exec(actions.css.bottom)![1]);
    const barLeft = stick.barAlign === "end" ? stage.width - bar : (stage.width - bar) / 2;
    if (barLeft + bar > stage.width - actions.width - 20) expect(bottom).toBeGreaterThanOrEqual(BAR_HEIGHT);
    expect(bottom + actions.height).toBeLessThan(stage.height);
  });
});
