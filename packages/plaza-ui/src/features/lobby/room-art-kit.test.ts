import { describe, expect, test } from "vite-plus/test";
import {
  autoRadius,
  hash,
  mix,
  OVERHEAD,
  partPoster,
  brickCourses,
  plankLayout,
  plankStaggers,
  PLANKS,
  POSTER_SIZE,
  recordingPaint,
  rgba,
  shade,
  shadowRings,
  solidOf,
  topLit,
  type PaintCall,
  type PartPoster,
} from "./room-art-kit";

const record = (draw: (p: ReturnType<typeof recordingPaint>) => void) => {
  const calls: PaintCall[] = [];
  draw(recordingPaint(calls));
  return calls;
};

describe("partPoster", () => {
  for (const kind of ["pipe", "flange", "fitting", "valve"] as const satisfies readonly PartPoster[]) {
    test(`the ${kind} poster stays inside its frame and differs from the others`, () => {
      const calls = record((p) => partPoster(p, kind, 100, 20));
      expect(calls.length).toBeGreaterThan(8);
      for (const { x, y, w, h } of calls) {
        expect(x).toBeGreaterThanOrEqual(100);
        expect(y).toBeGreaterThanOrEqual(20);
        expect(x + w).toBeLessThanOrEqual(100 + POSTER_SIZE.w);
        expect(y + h).toBeLessThanOrEqual(20 + POSTER_SIZE.h);
      }
    });
  }
  test("each part family draws its own picture", () => {
    const shape = (kind: PartPoster) => JSON.stringify(record((p) => partPoster(p, kind, 0, 0)));
    expect(new Set(["pipe", "flange", "fitting", "valve"].map((k) => shape(k as PartPoster))).size).toBe(4);
  });
});

