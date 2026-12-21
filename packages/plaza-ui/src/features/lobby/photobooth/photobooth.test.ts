import {
  DEFAULT_AVATAR,
  PHOTO_EXPRESSIONS,
  PHOTO_FILTERS,
  PHOTO_POSES,
  roomById,
  type PhotoPerson,
  type PhotoSessionState,
} from "@plaza/contracts";
import { describe, expect, test } from "vite-plus/test";
import { createBoothStore, type BoothDeps } from "./booth-store";
import { applyFilter, filterColour, rng } from "./looks";
import { captureSize, frameInsets, PHOTO_WIDTH, placeFigures, planLayout } from "./layout";
import { EXPRESSIONS, figurePoseOf, POSES } from "./poses";
import { ENCODE_PLAN, fitsCap } from "./scene";
import { floorCentre, spotPoint } from "./spots";
import { PoseTimeline, shotPeople } from "./timeline";
import { photoFileName } from "./save";
import { PHOTO_FRAMES, PHOTO_LAYOUTS } from "@plaza/contracts";

const booth = roomById("lounge").objects.find((o) => o.id === "photobooth")!;

describe("pose table", () => {
  test("every pose and expression id has a definition, and nothing else", () => {
    expect(Object.keys(POSES).sort()).toEqual([...PHOTO_POSES].sort());
    expect(Object.keys(EXPRESSIONS).sort()).toEqual([...PHOTO_EXPRESSIONS].sort());
  });
  test("poses carry finite numbers and reasonable reaches", () => {
    for (const id of PHOTO_POSES) {
      const posed = figurePoseOf(id, "smile", 0, 1, 1000);
      for (const v of Object.values(posed.pose)) if (typeof v === "number") expect(Number.isFinite(v)).toBe(true);
      const { lx, ly, rx, ry } = posed.pose;
      if (posed.pose.reach > 0)
        for (const [x, y] of [
          [lx, ly],
          [rx, ry],
        ] as const)
          expect(Math.hypot(x - Math.sign(x) * 8.6, y + 3.1)).toBeLessThan(15);
      expect(POSES[id].name.length).toBeGreaterThan(0);
    }
    expect(PHOTO_POSES.length).toBeGreaterThanOrEqual(12);
  });
  test("the front row crouches unless sitting or jumping", () => {
    expect(figurePoseOf("peace", "smile", 1, 1, 0).pose.crouch).toBeGreaterThan(0);
    expect(figurePoseOf("peace", "smile", 0, 1, 0).pose.crouch).toBe(0);
    expect(figurePoseOf("sit", "smile", 1, 1, 0)).toMatchObject({ seated: true });
    expect(figurePoseOf("sit", "smile", 1, 1, 0).pose.crouch).toBe(0);
    expect(figurePoseOf("jump", "smile", 1, 1, 0).pose.crouch).toBe(0);
  });
  test("leaning goes toward the neighbour and reaches onto their side", () => {
    const left = figurePoseOf("lean", "smile", 0, -1, 0);
    const right = figurePoseOf("lean", "smile", 0, 1, 0);
    expect(left.lean).toBeLessThan(0);
    expect(right.lean).toBeGreaterThan(0);
    expect(left.pose.lx).toBeLessThan(-12);
    expect(right.pose.rx).toBeGreaterThan(12);
  });
  test("a jump leaves the floor and then lands; reduced motion holds a fixed height", () => {
    const lifts = [0, 300, 600, 900].map((t) => figurePoseOf("jump", "smile", 0, 1, t).lift);
    expect(Math.max(...lifts)).toBeGreaterThan(5);
    expect(figurePoseOf("jump", "smile", 0, 1, 123, true).lift).toBe(
      figurePoseOf("jump", "smile", 0, 1, 999, true).lift,
    );
  });
  test("expressions pick a mood or an overlay", () => {
    expect(EXPRESSIONS.cool.overlay).toBe("shades");
    expect(figurePoseOf("stand", "surprise", 0, 1, 0).mood).toBe("surprised");
  });
});

describe("studio floor", () => {
  test("spots are on the lounge floor in front of the studio, inside the walls", () => {
    const room = roomById("lounge");
    for (let n = 1; n <= 8; n++)
      for (let i = 0; i < n; i++) {
        const p = spotPoint(booth, i, n)!;
        expect(p.x).toBeGreaterThan(room.walk.minX);
        expect(p.x).toBeLessThan(room.walk.maxX);
        expect(p.y).toBeGreaterThan(booth.y + booth.h);
        expect(p.y).toBeLessThan(room.walk.maxY);
      }
    expect(spotPoint(booth, 3, 3)).toBeNull();
    expect(floorCentre(booth).x).toBe(booth.x + booth.w / 2);
  });
});

