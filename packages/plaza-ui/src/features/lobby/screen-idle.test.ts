import { describe, expect, test } from "vite-plus/test";
import { bounceAt, CORNER_MS, drawIdleScreen, IDLE_COLORS, type Bounce } from "./screen-idle";

const at = (across: number, down: number, now: number): Bounce => {
  const b = bounceAt(across, down, now);
  return { ...b, corner: { ...b.corner } };
};
const NOW = Date.parse("2026-12-26T03:00:00Z");

describe("the bouncing mark", () => {
  test("is the same for everybody, stays on the glass, and moves without a jump", () => {
    let last = at(92, 44, NOW);
    for (let t = 16; t < 120_000; t += 16) {
      const b = at(92, 44, NOW + t);
      for (const k of [b.u, b.v]) {
        expect(k).toBeGreaterThanOrEqual(0);
        expect(k).toBeLessThanOrEqual(1);
      }
      expect(Math.abs(b.u - last.u) * 92).toBeLessThan(0.25);
      expect(Math.abs(b.v - last.v) * 44).toBeLessThan(0.25);
      last = b;
    }
    expect(at(92, 44, NOW + 5_000)).toEqual(at(92, 44, NOW + 5_000));
  });

  test("changes color at an edge and only there", () => {
    let last = at(92, 44, NOW);
    let changes = 0;
    for (let t = 16; t < 240_000; t += 16) {
      const b = at(92, 44, NOW + t);
      if (b.color !== last.color) {
        changes += 1;
        const edge = Math.min(b.u, 1 - b.u, last.u, 1 - last.u) * 92;
        const side = Math.min(b.v, 1 - b.v, last.v, 1 - last.v) * 44;
        expect(Math.min(edge, side)).toBeLessThan(0.25);
      }
      last = b;
    }
    expect(changes).toBeGreaterThan(40);
    expect(new Set(IDLE_COLORS).size).toBe(IDLE_COLORS.length);
  });

  test.each([
    [92, 44],
    [120, 70],
    [150, 58],
    [104, 47],
  ])("meets a corner exactly, rarely, on a glass with %s by %s to go", (across, down) => {
    let hits = 0;
    let before = at(across, down, NOW).corner.ms;
    let near = 0;
    for (let t = 10; t < 30 * 60_000; t += 10) {
      const b = at(across, down, NOW + t);
      if (b.corner.ms < before) {
        hits += 1;
        // In the corner to the pixel, and the party is in that corner.
        expect(Math.abs(b.u - b.corner.u)).toBeLessThan(0.01);
        expect(Math.abs(b.v - b.corner.v)).toBeLessThan(0.02);
        expect([0, 1]).toContain(b.corner.u);
        near = b.corner.ms;
      }
      before = b.corner.ms;
    }
    expect(near).toBeLessThan(CORNER_MS);
    // Between once a minute and once in six.
    expect(hits).toBeGreaterThanOrEqual(5);
    expect(hits).toBeLessThanOrEqual(30);
  });

  test("rests in the middle under reduced motion", () => {
    const moves: number[][] = [];
    const ctx = new Proxy({} as Record<string, unknown>, {
      get: (_, key) => (key === "moveTo" ? (x: number, y: number) => void moves.push([x, y]) : () => {}),
      set: () => true,
    }) as unknown as CanvasRenderingContext2D;
    const glass = { x: 10, y: 20, w: 124, h: 70 };
    drawIdleScreen(ctx, glass, NOW, true);
    const first = moves.map((m) => m.join());
    moves.length = 0;
    drawIdleScreen(ctx, glass, NOW + 7_777, true);
    expect(moves.map((m) => m.join())).toEqual(first);
  });
});
