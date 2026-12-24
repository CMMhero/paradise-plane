import { afterEach, describe, expect, test } from "vite-plus/test";
import {
  dismissGone,
  GONE_MS,
  nextWatched,
  startWatch,
  stopWatch,
  watchedAt,
  watchGone,
  watchNow,
} from "./camera-watch";
import {
  cinemaNow,
  cinemaState,
  closeCamera,
  DEFAULT_CHOICES,
  enterCinema,
  leaveCinema,
  panPush,
  parseChoices,
  pressPanKey,
  releasePanKey,
  setDrift,
} from "./cinema";
import {
  canvasFor,
  cinemaFileName,
  clipScale,
  clipType,
  FRAMES,
  frameRect,
  PICTURE_CAPS,
  pictureScale,
} from "./cinema-frame";

afterEach(() => {
  leaveCinema();
  stopWatch("asked");
  dismissGone();
});

describe("Esc, once nothing is open over the room", () => {
  test("leaves cinematic mode, then brings the camera back, then it is full screen's turn", () => {
    startWatch("ana", "Ana");
    enterCinema();
    setDrift(true);
    expect(closeCamera()).toBe(true);
    expect(cinemaNow()).toBeNull();
    expect(cinemaState().drift).toBe(false);
    expect(watchNow()?.sub).toBe("ana");
    expect(closeCamera()).toBe(true);
    expect(watchNow()).toBeNull();
    expect(closeCamera()).toBe(false);
  });
});

describe("the choices", () => {
  test("read back over the defaults, dropping what they do not know", () => {
    expect(parseChoices(null)).toEqual(DEFAULT_CHOICES);
    expect(parseChoices("{oops")).toEqual(DEFAULT_CHOICES);
    expect(parseChoices('{"tags":true,"frame":"tall","smooth":"yes","other":1}')).toEqual({
      ...DEFAULT_CHOICES,
      tags: true,
      frame: "tall",
    });
    expect(parseChoices('{"frame":"4:3"}').frame).toBe("off");
  });
});

describe("the arrow keys", () => {
  test("move the camera only while it is free in cinematic mode; W A S D never does", () => {
    expect(pressPanKey("arrowleft", true)).toBe(false);
    enterCinema();
    expect(pressPanKey("arrowleft", false)).toBe(false);
    expect(pressPanKey("a", true)).toBe(false);
    expect(pressPanKey("arrowleft", true)).toBe(true);
    expect(pressPanKey("arrowup", true)).toBe(true);
    expect(panPush()).toEqual({ x: -1, y: -1 });
    releasePanKey("arrowup");
    expect(panPush()).toEqual({ x: -1, y: 0 });
    leaveCinema();
    expect(panPush()).toEqual({ x: 0, y: 0 });
  });
});

describe("watching someone", () => {
  test("holds their last place through a short gap, then says they left", () => {
    startWatch("ana", "Ana", 0);
    expect(watchedAt({ x: 5, y: 6 }, 100)).toEqual({ x: 5, y: 6 });
    expect(watchedAt(null, 100 + GONE_MS - 1)).toEqual({ x: 5, y: 6 });
    expect(watchedAt(null, 100 + GONE_MS)).toBeNull();
    expect(watchNow()).toBeNull();
    expect(watchGone()).toMatchObject({ sub: "ana", name: "Ana" });
    // Your own stop makes no offer to go after them.
    startWatch("ana", "Ana");
    stopWatch("moved");
    expect(watchGone()).toBeNull();
  });

  test("next and previous go round you and everyone by name", () => {
    const people = [
      { sub: "2", name: "Budi" },
      { sub: "1", name: "Ana" },
    ];
    expect(nextWatched(people, null, 1)?.name).toBe("Ana");
    expect(nextWatched(people, "1", 1)?.name).toBe("Budi");
    expect(nextWatched(people, "2", 1)).toBeNull();
    expect(nextWatched(people, null, -1)?.name).toBe("Budi");
    // Whoever it was on has gone: from you.
    expect(nextWatched(people, "9", 1)?.name).toBe("Ana");
    expect(nextWatched([], null, 1)).toBeNull();
  });
});

describe("the frame", () => {
  test("is the largest of its shape, in the middle", () => {
    const stages = [
      { width: 1280, height: 800 },
      { width: 412, height: 839 },
      { width: 839, height: 412 },
    ];
    for (const stage of stages)
      for (const { id, ratio } of FRAMES) {
        const rect = frameRect(stage, id);
        expect(rect.w === stage.width || rect.h === stage.height).toBe(true);
        expect(rect.w).toBeLessThanOrEqual(stage.width);
        expect(rect.h).toBeLessThanOrEqual(stage.height);
        expect(Math.abs(stage.width - rect.w - 2 * rect.x)).toBeLessThanOrEqual(1);
        if (ratio) expect(Math.abs(rect.w / rect.h / ratio - 1)).toBeLessThan(0.01);
      }
  });

  test("a picture has the screen's own pixels, twice them when asked, never more than a canvas takes", () => {
    expect(pictureScale({ w: 1280, h: 800 }, 2, 1)).toBe(2);
    expect(pictureScale({ w: 1280, h: 800 }, 1, 2)).toBe(2);
    const big = pictureScale({ w: 2560, h: 1440 }, 2, 2);
    const size = canvasFor({ w: 2560, h: 1440 }, big);
    expect(size.width * size.height).toBeLessThanOrEqual(PICTURE_CAPS.pixels * 1.001);
  });

  test("a clip is full HD at most, with even sides, in a type the browser records", () => {
    const rect = { w: 451, h: 801 };
    const size = canvasFor(rect, clipScale(rect, 3), true);
    expect(size.height).toBeLessThanOrEqual(1920);
    expect(size.width % 2).toBe(0);
    expect(size.height % 2).toBe(0);
    expect(clipType((type) => type.startsWith("video/webm"))).toBe("video/webm;codecs=vp9");
    expect(clipType(() => false)).toBeNull();
    const when = new Date(2026, 11, 24, 9, 5, 7);
    expect(cinemaFileName("video/mp4", when)).toBe("plaza-lobby-2026-12-24-0905-07.mp4");
    expect(cinemaFileName("image/png", when)).toBe("plaza-lobby-2026-12-24-0905-07.png");
  });
});
