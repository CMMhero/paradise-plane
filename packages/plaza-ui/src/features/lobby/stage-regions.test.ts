import { expect, test } from "vite-plus/test";
import {
  CANVAS_MIN,
  CARD_GAP,
  MAP_MIN,
  overBar,
  PANEL_SIZE,
  readWidths,
  saveWidths,
  stageRegions,
  type PanelGroup,
  type Rect,
  type StageAsk,
} from "./stage-regions";

const usual = { width: null, expanded: false };
const ask = (over: Partial<StageAsk>): StageAsk => ({
  width: 1440,
  height: 800,
  margin: 0,
  side: true,
  panel: null,
  map: null,
  ...over,
});
const panel = (group: PanelGroup, width: number | null = null, expanded = false) => ({ group, width, expanded });
const overlap = (a: Rect, b: Rect) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

test("nothing open: the canvas is the whole row", () => {
  const got = stageRegions(ask({}));
  expect(got.panel).toBeNull();
  expect(got.map).toBeNull();
  expect(got.canvas).toEqual({ x: 0, y: 0, width: 1440, height: 800 });
});

test("at every size and with everything open the cards never overlap, fill the row, and the canvas keeps its width", () => {
  for (const width of [900, 960, 1024, 1168, 1280, 1440, 1680, 1920, 2560])
    for (const height of [420, 480, 560, 640, 768, 1000])
      for (const margin of [0, 8])
        for (const group of ["talk", "app", "work"] as const)
          for (const dragged of [null, 1, 5000])
            for (const expanded of [false, true])
              for (const both of [false, true]) {
                const got = stageRegions(
                  ask({
                    width,
                    height,
                    margin,
                    panel: panel(group, dragged, expanded),
                    map: both ? { width: dragged, expanded } : null,
                  }),
                );
                const label = `${width}x${height} ${group} ${dragged} ${expanded} ${both} ${got.mapAs}`;
                const boxes = [got.canvas, got.panel, got.map].filter((box): box is Rect => box !== null);
                for (const box of boxes) {
                  expect(box.x, label).toBeGreaterThanOrEqual(margin);
                  expect(box.y, label).toBeGreaterThanOrEqual(margin);
                  expect(box.x + box.width, label).toBeLessThanOrEqual(width - margin);
                  expect(box.y + box.height, label).toBeLessThanOrEqual(height - margin);
                  for (const other of boxes) if (other !== box) expect(overlap(box, other), label).toBe(false);
                }
                expect(got.canvas.width, label).toBeGreaterThanOrEqual(CANVAS_MIN);
                expect(got.canvas.height, label).toBe(height - margin * 2);
                // One gap between the canvas and the first column, and the last column ends the row.
                const first = Math.min(...boxes.slice(1).map((box) => box.x));
                expect(first - got.canvas.x - got.canvas.width, label).toBe(CARD_GAP);
                const last = Math.max(...boxes.slice(1).map((box) => box.x + box.width));
                expect(last, label).toBe(width - margin);
              }
});

test("a wide row has three cards; the map opening does not close or narrow the chat", () => {
  const before = stageRegions(ask({ panel: panel("talk") }));
  const after = stageRegions(ask({ panel: panel("talk"), map: usual }));
  expect(after.mapAs).toBe("beside");
  expect(after.panel).toEqual(before.panel);
  expect(after.map!.x + after.map!.width + CARD_GAP).toBe(after.panel!.x);
  expect(after.map!.width).toBeGreaterThanOrEqual(MAP_MIN);
  expect(after.canvas.width).toBeLessThan(before.canvas.width);
});

test("a wide panel gives way to the map as far as it can, then they share a column, then the map takes its place", () => {
  const squeezed = stageRegions(ask({ width: 1500, panel: panel("work"), map: usual }));
  expect(squeezed.mapAs).toBe("beside");
  expect(squeezed.panel!.width).toBeLessThan(PANEL_SIZE.work.start);
  expect(squeezed.panel!.width).toBeGreaterThanOrEqual(PANEL_SIZE.work.min);

  const stacked = stageRegions(ask({ width: 1000, height: 700, panel: panel("talk"), map: usual }));
  expect(stacked.mapAs).toBe("stacked");
  expect(stacked.map!.x).toBe(stacked.panel!.x);
  expect(stacked.map!.y + stacked.map!.height + CARD_GAP).toBe(stacked.panel!.y);

  const low = stageRegions(ask({ width: 1000, height: 460, panel: panel("talk"), map: usual }));
  expect(low.panel).toBeNull();
  expect(low).toEqual(stageRegions(ask({ width: 1000, height: 460, map: usual })));
  expect(low.map!.x).toBe(low.canvas.x + low.canvas.width + CARD_GAP);
});

test("phones and small windows: the map and the panels are sheets, and the canvas is everything", () => {
  const got = stageRegions(ask({ width: 390, height: 700, side: false, panel: panel("talk"), map: usual }));
  expect(got).toMatchObject({ panel: null, map: null, mapAs: "sheet", canvas: { x: 0, width: 390, height: 700 } });
});

test("dragging a panel's edge changes the canvas by the same amount, inside the limits", () => {
  const wide = (width: number | null, expanded = false) => stageRegions(ask({ panel: panel("talk", width, expanded) }));
  expect(wide(500).panel!.width).toBe(500);
  expect(wide(400).canvas.width - wide(500).canvas.width).toBe(100);
  expect(wide(10).panel!.width).toBe(PANEL_SIZE.talk.min);
  const limits = wide(null).panelLimits;
  expect(wide(9999).panel!.width).toBe(limits.max);
  expect(wide(9999).canvas.width).toBe(CANVAS_MIN);
  expect(wide(500, true).panel!.width).toBe(limits.max);
});

test("what floats over the bar is centred on the canvas and never wider or taller than it", () => {
  const { canvas } = stageRegions(ask({ width: 1000, panel: panel("app"), map: usual }));
  const box = overBar(canvas, 352);
  expect(box.left + box.width / 2).toBeCloseTo(canvas.width / 2, 0);
  expect(overBar(canvas, 5000).width).toBe(canvas.width - 16);
});

test("widths are remembered per person, and nonsense in storage is ignored", () => {
  const kept = new Map<string, string>();
  const storage = {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, v: string) => void kept.set(key, v),
  };
  saveWidths("ana", { talk: 410, map: 500 }, storage);
  expect(readWidths("ana", storage)).toEqual({ talk: 410, map: 500 });
  expect(readWidths("budi", storage)).toEqual({});
  kept.set("plaza-lobby:budi:widths", `{"talk":"wide","app":-3,"work":600}`);
  expect(readWidths("budi", storage)).toEqual({ work: 600 });
  kept.set("plaza-lobby:budi:widths", "{");
  expect(readWidths("budi", storage)).toEqual({});
  saveWidths(null, { talk: 1 }, storage);
  expect(readWidths(null, storage)).toEqual({});
});