describe("colour maths", () => {
  test("shade lightens and darkens within range, and leaves non-hex colours alone", () => {
    expect(shade("#808080", 0.1)).toBe("#9a9a9a");
    expect(shade("#808080", -0.2)).toBe("#4d4d4d");
    expect(shade("#ffffff", 0.5)).toBe("#ffffff");
    expect(shade("#000000", -0.5)).toBe("#000000");
    expect(shade("rgba(0,0,0,0.2)", 0.1)).toBe("rgba(0,0,0,0.2)");
  });
  test("mix blends channel by channel and clamps t", () => {
    expect(mix("#000000", "#ffffff", 0.5)).toBe("#808080");
    expect(mix("#ff0000", "#0000ff", 0)).toBe("#ff0000");
    expect(mix("#ff0000", "#0000ff", 2)).toBe("#0000ff");
  });
  test("rgba and solidOf", () => {
    expect(rgba("#102030", 0.5)).toBe("rgba(16,32,48,0.5)");
    expect(solidOf("#123456")).toBe("#123456");
    expect(solidOf({ v: ["#111111", "#222222", "#333333"] })).toBe("#222222");
    expect(solidOf({ h: ["#111111", "#222222"] })).toBe("#111111");
  });
  test("topLit shades hex blocks and keeps translucent fills flat", () => {
    expect(topLit("#808080")).toEqual({ v: ["#8f8f8f", "#808080", "#717171"] });
    expect(topLit("rgba(0,0,0,0.1)")).toBe("rgba(0,0,0,0.1)");
  });
  test("hash is stable and in 0..1", () => {
    for (let i = 0; i < 50; i++) {
      const v = hash(i, 3);
      expect(v).toBe(hash(i, 3));
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });
});

describe("geometry", () => {
  test("autoRadius is soft but never more than a quarter of the short side", () => {
    expect(autoRadius(2, 40)).toBe(0);
    expect(autoRadius(8, 40)).toBe(2);
    expect(autoRadius(100, 100)).toBe(3);
  });
  test("shadow rings fall away from the light, widen and fade in total to the asked alpha", () => {
    const box = { x: 0, y: 0, w: 40, h: 20 };
    const down = shadowRings(box, 4, OVERHEAD);
    expect(down).toHaveLength(3);
    expect(down[0]!.x).toBe(0);
    expect(down[0]!.y).toBeGreaterThan(0);
    expect(down[2]!.w).toBeGreaterThan(down[0]!.w);
    expect(down.reduce((sum, ring) => sum + ring.a, 0)).toBeCloseTo(0.16);
    const evening = shadowRings(box, 4, { dx: -1, dy: 0.8, strength: 1 });
    expect(evening[0]!.x).toBeLessThan(0);
    const weak = shadowRings(box, 4, { dx: 0, dy: 1, strength: 0 });
    expect(weak[0]!.a).toBeLessThan(down[0]!.a);
  });
  test("planks cover each row from edge to edge without gaps, in rows of one height", () => {
    const area = { x: 0, y: 66, w: 500, h: 200 };
    const planks = plankLayout(area);
    const rows = new Map<number, typeof planks>();
    for (const plank of planks) rows.set(plank.row, [...(rows.get(plank.row) ?? []), plank]);
    for (const row of rows.values()) {
      expect(row[0]!.x).toBe(0);
      const last = row[row.length - 1]!;
      expect(last.x + last.w).toBeCloseTo(500);
      for (let i = 1; i < row.length; i++) expect(row[i]!.x).toBeCloseTo(row[i - 1]!.x + row[i - 1]!.w);
      // Inner rows are a full plank row high; only the area's edges cut one.
      if (row[0]!.y > area.y && row[0]!.y + row[0]!.h < area.y + area.h) expect(row[0]!.h).toBe(PLANKS.rowH);
      // Every plank between two joints is a full plank long.
      for (const plank of row) if (plank.joint && plank.x + plank.w < 500) expect(plank.w).toBeCloseTo(PLANKS.length);
    }
  });
  test("plank layout is deterministic and lines up across area boundaries", () => {
    const whole = plankLayout({ x: 0, y: 66, w: 1000, h: 300 });
    expect(plankLayout({ x: 0, y: 66, w: 1000, h: 300 })).toEqual(whole);
    // Two touching areas (split across and down) give the same planks, tones and joints.
    const parts = [
      ...plankLayout({ x: 0, y: 66, w: 437, h: 150 }),
      ...plankLayout({ x: 437, y: 66, w: 563, h: 150 }),
      ...plankLayout({ x: 0, y: 216, w: 437, h: 150 }),
      ...plankLayout({ x: 437, y: 216, w: 563, h: 150 }),
    ];
    const key = (p: { row: number; col: number }) => `${p.row}:${p.col}`;
    const merged = new Map<string, { x0: number; x1: number; y0: number; y1: number; tone: number; joint: boolean }>();
    for (const p of parts) {
      const m = merged.get(key(p));
      if (!m) merged.set(key(p), { x0: p.x, x1: p.x + p.w, y0: p.y, y1: p.y + p.h, tone: p.tone, joint: p.joint });
      else {
        expect(p.tone).toBe(m.tone);
        m.x0 = Math.min(m.x0, p.x);
        m.x1 = Math.max(m.x1, p.x + p.w);
        m.y0 = Math.min(m.y0, p.y);
        m.y1 = Math.max(m.y1, p.y + p.h);
        m.joint = m.x0 === p.x ? p.joint : m.joint;
      }
    }
    expect(merged.size).toBe(whole.length);
    for (const p of whole) {
      const m = merged.get(key(p))!;
      expect(m.x0).toBeCloseTo(p.x);
      expect(m.x1).toBeCloseTo(p.x + p.w);
      expect(m.y0).toBeCloseTo(p.y);
      expect(m.y1).toBeCloseTo(p.y + p.h);
      expect(m.tone).toBe(p.tone);
    }
  });
  test("end joints stay clear of the rows above", () => {
    const s = plankStaggers(60);
    const dist = (a: number, b: number) => Math.min(Math.abs(a - b), 1 - Math.abs(a - b));
    for (let r = 1; r < s.length; r++) {
      expect(s[r]!).toBeGreaterThanOrEqual(0);
      expect(s[r]!).toBeLessThan(1);
      expect(dist(s[r]!, s[r - 1]!)).toBeGreaterThanOrEqual(0.25);
    }
    expect(plankStaggers(60)).toEqual(s);
  });
  test("bricks never reach past their area and the end bricks are cut to its edges", () => {
    const area = { x: 608, y: 47, w: 144, h: 59 };
    const bricks = brickCourses(area, 18, 8);
    for (const b of bricks) {
      expect(b.x).toBeGreaterThanOrEqual(area.x);
      expect(b.y).toBeGreaterThanOrEqual(area.y);
      expect(b.x + b.w).toBeLessThanOrEqual(area.x + area.w + 1e-9);
      expect(b.y + b.h).toBeLessThanOrEqual(area.y + area.h + 1e-9);
    }
    const rows = new Set(bricks.map((b) => b.y));
    for (const y of rows) {
      const row = bricks.filter((b) => b.y === y);
      expect(Math.min(...row.map((b) => b.x))).toBe(area.x);
      expect(Math.max(...row.map((b) => b.x + b.w))).toBeCloseTo(area.x + area.w);
    }
  });
});
