import { describe, expect, test } from "vite-plus/test";
import { listPaint, play } from "./room-list";
import { OVERHEAD, recordingPaint, type Paint, type PaintCall } from "./room-art-kit";

const LOOK = { scale: 4, light: OVERHEAD, lampsOn: true, crown: false };
const CTX = {} as CanvasRenderingContext2D;
const painted = (list: ReturnType<typeof listPaint>, view: { x: number; y: number; w: number; h: number }) => {
  const calls: PaintCall[] = [];
  play(list.steps, recordingPaint(calls), view, CTX, null);
  return calls;
};

describe("a room written down", () => {
  test("a part repeats only the steps that reach it, in order", () => {
    const list = listPaint(LOOK);
    list.p.box(0, 0, 20, 20, "#111111");
    list.p.box(500, 0, 20, 20, "#222222");
    list.p.rect(0, 0, 900, 4, "#333333");
    const part = painted(list, { x: 480, y: 0, w: 60, h: 60 });
    expect(part.map((c) => c.x)).toEqual([500, 0]);
    expect(painted(list, { x: 0, y: 0, w: 900, h: 100 })).toHaveLength(3);
    expect(painted(list, { x: 0, y: 400, w: 900, h: 100 })).toHaveLength(0);
  });

  test("a path is kept as it was when recorded, and one of many pieces only gives those nearby", () => {
    const list = listPaint(LOOK);
    let x = 0;
    list.p.shape({ x: 0, y: 0, w: 1000, h: 10 }, "#444444", (c) => {
      for (let i = 0; i < 100; i++) c.rect(x + i * 10, 0, 5, 10);
    });
    x = 9_999;
    const seen: number[] = [];
    const p = recordingPaint([]);
    p.shape = (_box, _fill, draw) =>
      draw({ rect: (at: number) => void seen.push(at) } as unknown as Parameters<typeof draw>[0]);
    play(list.steps, p, { x: 500, y: 0, w: 20, h: 10 }, CTX, null);
    expect(seen.length).toBeGreaterThan(1);
    expect(seen.length).toBeLessThan(12);
    for (const at of seen) expect(Math.abs(at - 510)).toBeLessThan(50);
  });

  test("what is painted inside a clip stays inside it", () => {
    const list = listPaint(LOOK);
    list.p.clip(
      (c) => c.rect(0, 0, 10, 10),
      () => list.p.box(0, 0, 400, 10, "#555555"),
    );
    let clips = 0;
    const calls: PaintCall[] = [];
    const p: Paint = recordingPaint(calls);
    p.clip = (_draw, body) => {
      clips += 1;
      body();
    };
    play(list.steps, p, { x: 300, y: 0, w: 50, h: 50 }, CTX, null);
    expect(clips).toBe(0);
    play(list.steps, p, { x: 0, y: 0, w: 50, h: 50 }, CTX, null);
    expect([clips, calls.length]).toEqual([1, 1]);
  });
});