describe("layout and capture size", () => {
  test("every layout is 1080 wide and its cells stay inside the sheet", () => {
    for (const layout of PHOTO_LAYOUTS)
      for (const frame of PHOTO_FRAMES) {
        const plan = planLayout(layout, frame);
        expect(plan.width).toBe(PHOTO_WIDTH);
        expect(plan.cells).toHaveLength(layout === "grid4" || layout === "vertical4" ? 4 : 1);
        for (const c of plan.cells) {
          expect(c.x).toBeGreaterThanOrEqual(frameInsets(frame).side);
          expect(c.x + c.w).toBeLessThanOrEqual(PHOTO_WIDTH - frameInsets(frame).side + 1);
          expect(c.y + c.h).toBeLessThanOrEqual(plan.caption.y);
        }
        expect(plan.caption.y + plan.caption.h).toBeLessThanOrEqual(plan.height);
        expect(captureSize(layout, frame).width).toBe(PHOTO_WIDTH);
      }
  });
  test("a strip is taller than a single", () => {
    expect(planLayout("vertical4", "classic").height).toBeGreaterThan(planLayout("single", "classic").height * 2);
  });
  test("figures for 1..8 people sit inside the cell, back row first", () => {
    const cell = { x: 40, y: 40, w: 1000, h: 625 };
    for (let n = 1; n <= 8; n++) {
      const { scale, people } = placeFigures(cell, n);
      expect(people).toHaveLength(n);
      expect(scale).toBeGreaterThan(0);
      for (const p of people) {
        expect(p.x).toBeGreaterThan(cell.x);
        expect(p.x).toBeLessThan(cell.x + cell.w);
        expect(p.y).toBeLessThan(cell.y + cell.h);
        expect(p.y - 46 * scale).toBeGreaterThanOrEqual(cell.y - 1);
      }
      expect(people.map((p) => p.row)).toEqual(people.map((p) => p.row).sort());
    }
  });
  test("encode plan ends in smaller images and the cap is exact", () => {
    expect(ENCODE_PLAN[0].mime).toBe("image/png");
    expect(ENCODE_PLAN.at(-1)!.scale).toBeLessThan(1);
    expect(fitsCap(1_572_864)).toBe(true);
    expect(fitsCap(1_572_865)).toBe(false);
    expect(fitsCap(0)).toBe(false);
  });
  test("file names carry the date and the real type", () => {
    expect(photoFileName("image/webp", new Date(2026, 11, 21, 15, 30))).toBe("plaza-photo-2026-12-21-1530.webp");
  });
});

describe("filters", () => {
  test("none leaves pixels alone, mono makes grey, sepia warms, cool leans blue", () => {
    expect(filterColour("none", 10, 20, 30)).toEqual([10, 20, 30]);
    const [r, g, b] = filterColour("mono", 200, 50, 20);
    expect(r).toBe(g);
    expect(g).toBe(b);
    const [sr, , sb] = filterColour("sepia", 120, 120, 120);
    expect(sr).toBeGreaterThan(sb);
    const [cr, , cb] = filterColour("cool", 128, 128, 128);
    expect(cb).toBeGreaterThan(cr);
    const [wr, , wb] = filterColour("warm", 128, 128, 128);
    expect(wr).toBeGreaterThan(wb);
  });
  test("every filter keeps values in range and vintage grain repeats for a seed", () => {
    for (const f of PHOTO_FILTERS) {
      const data = new Uint8ClampedArray(4 * 16).map((_, i) => (i % 4 === 3 ? 255 : (i * 37) % 256));
      const copy = new Uint8ClampedArray(data);
      applyFilter(data, 4, 4, f, 7);
      const again = new Uint8ClampedArray(copy);
      applyFilter(again, 4, 4, f, 7);
      expect([...again]).toEqual([...data]);
      for (let i = 3; i < data.length; i += 4) expect(data[i]).toBe(255);
    }
  });
  test("seeded rng repeats", () => {
    const a = rng(5);
    const b = rng(5);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  });
});

describe("pose timeline", () => {
  const person = (pose: PhotoPerson["pose"]): PhotoPerson => ({ sub: "ana", name: "Ana", pose, expression: "smile" });
  test("a shot shows the pose as of its time, not the latest", () => {
    const t = new PoseTimeline();
    t.record([person("stand")], 1000);
    t.record([person("peace")], 4000);
    t.record([person("dab")], 6000);
    expect(t.at("ana", 3999)?.pose).toBe("stand");
    expect(t.at("ana", 4000)?.pose).toBe("peace");
    expect(t.at("ana", 9000)?.pose).toBe("dab");
    expect(t.at("zed", 1)).toBeNull();
    const [a, b] = shotPeople(t, [person("dab")], [3000, 5000]);
    expect([a![0]!.pose, b![0]!.pose]).toEqual(["stand", "peace"]);
  });
  test("repeated identical state adds nothing; a person who joined late keeps their first pose before it", () => {
    const t = new PoseTimeline();
    t.record([person("wave")], 5000);
    t.record([person("wave")], 6000);
    expect(t.at("ana", 100)?.pose).toBe("wave");
  });
});

