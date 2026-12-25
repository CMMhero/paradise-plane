import { roomById } from "@plaza/contracts";
import { describe, expect, test } from "vite-plus/test";
import { resetCanvases } from "./canvas-reset";
import { canvasSize, type PartBox } from "./room-art";
import { range, RoomDetail, TILE, tileBudget, type DetailView } from "./room-detail";

const room = roomById("office");
const SETTLE = 220;
const K = 8;
const VIEW: DetailView = { k: K, x: 3000, y: 2000, w: 1200, h: 800 };

function made(options: { eager?: boolean; fail?: () => boolean } = {}) {
  const parts: (PartBox & { scale: number })[] = [];
  const canvases: { width: number; height: number }[] = [];
  let records = 0;
  const detail = new RoomDetail<number>(
    room,
    {
      record: () => ++records,
      part: (_record, scale, part) => {
        if (options.fail?.()) throw new Error("no memory");
        parts.push({ ...part, scale });
        const canvas = { width: part.w, height: part.h, getContext: () => ({}) };
        canvases.push(canvas);
        return canvas as unknown as HTMLCanvasElement;
      },
    },
    { settleMs: SETTLE, eager: options.eager },
  );
  let now = 0;
  const run = (view: DetailView, frames: number, light = "day", theme = "classic") => {
    let last = detail.frame(view, 2, light, theme, now);
    for (let i = 1; i < frames; i++) last = detail.frame(view, 2, light, theme, (now += 16));
    now += 16;
    return last;
  };
  return { detail, parts, canvases, run, records: () => records, wait: (ms: number) => (now += ms) };
}

describe("the detail layer", () => {
  test("nothing while the whole-room layer is sharp enough", () => {
    const { detail, parts } = made();
    expect(detail.frame({ ...VIEW, k: 2 }, 2, "day", "classic", 0)).toEqual({ copies: [], covers: false });
    expect(parts).toHaveLength(0);
  });

  test("waits for the zoom to settle, writes the room down once, then one tile a frame until the view is covered", () => {
    const { parts, run, records } = made();
    run(VIEW, 10);
    expect(parts).toHaveLength(0);
    run(VIEW, 5);
    expect(records()).toBe(1);
    const before = parts.length;
    run(VIEW, 1);
    expect(parts.length - before).toBeLessThanOrEqual(1);
    const at = range(VIEW, 99, 99);
    const inView = (at.i1 - at.i0 + 1) * (at.j1 - at.j0 + 1);
    expect(run(VIEW, inView + 4).covers).toBe(true);
    for (const p of parts.slice(0, inView)) {
      expect(p.x + p.w).toBeGreaterThan(VIEW.x);
      expect(p.x).toBeLessThan(VIEW.x + VIEW.w);
    }
    run(VIEW, 60);
    const all = parts.length;
    run(VIEW, 60);
    expect(parts).toHaveLength(all);
    expect(records()).toBe(1);
  });

  test("tiles lie on whole pixels of the room's picture, side by side, and stop at its edge", () => {
    const { run, parts } = made();
    const size = canvasSize(room, K);
    const corner = { ...VIEW, x: size.width - 1200, y: size.height - 800 };
    const { copies } = run(corner, 90);
    for (const c of copies) {
      expect([c.x % TILE, c.y % TILE]).toEqual([0, 0]);
      expect(c.exact).toBe(true);
      expect(c.x + c.w).toBeLessThanOrEqual(size.width);
      expect(c.y + c.h).toBeLessThanOrEqual(size.height);
    }
    expect(new Set(parts.map((p) => `${p.x},${p.y}`)).size).toBe(parts.length);
  });

  test("walking paints only what comes next, and never holds more than the budget", () => {
    const { detail, parts, run } = made();
    run(VIEW, 60);
    const settled = parts.length;
    for (let i = 1; i < 400; i++) {
      const frame = run({ ...VIEW, x: VIEW.x + i * 12, y: VIEW.y }, 1);
      expect(detail.pixels).toBeLessThanOrEqual(tileBudget(VIEW.w, VIEW.h));
      // Tiles are painted ahead of the walk: what is on screen is always sharp.
      expect(frame.covers, `step ${i}`).toBe(true);
    }
    expect(parts.length).toBeGreaterThan(settled);
    expect(parts.length - settled).toBeLessThan(80);
  });

  test("a new zoom keeps the old tiles up, scaled to whole pixels, until its own cover the view", () => {
    const { detail, run, canvases } = made();
    run(VIEW, 60);
    const next = { ...VIEW, k: 10, x: 3750, y: 2500 };
    const during = run(next, 5);
    expect(during.copies.length).toBeGreaterThan(0);
    for (const c of during.copies) {
      expect(c.exact).toBe(false);
      for (const v of [c.x, c.y, c.w, c.h]) expect(Number.isInteger(v)).toBe(true);
    }
    const after = run(next, 60);
    expect(after.covers).toBe(true);
    expect(after.copies.every((c) => c.exact)).toBe(true);
    // The old ones were freed at once, not left for the collector.
    expect(canvases.filter((c) => c.width > 0).reduce((n, c) => n + c.width * c.height, 0)).toBe(detail.pixels);
  });

  test("dusk repaints in place; another theme, a GPU reset or leaving drop everything", () => {
    const { detail, parts, run, records } = made();
    run(VIEW, 60);
    const n = parts.length;
    expect(run(VIEW, 1, "night").covers).toBe(true);
    run(VIEW, 60, "night");
    expect(parts.length).toBe(n * 2);
    expect(records()).toBe(2);
    expect(run(VIEW, 1, "night", "matrix").copies).toHaveLength(0);
    run(VIEW, 80, "night", "matrix");
    expect(detail.pixels).toBeGreaterThan(0);
    resetCanvases();
    expect(run(VIEW, 1, "night", "matrix").copies).toHaveLength(0);
    detail.dispose();
    expect(detail.pixels).toBe(0);
  });

  test("a tile that cannot be painted is tried again later, not every frame", () => {
    let broken = true;
    let tries = 0;
    const { run, wait } = made({
      fail: () => {
        tries += 1;
        return broken;
      },
    });
    run(VIEW, 25);
    expect(tries).toBe(1);
    broken = false;
    wait(1_000);
    expect(run(VIEW, 30).covers).toBe(true);
  });

  test("a saved picture gets every tile at once", () => {
    const { run } = made({ eager: true });
    expect(run(VIEW, 1).covers).toBe(true);
  });
});
