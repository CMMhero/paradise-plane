import { LOBBY_ROOMS, SEASON_IDS } from "@plaza/contracts";
import { afterEach, describe, expect, test, vi } from "vite-plus/test";
import { drawSeasonOverlay, paintSeasonDecor, SEASON_DECOR, seasonArt } from "./season-decor";

/** A 2D context that records fills; its pixels read as one flat colour, so every spot is bare. */
function fakeContext(width: number, height: number) {
  const fills: { x: number; y: number; w: number; h: number; color: string }[] = [];
  const ctx = {
    fillStyle: "",
    globalAlpha: 1,
    fills,
    fillRect(x: number, y: number, w: number, h: number) {
      fills.push({ x, y, w, h, color: String(this.fillStyle) });
    },
    drawImage() {},
    save() {},
    restore() {},
    setTransform() {},
    getImageData: () => ({ width, height, data: new Uint8ClampedArray(width * height * 4) }),
  };
  return ctx;
}

function fakeCanvas() {
  const canvas = {
    width: 0,
    height: 0,
    ctx: null as ReturnType<typeof fakeContext> | null,
    getContext() {
      canvas.ctx ??= fakeContext(canvas.width, canvas.height);
      return canvas.ctx;
    },
  };
  return canvas;
}

const stubDocument = () => vi.stubGlobal("document", { createElement: () => fakeCanvas() });
afterEach(() => vi.unstubAllGlobals());

const room = LOBBY_ROOMS[0]!;
const base = () => {
  const canvas = fakeCanvas();
  canvas.width = Math.ceil(room.size.width / 2);
  canvas.height = Math.ceil(room.size.height / 2);
  return canvas as unknown as HTMLCanvasElement;
};

describe("paintSeasonDecor", () => {
  test("every season paints decor onto a new canvas, never the base", () => {
    stubDocument();
    for (const season of SEASON_IDS) {
      const from = base();
      const out = paintSeasonDecor(room, season, from) as unknown as ReturnType<typeof fakeCanvas>;
      expect(out).not.toBe(from);
      expect(out.width).toBe(from.width);
      expect(out.ctx!.fills.length, season).toBeGreaterThan(20);
    }
  });

  test("no decor lands on a door strip", () => {
    stubDocument();
    const out = paintSeasonDecor(room, "christmas", base()) as unknown as ReturnType<typeof fakeCanvas>;
    const wallBottom = (room.walk.minY - 26) / 2;
    const floorFills = out.ctx!.fills.filter((f) => f.y > wallBottom + 8);
    for (const door of room.doors)
      for (const f of floorFills) {
        const inside = f.x * 2 >= door.x && f.x * 2 < door.x + door.w && f.y * 2 >= door.y - 40;
        expect(inside).toBe(false);
      }
  });

  test("seasonArt caches per room and season", () => {
    stubDocument();
    const a = seasonArt(room, "halloween", base());
    expect(seasonArt(room, "halloween", base())).toBe(a);
    expect(seasonArt(room, "easter", base())).not.toBe(a);
  });

  test("Iduladha decor has no animal props", () => {
    expect(SEASON_DECOR.iduladha.particles).toBeNull();
    expect(SEASON_DECOR.iduladha.scatter).toBeNull();
  });
});

describe("drawSeasonOverlay", () => {
  const frame = { width: 1600, height: 900, now: 5000, dpr: 2 };

  test("reduced motion draws only the tint", () => {
    const ctx = fakeContext(1, 1);
    drawSeasonOverlay(ctx as unknown as CanvasRenderingContext2D, {
      ...frame,
      season: "halloween",
      reducedMotion: true,
    });
    expect(ctx.fills).toHaveLength(1);
    const plain = fakeContext(1, 1);
    drawSeasonOverlay(plain as unknown as CanvasRenderingContext2D, {
      ...frame,
      season: "easter",
      reducedMotion: true,
    });
    expect(plain.fills).toHaveLength(0);
  });

  test("particles move with time and stay within a small budget", () => {
    const at = (now: number) => {
      const ctx = fakeContext(1, 1);
      drawSeasonOverlay(ctx as unknown as CanvasRenderingContext2D, {
        ...frame,
        now,
        season: "christmas",
        reducedMotion: false,
      });
      return ctx.fills;
    };
    const a = at(1000);
    expect(a.length).toBeGreaterThan(5);
    expect(a.length).toBeLessThanOrEqual(1 + 70 * 4);
    expect(at(2000)).not.toEqual(a);
  });
});
