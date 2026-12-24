import { describe, expect, test } from "vite-plus/test";
import type { HostRelease } from "../../../host-lobby-tools";
import {
  createSeenStore,
  groupEntries,
  isUnseen,
  releaseDay,
  releaseTitle,
  seenKey,
  topLines,
  unseenCount,
} from "./changelog-format";

const release: HostRelease = {
  id: "r1",
  version: "2.46.0",
  date: "2026-12-24",
  entries: [
    { type: "Fixed", text: "Fixed a crash" },
    { type: "Added", text: "Added a thing" },
    { type: "Changed", text: "Changed a thing" },
    { type: "Added", text: "Added another" },
  ],
};

describe("changelog format", () => {
  test("lines group as new, changed, fixed, empty groups left out", () => {
    expect(groupEntries(release).map((g) => g.type)).toEqual(["Added", "Changed", "Fixed"]);
    expect(groupEntries({ ...release, entries: [{ type: "Fixed", text: "x" }] }).map((g) => g.type)).toEqual(["Fixed"]);
    expect(groupEntries({ ...release, entries: [] })).toEqual([]);
  });

  test("the top lines put new things first", () => {
    expect(topLines(release, 2)).toEqual(["Added a thing", "Added another"]);
    expect(topLines(release, 0)).toEqual([]);
    expect(topLines(release, 99)).toHaveLength(4);
  });

  test("the title carries the date when it can be read", () => {
    expect(releaseTitle(release)).toBe("2.46.0 · 24 Dec 2026");
    expect(releaseTitle({ ...release, date: "" })).toBe("2.46.0");
    expect(releaseTitle({ ...release, date: "last week" })).toBe("2.46.0 · last week");
  });

  test("the wall screen shows the day alone, or nothing", () => {
    expect(releaseDay(release)).toBe("24 Dec");
    expect(releaseDay({ ...release, date: "" })).toBe("");
    expect(releaseDay({ ...release, date: "last week" })).toBe("");
  });

  test("the mark shows until the current version was seen", () => {
    expect(isUnseen("2.46.0", null)).toBe(true);
    expect(isUnseen("2.46.0", "2.45.0")).toBe(true);
    expect(isUnseen("2.46.0", "2.46.0")).toBe(false);
    expect(isUnseen(undefined, null)).toBe(false);
  });
});

describe("unseen count", () => {
  test("releases before the last seen one are new", () => {
    expect(unseenCount(["2.46.0", "2.45.0", "2.44.0"], "2.44.0")).toBe(2);
    expect(unseenCount(["2.46.0", "2.45.0"], "2.46.0")).toBe(0);
  });

  test("never seen, or seen long ago: only the current release", () => {
    expect(unseenCount(["2.46.0", "2.45.0"], null)).toBe(1);
    expect(unseenCount(["2.46.0", "2.45.0"], "1.0.0")).toBe(1);
    expect(unseenCount([], null)).toBe(0);
  });
});

describe("seen store", () => {
  const fake = () => {
    const data = new Map<string, string>();
    return {
      data,
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
    };
  };

  test("remembers a version per account and tells listeners once", () => {
    const storage = fake();
    const store = createSeenStore(storage);
    let calls = 0;
    store.subscribe(() => (calls += 1));
    expect(store.read("a")).toBeNull();
    store.mark("a", "2.46.0");
    store.mark("a", "2.46.0");
    expect(calls).toBe(1);
    expect(store.read("a")).toBe("2.46.0");
    expect(store.read("b")).toBeNull();
    expect(storage.data.get(seenKey("a"))).toBe("2.46.0");
    expect(createSeenStore(storage).read("a")).toBe("2.46.0");
  });

  test("blocked storage never throws, the tab still remembers", () => {
    const blocked = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    };
    const store = createSeenStore(blocked);
    expect(() => store.mark("a", "2.46.0")).not.toThrow();
    expect(store.read("a")).toBe("2.46.0");
    expect(store.read(null)).toBeNull();
  });
});
