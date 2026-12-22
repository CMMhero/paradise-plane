import { describe, expect, test } from "vite-plus/test";
import { createInteractStore } from "./interact-store";
import type { InteractTarget } from "./interact-targets";

const pet = (id: string, x = 0, label = `Pat ${id}`): InteractTarget => ({
  kind: "pet",
  petId: id,
  id: `pet:${id}`,
  label,
  verb: "Pat",
  emoji: "🐾",
  pos: { x, y: 0 },
  reach: { x, y: 0 },
  hit: 18,
  priority: 2,
});

describe("interact store", () => {
  test("tells subscribers only when the selection or the id list changes, never per frame", () => {
    const store = createInteractStore();
    let calls = 0;
    store.subscribe(() => (calls += 1));
    expect(store.publish([pet("a"), pet("b")], "pet:a")).toBe(true);
    for (let x = 0; x < 100; x += 1) expect(store.publish([pet("a", x), pet("b", x)], "pet:a")).toBe(false);
    expect(calls).toBe(1);
    const snapshot = store.get();
    store.publish([pet("a", 5), pet("b", 5)], "pet:a");
    expect(store.get()).toBe(snapshot);
    // The latest list still carries the new positions.
    expect(store.latest().targets[0]!.pos.x).toBe(5);
    store.publish([pet("a"), pet("b")], "pet:b");
    store.publish([pet("a")], "pet:a");
    store.publish([], null);
    expect(calls).toBe(4);
    expect(store.get().targets).toEqual([]);
  });

  test("a changed label counts, a pin shows its target at once, and pets go to the registered patter", () => {
    const store = createInteractStore();
    let calls = 0;
    store.subscribe(() => (calls += 1));
    store.publish([pet("a"), pet("b")], "pet:a");
    store.publish([pet("a", 0, "Pat Mochi"), pet("b")], "pet:a");
    expect(calls).toBe(2);
    store.pin("pet:b", { x: 1, y: 1 });
    expect(store.selected()?.id).toBe("pet:b");
    expect(store.pinned()?.id).toBe("pet:b");
    expect(calls).toBe(3);
    store.pin(null);
    expect(store.pinned()).toBeNull();
    const pats: string[] = [];
    store.patPet("x");
    store.setPatter((id) => pats.push(id));
    store.patPet("b");
    expect(pats).toEqual(["b"]);
  });
});

describe("dormant", () => {
  test("starts awake and holds what the prompt sets", () => {
    const store = createInteractStore();
    expect(store.dormant()).toBe(false);
    store.setDormant(true);
    expect(store.dormant()).toBe(true);
    store.setDormant(false);
    expect(store.dormant()).toBe(false);
  });
});
