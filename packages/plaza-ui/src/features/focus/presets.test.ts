import { describe, expect, test } from "vite-plus/test";
import {
  addCustomPreset,
  customPresetsKey,
  lengthsText,
  MAX_CUSTOM_PRESETS,
  readCustomPresets,
  writeCustomPresets,
} from "./presets";

const memory = () => {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => map.set(key, value),
  };
};
const mine = { focus_min: 40, break_min: 8, long_break_min: 20, rounds: 3 };

describe("custom focus presets", () => {
  test("are kept per person and read back", () => {
    const store = memory();
    const presets = addCustomPreset([], "Reports", mine, "custom-1");
    expect(writeCustomPresets("ana", presets, store)).toBe(true);
    expect(readCustomPresets("ana", store)).toEqual(presets);
    expect(readCustomPresets("budi", store)).toEqual([]);
    expect(customPresetsKey("ana")).toBe("plaza-focus:ana:presets");
  });

  test("drop anything unreadable or out of bounds", () => {
    const store = memory();
    store.setItem(customPresetsKey("ana"), "{not json");
    expect(readCustomPresets("ana", store)).toEqual([]);
    store.setItem(
      customPresetsKey("ana"),
      JSON.stringify([
        { id: "a", name: "Too long", description: "", settings: { ...mine, focus_min: 500 } },
        { id: "b", name: "Fine", description: "", settings: mine },
      ]),
    );
    expect(readCustomPresets("ana", store).map((p) => p.id)).toEqual(["b"]);
  });

  test("a blank name is named after the lengths, a repeated name replaces, and the list is capped", () => {
    const named = addCustomPreset([], "  ", mine, "x");
    expect(named[0]!.name).toBe("40/8 min · 20 min long break after 3");
    const replaced = addCustomPreset(addCustomPreset([], "Mine", mine, "1"), "mine", { ...mine, focus_min: 45 }, "2");
    expect(replaced.map((p) => [p.id, p.settings.focus_min])).toEqual([["2", 45]]);
    let many = addCustomPreset([], "p0", mine, "0");
    for (let i = 1; i <= MAX_CUSTOM_PRESETS; i++) many = addCustomPreset(many, `p${i}`, mine, String(i));
    expect(many).toHaveLength(MAX_CUSTOM_PRESETS);
    expect(many[0]!.name).toBe(`p${MAX_CUSTOM_PRESETS}`);
  });

  test("a preset without a long break says so by leaving it out", () => {
    expect(lengthsText({ focus_min: 52, break_min: 17, long_break_min: 17, rounds: 4 })).toBe("52/17 min");
  });
});
