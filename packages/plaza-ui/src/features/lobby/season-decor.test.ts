import { LOBBY_ROOMS, privateRoom, SEASON_IDS, type LobbyRoomDef } from "@plaza/contracts";
import { afterEach, describe, expect, test, vi } from "vite-plus/test";
import { roomFootprints } from "./room-art";
import {
  decorIn,
  drawSeasonLight,
  drawSeasonLive,
  drawSeasonOverlay,
  MAX_PARTICLES,
  paintSeasonDecor,
  SEASON_DECOR,
  seasonArt,
  seasonIn,
  seasonPlan,
  type Placed,
} from "./season-decor";
import { PROPS, type Box, type PropDef } from "./season-props";

/** A 2D context that accepts every call and counts the fills. */
function fakeContext() {
  const calls = { fill: 0, fillRect: 0, drawImage: 0 };
  const gradient = { addColorStop() {} };
  const target: Record<string, unknown> = {
    calls,
    fillStyle: "",
    strokeStyle: "",
    globalAlpha: 1,
    globalCompositeOperation: "source-over",
    lineWidth: 1,
    createLinearGradient: () => gradient,
    createRadialGradient: () => gradient,
    fill: () => calls.fill++,
    fillRect: () => calls.fillRect++,
    drawImage: () => calls.drawImage++,
  };
  return new Proxy(target, {
    get: (t, key: string) => (key in t ? t[key] : () => {}),
    set: (t, key: string, value) => {
      t[key] = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D & { calls: typeof calls };
}

function fakeCanvas() {
  const canvas = {
    width: 0,
    height: 0,
    ctx: null as ReturnType<typeof fakeContext> | null,
    getContext() {
      canvas.ctx ??= fakeContext();
      return canvas.ctx;
    },
  };
  return canvas;
}

const stubDocument = () => vi.stubGlobal("document", { createElement: () => fakeCanvas() });
afterEach(() => vi.unstubAllGlobals());

const base = (room: LobbyRoomDef) => {
  const canvas = fakeCanvas();
  canvas.width = Math.ceil(room.size.width / 2);
  canvas.height = Math.ceil(room.size.height / 2);
  return canvas as unknown as HTMLCanvasElement;
};

const overlaps = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const boundsOf = (it: Placed): Box => {
  const b = (PROPS[it.prop] as PropDef).bounds;
  return { x: it.x + b.x * it.s, y: it.y + b.y * it.s, w: b.w * it.s, h: b.h * it.s };
};
const footOf = (it: Placed): Box => {
  const def = PROPS[it.prop] as PropDef;
  const f = def.foot ?? def.bounds;
  return { x: it.x + f.x * it.s, y: it.y + f.y * it.s, w: f.w * it.s, h: f.h * it.s };
};

describe("seasonPlan", { timeout: 120_000 }, () => {
  test("every room and season: decor never covers furniture, objects, doors or the ways people walk", () => {
    for (const room of LOBBY_ROOMS) {
      // Long thin bands (wall trims, kerbs) are the room itself, as in the plan.
      const furniture = roomFootprints(room).filter(
        (c) => c.w * c.h < room.size.width * room.size.height * 0.2 && !(c.w > room.size.width * 0.5 && c.h < 16),
      );
      for (const season of SEASON_IDS) {
        const plan = seasonPlan(room, season);
        for (const it of plan.items) {
          const box = boundsOf(it);
          const where = `${room.id} ${season} ${it.prop}`;
          expect(
            furniture.some((f) => overlaps(f, box)),
            where,
          ).toBe(false);
          expect(
            room.objects.some((o) => overlaps(o, box)),
            where,
          ).toBe(false);
          expect(box.x >= 0 && box.x + box.w <= room.size.width, where).toBe(true);
          // Floor props and scatter keep off door ways, seats, use spots and the spawn.
          if (it.y > room.walk.minY - 26)
            expect(
              plan.clear.some((c) => overlaps(c, footOf(it))),
              where,
            ).toBe(false);
        }
      }
    }
  });

  test("every room but the musholla and the restrooms gets some decor for every season, new rooms included", () => {
    for (const room of LOBBY_ROOMS.filter(({ id }) => id !== "musholla" && !privateRoom(id)))
      for (const season of SEASON_IDS) {
        const plan = seasonPlan(room, season);
        expect(plan.items.length + plan.swags.length, `${room.id} ${season}`).toBeGreaterThan(0);
      }
  });

  test("the main lobby's tree stands by the glass front, off the stairs' floor, and only at Christmas", () => {
    const room = LOBBY_ROOMS.find(({ id }) => id === "hallway")!;
    const stairs = { x: 14, y: 566, w: 530, h: 170 };
    for (const season of SEASON_IDS) {
      const plan = seasonPlan(room, season);
      const trees = plan.items.filter(({ prop }) => prop === "tree");
      expect(trees, season).toHaveLength(season === "christmas" ? 1 : 0);
      for (const tree of trees) {
        expect(tree).toMatchObject({ x: 780, y: 729, variant: 1 });
        expect(overlaps(boundsOf(tree), stairs)).toBe(false);
      }
      // Every floor prop of the season still finds its place.
      for (const prop of new Set(decorIn(room, season).stand))
        expect(plan.items.filter((it) => it.prop === prop).length, `${season} ${prop}`).toBeGreaterThan(0);
    }
  });

  test("the same room and season always plan the same", () => {
    const room = LOBBY_ROOMS[1]!;
    const a = JSON.stringify(seasonPlan(room, "imlek"));
    // A fresh copy of the room skips the cache and plans again.
    expect(JSON.stringify(seasonPlan({ ...room, layout: room.layout + 1000 }, "imlek"))).toBe(a);
  });

  test("Iduladha decor has no animal props", () => {
    expect(SEASON_DECOR.iduladha.particles).toBeNull();
    expect(SEASON_DECOR.iduladha.scatter).toBeNull();
  });

  test("no snow: Jakarta has none indoors", () => {
    for (const season of SEASON_IDS) expect(SEASON_DECOR[season].particles?.kind).not.toBe("snow");
  });
});

describe("paintSeasonDecor", () => {
  test("every season paints decor onto a new canvas, never the base", () => {
    stubDocument();
    const room = LOBBY_ROOMS[1]!;
    for (const season of SEASON_IDS) {
      const from = base(room);
      const out = paintSeasonDecor(room, season, from) as unknown as ReturnType<typeof fakeCanvas>;
      expect(out).not.toBe(from);
      expect(out.width).toBe(from.width);
      // More furniture and wall things leave less room for decor; it only has to paint something real.
      // Its soft shadows are sprites (light-cast.ts), so copies count too.
      expect(out.ctx!.calls.fill + out.ctx!.calls.drawImage, season).toBeGreaterThanOrEqual(12);
    }
  });

  test("seasonArt caches per room and season", () => {
    stubDocument();
    const room = LOBBY_ROOMS[0]!;
    const a = seasonArt(room, "halloween", base(room));
    expect(seasonArt(room, "halloween", base(room))).toBe(a);
    expect(seasonArt(room, "easter", base(room))).not.toBe(a);
  });
});

describe("the musholla keeps only its own days", () => {
  const room = LOBBY_ROOMS.find(({ id }) => id === "musholla")!;
  const own = ["ramadan", "lebaran", "iduladha"];
  for (const season of SEASON_IDS)
    test(season, () => {
      stubDocument();
      const belongs = own.includes(season);
      expect(seasonIn(room, season)).toBe(belongs ? season : null);
      const plan = seasonPlan(room, season);
      expect(plan.swags.length + plan.webs.length).toBe(0);
      for (const it of plan.items) expect(["fanous", "crescentStar", "floorLantern"]).toContain(it.prop);
      expect(plan.items.length > 0).toBe(belongs);
      expect(plan.items.length).toBeLessThanOrEqual(3);
      const decor = decorIn(room, season);
      expect([decor.particles, decor.tint, decor.windows ?? null, decor.banner]).toEqual([null, null, null, null]);

      // Painted still, live, lit and drifting: nothing reaches the canvas on the other days.
      const from = base(room);
      expect(paintSeasonDecor(room, season, from) === from).toBe(!belongs);
      const ctx = fakeContext();
      const frame = {
        room,
        season,
        now: Date.UTC(2026, 11, 24, 14, 0),
        reducedMotion: false,
        camera: { x: 0, y: 0, scale: 1 },
        view: { width: room.size.width, height: room.size.height },
      };
      drawSeasonOverlay(ctx, { ...frame, width: 1600, height: 900 });
      expect(ctx.calls).toEqual({ fill: 0, fillRect: 0, drawImage: 0 });
      drawSeasonLive(ctx, frame);
      drawSeasonLight(ctx, { ...frame, dark: 1 });
      const drawn = ctx.calls.fill + ctx.calls.fillRect + ctx.calls.drawImage;
      expect(drawn > 0).toBe(belongs);
    });
});

test("nothing ever stands on the fire stairs' landings", () => {
  const stairs = LOBBY_ROOMS.find((room) => room.id === "stairwell")!;
  for (const season of SEASON_IDS) {
    const { stand, scatter } = SEASON_DECOR[season];
    const onFloor = [...stand, scatter?.prop];
    for (const { prop } of seasonPlan(stairs, season).items) expect(onFloor, season).not.toContain(prop);
  }
});

test("the restrooms get a wreath at most", () => {
  for (const room of LOBBY_ROOMS.filter(({ id }) => privateRoom(id)))
    for (const season of SEASON_IDS) {
      const plan = seasonPlan(room, season);
      expect(plan.swags).toHaveLength(0);
      expect(plan.items.length).toBeLessThanOrEqual(season === "christmas" ? 1 : 0);
      for (const it of plan.items) expect(it.prop).toBe("wreath");
      expect(decorIn(room, season).particles).toBeNull();
    }
});

describe("live layer", () => {
  const room = LOBBY_ROOMS[1]!;
  const frame = {
    room,
    now: Date.UTC(2026, 11, 21, 5, 0),
    camera: { x: 0, y: 0, scale: 1 },
    view: { width: room.size.width, height: room.size.height },
  };

  test("moving decor changes with time, and holds still with reduced motion", () => {
    const draw = (now: number, reducedMotion: boolean) => {
      const ctx = fakeContext();
      const transforms: number[] = [];
      const rotate = (a: number) => transforms.push(Math.round(a * 1e6));
      drawSeasonLive(new Proxy(ctx, { get: (t, k) => (k === "rotate" ? rotate : Reflect.get(t, k)) }), {
        ...frame,
        now,
        season: "imlek",
        reducedMotion,
      });
      return transforms;
    };
    expect(draw(frame.now, false)).not.toEqual(draw(frame.now + 700, false));
    expect(draw(frame.now, true)).toEqual(draw(frame.now + 700, true));
  });

  test("light pass draws glows and composes additively", () => {
    const ctx = fakeContext();
    drawSeasonLight(ctx, { ...frame, season: "christmas", reducedMotion: false, dark: 1 });
    expect(ctx.globalCompositeOperation).toBe("source-over");
    expect(ctx.calls.fillRect + ctx.calls.drawImage).toBeGreaterThan(3);
  });

  test("nothing is drawn outside the camera", () => {
    const ctx = fakeContext();
    drawSeasonLive(ctx, {
      ...frame,
      camera: { x: -5000, y: -5000, scale: 1 },
      view: { width: 10, height: 10 },
      season: "imlek",
      reducedMotion: false,
    });
    expect(ctx.calls.fill + ctx.calls.drawImage).toBe(0);
  });
});

describe("drawSeasonOverlay", () => {
  const frame = { room: LOBBY_ROOMS[0]!, width: 1600, height: 900, now: 5000, dpr: 2 };

  test("reduced motion draws no particles", () => {
    const ctx = fakeContext();
    drawSeasonOverlay(ctx, { ...frame, season: "halloween", reducedMotion: true });
    expect(ctx.calls.fill + ctx.calls.fillRect).toBe(0);
  });

  test("particles move with time and stay within the cap", () => {
    const at = (now: number) => {
      const ctx = fakeContext();
      const xs: number[] = [];
      const translate = (x: number) => xs.push(Math.round(x));
      drawSeasonOverlay(new Proxy(ctx, { get: (t, k) => (k === "translate" ? translate : Reflect.get(t, k)) }), {
        ...frame,
        now,
        season: "new-year",
        reducedMotion: false,
      });
      return xs;
    };
    const a = at(1000);
    expect(a.length).toBeGreaterThan(5);
    expect(a.length).toBeLessThanOrEqual(MAX_PARTICLES);
    expect(at(2000)).not.toEqual(a);
  });
});
