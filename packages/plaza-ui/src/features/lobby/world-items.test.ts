import {
  INVENTORY_ITEMS,
  inventoryItem,
  itemSource,
  LobbyItemRequest,
  openItems,
  roomById,
  type LobbyItemEvent,
} from "@plaza/contracts";
import { afterEach, describe, expect, test } from "vite-plus/test";
import { collectTargets, ITEM_BIAS, isSelfTarget, selectTarget, targetDistance } from "./interact-targets";
import { readPlay, resetPlay, setPlayFrame, setPlaySender, type PlayFrame } from "./world-play";
import {
  BALL_ANSWERS,
  carAt,
  CUBE_SOLVE,
  drawHeldItem,
  drawItemFloor,
  heldCube,
  heldRig,
  itemFrame,
  itemVerb,
  itemRunOn,
  liveItem,
  playCarried,
  replayItem,
  resetItems,
  SHOW_MS,
} from "./world-items";

const lounge = roomById("lounge");
/** One frame of what `sub` holds, drawn the way lobby-draw.ts does. */
function frameOf(ctx: CanvasRenderingContext2D, sub: string, carry: string, now: number, reduced: boolean, x = 300) {
  const rig = itemFrame({ sub, carry, x, y: 300, facing: "left", walking: false, seed: 7, now, reduced })!;
  drawItemFloor(ctx, lounge, now);
  drawHeldItem(ctx, rig);
  return rig;
}
const frame = (extra: Partial<PlayFrame> = {}): PlayFrame => ({
  room: lounge,
  you: "me",
  self: { x: 400, y: 400 },
  moving: false,
  facing: "right",
  people: [],
  objects: undefined,
  now: 0,
  reducedMotion: true,
  font: "sans-serif",
  scale: 1,
  ...extra,
});

afterEach(() => {
  resetItems();
  resetPlay();
  setPlaySender(() => {});
});

describe("the catalog", () => {
  test("ids are unique, every item has a verb, a rarity and at least one rule", () => {
    expect(new Set(INVENTORY_ITEMS.map((item) => item.id)).size).toBe(INVENTORY_ITEMS.length);
    for (const item of INVENTORY_ITEMS) {
      expect(itemVerb(item)).toMatch(/\w/);
      expect(item.rules.length).toBeGreaterThan(0);
      expect(item.emoji.length).toBeLessThanOrEqual(8);
    }
  });

  test("a newcomer opens only the starters; more open with level, achievements and seasons", () => {
    const starters = openItems({ level: 1 }).map((item) => item.id);
    expect(starters).toEqual(INVENTORY_ITEMS.filter((item) => itemSource(item) === "starter").map((i) => i.id));
    expect(starters.length).toBeGreaterThanOrEqual(2);
    expect(openItems({ level: 1, badges: ["rahasia-rubber-duck"] }).map((i) => i.id)).toContain("rubber-duck");
    expect(openItems({ level: 10 }).map((i) => i.id)).toContain("rc-car");
    expect(openItems({ level: 10 }).map((i) => i.id)).not.toContain("snow-globe");
    expect(openItems({ level: 1, seasons: ["christmas"] }).map((i) => i.id)).toContain("snow-globe");
    expect(openItems({ level: 1, seasonRank: 2 }).map((i) => i.id)).toContain("golden-duck");
    expect(itemSource(inventoryItem("snow-globe")!)).toBe("season");
    expect(itemSource(inventoryItem("rubber-duck")!)).toBe("achievement");
    expect(inventoryItem("nope")).toBeNull();
  });
});

