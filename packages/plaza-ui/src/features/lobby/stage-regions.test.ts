import { expect, test } from "vite-plus/test";
import {
  MAP_MIN,
  overFree,
  PANEL_SIZE,
  readWidths,
  ROOM_MIN,
  saveWidths,
  STAGE_GAP,
  stageRegions,
  type PanelGroup,
  type Rect,
  type StageAsk,
} from "./stage-regions";
import { BAR_HEIGHT } from "./touch-layout";

const usual = { width: null, expanded: false };
const ask = (over: Partial<StageAsk>): StageAsk => ({
  width: 1440,
  height: 800,
  side: true,
  panel: null,
  map: null,
  ...over,
});
const panel = (group: PanelGroup, width: number | null = null, expanded = false) => ({ group, width, expanded });
const overlap = (a: Rect, b: Rect) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

test("nothing open: the room has the whole stage above the bar", () => {
  const got = stageRegions(ask({}));
  expect(got.panel).toBeNull();
  expect(got.map).toBeNull();
  expect(got.free).toEqual({ x: 0, y: 0, width: 1440, height: 800 - BAR_HEIGHT });
});

test("at every size and with everything open nothing overlaps, the bar stays clear and the room keeps its width", () => {
  for (const width of [900, 960, 1024, 1160, 1280, 1440, 1680, 1920, 2560])
    for (const height of [420, 480, 560, 640, 768, 1000])
      for (const group of ["talk", "app", "work"] as const)
        for (const dragged of [null, 1, 5000])
          for (const expanded of [false, true])
            for (const both of [false, true]) {
              const got = stageRegions(
                ask({
                  width,
                  height,
                  panel: panel(group, dragged, expanded),
                  map: both ? { width: dragged, expanded } : null,
                }),
              );
              const label = `${width}x${height} ${group} ${dragged} ${expanded} ${both} ${got.mapAs}`;
              const boxes = [got.panel, got.map].filter((box): box is Rect => box !== null);
              for (const box of boxes) {
                expect(box.x, label).toBeGreaterThanOrEqual(0);
                expect(box.x + box.width, label).toBeLessThanOrEqual(width - STAGE_GAP);
                expect(box.y + box.height, label).toBeLessThanOrEqual(height - BAR_HEIGHT);
                expect(overlap(box, got.free), label).toBe(false);
              }
              if (got.panel && got.map) expect(overlap(got.panel, got.map), label).toBe(false);
              expect(got.free.width, label).toBeGreaterThanOrEqual(ROOM_MIN);
              expect(got.panel, label).not.toBeNull();
            }
});

test("a wide stage docks the map beside the panel, and opening it does not close or cover the panel", () => {
  const before = stageRegions(ask({ width: 1280, panel: panel("talk") }));
  const after = stageRegions(ask({ width: 1280, panel: panel("talk"), map: usual }));
  expect(after.mapAs).toBe("beside");
  expect(after.panel).toEqual(before.panel);
  expect(after.map!.x + after.map!.width + STAGE_GAP).toBe(after.panel!.x);
  expect(after.map!.width).toBeGreaterThanOrEqual(MAP_MIN);
});

test("a wide panel gives way to the map as far as it can, then they share a column", () => {
  const squeezed = stageRegions(ask({ width: 1440, panel: panel("work"), map: usual }));
  expect(squeezed.mapAs).toBe("beside");
  expect(squeezed.panel!.width).toBeLessThan(PANEL_SIZE.work.start);
  expect(squeezed.panel!.width).toBeGreaterThanOrEqual(PANEL_SIZE.work.min);

  const stacked = stageRegions(ask({ width: 1000, height: 700, panel: panel("talk"), map: usual }));
  expect(stacked.mapAs).toBe("stacked");
  expect(stacked.map!.x).toBe(stacked.panel!.x);
  expect(stacked.map!.y + stacked.map!.height + STAGE_GAP).toBe(stacked.panel!.y);

  // Too low for two: the map covers the stage as a dialog and the panel stays as it was.
  const low = stageRegions(ask({ width: 1000, height: 480, panel: panel("talk"), map: usual }));
  expect(low.mapAs).toBe("dialog");
  expect(low.panel).toEqual(stageRegions(ask({ width: 1000, height: 480, panel: panel("talk") })).panel);
});

test("phones and small windows: the map is a dialog and panels are sheets, as before", () => {
  const got = stageRegions(ask({ width: 390, height: 700, side: false, panel: panel("talk"), map: usual }));
  expect(got).toMatchObject({ panel: null, map: null, mapAs: "dialog", free: { x: 0, width: 390 } });
});

test("a dragged width is kept within the limits, and expanding goes to the widest", () => {
  const wide = (width: number | null, expanded = false) => stageRegions(ask({ panel: panel("talk", width, expanded) }));
  expect(wide(500).panel!.width).toBe(500);
  expect(wide(10).panel!.width).toBe(PANEL_SIZE.talk.min);
  const limits = wide(null).panelLimits;
  expect(wide(9999).panel!.width).toBe(limits.max);
  expect(wide(500, true).panel!.width).toBe(limits.max);
});

test("what floats over the room is centred in the free area and never wider or taller than it", () => {
  const { free } = stageRegions(ask({ width: 1000, panel: panel("app"), map: usual }));
  const box = overFree(free, 352);
  expect(box.left + box.width / 2).toBeCloseTo(free.x + free.width / 2, 0);
  expect(overFree(free, 5000).width).toBe(free.width - STAGE_GAP * 2);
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
