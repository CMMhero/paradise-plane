/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: buang pemberitahuan dengan usapan
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { describe, expect, test, vi } from "vite-plus/test";
import { createAwayStack, flightMs, followed, springBack, swipeAxis, thrown, type SwipeWay } from "./swipe-away";

const TOP: SwipeWay[] = ["up", "left", "right"];
const CORNER: SwipeWay[] = ["right", "down"];

describe("which way a drag goes", () => {
  test("a shaky click is no drag", () => expect(swipeAxis(3, 4, TOP)).toBeNull());
  test("the longer side wins", () => {
    expect(swipeAxis(12, 5, TOP)).toBe("x");
    expect(swipeAxis(-5, -12, TOP)).toBe("y");
  });
  test("a row that only goes left leaves up and down to the page", () =>
    expect(swipeAxis(2, 20, ["left"])).toBe("none"));
});

describe("following the finger", () => {
  test("one to one the ways it can leave", () => {
    expect(followed("y", -80, TOP)).toBe(-80);
    expect(followed("x", 80, CORNER)).toBe(80);
  });
  test("on a rubber band the other way, however far", () => {
    expect(followed("y", 40, TOP)).toBeGreaterThan(5);
    expect(followed("y", 4000, TOP)).toBeLessThan(28);
    expect(followed("x", -4000, CORNER)).toBeGreaterThan(-28);
  });
});

describe("letting go", () => {
  test("early and slow: back", () => expect(thrown("x", 30, 0.1, 350, TOP)).toBeNull());
  test("far enough, without any speed: gone", () => expect(thrown("x", -100, 0, 350, TOP)).toBe("left"));
  test("a small card needs a part of itself only", () => expect(thrown("y", -28, 0, 64, TOP)).toBe("up"));
  test("a flick: gone", () => expect(thrown("x", 20, 0.8, 350, CORNER)).toBe("right"));
  test("a twitch is no flick", () => expect(thrown("x", 8, 2, 350, CORNER)).toBeNull());
  test("taken back at the end: back", () => expect(thrown("x", 150, -0.4, 350, CORNER)).toBeNull());
  test("a way it cannot leave: back", () => {
    expect(thrown("x", -300, -3, 350, CORNER)).toBeNull();
    expect(thrown("y", 300, 3, 64, TOP)).toBeNull();
  });
});

test("a harder throw is a shorter flight, inside limits", () => {
  expect(flightMs(300, 2)).toBeLessThan(flightMs(300, 1.2));
  expect(flightMs(300, 50)).toBe(110);
  expect(flightMs(3000, 0)).toBe(280);
});

describe("the way back", () => {
  test("starts where it is and ends at home", () => {
    const path = springBack(60, 0);
    expect(path[0]).toBe(60);
    expect(path.at(-1)).toBe(0);
    expect(path.length).toBeLessThan(40);
    // Hardly past home: soft, not a bounce.
    expect(Math.min(...path)).toBeGreaterThan(-4);
  });
  test("keeps the speed of the hand at first", () => expect(springBack(20, 0.6)[1]).toBeGreaterThan(20));
});

test("clear all takes the newest first, and the count follows", () => {
  vi.useFakeTimers();
  const stack = createAwayStack();
  const heard = vi.fn();
  stack.subscribe(heard);
  const gone: string[] = [];
  const drop = ["a", "b", "c"].map((name) => stack.add(() => gone.push(name)));
  expect(stack.count()).toBe(3);
  stack.clear();
  vi.runAllTimers();
  expect(gone).toEqual(["c", "b", "a"]);
  drop.forEach((off) => off());
  expect(stack.count()).toBe(0);
  expect(heard).toHaveBeenCalledTimes(6);
  vi.useRealTimers();
});
