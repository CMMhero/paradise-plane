import { describe, expect, test } from "vite-plus/test";
import {
  afterShown,
  blankTapAction,
  canAdvance,
  DEAL_MS,
  ENTRANCE,
  initialFlow,
  isTap,
  LEAVE_MS,
  packFlowReducer,
  rareLevel,
  TAP_SLOP,
  type PackFlow,
  type Pull,
} from "./pack-flow";

const pull = (slot: number, rarity: Pull["rarity"]): Pull => ({
  slot,
  card_id: `S1-00${slot}`,
  rarity,
  finish: "standard",
  serial: null,
  is_new: true,
});
const pack = [pull(1, "common"), pull(2, "common"), pull(3, "uncommon"), pull(4, "rare"), pull(5, "mythic")];

const dealt = (cards = pack, now = 1000): PackFlow =>
  packFlowReducer(packFlowReducer(initialFlow, { type: "rip" }), { type: "dealt", cards, now });

describe("pack flow", () => {
  test("a sealed pack only tears once, and cards are dealt only after the tear", () => {
    expect(packFlowReducer(initialFlow, { type: "dealt", cards: pack, now: 0 })).toEqual(initialFlow);
    const ripping = packFlowReducer(initialFlow, { type: "rip" });
    expect(ripping.phase).toBe("ripping");
    expect(packFlowReducer(ripping, { type: "rip" })).toBe(ripping);
    expect(dealt().phase).toBe("reveal");
  });

  test("the first card is locked while the stack rises", () => {
    const state = dealt(pack, 1000);
    if (state.phase !== "reveal") throw new Error("expected reveal");
    expect(state.index).toBe(0);
    expect(state.busyUntil).toBe(1000 + DEAL_MS);
    expect(canAdvance(state, 1000 + DEAL_MS - 1)).toBe(false);
    expect(packFlowReducer(state, { type: "tap", now: 1000 + DEAL_MS - 1 })).toBe(state);
  });

  test("a tap advances to the next card: exit first, then the next one is on top", () => {
    let state = dealt(pack, 0);
    state = packFlowReducer(state, { type: "tap", now: DEAL_MS });
    if (state.phase !== "reveal") throw new Error("expected reveal");
    expect(state.leaving).toBe(true);
    expect(state.index).toBe(0);
    state = packFlowReducer(state, { type: "advance", now: DEAL_MS + LEAVE_MS });
    if (state.phase !== "reveal") throw new Error("expected reveal");
    expect(state.index).toBe(1);
    expect(state.leaving).toBe(false);
  });

  test("a second tap while the card is flying off does nothing", () => {
    const first = packFlowReducer(dealt(pack, 0), { type: "tap", now: DEAL_MS });
    expect(packFlowReducer(first, { type: "tap", now: DEAL_MS + 10 })).toBe(first);
  });

  test("a rare entrance blocks taps until it is done, and a longer one for each step up", () => {
    const cards = [pull(1, "common"), pull(2, "rare")];
    let state = packFlowReducer(dealt(cards, 0), { type: "tap", now: DEAL_MS });
    state = packFlowReducer(state, { type: "advance", now: 2000 });
    if (state.phase !== "reveal") throw new Error("expected reveal");
    expect(state.busyUntil).toBe(2000 + ENTRANCE.rare![0]);
    expect(canAdvance(state, 2000 + ENTRANCE.rare![0] - 1)).toBe(false);
    expect(packFlowReducer(state, { type: "tap", now: 2100 })).toBe(state);
    expect(canAdvance(state, 2000 + ENTRANCE.rare![0])).toBe(true);
    const durations = (["rare", "epic", "legendary", "mythic"] as const).map((rarity) => ENTRANCE[rarity]![0]);
    expect(durations).toEqual([...durations].sort((a, b) => a - b));
    expect(new Set(durations).size).toBe(4);
  });

  test("a rare on top of the pack locks the first tap for the rise and its own entrance", () => {
    const state = dealt([pull(1, "mythic")], 0);
    if (state.phase !== "reveal") throw new Error("expected reveal");
    expect(state.busyUntil).toBe(DEAL_MS + ENTRANCE.mythic![0]);
  });

  test("the last card ends in the summary with all five pulls", () => {
    let state = dealt(pack, 0);
    let now = 100_000;
    for (let i = 0; i < pack.length; i++) {
      state = packFlowReducer(state, { type: "tap", now });
      state = packFlowReducer(state, { type: "advance", now: now + LEAVE_MS });
      now += 100_000;
    }
    expect(state).toEqual({ phase: "summary", cards: pack });
    expect(packFlowReducer(state, { type: "tap", now })).toBe(state);
  });

  test("an advance without a tap is ignored, and reset starts over", () => {
    const state = dealt(pack, 0);
    expect(packFlowReducer(state, { type: "advance", now: 5000 })).toBe(state);
    expect(packFlowReducer(state, { type: "reset" })).toEqual(initialFlow);
  });

  test("skip jumps from the reveal straight to the summary with every card, and does nothing elsewhere", () => {
    const state = dealt(pack, 0);
    expect(packFlowReducer(state, { type: "skip" })).toEqual({ phase: "summary", cards: pack });
    expect(packFlowReducer(initialFlow, { type: "skip" })).toBe(initialFlow);
  });

  test("rare level grows with rarity; commons are below zero", () => {
    expect(
      ["common", "uncommon", "rare", "epic", "legendary", "mythic", "exotic", "class2500"].map((r) =>
        rareLevel(r as Pull["rarity"]),
      ),
    ).toEqual([-2, -1, 0, 1, 2, 3, 4, 5]);
  });
});

describe("taps", () => {
  test("a press that barely moves is a tap; a longer one is a drag", () => {
    expect(isTap(0, 0)).toBe(true);
    expect(isTap(TAP_SLOP - 1, 0)).toBe(true);
    expect(isTap(TAP_SLOP, 0)).toBe(false);
    expect(isTap(6, 6)).toBe(false);
  });

  test("a tap on blank space advances the reveal, opens the next pack on the summary, and nothing else", () => {
    const none = { hasNextPack: false, inspecting: false };
    const waiting = { hasNextPack: true, inspecting: false };
    expect(blankTapAction("reveal", none)).toBe("advance");
    expect(blankTapAction("summary", waiting)).toBe("next-pack");
    expect(blankTapAction("summary", none)).toBeNull();
    expect(blankTapAction("sealed", waiting)).toBeNull();
    expect(blankTapAction("ripping", waiting)).toBeNull();
    // The inspector (open, or closing on this very tap) swallows it.
    expect(blankTapAction("summary", { hasNextPack: true, inspecting: true })).toBeNull();
    expect(blankTapAction("reveal", { hasNextPack: false, inspecting: true })).toBeNull();
  });
});

test("the beat before a turn starts once the back is on screen, however long that took", async () => {
  const frames: (() => void)[] = [];
  const real = globalThis.requestAnimationFrame;
  globalThis.requestAnimationFrame = ((run: () => void) => frames.push(run)) as typeof requestAnimationFrame;
  let turned = 0;
  afterShown(() => (turned += 1), 5);
  const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
  await wait(30);
  expect(turned).toBe(0);
  frames.shift()!();
  frames.shift()!();
  await wait(30);
  expect(turned).toBe(1);
  globalThis.requestAnimationFrame = real;
});
