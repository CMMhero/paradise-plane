import { DEFAULT_HOME, HOME_MAX_TILES, overlaps, readingOrder, reflow, type LayoutTile } from "@plaza/contracts";
import { describe, expect, test } from "vite-plus/test";
import { isPinned, togglePin } from "./home-api";
import { addWidget, applyOp, applyPhoneOp, displayBounds, heightsFor, HOME_BOUNDS, tidyBoard } from "./layout";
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

  test("resizing takes any size in the widget's range, in whole cells", () => {
    const grown = applyOp(home, { kind: "resize", id: "k", w: 4, h: 4 }, HOME_BOUNDS)!;
    expect(grown.find((t) => t.id === "k")).toMatchObject({ w: 4, h: 4 });
    const odd = applyOp(home, { kind: "resize", id: "a", w: 3, h: 1 }, HOME_BOUNDS)!;
    expect(odd.find((t) => t.id === "a")).toMatchObject({ w: 3, h: 1 });
    const tall = applyOp(home, { kind: "resize", id: "a", w: 1, h: 3 }, HOME_BOUNDS)!;
    expect(tall.find((t) => t.id === "a")).toMatchObject({ w: 1, h: 3 });
    // A drag that ends between cells snaps to the nearest whole one; past the range it stops at the edge.
    expect(
      applyOp(home, { kind: "resize", id: "a", w: 2.4, h: 9 }, HOME_BOUNDS)!.find((t) => t.id === "a"),
    ).toMatchObject({
      w: 2,
      h: 4,
    });
    expect(applyOp(home, { kind: "resize", id: "a", w: 2, h: 1 }, HOME_BOUNDS)).toBeNull();
  });

  test("Shift+arrows step one cell at a time and stop at the range", () => {
    const step = (tiles: LayoutTile[], id: string, direction: "left" | "right" | "up" | "down") =>
      applyOp(tiles, { kind: "step", id, direction }, HOME_BOUNDS);
    expect(step(home, "b", "down")!.find((t) => t.id === "b")).toMatchObject({ w: 2, h: 2 });
    expect(step(home, "a", "right")!.find((t) => t.id === "a")).toMatchObject({ w: 3, h: 1 });
    expect(step(home, "a", "up")).toBeNull();
    const narrow = step(home, "a", "left")!;
    expect(narrow.find((t) => t.id === "a")).toMatchObject({ w: 1, h: 1 });
    expect(step(narrow, "a", "left")).toBeNull();
  });

  test("growing a tile pushes the tiles it lands on down, never overlapping", () => {
    const grown = applyOp(home, { kind: "resize", id: "a", w: 2, h: 2 }, HOME_BOUNDS)!;
    expect(grown.find((t) => t.id === "a")).toMatchObject({ x: 0, y: 0, w: 2, h: 2 });
    expect(grown.find((t) => t.id === "k")).toMatchObject({ y: 2 });
    for (const x of grown) for (const y of grown) if (x !== y) expect(overlaps(x, y)).toBe(false);
  });

  test("making a tile on the last column wider slides it back onto the grid", () => {
    const board = [tile("c", "clock", 3, 0, 1, 1)];
    expect(applyOp(board, { kind: "resize", id: "c", w: 2, h: 1 }, HOME_BOUNDS)![0]).toMatchObject({ x: 2, w: 2 });
    const display = displayBounds({ cols: 4, rows: 3 });
    expect(
      applyOp([tile("c", "clock", 0, 2, 1, 1)], { kind: "resize", id: "c", w: 1, h: 2 }, display)![0],
    ).toMatchObject({
      y: 1,
      h: 2,
    });
  });

  test("a host widget can't shrink below its minimum", () => {
    const board = [tile("r", "host:recents", 0, 0, 2, 2)];
    expect(applyOp(board, { kind: "resize", id: "r", w: 1, h: 1 }, HOME_BOUNDS)).toBeNull();
    expect(applyOp(board, { kind: "resize", id: "r", w: 3, h: 1 }, HOME_BOUNDS)![0]).toMatchObject({ w: 3, h: 2 });
  });

  test("removing a tile closes the gap", () => {
    const left = applyOp(home, { kind: "remove", id: "a" }, HOME_BOUNDS)!;
    expect(left.find((t) => t.id === "k")).toMatchObject({ x: 0, y: 1 });
    expect(applyOp(left, { kind: "remove", id: "b" }, HOME_BOUNDS)!.find((t) => t.id === "k")).toMatchObject({ y: 0 });
  });

  test("removing a tile fills the hole with a later tile that fits, not just by floating up", () => {
    const board = [
      tile("a", "clock", 0, 0, 1, 1),
      tile("b", "kanban", 1, 0, 3, 2),
      tile("c", "timer", 0, 1, 1, 1),
      tile("d", "weather", 0, 2, 1, 1),
    ];
    const left = applyOp(board, { kind: "remove", id: "c" }, HOME_BOUNDS)!;
    expect(left.find((t) => t.id === "d")).toMatchObject({ x: 0, y: 1 });
  });

  test("Tidy packs a display's holes and says when there is nothing to do", () => {
    const display = displayBounds({ cols: 4, rows: 3 });
    const holes = [tile("c", "clock", 2, 0, 2, 1), tile("w", "weather", 0, 2, 1, 1)];
    const tidied = tidyBoard(holes, display)!;
    expect(tidied.map(({ id, x, y }) => [id, x, y])).toEqual([
      ["c", 0, 0],
      ["w", 2, 0],
    ]);
    expect(tidyBoard(tidied, display)).toBeNull();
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

  test("the height stepper changes the height and keeps the width", () => {
    expect(heightsFor("streak", HOME_BOUNDS)).toEqual([1, 2, 3, 4]);
    expect(heightsFor("host:recents", HOME_BOUNDS)).toEqual([2, 3, 4]);
    const tall = applyPhoneOp(home, { kind: "resize", id: "b", w: 2, h: 3 }, HOME_BOUNDS, 2)!;
    expect(tall.find((t) => t.id === "b")).toMatchObject({ w: 2, h: 3 });
    expect(
      applyPhoneOp(home, { kind: "step", id: "b", direction: "down" }, HOME_BOUNDS, 2)!.find((t) => t.id === "b"),
    ).toMatchObject({
      w: 2,
      h: 2,
    });
    expect(applyPhoneOp(home, { kind: "resize", id: "b", w: 2, h: 5 }, HOME_BOUNDS, 2)).toBeNull();
  });

  test("the phone view folds four columns into two with no hole a later tile could fill", () => {
    const board = [
      tile("big", "kanban", 0, 0, 3, 1),
      tile("one", "clock", 3, 0, 1, 1),
      tile("wide", "stats", 0, 1, 2, 1),
      tile("two", "timer", 2, 1, 1, 1),
    ];
    const phone = reflow(board, 2);
    expect(phone.map(({ id, x, y, w }) => [id, x, y, w])).toEqual([
      ["big", 0, 0, 2],
      ["one", 0, 1, 1],
      ["wide", 0, 2, 2],
      ["two", 1, 1, 1],
    ]);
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
    expect(widgetForPage("/collection", "awards", all)).toBe("badges");
    expect(widgetForPage("/collection", null, all)).toBe("daily_pack");
    expect(widgetForPage("/focus", "stickies", all)).toBe("host:my_stickies");
    expect(widgetForPage("/games", null, (f) => f !== "games")).toBe("games");
    expect(widgetForPage("/sap-lab/daily", null, all)).toBe("games");
    expect(widgetForPage("/radio", null, (f) => f !== "radio")).toBeNull();
    expect(widgetForPage("/", null, all)).toBeNull();
    expect(widgetForPage("/display", null, all)).toBeNull();
  });
});
