import { roomById, Walker, WALK_SPEED, type LobbyInput, type Point } from "@plaza/contracts";
import { describe, expect, test } from "vite-plus/test";
import {
  acknowledge,
  createPredictor,
  outbox,
  predict,
  rejoin,
  seal,
  shownAt,
  SNAP_ERROR,
  type Intent,
} from "./motion";

const lounge = roomById("lounge");
const FRAME_MS = 1000 / 60;
const TICK_MS = 1000 / 15;
const SEND_MS = 100;

/** A small seeded random source, so a failing network replays exactly. */
function rng(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

type Network = {
  /** One-way delay of a message sent at `at`; Infinity drops it. */
  delay: (at: number) => number;
};

/**
 * Base latency plus jitter (neighbouring messages may overtake each other), some loss, and an
 * optional stall: nothing gets through between its start and end, then everything held arrives
 * at once, in order, as a stalled TCP connection delivers it.
 */
function badNetwork(seed: number, { base = 150, jitter = 100, loss = 0.03, stall = null as null | [number, number] }) {
  const random = rng(seed);
  return {
    delay: (at: number) => {
      if (random() < loss) return Infinity;
      const d = base + random() * jitter;
      return stall && at + d >= stall[0] && at < stall[1] ? stall[1] - at + at / 1e6 : d;
    },
  } satisfies Network;
}

/**
 * You walking for `ms` with `intent` (then standing still), the browser and the real server
 * `Walker` talking over `up`/`down`. Returns what was drawn every frame and where both ended.
 */
function simulate(intentAt: (t: number) => Intent, ms: number, up: Network, down: Network) {
  const start = { x: 300, y: 400 };
  const predictor = createPredictor(lounge, start, "down");
  const walker = new Walker(start, "down", 0);
  const inbox: { at: number; run: () => void }[] = [];
  const deliver = (at: number, run: () => void) => {
    if (Number.isFinite(at)) inbox.push({ at, run });
  };
  const shown: Point[] = [];
  let nextFrame = 0;
  let nextTick = 0;
  let nextSend = 0;
  let maxOffset = 0;
  for (let now = 0; now <= ms + 3000; now += 1) {
    for (const message of inbox.filter((m) => m.at <= now).sort((a, b) => a.at - b.at)) {
      inbox.splice(inbox.indexOf(message), 1);
      message.run();
    }
    if (now >= nextTick) {
      nextTick += TICK_MS;
      walker.advance(lounge, now);
      const report = { x: Math.round(walker.pos.x * 10) / 10, y: Math.round(walker.pos.y * 10) / 10 };
      const ack = walker.ack;
      const partial = walker.partial;
      deliver(now + down.delay(now), () => acknowledge(predictor, report, ack, partial));
    }
    if (now >= nextSend) {
      nextSend += SEND_MS;
      seal(predictor);
      const inputs: LobbyInput[] = outbox(predictor, now);
      if (inputs.length > 0) deliver(now + up.delay(now), () => walker.enqueue(lounge, inputs));
    }
    if (now >= nextFrame) {
      nextFrame += FRAME_MS;
      predict(predictor, now < ms ? intentAt(now) : null, FRAME_MS);
      shown.push(shownAt(predictor, FRAME_MS));
      maxOffset = Math.max(maxOffset, Math.hypot(predictor.offset.x, predictor.offset.y));
    }
  }
  return { shown, end: predictor.pos, server: walker.pos, maxOffset };
}

const right: Intent = { dx: 1, dy: 0 };

describe("your own walking, predicted", () => {
  test("on a good network it never corrects: the server walks exactly what you saw", () => {
    const run = simulate(() => right, 2000, { delay: () => 40 }, { delay: () => 40 });
    expect(run.maxOffset).toBeLessThan(0.1);
    expect(run.end.x).toBeCloseTo(run.server.x, 0);
    expect(run.end.x - 300).toBeCloseTo((WALK_SPEED * 2000) / 1000, -1);
  });

  for (const seed of [1, 2, 3, 4, 5]) {
    test(`150-250 ms each way, jitter and 3% loss (seed ${seed}): no step backwards, no snap, same end`, () => {
      const run = simulate(() => right, 3000, badNetwork(seed, {}), badNetwork(seed + 100, {}));
      for (let i = 1; i < run.shown.length; i++) {
        expect(run.shown[i]!.x, `frame ${i}`).toBeGreaterThanOrEqual(run.shown[i - 1]!.x - 0.5);
        expect(run.shown[i]!.x - run.shown[i - 1]!.x, `frame ${i}`).toBeLessThan((WALK_SPEED * FRAME_MS) / 1000 + 2);
      }
      expect(run.maxOffset).toBeLessThan(SNAP_ERROR);
      expect(Math.abs(run.end.x - run.server.x)).toBeLessThan(0.2);
    });
  }

  test("a one and a half second stall: the server catches up later, you never jump back", () => {
    const stall: [number, number] = [800, 2300];
    const run = simulate(() => right, 3000, badNetwork(7, { stall, loss: 0 }), badNetwork(8, { stall, loss: 0 }));
    for (let i = 1; i < run.shown.length; i++)
      expect(run.shown[i]!.x).toBeGreaterThanOrEqual(run.shown[i - 1]!.x - 0.5);
    expect(run.maxOffset).toBeLessThan(1);
    expect(Math.abs(run.end.x - run.server.x)).toBeLessThan(0.2);
  });

  test("turns and a walk to a tapped spot replay the same on both sides", () => {
    const intent = (t: number): Intent =>
      t < 600 ? { dx: 1, dy: 0 } : t < 1100 ? { dx: 0.5, dy: 1 } : { tx: 220, ty: 300 };
    const run = simulate(intent, 3000, badNetwork(11, {}), badNetwork(12, {}));
    expect(run.end).toEqual({ x: 220, y: 300 });
    expect(Math.hypot(run.end.x - run.server.x, run.end.y - run.server.y)).toBeLessThan(0.2);
  });
});

describe("corrections", () => {
  test("a small difference from the server fades in over a few frames instead of jumping", () => {
    const p = createPredictor(lounge, { x: 300, y: 300 }, "down");
    acknowledge(p, { x: 330, y: 300 }, 0);
    expect(p.pos).toEqual({ x: 330, y: 300 });
    const first = shownAt(p, FRAME_MS);
    expect(first.x).toBeGreaterThan(300);
    expect(first.x).toBeLessThan(305);
    let at = first;
    for (let i = 0; i < 60; i++) at = shownAt(p, FRAME_MS);
    expect(at.x).toBeCloseTo(330, 1);
  });

  test("a huge one (a seat across the room) is shown at once", () => {
    const p = createPredictor(lounge, { x: 300, y: 300 }, "down");
    acknowledge(p, { x: 300 + SNAP_ERROR + 50, y: 300 }, 0);
    expect(shownAt(p, FRAME_MS)).toEqual({ x: 300 + SNAP_ERROR + 50, y: 300 });
  });

  test("a report older than one already applied is ignored", () => {
    const p = createPredictor(lounge, { x: 300, y: 300 }, "down");
    predict(p, right, 100);
    seal(p);
    predict(p, right, 100);
    seal(p);
    acknowledge(p, { x: p.pos.x, y: 300 }, 2);
    const before = { ...p.pos };
    acknowledge(p, { x: 310, y: 300 }, 1);
    expect(p.pos).toEqual(before);
  });

  test("rejoining after a drop resends what the server had not walked, from where it stood", () => {
    const p = createPredictor(lounge, { x: 500, y: 500 }, "down");
    for (let i = 0; i < 5; i++) {
      predict(p, right, 100);
      seal(p);
    }
    const sent = outbox(p, 0);
    expect(sent.map((input) => input.seq)).toEqual([1, 2, 3, 4, 5]);
    const at = { ...p.pos };
    // The old server walked inputs 1 and 2 before the socket dropped.
    const walked = createPredictor(lounge, { x: 500, y: 500 }, "down");
    predict(walked, right, 200);
    rejoin(p, walked.pos, 2);
    expect(p.pos.x).toBeCloseTo(at.x, 6);
    expect(outbox(p, 1).map((input) => input.seq)).toEqual([3, 4, 5]);
  });
});

describe("two tabs of one person", () => {
  test("a tab that only watched takes over: its steps count, and both tabs agree with the server", () => {
    const walker = new Walker({ x: 300, y: 400 }, "down", 0);
    const tabs = [0, 1].map(() => createPredictor(lounge, { x: 300, y: 400 }, "down"));
    let now = 0;
    const walk = (tab: number, frames: number) => {
      for (let i = 0; i < frames; i++) {
        now += FRAME_MS;
        predict(tabs[tab]!, i < frames - 30 ? { dx: 1, dy: 0 } : null, FRAME_MS);
        if (i % 6 === 0) {
          seal(tabs[tab]!);
          walker.enqueue(lounge, outbox(tabs[tab]!, now), now);
        }
        walker.advance(lounge, now);
        for (const p of tabs) acknowledge(p, walker.pos, walker.ack, walker.partial);
      }
    };
    walk(0, 90);
    const first = walker.pos.x;
    expect(first).toBeGreaterThan(400);
    walk(1, 60);
    expect(walker.pos.x).toBeGreaterThan(first + 50);
    walk(0, 60);
    for (const p of tabs) expect(p.pos.x).toBeCloseTo(walker.pos.x, 0);
  });
});

test("the last steps, lost on the way, go again by themselves", () => {
  const p = createPredictor(lounge, { x: 300, y: 400 }, "down");
  predict(p, { dx: 1, dy: 0 }, 60);
  seal(p);
  expect(outbox(p, 1_000)).toHaveLength(1);
  expect(outbox(p, 1_100)).toHaveLength(0);
  expect(outbox(p, 2_300)).toHaveLength(1);
  acknowledge(p, p.pos, 1);
  expect(outbox(p, 9_000)).toHaveLength(0);
});
