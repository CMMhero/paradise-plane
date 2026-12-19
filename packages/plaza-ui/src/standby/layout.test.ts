import { DEFAULT_HOME, HOME_MAX_TILES, readingOrder, reflow, type LayoutTile } from "@plaza/contracts";
import { describe, expect, test } from "vite-plus/test";
import { isPinned, togglePin } from "./home-api";
import { addWidget, applyOp, applyPhoneOp, displayBounds, heightsFor, HOME_BOUNDS } from "./layout";
import { widgetForPage } from "./pin-button";

const tile = (id: string, widget: LayoutTile["widget"], x: number, y: number, w: number, h: number): LayoutTile => ({
  id,
  widget,
  x,
  y,
  w,
  h,
  options: {},
});
const order = (tiles: readonly LayoutTile[] | null) => tiles && readingOrder(tiles).map((t) => t.id);

describe("editing a Home", () => {
  const home = [tile("a", "stats", 0, 0, 2, 1), tile("b", "streak", 2, 0, 2, 1), tile("k", "kanban", 0, 1, 4, 2)];

  test("Arrow down moves a tile past the one below it, and back up", () => {
    const down = applyOp(home, { kind: "nudge", id: "a", direction: "down" }, HOME_BOUNDS);
    expect(order(down)).toEqual(["b", "a", "k"]);
    expect(order(applyOp(down!, { kind: "nudge", id: "a", direction: "up" }, HOME_BOUNDS))).toEqual(["a", "b", "k"]);
  });

  test("dragging a tile down onto a wider one puts it after that tile", () => {
    const moved = applyOp(home, { kind: "move", id: "a", x: 0, y: 1 }, HOME_BOUNDS);
    expect(order(moved)).toEqual(["b", "k", "a"]);
  });

  test("resizing snaps to a size the widget allows", () => {
    const grown = applyOp(home, { kind: "resize", id: "k", w: 4, h: 4 }, HOME_BOUNDS)!;
    expect(grown.find((t) => t.id === "k")).toMatchObject({ w: 4, h: 4 });
    const odd = applyOp(home, { kind: "resize", id: "a", w: 3, h: 1 }, HOME_BOUNDS)!;
    expect(odd.find((t) => t.id === "a")).toMatchObject({ w: 4, h: 1 });
    expect(
      applyOp(home, { kind: "step", id: "b", direction: "down" }, HOME_BOUNDS)!.find((t) => t.id === "b"),
    ).toMatchObject({ w: 2, h: 2 });
  });

  test("removing a tile closes the gap", () => {
    const left = applyOp(home, { kind: "remove", id: "a" }, HOME_BOUNDS)!;
    expect(left.find((t) => t.id === "k")).toMatchObject({ x: 0, y: 1 });
    expect(applyOp(left, { kind: "remove", id: "b" }, HOME_BOUNDS)!.find((t) => t.id === "k")).toMatchObject({ y: 0 });
  });

  test("adding a widget puts it in the first free spot at its default size", () => {
    const added = addWidget(home, "focus", HOME_BOUNDS)!;
    expect(added.find((t) => t.widget === "focus")).toMatchObject({ x: 0, y: 3, w: 2, h: 1 });
    expect(
      addWidget(added, "focus", HOME_BOUNDS)!
        .filter((t) => t.widget === "focus")
        .map((t) => t.id),
    ).toEqual(["focus", "focus-2"]);
  });

  test("a drag moves as few tiles as it can: a small tile it lands on drops one row instead of crossing the board", () => {
    const board = [tile("c", "clock", 0, 0, 2, 1), tile("t", "timer", 2, 0, 1, 1)];
    const moved = applyOp(board, { kind: "move", id: "c", x: 1, y: 0 }, displayBounds({ cols: 4, rows: 3 }))!;
    expect(moved.find((t) => t.id === "c")).toMatchObject({ x: 1, y: 0 });
    expect(moved.find((t) => t.id === "t")).toMatchObject({ x: 2, y: 1 });
  });

  test("a full display refuses a new widget", () => {
    const full = [tile("c", "clock", 0, 0, 2, 2), tile("d", "calendar", 2, 0, 2, 2)];
    expect(addWidget(full, "timer", displayBounds({ cols: 4, rows: 2 }))).toBeNull();
    expect(addWidget(full, "timer", displayBounds({ cols: 4, rows: 3 }))).not.toBeNull();
  });
});

describe("editing a Home on a phone", () => {
  const home = [tile("a", "stats", 0, 0, 2, 1), tile("b", "streak", 2, 0, 2, 1), tile("k", "kanban", 0, 1, 4, 2)];

  test("dragging onto another tile in the two-column view takes its place in the saved layout", () => {
    const phone = reflow(home, 2);
    const kanban = phone.find((t) => t.id === "k")!;
    const moved = applyPhoneOp(home, { kind: "move", id: "a", x: kanban.x, y: kanban.y }, HOME_BOUNDS, 2);
    expect(order(moved)).toEqual(["b", "k", "a"]);
    expect(order(reflow(moved!, 2))).toEqual(["b", "k", "a"]);
  });

  test("height presets change the height and keep the width", () => {
    expect(heightsFor("streak", 4)).toEqual([1, 2]);
    const tall = applyPhoneOp(home, { kind: "resize", id: "b", w: 2, h: 2 }, HOME_BOUNDS, 2)!;
    expect(tall.find((t) => t.id === "b")).toMatchObject({ w: 2, h: 2 });
    expect(applyPhoneOp(home, { kind: "resize", id: "b", w: 2, h: 3 }, HOME_BOUNDS, 2)).toBeNull();
  });
});

describe("pinning", () => {
  test("pinning adds a tile and pinning again takes every tile of it off", () => {
    expect(isPinned(DEFAULT_HOME, "lobby")).toBe(false);
    const pinned = togglePin(DEFAULT_HOME, "lobby")!;
    expect(isPinned(pinned, "lobby")).toBe(true);
    expect(togglePin(pinned, "lobby")!.tiles.map((t) => t.widget)).toEqual(DEFAULT_HOME.tiles.map((t) => t.widget));
  });

  test("a full Home can't take another pin", () => {
    const full = {
      tiles: Array.from({ length: HOME_MAX_TILES }, (_, i) => tile(`c${i}`, "clock", 0, i, 1, 1)),
    };
    expect(togglePin(full, "radio")).toBeNull();
  });

  test("each page pins its own widget, the default tab stands for the page, and switched-off widgets pin nothing", () => {
    const all = () => true;
    expect(widgetForPage("/arena", null, all)).toBe("xp");
    expect(widgetForPage("/arena", "badges", all)).toBe("badges");
    expect(widgetForPage("/focus", "stickies", all)).toBe("host:my_stickies");
    expect(widgetForPage("/games", null, (f) => f !== "games")).toBe("sap");
    expect(widgetForPage("/radio", null, (f) => f !== "radio")).toBeNull();
    expect(widgetForPage("/", null, all)).toBeNull();
    expect(widgetForPage("/display", null, all)).toBeNull();
  });
});