function fakeDeps(over: Partial<BoothDeps> = {}) {
  const sent: unknown[] = [];
  const timers: { at: number; fn: () => void }[] = [];
  let clock = 1_000_000;
  const deps: BoothDeps = {
    send: (r) => (sent.push(r), true),
    now: () => clock,
    self: () => ({ sub: "ana", x: booth.stand.x, y: booth.stand.y }),
    booth: () => booth,
    person: (sub) => ({ avatar: DEFAULT_AVATAR, initials: sub.slice(0, 2), name: sub }),
    roomName: () => "Lounge",
    walk: () => undefined,
    setTimer: (fn, ms) => timers.push({ at: clock + ms, fn }) as unknown,
    clearTimer: () => undefined,
    sound: () => undefined,
    loadMuted: () => false,
    saveMuted: () => undefined,
    compose: async () => new Blob([new Uint8Array([1])], { type: "image/png" }),
    makeUrl: () => "blob:x",
    freeUrl: () => undefined,
    ...over,
  };
  return { deps, sent, timers, advance: (ms: number) => ((clock += ms), void 0) };
}

const session = (over: Partial<PhotoSessionState> = {}): PhotoSessionState => ({
  id: "s1",
  object: "photobooth",
  host: "ana",
  state: "lobby",
  startsAt: null,
  config: { layout: "single", backdrop: "butter", frame: "classic", filter: "none", stickers: [], bubble: "" },
  people: [{ sub: "ana", name: "Ana", pose: "stand", expression: "smile" }],
  ...over,
});

describe("booth store", () => {
  test("a session you are in makes you the host and walks you to your spot", () => {
    const walked: unknown[] = [];
    const { deps } = fakeDeps({ walk: (p) => void walked.push(p), self: () => ({ sub: "ana", x: 1000, y: 700 }) });
    const store = createBoothStore(deps);
    store.handle({ kind: "photo_session", t: 1_000_000, object: "photobooth", session: session() });
    expect(store.getView()).toMatchObject({ joined: true, host: true, phase: "posing", invited: false });
    expect(walked.length).toBeGreaterThan(0);
  });
  test("somebody else's session within range is an invitation; far away it is not; declining hides it", () => {
    const near = createBoothStore(
      fakeDeps({ self: () => ({ sub: "budi", x: booth.stand.x + 50, y: booth.stand.y }) }).deps,
    );
    near.handle({ kind: "photo_session", t: 1, object: "photobooth", session: session() });
    expect(near.getView().invited).toBe(true);
    near.decline();
    expect(near.getView().invited).toBe(false);
    const far = createBoothStore(fakeDeps({ self: () => ({ sub: "budi", x: 100, y: 100 }) }).deps);
    far.handle({ kind: "photo_session", t: 1, object: "photobooth", session: session() });
    expect(far.getView().invited).toBe(false);
  });
  test("a full session is no invitation", () => {
    const people = Array.from({ length: 8 }, (_, i) => ({
      sub: `p${i}`,
      name: `P${i}`,
      pose: "stand" as const,
      expression: "smile" as const,
    }));
    const s = createBoothStore(fakeDeps({ self: () => ({ sub: "budi", x: booth.stand.x, y: booth.stand.y }) }).deps);
    s.handle({ kind: "photo_session", t: 1, object: "photobooth", session: session({ people }) });
    expect(s.getView().invited).toBe(false);
  });
  test("a snapshot carries a running session; null ends it", () => {
    const store = createBoothStore(fakeDeps().deps);
    store.handle({ kind: "snapshot", photo: [session()] });
    expect(store.getView().session?.id).toBe("s1");
    store.handle({ kind: "photo_session", t: 2, object: "photobooth", session: null });
    expect(store.getView()).toMatchObject({ session: null, phase: "idle" });
  });
  test("the countdown view uses the server clock offset", () => {
    const { deps } = fakeDeps();
    const store = createBoothStore(deps);
    // The server is 5 s ahead of this browser.
    store.handle({ kind: "photo_session", t: 1_005_000, object: "photobooth", session: session({ state: "lobby" }) });
    store.handle({
      kind: "photo_session",
      t: 1_005_100,
      object: "photobooth",
      session: session({ state: "countdown", startsAt: 1_005_000 }),
    });
    expect(store.serverNow() - 1_000_000).toBeGreaterThanOrEqual(5000);
    expect(store.countdownNow()?.phase).toBe("count");
  });
  test("requests carry the session id", () => {
    const { deps, sent } = fakeDeps();
    const store = createBoothStore(deps);
    store.handle({ kind: "photo_session", t: 1, object: "photobooth", session: session() });
    store.pose("dab");
    store.start();
    expect(sent).toEqual([
      { kind: "photo_set", object: "photobooth", sid: "s1", pose: "dab" },
      { kind: "photo_start", object: "photobooth", sid: "s1" },
    ]);
  });
});
