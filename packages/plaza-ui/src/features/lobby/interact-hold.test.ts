import { INVENTORY_ITEMS, ITEM_PER_S, LOBBY_ROOMS, objectKind, PROP_PER_S } from "@plaza/contracts";
import { afterEach, describe, expect, test } from "vite-plus/test";
import {
  HOLD_MAX_MS,
  holdStep,
  ITEM_HOLD,
  OBJECT_HOLD,
  objectHold,
  RENEW_LEFT_MS,
  renewDue,
  type HoldState,
} from "./interact-hold";
import { objectAction } from "./world-objects";
import { asHeldRepeat, foundFeat, foundSecret, resetPlay, setPlaySender, stepFeat } from "./world-play";

const objects = LOBBY_ROOMS.flatMap((room) => room.objects);

describe("what goes on while E is held", () => {
  test("every item: a rhythm the server lets through, or once (the sketch pad opens a panel)", () => {
    for (const { id } of INVENTORY_ITEMS) {
      const rule = (ITEM_HOLD as Record<string, unknown>)[id] ?? "once";
      if (typeof rule === "number") expect(1000 / rule, id).toBeLessThan(ITEM_PER_S);
      else expect(["once", "beat"], id).toContain(rule);
    }
    expect(ITEM_HOLD["sketch-pad"]).toBeUndefined();
    const ids = new Set<string>(INVENTORY_ITEMS.map((item) => item.id));
    expect(Object.keys(ITEM_HOLD).filter((id) => !ids.has(id))).toEqual([]);
  });

  test("every object in the building: lifts, switches, panels and shared feeders are used once", () => {
    for (const object of objects) {
      const rule = objectHold(object);
      const kind = objectKind(object.kind);
      if (rule === "once") continue;
      const name = `${object.kind}:${object.bind}`;
      expect(kind.toggle ?? false, name).toBe(false);
      expect(["use", "run"], name).toContain(objectAction(object));
      if (kind.mode === "server") {
        // Renewed after the cooldown and before the last use runs out, so it never breaks off.
        expect(rule, name).toBe("renew");
        expect(kind.busyMs - RENEW_LEFT_MS, name).toBeGreaterThan(kind.cooldownMs);
      } else expect(1000 / (rule as number), name).toBeLessThan(PROP_PER_S);
    }
    const once = ["lift", "coffee", "vending", "water", "microwave", "aquarium", "toggle", "screen", "tv", "shelf"];
    for (const object of objects) if (once.includes(object.kind)) expect(objectHold(object), object.id).toBe("once");
    // What counts towards something is pressed, not held.
    for (const bind of ["piggy", "rubik", "fern", "planter", "candyjar", "compactor"])
      expect(objectHold({ kind: "prop", bind }), bind).toBe("once");
  });

  test("no rule is left behind for something that is no longer there", () => {
    const keys = new Set(objects.flatMap((object) => [object.kind, `${object.kind}:${object.bind}`]));
    expect(Object.keys(OBJECT_HOLD).filter((key) => !keys.has(key))).toEqual([]);
  });
});

test("a machine is asked for again just before its set ends, and not every tick while the answer is out", () => {
  expect(renewDue(8_000, 0, 7_000)).toBe(false);
  expect(renewDue(8_000, 0, 7_400)).toBe(true);
  expect(renewDue(8_000, 7_400, 7_440)).toBe(false);
  expect(renewDue(null, 7_400, 9_000)).toBe(false);
  expect(renewDue(null, 7_400, 10_000)).toBe(true);
});

describe("holdStep", () => {
  const hold = (over: Partial<HoldState> = {}): HoldState => ({ id: "x", rule: 1_000, since: 0, last: 0, ...over });
  const here = { there: true, coming: false, due: false };
  test("the next move follows as the last ends; a short press is just that", () => {
    expect(holdStep(hold(), 900, here)).toBe("wait");
    expect(holdStep(hold(), 1_000, here)).toBe("again");
    expect(holdStep(hold({ rule: 100 }), 150, here)).toBe("wait");
    expect(holdStep(hold({ rule: "beat" }), 900, here)).toBe("wait");
    expect(holdStep(hold({ rule: "beat" }), 900, { ...here, due: true })).toBe("again");
  });
  test("waits while you walk up, gives up when it is out of reach, never used, or after minutes", () => {
    expect(holdStep(hold({ last: null }), 3_000, { ...here, there: false, coming: true })).toBe("wait");
    expect(holdStep(hold({ last: null }), 3_000, here)).toBe("stop");
    expect(holdStep(hold(), 3_000, { ...here, there: false })).toBe("stop");
    expect(holdStep(hold({ last: HOLD_MAX_MS }), HOLD_MAX_MS + 1, here)).toBe("stop");
  });
});

describe("holding earns nothing", () => {
  afterEach(() => resetPlay());
  test("a held repeat finds no secret and moves no feat on; the next press does", () => {
    const sent: unknown[] = [];
    setPlaySender((data) => sent.push(data));
    asHeldRepeat(() => {
      foundSecret("bullseye");
      foundFeat("long-flight");
      for (let i = 0; i < 9; i++) stepFeat("feed-fish", 5);
    });
    expect(sent).toEqual([]);
    stepFeat("feed-fish", 5);
    foundSecret("bullseye");
    expect(sent).toEqual([{ kind: "secret", id: "bullseye" }]);
  });
});