describe("playing the carried item", () => {
  test("sends only the item, act, seed and count, and the payload passes the contract", () => {
    const sent: unknown[] = [];
    setPlaySender((data) => sent.push(data));
    setPlayFrame(frame());
    expect(playCarried("rubber-duck", "use", 1_000)).toBe("done");
    expect(sent).toEqual([{ kind: "item", item: "rubber-duck", act: "use", seed: "1000" }]);
    expect(LobbyItemRequest.safeParse(sent[0]).success).toBe(true);
    // Too soon after: nothing happens, nothing is sent.
    expect(playCarried("rubber-duck", "show", 1_100)).toBeNull();
    expect(sent).toHaveLength(1);
    expect(playCarried("rubber-duck", "show", 2_000)).toBe("done");
    expect(liveItem("me", 2_000)).toMatchObject({ act: "show", item: "rubber-duck" });
    expect(liveItem("me", 2_000 + 60_000)).toBeNull();
  });

  test("a run holds the action button for a moment after each press, showing it does not", () => {
    setPlaySender(() => {});
    setPlayFrame(frame());
    expect(itemRunOn("me", 1_000)).toBe(false);
    playCarried("rubber-duck", "use", 1_000);
    expect(itemRunOn("me", 2_400)).toBe(true);
    expect(itemRunOn("me", 2_600)).toBe(false);
    playCarried("juggling-balls", "use", 2_700);
    expect(itemRunOn("me", 4_000)).toBe(true);
    playCarried("juggling-balls", "show", 4_100);
    expect(itemRunOn("me", 4_200)).toBe(false);
    // A slower beat of its own holds it longer.
    playCarried("kendama", "use", 9_000);
    expect(itemRunOn("me", 10_900)).toBe(true);
  });

  test("nothing in hand, an unknown item or no room yet plays nothing", () => {
    const sent: unknown[] = [];
    setPlaySender((data) => sent.push(data));
    expect(playCarried("rubber-duck", "use", 1)).toBeNull();
    setPlayFrame(frame());
    expect(playCarried(null, "use", 1)).toBeNull();
    expect(playCarried("bazooka", "use", 1)).toBeNull();
    expect(sent).toEqual([]);
  });

  test("the cube counts twists in this browser and is solved every twelve; the pad asks for the drawing pad", () => {
    const sent: { n?: number }[] = [];
    setPlaySender((data) => sent.push(data as { n?: number }));
    setPlayFrame(frame());
    for (let i = 1; i <= CUBE_SOLVE; i++) playCarried("rubik-cube", "use", i * 1_000);
    expect(sent.map((s) => s.n)).toEqual(Array.from({ length: CUBE_SOLVE }, (_, i) => i + 1));
    expect(readPlay("item.cube.solves", 0)).toBe(1);
    // One scramble seed per cycle travels with every twist; the model in hand ends solved.
    const seeds = (sent as { seed?: string }[]).map((s) => s.seed);
    expect(new Set(seeds).size).toBe(1);
    const cube = heldCube(frame().you!);
    expect(cube.solved()).toBe(true);
    expect(cube.turning(CUBE_SOLVE * 1_000 + 50, false)).toBe(true);
    expect(playCarried("sketch-pad", "use", 99_000)).toBe("pad");
    expect(playCarried("sketch-pad", "show", 100_000)).toBe("done");
  });

  test("others' plays replay; your own and unknown items are skipped", () => {
    const event: LobbyItemEvent = {
      kind: "item",
      item: "desk-fan",
      act: "use",
      seed: "5",
      sub: "ana",
      at: 1,
      x: 300,
      y: 300,
      f: "left",
    };
    expect(replayItem(lounge, event, "me", 10)).toBe(true);
    expect(liveItem("ana", 10)).toMatchObject({ item: "desk-fan", facing: "left", from: { x: 300, y: 300 } });
    expect(replayItem(lounge, { ...event, sub: "me" }, "me", 10)).toBe(false);
    expect(replayItem(lounge, { ...event, sub: "budi", item: "future" as never }, "me", 10)).toBe(false);
    expect(liveItem("budi", 10)).toBeNull();
    expect(SHOW_MS).toBeGreaterThan(1_000);
  });
});

describe("the newer items", () => {
  const added: [string, number][] = [
    ["yo-yo", 7],
    ["paper-crane", 9],
    ["bubble-wand", 12],
    ["magic-8-ball", 16],
    ["pocket-pet", 20],
    ["desk-hoop", 24],
    ["kite", 28],
    ["mini-drone", 34],
  ];

  test("each opens at its level and not one below", () => {
    for (const [id, level] of added) {
      expect(openItems({ level }).map((item) => item.id)).toContain(id);
      expect(openItems({ level: level - 1 }).map((item) => item.id)).not.toContain(id);
    }
    expect(openItems({ level: 1, badges: ["penjaga-akuarium"] }).map((i) => i.id)).toContain("bubble-wand");
  });

  test("every item draws at rest, mid-play and under reduced motion, and the server takes its play", () => {
    const calls: string[] = [];
    const ctx = new Proxy({} as Record<string, unknown>, {
      get: (target, key) => (key in target ? target[key as string] : () => void calls.push(String(key))),
    }) as unknown as CanvasRenderingContext2D;
    for (const item of INVENTORY_ITEMS) {
      resetItems();
      for (const reduced of [false, true]) frameOf(ctx, "ana", item.id, 1, reduced);
      replayItem(
        lounge,
        { kind: "item", item: item.id, act: "use", seed: "3", sub: "ana", at: 1, x: 300, y: 300, f: "left" },
        "me",
        1_000,
      );
      for (const at of [1_100, 1_900, 3_000, 9_000])
        for (const reduced of [false, true]) frameOf(ctx, "ana", item.id, at, reduced);
      expect(LobbyItemRequest.safeParse({ kind: "item", item: item.id, act: "use", seed: "3" }).success).toBe(true);
    }
    expect(calls).toContain("fill");
    expect(BALL_ANSWERS.length).toBeGreaterThan(1);
  });
});

