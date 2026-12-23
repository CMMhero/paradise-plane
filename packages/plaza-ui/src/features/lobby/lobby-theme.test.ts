import { LOBBY_THEME_IDS, roomById } from "@plaza/contracts";
import { afterEach, describe, expect, test, vi } from "vite-plus/test";
import {
  currentLobbyTheme,
  drawThemeLive,
  GRADE_FLOOR,
  gradeFloor,
  LIVE_PETALS,
  petalAt,
  setLobbyTheme,
  showLobbyTheme,
  THEME_LOOKS,
} from "./lobby-theme";
import { RoomLayer } from "./room-layer";
import { skyAt, skyBucket, skyHour } from "./sky";
import { currentWeather } from "./weather";

const NOON = Date.UTC(2026, 11, 21, 5, 0);

afterEach(() => {
  showLobbyTheme(false);
  setLobbyTheme("classic");
});

describe("theme looks", () => {
  test.each(LOBBY_THEME_IDS)("%s keeps the room bright enough to read", (id) => {
    expect(gradeFloor(THEME_LOOKS[id])).toBeGreaterThanOrEqual(GRADE_FLOOR);
    for (const step of THEME_LOOKS[id].grade) expect(step.alpha).toBeLessThanOrEqual(0.6);
  });

  test("classic changes nothing", () => {
    expect(THEME_LOOKS.classic).toEqual({ hour: null, weather: null, grade: [], bake: null, live: null });
  });

  test("night pins the sky to night with the lamps on; sunset to golden light", () => {
    showLobbyTheme(true);
    setLobbyTheme("night");
    const night = skyAt(NOON);
    expect(night.isNight).toBe(true);
    expect(night.lampsOn).toBe(true);
    setLobbyTheme("sunset");
    expect(["golden", "dusk"]).toContain(skyAt(NOON).phase);
  });
});

describe("the theme store", () => {
  test("remembers the pick in this browser", () => {
    const kept = new Map<string, string>();
    vi.stubGlobal("window", {
      localStorage: { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => kept.set(k, v) },
    });
    setLobbyTheme("sakura");
    expect(currentLobbyTheme()).toBe("sakura");
    expect(kept.get("plaza:lobby-theme")).toBe("sakura");
    vi.unstubAllGlobals();
  });

  test("pins the sky and weather only while the room is shown", () => {
    setLobbyTheme("rainy");
    expect(skyHour()).toBeNull();
    expect(currentWeather().kind).toBe("clear");
    showLobbyTheme(true);
    expect(skyHour()).toBe(14);
    expect(currentWeather().kind).toBe("rain");
    // The cache key follows the pin, so baked light repaints for it.
    expect(skyBucket(NOON)).toMatch(/^h14:/);
    showLobbyTheme(false);
    expect(skyHour()).toBeNull();
    expect(currentWeather().kind).toBe("clear");
  });
});

describe("the room layer", () => {
  test("repaints once when the theme changes, even in a windowless room", () => {
    let theme: (typeof LOBBY_THEME_IDS)[number] = "classic";
    let builds = 0;
    const layer = new RoomLayer(roomById("server"), {
      theme: () => theme,
      paint: () => {
        builds += 1;
        return { width: 1, height: 1 } as unknown as CanvasImageSource;
      },
    });
    layer.frame(1, NOON);
    layer.frame(1, NOON + 16);
    expect(builds).toBe(1);
    theme = "cyber";
    layer.frame(1, NOON + 32);
    layer.frame(1, NOON + 48);
    expect(builds).toBe(2);
  });
});

describe("falling petals", () => {
  const view = { x: 100, y: 50, w: 800, h: 500 };

  test("stay in and around the view at any time", () => {
    const out = { x: 0, y: 0, turn: 0 };
    for (let i = 0; i < LIVE_PETALS; i++)
      for (const now of [0, 1234, NOON, NOON + 777_777]) {
        petalAt(i, now, view, out);
        expect(out.x).toBeGreaterThanOrEqual(view.x - 20);
        expect(out.x).toBeLessThanOrEqual(view.x + view.w + 20);
        expect(out.y).toBeGreaterThanOrEqual(view.y - 10);
        expect(out.y).toBeLessThanOrEqual(view.y + view.h + 10);
      }
  });

  test("draw a fixed handful, and nothing under reduced motion or in other themes", () => {
    let ellipses = 0;
    const ctx = {
      globalAlpha: 1,
      fillStyle: "",
      beginPath() {},
      moveTo() {},
      ellipse() {
        ellipses += 1;
      },
      fill() {},
    } as unknown as CanvasRenderingContext2D;
    drawThemeLive(ctx, "sakura", view, NOON, true);
    drawThemeLive(ctx, "night", view, NOON, false);
    expect(ellipses).toBe(0);
    drawThemeLive(ctx, "sakura", view, NOON, false);
    expect(ellipses).toBe(LIVE_PETALS);
  });
});
