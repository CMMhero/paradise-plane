import {
  DEFAULT_AVATAR,
  DEFAULT_PHOTO_CONFIG,
  PHOTO_COUNTDOWN_MS,
  PHOTO_SHOT_GAP_MS,
  roomById,
  type PhotoSessionState,
} from "@plaza/contracts";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vite-plus/test";
import { GridCells, ReviewCells } from "./booth-grid";
import { createBoothStore, type BoothDeps } from "./booth-store";
import { planLayout } from "./layout";
import type { Scene, ScenePerson } from "./scene";
import { captureSequence, cellCountdown, cellOfShot, fillShots, previewScene } from "./sequence";

const states = (s: ReturnType<typeof captureSequence>) => s.cells.map((c) => c.state);

describe("capture sequence", () => {
  test("posing a 2x2: the first cell is live, the rest wait with their numbers", () => {
    const s = captureSequence({ layout: "grid4", phase: "posing", captured: [], retake: null });
    expect(states(s)).toEqual(["live", "pending", "pending", "pending"]);
    expect(s.cells.map((c) => c.label)).toEqual(["1/4", "2/4", "3/4", "4/4"]);
    expect(s).toMatchObject({ active: 0, taken: 0, total: 4, progress: 0 });
  });

  test("the camera moves cell by cell as the stills come in", () => {
    const s = captureSequence({ layout: "grid4", phase: "countdown", captured: [true, true], retake: null });
    expect(states(s)).toEqual(["done", "done", "live", "pending"]);
    expect(s).toMatchObject({ active: 2, taken: 2, progress: 0.5 });
    const last = captureSequence({
      layout: "grid4",
      phase: "countdown",
      captured: [true, true, true, true],
      retake: null,
    });
    expect(last.active).toBeNull();
    expect(last.progress).toBe(1);
  });

  test("composing and review show every cell taken", () => {
    for (const phase of ["composing", "review"] as const)
      expect(states(captureSequence({ layout: "grid4", phase, captured: [], retake: null }))).toEqual([
        "done",
        "done",
        "done",
        "done",
      ]);
  });

  test("a retake keeps three cells and puts the camera on the one", () => {
    const s = captureSequence({ layout: "grid4", phase: "countdown", captured: [true, false, true, true], retake: 1 });
    expect(states(s)).toEqual(["done", "live", "done", "done"]);
    expect(s).toMatchObject({ active: 1, retake: 1, taken: 3 });
    const done = captureSequence({
      layout: "grid4",
      phase: "countdown",
      captured: [true, true, true, true],
      retake: 1,
    });
    expect(done.active).toBeNull();
  });

  test("a single has one live cell and no numbers; a retake on it is ignored", () => {
    const s = captureSequence({ layout: "single", phase: "countdown", captured: [], retake: 2 });
    expect(s.cells).toEqual([{ index: 0, state: "live", label: "" }]);
    expect(s.retake).toBeNull();
  });

  test("the cell countdown counts 3-2-1, then seconds to the next shot", () => {
    expect(cellCountdown({ phase: "count", label: "2", ms: 1500 })).toBe("2");
    expect(cellCountdown({ phase: "waiting", label: null, ms: 1200 })).toBe("2");
    expect(cellCountdown({ phase: "waiting", label: null, ms: 10 })).toBe("1");
    expect(cellCountdown({ phase: "shot", label: null, index: 0, ms: 100 })).toBeNull();
    expect(cellCountdown(null)).toBeNull();
  });

  test("shots map to cells; a missing still repeats its neighbour", () => {
    expect(cellOfShot(0, 3)).toBe(3);
    expect(cellOfShot(2, null)).toBe(2);
    expect(fillShots([null, "b", null, "d"], 4)).toEqual(["b", "b", "b", "d"]);
    expect(fillShots([null, null], 2)).toBeNull();
  });

  test("the preview scene: stills frozen at their shutter, the live cell live, the rest veiled", () => {
    const p = (sub: string): ScenePerson => ({
      sub,
      name: sub,
      avatar: DEFAULT_AVATAR,
      initials: sub,
      pose: "stand",
      expression: "smile",
    });
    const seq = captureSequence({ layout: "grid4", phase: "countdown", captured: [true, false], retake: null });
    const scene = previewScene(
      { config: { ...DEFAULT_PHOTO_CONFIG, layout: "grid4" }, takenAt: new Date(0), roomName: "Lounge" },
      [p("now")],
      seq,
      [[p("then")], null, null, null],
      [42, null, null, null],
    );
    expect(scene.shots.map((s) => s[0]!.sub)).toEqual(["then", "now", "now", "now"]);
    expect(scene.shotTimes).toEqual([42, null, null, null]);
    expect(scene.pending).toEqual([2, 3]);
  });
});