describe("what others see", () => {
  const ctx = new Proxy({} as Record<string, unknown>, {
    get: (target, key) => (key in target ? target[key as string] : () => {}),
  }) as unknown as CanvasRenderingContext2D;

  test("an onlooker who missed presses has the same bubbles, combo and pose after the next one", () => {
    const sent: Record<string, unknown>[] = [];
    setPlaySender((data) => sent.push(data as Record<string, unknown>));
    for (const id of ["bubble-wrap", "lato-lato", "rubber-duck", "kendama"] as const) {
      sent.length = 0;
      resetItems();
      let now = 10_000;
      const presses = [0, 900, 1_800, 2_700];
      for (let t = 0; t <= 3_000; t += 20) {
        now = 10_000 + t;
        setPlayFrame(frame({ reducedMotion: false, now, self: { x: 300, y: 300 } }));
        if (presses.includes(t)) playCarried(id, "use", now);
        frameOf(ctx, "me", id, now, false);
        // Ana sees the first and the last press only.
        if (t === presses[0] || t === presses[3]) {
          const event = { ...sent.at(-1)!, sub: "ana", at: now, x: 300, y: 300, f: "left" } as LobbyItemEvent;
          expect(LobbyItemRequest.safeParse(sent.at(-1)).success).toBe(true);
          replayItem(lounge, event, "me", now);
        }
        frameOf(ctx, "ana", id, now, false);
      }
      const [me, ana] = [heldRig("me")!, heldRig("ana")!];
      if (id === "bubble-wrap") expect((ana.state as { mask: number }).mask).toBe((me.state as { mask: number }).mask);
      else expect(ana.combo).toEqual(me.combo);
      expect(ana.press?.at).toBe(me.press?.at);
    }
  });

  test("a toy turns someone to the room while played standing, and never while they walk", () => {
    setPlayFrame(frame({ reducedMotion: false }));
    frameOf(ctx, "me", "juggling-balls", 1_000, false);
    playCarried("juggling-balls", "use", 1_020);
    const f = { sub: "me", carry: "juggling-balls", x: 300, y: 300, facing: "left", seed: 7, reduced: false } as const;
    expect(itemFrame({ ...f, walking: false, now: 1_040 })!.face).toBe("down");
    expect(itemFrame({ ...f, walking: true, now: 1_060 })!.face).toBeNull();
  });
});

describe("the RC car's lap", () => {
  test("is the same from the same seed, stays on the walkable floor and comes back to the hand", () => {
    const from = { x: lounge.walk.maxX - 30, y: 400 };
    for (const k of [0, 0.25, 0.5, 0.75, 1]) {
      const a = carAt(from, "right", "ana:7", k, lounge.walk);
      expect(a).toEqual(carAt(from, "right", "ana:7", k, lounge.walk));
      expect(a.x).toBeLessThanOrEqual(lounge.walk.maxX);
      expect(a.x).toBeGreaterThanOrEqual(lounge.walk.minX);
    }
    const start = carAt({ x: 400, y: 400 }, "down", "s", 0, lounge.walk);
    const end = carAt({ x: 400, y: 400 }, "down", "s", 1, lounge.walk);
    expect(Math.hypot(start.x - end.x, start.y - end.y)).toBeLessThan(1);
    const far = carAt({ x: 400, y: 400 }, "down", "s", 0.5, lounge.walk);
    expect(far.y).toBeGreaterThan(start.y + 100);
  });
});

describe("the prompt", () => {
  const base = {
    room: lounge,
    pos: { x: 400, y: 400 },
    seat: null,
    taken: new Set<string>(),
    people: [],
    pets: [],
  };
  const carry = { id: "rubber-duck", name: "Rubber duck", verb: "Squeeze the duck", emoji: "🦆" };

  test("offers the item in hand as a self target, only while standing", () => {
    const targets = collectTargets({ ...base, carry });
    const item = targets.find((t) => t.kind === "item");
    expect(item).toMatchObject({ id: "item:rubber-duck", verb: "Squeeze the duck" });
    expect(isSelfTarget(item!)).toBe(true);
    expect(targetDistance(item!, base.pos)).toBe(ITEM_BIAS);
    const seat = lounge.seats[0]!;
    expect(collectTargets({ ...base, carry, seat }).some((t) => t.kind === "item")).toBe(false);
  });

  test("wins E when nothing else is near, and never steals it from an object at your feet", () => {
    const empty = collectTargets({ ...base, room: { ...lounge, objects: [], doors: [], seats: [] }, carry });
    expect(selectTarget(null, empty, base.pos)).toBe("item:rubber-duck");
    const object = lounge.objects.find((o) => o.kind === "prop")!;
    const near = collectTargets({ ...base, pos: object.stand, carry });
    expect(selectTarget(null, near, object.stand)).not.toBe("item:rubber-duck");
  });
});
