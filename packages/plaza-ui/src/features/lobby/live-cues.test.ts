import { DEFAULT_AVATAR, LOBBY_EXTRAS, type LobbyAvatar } from "@plaza/contracts";
import { afterEach, describe, expect, test } from "vite-plus/test";
import { clearCues, cueInput, REST_MS, stepCue, WAIT_SLOT_MS, type CueInput } from "./live-cues";
import { ANIMATED, isAnimated, moveWords, MOMENT_MS, TRIGGERS, triggersOf, triggersWorn } from "./live-moves";
import { JUMPERS } from "./jump-moves";
import { PARTS } from "./avatar-parts";

afterEach(clearCues);
const wear = (over: Partial<LobbyAvatar>): LobbyAvatar => ({ ...DEFAULT_AVATAR, extra: "none", ...over });
const T = 1_000_000;
const run = (look: LobbyAvatar, f: Partial<CueInput>, from: number, ms: number, reduced = false) => {
  let cue = null;
  for (let now = from; now <= from + ms; now += 16)
    cue = stepCue("a", look, { ...cueInput(), ...f }, now, 16, 5, reduced);
  return cue;
};

describe("the table", () => {
  test("every row is a real part with a known trigger, told in whole sentences", () => {
    for (const id of ANIMATED) {
      const [field, value] = id.split(":") as [keyof typeof PARTS, string];
      expect(PARTS[field], id).toHaveProperty([value]);
      const list = triggersOf(field, value);
      expect(list.length, id).toBeGreaterThan(0);
      expect(list.length, id).toBeLessThanOrEqual(4);
      for (const trigger of list) expect(TRIGGERS).toContain(trigger);
      expect(moveWords(field, value), id).toMatch(/^([A-Z][^.—]+\. ?)+$/);
    }
  });
  test("whatever jumps its own way says so", () => {
    for (const id of JUMPERS) {
      const [field, value] = id.split(":") as [string, string];
      expect(triggersOf(field, value), id).toContain("jump");
    }
  });
  test("a plain look listens to nothing", () => {
    expect(triggersWorn(wear({ hat: "none", shoes: "none" }))).toBeNull();
    expect(isAnimated("extra", LOBBY_EXTRAS[0])).toBe(false);
  });
});

describe("states", () => {
  test("ease in and out, and only the ones the look answers to", () => {
    const look = wear({ extra: "lantern" });
    const soon = { ...run(look, { dark: 1, rain: 1 }, T, 100)! };
    expect(soon.dark).toBe(1); // Lights were off before they came into view.
    expect(soon.rain).toBe(0);
    const later = { ...run(look, {}, T + 116, 160)! };
    expect(later.dark).toBeGreaterThan(0.3);
    expect(later.dark).toBeLessThan(0.9);
    expect(run(look, {}, T + 300, 3_000)!.dark).toBe(0);
  });
});

describe("moments", () => {
  const look = wear({ extra: "scarf" });
  test("a stop plays once after a run, not after a step", () => {
    run(look, {}, T, 100);
    run(look, { walking: true }, T + 116, 200);
    expect(run(look, {}, T + 332, 32)!.hit).toBeNull();
    run(look, { walking: true }, T + 2_000, 800);
    expect(run(look, {}, T + 2_816, 32)!.hit).toBe("stop");
    expect(run(look, {}, T + 2_864, MOMENT_MS.stop)!.hit).toBeNull();
  });
  test("one at a time, with a rest between", () => {
    const cape = wear({ extra: "cape" });
    run(cape, { facing: "left" }, T, 50);
    expect(run(cape, { facing: "right" }, T + 66, 32)!.hit).toBe("turn");
    run(cape, { facing: "right" }, T + 114, MOMENT_MS.turn);
    expect(run(cape, { facing: "left" }, T + 900, 32)!.hit).toBeNull();
    run(cape, { facing: "left" }, T + 948, REST_MS);
    expect(run(cape, { facing: "right" }, T + 2_600, 32)!.hit).toBe("turn");
  });
  test("standing still comes round on the shared clock, the same for two in step", () => {
    const paper = wear({ extra: "paper-wings" });
    const starts = (sub: string, seed: number, twin: boolean) => {
      for (let now = T; now < T + WAIT_SLOT_MS * 3; now += 50)
        if (stepCue(sub, paper, { ...cueInput(), twin }, now, 50, seed, false)!.hit === "idle") return now;
      return 0;
    };
    expect(starts("b", 11, true)).toBe(starts("c", 60, true));
    expect(starts("d", 11, false)).not.toBe(starts("e", 60, false));
  });
  test("reduced motion: the light still answers, nothing moves", () => {
    const wand = wear({ extra: "cape" });
    run(wand, { facing: "left" }, T, 50, true);
    expect(run(wand, { facing: "right" }, T + 66, 32, true)!.hit).toBeNull();
    clearCues();
    expect(run(wear({ extra: "lantern" }), { dark: 1 }, T, 32, true)!.dark).toBe(1);
  });
  test("a frame makes no new cue", () => {
    const one = stepCue("a", look, cueInput(), T, 16, 5, false);
    expect(stepCue("a", look, cueInput(), T + 16, 16, 5, false)).toBe(one);
  });
});
