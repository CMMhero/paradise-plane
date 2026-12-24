import { describe, expect, test } from "vite-plus/test";
import { binUnder, landed, newFlight, scrollSpeed, stepFlight, type Box } from "./drag-motion";

const box = (left: number, top: number, size = 100): Box => ({ left, top, right: left + size, bottom: top + size });

describe("carrying a part", () => {
  test("follows the pointer closely, the same at 30 and 120 frames a second", () => {
    const after = (fps: number) => {
      const flight = newFlight({ x: 0, y: 0 });
      for (let i = 0; i < fps * 0.2; i++) stepFlight(flight, { x: 300, y: 0 }, 1 / fps);
      return flight;
    };
    expect(after(30).x).toBeGreaterThan(290);
    expect(Math.abs(after(30).x - after(120).x)).toBeLessThan(3);
  });

  test("leans with the speed, never past its limit, and hangs straight again", () => {
    const flight = newFlight({ x: 0, y: 0 });
    let most = 0;
    for (let i = 0; i < 12; i++) {
      stepFlight(flight, { x: 900, y: 0 }, 1 / 60);
      most = Math.max(most, flight.tilt);
    }
    expect(most).toBeGreaterThan(4);
    expect(most).toBeLessThan(20);
    for (let i = 0; i < 90; i++) stepFlight(flight, { x: 900, y: 0 }, 1 / 60);
    expect(Math.abs(flight.tilt)).toBeLessThan(0.5);
  });

  test("springs home and lands in under a second", () => {
    const flight = { ...newFlight({ x: 300, y: 400 }), mode: "home" as const };
    let frames = 0;
    while (!landed(flight, { x: 0, y: 0 }) && frames < 200) {
      stepFlight(flight, { x: 0, y: 0 }, 1 / 60);
      frames++;
    }
    expect(frames).toBeLessThan(58);
    expect(Math.hypot(flight.x, flight.y)).toBeLessThan(4);
  });
});

describe("which bin", () => {
  const bins = [
    ["a", box(0, 0)],
    ["b", box(108, 0)],
  ] as const;
  test("the pointer decides first, then the part that floats above the finger, then a near miss", () => {
    expect(binUnder(bins, { x: 50, y: 50 }, { x: 150, y: 50 })).toBe("a");
    expect(binUnder(bins, { x: 150, y: 130 }, { x: 150, y: 95 })).toBe("b");
    expect(binUnder(bins, { x: 50, y: 108 }, { x: 50, y: 300 })).toBe("a");
    expect(binUnder(bins, { x: 50, y: 200 }, { x: 50, y: 180 })).toBeNull();
  });

  test("scrolls only near an edge that hides a bin", () => {
    const view = { top: 0, bottom: 800 };
    expect(scrollSpeed(790, view, [box(0, 750)])).toBeGreaterThan(0);
    expect(scrollSpeed(790, view, [box(0, 600)])).toBe(0);
    expect(scrollSpeed(400, view, [box(0, 750)])).toBe(0);
    expect(scrollSpeed(10, view, [box(0, -40)])).toBeLessThan(0);
  });
});