describe("grid cells", () => {
  const plan = planLayout("grid4", "classic");
  const markup = (captured: boolean[], countLabel: string | null, flashCell: number | null = null) =>
    renderToStaticMarkup(
      <GridCells
        plan={plan}
        sequence={captureSequence({ layout: "grid4", phase: "countdown", captured, retake: null })}
        countLabel={countLabel}
        flashCell={flashCell}
      />,
    );

  test("four cells sit on the planned cells, each with its state", () => {
    const out = markup([true], "3");
    expect(out.match(/data-cell="/g)).toHaveLength(4);
    expect(out).toContain('data-cell="0" data-state="done"');
    expect(out).toContain('data-cell="1" data-state="live"');
    expect(out).toContain('data-cell="3" data-state="pending"');
    const c = plan.cells[1]!;
    expect(out).toContain(`left:${(c.x / plan.width) * 100}%`);
  });

  test("the countdown sits in the live cell only, which is outlined; waiting cells show 3/4, 4/4", () => {
    const out = markup([true], "3");
    const live = out.slice(out.indexOf('data-cell="1"'), out.indexOf('data-cell="2"'));
    expect(live).toContain('data-testid="booth-countdown"');
    expect(live).toContain("ring-2");
    expect(out.match(/booth-countdown/g)).toHaveLength(1);
    expect(out).toContain(">3/4<");
    expect(out).toContain(">4/4<");
  });

  test("the flash lands on the cell that was just taken", () => {
    const out = markup([true, true], null, 1);
    const cell = out.slice(out.indexOf('data-cell="1"'), out.indexOf('data-cell="2"'));
    expect(cell).toContain("booth-flash");
    expect(out.match(/booth-flash/g)).toHaveLength(1);
  });

  test("review offers one retake button per cell of a strip, none on a single", () => {
    const out = renderToStaticMarkup(<ReviewCells plan={plan} onRetake={() => {}} />);
    expect(out.match(/aria-label="Retake shot \d of 4"/g)).toHaveLength(4);
    expect(renderToStaticMarkup(<ReviewCells plan={planLayout("single", "classic")} onRetake={() => {}} />)).toBe("");
  });
});

describe("booth store: a 2x2 round and a retake of one cell", () => {
  const booth = roomById("lounge").objects.find((o) => o.id === "photobooth")!;
  function harness() {
    let clock = 1_000_000;
    const timers: { at: number; fn: () => void; done?: boolean }[] = [];
    const composed: Scene[] = [];
    const sent: unknown[] = [];
    const deps: BoothDeps = {
      send: (r) => (sent.push(r), true),
      now: () => clock,
      self: () => ({ sub: "ana", x: booth.stand.x, y: booth.stand.y }),
      booth: () => booth,
      person: (sub) => ({ avatar: DEFAULT_AVATAR, initials: sub.slice(0, 2), name: sub }),
      roomName: () => "Lounge",
      walk: () => undefined,
      setTimer: (fn, ms) => {
        const t = { at: clock + ms, fn };
        timers.push(t);
        return t;
      },
      clearTimer: (h) => void ((h as { done?: boolean }).done = true),
      sound: () => undefined,
      loadMuted: () => true,
      saveMuted: () => undefined,
      compose: async (scene) => (composed.push(scene), new Blob([new Uint8Array([1])], { type: "image/png" })),
      makeUrl: () => "blob:x",
      freeUrl: () => undefined,
    };
    const advanceTo = (at: number) => {
      for (;;) {
        const next = timers.filter((t) => !t.done && t.at <= at).sort((a, b) => a.at - b.at)[0];
        if (!next) break;
        next.done = true;
        clock = Math.max(clock, next.at);
        next.fn();
      }
      clock = at;
    };
    return { deps, composed, sent, advanceTo, now: () => clock };
  }
  const session = (over: Partial<PhotoSessionState>): PhotoSessionState => ({
    id: "s1",
    object: "photobooth",
    host: "ana",
    state: "lobby",
    startsAt: null,
    config: { ...DEFAULT_PHOTO_CONFIG, layout: "grid4" },
    people: [{ sub: "ana", name: "Ana", pose: "stand", expression: "smile" }],
    ...over,
  });
  const flush = () => new Promise((r) => setTimeout(r, 0));

  test("stills fill cell by cell, the saved picture uses them, and a retake replaces only its cell", async () => {
    const h = harness();
    const store = createBoothStore(h.deps);
    const t0 = h.now();
    store.handle({ kind: "photo_session", t: t0, object: "photobooth", session: session({}) });
    store.handle({
      kind: "photo_session",
      t: t0,
      object: "photobooth",
      session: session({ state: "countdown", startsAt: t0 }),
    });
    const first = t0 + PHOTO_COUNTDOWN_MS;
    h.advanceTo(first + 10);
    expect(store.getView().stills.map((s) => s !== null)).toEqual([true, false, false, false]);
    expect(store.getView().shot).toBe(0);
    // Ana changes pose before shot 2.
    store.handle({
      kind: "photo_session",
      t: first + 500,
      object: "photobooth",
      session: session({
        state: "countdown",
        startsAt: t0,
        people: [{ sub: "ana", name: "Ana", pose: "dab", expression: "grin" }],
      }),
    });
    h.advanceTo(first + PHOTO_SHOT_GAP_MS + 10);
    expect(store.getView().stills[1]![0]!.pose).toBe("dab");
    h.advanceTo(first + 3 * PHOTO_SHOT_GAP_MS + 1000);
    await flush();
    expect(store.getView().phase).toBe("review");
    const full = h.composed[0]!;
    expect(full.shots.map((s) => s[0]!.pose)).toEqual(["stand", "dab", "dab", "dab"]);
    expect(full.shotTimes).toEqual([0, 1, 2, 3].map((i) => first + i * PHOTO_SHOT_GAP_MS));

    // Host taps cell 3 (index 2) to retake it.
    store.retake(2);
    expect(h.sent.at(-1)).toEqual({ kind: "photo_start", object: "photobooth", sid: "s1", cell: 2 });
    const t1 = h.now();
    store.handle({
      kind: "photo_session",
      t: t1,
      object: "photobooth",
      session: session({
        state: "countdown",
        startsAt: t1,
        retake: 2,
        people: [{ sub: "ana", name: "Ana", pose: "wave", expression: "wink" }],
      }),
    });
    expect(store.getView()).toMatchObject({ phase: "countdown", retake: 2 });
    expect(store.getView().stills.map((s) => s !== null)).toEqual([true, true, false, true]);
    h.advanceTo(t1 + PHOTO_COUNTDOWN_MS + 1000);
    await flush();
    const redone = h.composed[1]!;
    expect(redone.shots.map((s) => s[0]!.pose)).toEqual(["stand", "dab", "wave", "dab"]);
    expect(redone.shotTimes![0]).toBe(full.shotTimes![0]);
    expect(store.getView().phase).toBe("review");
  });
});
