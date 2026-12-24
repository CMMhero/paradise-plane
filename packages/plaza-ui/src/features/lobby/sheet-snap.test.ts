import { describe, expect, test } from "vite-plus/test";
import { drawerStops, glideTo, isDrawer, settle, sheetStops, stretch, takesDrag } from "./sheet-snap";

describe("sheet stops", () => {
  test("a phone gets a half and a full stop; a short screen only full", () => {
    const stops = sheetStops(740);
    expect(stops.full).toBe(728);
    expect(stops.half).toBeGreaterThan(360);
    expect(stops.half).toBeLessThan(stops.full - 96);
    // The keyboard is up: what is left is one stop.
    const typing = sheetStops(420);
    expect(typing.half).toBe(typing.full);
  });

  test("a phone on its side gets a drawer that leaves some of the room to tap", () => {
    expect(isDrawer(844, 390)).toBe(true);
    expect(isDrawer(390, 844)).toBe(false);
    expect(isDrawer(768, 1024)).toBe(false);
    // A keyboard over an upright phone does not turn it into a drawer.
    expect(isDrawer(390, 420)).toBe(false);
    for (const width of [568, 667, 844, 932]) expect(drawerStops(width).full).toBeLessThanOrEqual(width - 56);
  });
});

describe("letting go", () => {
  const stops = { half: 400, full: 700 };
  test("a slow drag settles on the nearest stop", () => {
    expect(settle(420, 0, stops)).toBe("half");
    expect(settle(600, 0, stops)).toBe("full");
    expect(settle(150, 0, stops)).toBe("shut");
  });
  test("a flick goes one stop on, however short", () => {
    expect(settle(690, -0.8, stops)).toBe("half");
    expect(settle(395, -0.8, stops)).toBe("shut");
    expect(settle(405, 0.8, stops)).toBe("full");
    expect(settle(200, 0.8, stops)).toBe("half");
  });
  test("with one stop there is only full and shut", () => {
    const one = { half: 380, full: 380 };
    expect(settle(370, -0.8, one)).toBe("shut");
    expect(settle(300, 0, one)).toBe("full");
    expect(settle(200, 0.8, one)).toBe("full");
  });
});

test("past full the sheet gives, less and less", () => {
  expect(stretch(500, 700)).toBe(500);
  expect(stretch(-20, 700)).toBe(0);
  expect(stretch(740, 700)).toBeGreaterThan(700);
  expect(stretch(740, 700)).toBeLessThan(740);
  expect(stretch(5000, 700)).toBeLessThan(737);
});

describe("content and sheet share the finger", () => {
  test("a scrolled list scrolls; at its top a pull takes the sheet", () => {
    expect(takesDrag(0, 6, 120, true)).toBe(false);
    expect(takesDrag(0, 6, 0, false)).toBe(true);
  });
  test("a push up grows a half sheet and scrolls a full one", () => {
    expect(takesDrag(0, -6, 0, true)).toBe(true);
    expect(takesDrag(0, -6, 0, false)).toBe(false);
  });
  test("sideways belongs to the tabs, and what does not scroll always drags", () => {
    expect(takesDrag(9, 4, 0, true)).toBe(false);
    expect(takesDrag(0, -6, null, false)).toBe(true);
  });
});

test("the glide lands without overshoot and does not depend on the frame rate", () => {
  let last = 0;
  for (let ms = 0; ms <= 700; ms += 16) {
    const at = glideTo(0, 400, 0, ms);
    expect(at).toBeGreaterThanOrEqual(last);
    expect(at).toBeLessThanOrEqual(400);
    last = at;
  }
  expect(400 - last).toBeLessThan(1);
});
