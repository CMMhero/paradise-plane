import { roomById, type ShareState, type WatchState } from "@plaza/contracts";
import { afterEach, describe, expect, test } from "vite-plus/test";
import { TRAINING_TV_BEZEL } from "./room-art-upstairs";
import { noPictureText } from "./share-draw";
import { resetShareStore, setShares } from "./share-store";
import { drawTrainingTv, trainingGlass, trainingTvHandler, trainingTvMode } from "./training-tv";
import { resetWatch, setWatches } from "./watch-store";
import { panelHandlers } from "./world-handlers-panels";

/** The training room's big TV: a share wins the glass, else the video, else the idle card. */

function fakeContext() {
  const texts: string[] = [];
  const rects: { x: number; y: number; w: number; h: number }[] = [];
  const ctx = new Proxy(
    {
      measureText: (text: string) => ({ width: text.length }),
      fillText: (text: string) => texts.push(text),
      fillRect: (x: number, y: number, w: number, h: number) => rects.push({ x, y, w, h }),
      createLinearGradient: () => ({ addColorStop: () => {} }),
    } as Record<string, unknown>,
    {
      get: (target, key: string) => (key in target ? target[key] : () => undefined),
      set: (target, key: string, value) => {
        target[key] = value;
        return true;
      },
    },
  ) as unknown as CanvasRenderingContext2D;
  return { ctx, texts, rects };
}

const training = roomById("training");
const tv = training.objects.find((object) => object.id === "tv-training")!;
const lectern = training.objects.find((object) => object.id === "lectern")!;
const NOW = new Date(2026, 11, 21, 14, 5).getTime();

const share = (patch: Partial<ShareState> = {}): ShareState => ({
  object: "tv-training",
  sid: "s1",
  presenter: "ana",
  presenter_name: "Ana",
  since: 1,
  paused: false,
  viewers: [],
  request: null,
  ...patch,
});
const video = (): WatchState => ({
  object: "tv-training",
  current: { uid: "u1", id: "dQw4w9WgXcQ", start: 0, title: "Valve basics", by: "budi", by_name: "Budi" },
  queue: [],
  playing: true,
  started_at: NOW,
  position: 0,
  votes: [],
  watchers: [],
});

afterEach(() => {
  resetShareStore();
  resetWatch();
});

describe("what the big TV shows", () => {
  test("idle: the room's card with the time and the next session, inside the bezel", () => {
    setShares([], { room: "training", you: "budi", t: NOW, now: NOW });
    expect(trainingTvMode(tv.id)).toBe("idle");
    const { ctx, texts, rects } = fakeContext();
    drawTrainingTv(ctx, tv, NOW);
    expect(texts).toEqual(["Training room", "14:05", "Next session 15:00 · step up to the lectern to present"]);
    const glass = trainingGlass(tv);
    expect(glass).toMatchObject({ x: tv.x + TRAINING_TV_BEZEL, w: tv.w - TRAINING_TV_BEZEL * 2 });
    expect(rects[0]).toEqual({ x: glass.x, y: glass.y, w: glass.w, h: glass.h });
  });

  test("a video the room watches shows when nobody presents; a share takes over the glass", () => {
    setShares([], { room: "training", you: "budi", t: NOW, now: NOW });
    setWatches([video()], NOW, NOW);
    expect(trainingTvMode(tv.id)).toBe("watch");
    const watching = fakeContext();
    drawTrainingTv(watching.ctx, tv, NOW);
    expect(watching.texts.join(" ")).toContain("Valve basics");

    setShares([share()], { room: "training", you: "budi", t: NOW, now: NOW });
    expect(trainingTvMode(tv.id)).toBe("share");
    const live = fakeContext();
    drawTrainingTv(live.ctx, tv, NOW);
    // Not watching yet (no stream): the nudge, the LIVE badge and who presents.
    expect(live.texts).toEqual(["🖥️ Open the screen to watch", "LIVE", "Ana is presenting"]);
  });

  test("someone turned away from a full TV is told so; a paused share says paused", () => {
    const full = Array.from({ length: 12 }, (_, i) => `v${i}`);
    setShares([share({ viewers: full })], { room: "training", you: "late", t: NOW, now: NOW });
    const { ctx, texts } = fakeContext();
    drawTrainingTv(ctx, tv, NOW);
    expect(texts[0]).toBe("Screen full: 12 watching");
    expect(noPictureText({ paused: true, viewers: full }, 12, "late")).toBe("Paused");
    expect(noPictureText({ paused: false, viewers: full }, 12, "v1")).toBe("🖥️ Open the screen to watch");
    expect(noPictureText({ paused: false, viewers: ["a"] }, 8, "late")).toBe("🖥️ Open the screen to watch");
  });
});

describe("the TV and the lectern in the room", () => {
  test("the TV has its own handler (watch or present) and the lectern presents", () => {
    const handlers = panelHandlers();
    expect(handlers["tv:training-display"]).toBe(trainingTvHandler);
    setShares([], { room: "training", you: "budi", t: NOW, now: NOW });
    expect(trainingTvHandler.verb!(tv)).toBe("Watch together or present");
    setShares([share()], { room: "training", you: "budi", t: NOW, now: NOW });
    expect(trainingTvHandler.verb!(tv)).toBe("Watch the presentation");
    expect(lectern.kind).toBe("meetingpodium");
    expect(handlers.meetingpodium.verb()).toBe("Present");
  });
});
