import { GameId } from "@plaza/contracts";
import { beforeEach, describe, expect, test, vi } from "vite-plus/test";
import { GUIDES } from "./guides";

describe("the guides", () => {
  test("every daily game and the others have one, complete and short", () => {
    expect(Object.keys(GUIDES)).toEqual(
      expect.arrayContaining([...GameId.options, "daily-sap", "pipa-dash", "mini-golf"]),
    );
    for (const [game, guide] of Object.entries(GUIDES)) {
      expect(guide.steps.length, game).toBeGreaterThanOrEqual(3);
      expect(guide.steps.length, game).toBeLessThanOrEqual(5);
      const texts = [guide.goal, guide.points, guide.streak, guide.tip, ...Object.values(guide.controls)];
      for (const text of [...texts, ...guide.steps.map((step) => step.text)]) {
        expect(text.length, `${game}: ${text}`).toBeGreaterThan(5);
        expect(text, game).not.toMatch(/—|colour|centre|grey|enquir/);
      }
      expect(guide.goal.match(/\./g)!.length, game).toBeLessThanOrEqual(2);
    }
  });
});

describe("which guides were shown", () => {
  const store = new Map<string, string>();
  beforeEach(() => {
    store.clear();
    vi.resetModules();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => void store.set(key, value),
    });
  });

  test("once per game and browser, and again for new rules", async () => {
    const first = await import("./seen");
    expect(first.seenGuide("spec-match")).toBe(false);
    first.sawGuide("spec-match");
    vi.resetModules();
    const later = await import("./seen");
    expect(later.seenGuide("spec-match")).toBe(true);
    expect(later.seenGuide("spec-match", 2)).toBe(false);
    expect(later.seenGuide("rack-run")).toBe(false);
  });

  test("a browser that stores nothing, or nonsense, shows it once a visit", async () => {
    store.set("plaza-how-to", "{broken");
    const { sawGuide, seenGuide } = await import("./seen");
    expect(seenGuide("group-up")).toBe(false);
    vi.stubGlobal("localStorage", {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    });
    sawGuide("group-up");
    expect(seenGuide("group-up")).toBe(true);
  });
});
