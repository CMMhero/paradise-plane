import type { LobbyAvatar } from "@plaza/contracts";

/**
 * How what someone wears makes them jump (jump.ts, jump-fx.ts, `m.jump` in figure-worn.ts). One row an item: how
 * long it winds up, how high it goes to the eye and how long it hangs there, how it comes down, what the arms do
 * and what it leaves behind. Only a picture: the place on the floor, walking, collisions and seats never change, and
 * nothing is sent. Everybody works it out from the jump they already hear about and the look they already see.
 *
 * Plain data with no imports that run, so the Collection can ask whether a part has a move without the lobby.
 */

export type JumpArms = "throw" | "fly" | "hang" | "raise" | "ride" | "spread";
export type JumpFx = "smoke" | "rocket" | "steam" | "gust" | "wash" | "ember" | "gold" | "cloud" | "thunder" | "paper";

export type JumpMove = {
  /** Before leaving the floor, ms: the item winds up. */
  wind: number;
  /** Off the floor, ms, and the most units up. */
  air: number;
  height: number;
  /** The shares of `air` going up and staying up there; the rest is the way down. */
  rise: number;
  hover: number;
  /** Down like a thrown ball, or let down gently. */
  fall: "drop" | "glide";
  /** The settling after touchdown, ms, and how hard they land (1 is a plain hop). */
  land: number;
  thud: number;
  /** Units it bobs while up there. */
  bob: number;
  arms: JumpArms;
  fx: JumpFx | null;
  /** Whole turns about on the way. */
  spin?: number;
};

const move = (over: Partial<JumpMove>): JumpMove => ({
  wind: 90,
  air: 900,
  height: 44,
  rise: 0.4,
  hover: 0.2,
  fall: "glide",
  land: 260,
  thud: 0.5,
  bob: 1,
  arms: "fly",
  fx: null,
  ...over,
});

/** A plain hop, as it always was. */
export const HOP: JumpMove = {
  wind: 0,
  air: 450,
  height: 28,
  rise: 0.5,
  hover: 0,
  fall: "drop",
  land: 140,
  thud: 1,
  bob: 0,
  arms: "throw",
  fx: null,
};

const MOON = move({ wind: 60, air: 1100, height: 42, rise: 0.5, hover: 0.04, thud: 0.4, bob: 0, arms: "ride" });
const TWIRL = move({
  wind: 70,
  air: 640,
  height: 34,
  rise: 0.5,
  hover: 0,
  fall: "drop",
  thud: 0.6,
  bob: 0,
  arms: "raise",
  spin: 1,
});

type Moves = { readonly [part: string]: JumpMove };

const EXTRAS: Moves = {
  jetpack: move({ wind: 170, air: 1250, height: 62, rise: 0.34, hover: 0.26, bob: 1.8, fx: "smoke" }),
  wings: move({ wind: 120, air: 1050, height: 46, rise: 0.42, hover: 0.12, arms: "spread", fx: "gust" }),
  "dragon-wings": move({ wind: 150, air: 1150, height: 56, rise: 0.38, hover: 0.14, arms: "spread", fx: "gust" }),
  "mech-wings": move({ wind: 160, air: 1150, height: 58, rise: 0.32, hover: 0.24, bob: 1.2, fx: "wash" }),
  butterfly: move({ wind: 60, air: 1200, height: 40, rise: 0.45, hover: 0.2, bob: 2.2, arms: "spread" }),
  cape: move({ wind: 40, air: 640, height: 34, rise: 0.46, hover: 0, fall: "drop", land: 320, bob: 0, arms: "throw" }),
  balloon: move({ wind: 60, air: 1100, height: 38, rise: 0.46, hover: 0.14, bob: 1.4, thud: 0.3, arms: "raise" }),
  skateboard: move({
    wind: 50,
    air: 680,
    height: 36,
    rise: 0.48,
    hover: 0,
    fall: "drop",
    thud: 0.8,
    bob: 0,
    arms: "ride",
    fx: "gust",
  }),
  umbrella: move({ wind: 40, air: 980, height: 34, rise: 0.26, hover: 0.06, thud: 0.3, bob: 0, arms: "raise" }),
  // v2.48 (figure-livewear.ts).
  "rotor-pack": move({ wind: 220, air: 1350, height: 54, rise: 0.4, hover: 0.26, bob: 2, fx: "wash" }),
  "hang-glider": move({
    wind: 90,
    air: 1450,
    height: 56,
    rise: 0.24,
    hover: 0.08,
    bob: 1.6,
    thud: 0.4,
    arms: "hang",
    fx: "gust",
  }),
  "balloon-bundle": move({
    wind: 130,
    air: 1550,
    height: 50,
    rise: 0.46,
    hover: 0.18,
    bob: 2.4,
    thud: 0.2,
    arms: "raise",
  }),
  "paper-wings": move({
    wind: 90,
    air: 1200,
    height: 48,
    rise: 0.3,
    hover: 0.1,
    bob: 1.2,
    thud: 0.3,
    arms: "spread",
    fx: "paper",
  }),
  "steam-pack": move({ wind: 240, air: 1250, height: 62, rise: 0.34, hover: 0.24, bob: 1.6, fx: "steam" }),
  "crane-hook": move({
    wind: 200,
    air: 1500,
    height: 60,
    rise: 0.4,
    hover: 0.22,
    bob: 0.6,
    thud: 0.4,
    arms: "hang",
    fx: "gust",
  }),
  "drone-pack": move({
    wind: 160,
    air: 1400,
    height: 56,
    rise: 0.38,
    hover: 0.26,
    bob: 1.8,
    thud: 0.3,
    arms: "ride",
    fx: "wash",
  }),
  "phoenix-wings": move({
    wind: 170,
    air: 1400,
    height: 68,
    rise: 0.4,
    hover: 0.18,
    bob: 1.4,
    arms: "spread",
    fx: "ember",
  }),
  praba: move({
    wind: 180,
    air: 1500,
    height: 64,
    rise: 0.38,
    hover: 0.3,
    bob: 1,
    thud: 0.3,
    arms: "raise",
    fx: "gold",
  }),
};
const SHOES: Moves = {
  "hover-shoes": move({ wind: 70, air: 860, height: 40, rise: 0.36, hover: 0.2, arms: "ride", fx: "wash" }),
  "rocket-boots": move({
    wind: 170,
    air: 1150,
    height: 60,
    rise: 0.36,
    hover: 0.22,
    bob: 1.8,
    arms: "ride",
    fx: "rocket",
  }),
  "spring-shoes": move({
    wind: 150,
    air: 800,
    height: 60,
    rise: 0.5,
    hover: 0,
    fall: "drop",
    land: 340,
    thud: 1,
    bob: 0,
    arms: "throw",
  }),
  "cloud-steps": move({
    wind: 90,
    air: 1300,
    height: 52,
    rise: 0.44,
    hover: 0.16,
    bob: 1.6,
    thud: 0.2,
    arms: "spread",
    fx: "cloud",
  }),
  "thunder-boots": move({
    wind: 150,
    air: 820,
    height: 64,
    rise: 0.4,
    hover: 0.06,
    fall: "drop",
    land: 320,
    thud: 1.25,
    bob: 0,
    arms: "throw",
    fx: "thunder",
  }),
  "moon-boots": MOON,
  "roller-skates": TWIRL,
  ballet: TWIRL,
};
const HATS: Moves = {
  propeller: move({ wind: 140, air: 1100, height: 44, rise: 0.42, hover: 0.2, bob: 1.6, fx: "wash" }),
  "astro-bubble": MOON,
};
const OUTFITS: Moves = { spacesuit: MOON };

const TABLE: { readonly [field: string]: Moves } = { extra: EXTRAS, shoes: SHOES, hat: HATS, outfit: OUTFITS };

/** The move of one look part, or null when it jumps like anybody. */
export const jumpMoveOf = (field: string, value: string): JumpMove | null => TABLE[field]?.[value] ?? null;

/** How someone in this look jumps. What is on the back lifts them before the shoes do, those before a hat. */
export const jumpMoveFor = (look: Pick<LobbyAvatar, "extra" | "shoes" | "hat" | "outfit">): JumpMove =>
  EXTRAS[look.extra] ?? SHOES[look.shoes] ?? HATS[look.hat] ?? OUTFITS[look.outfit] ?? HOP;

/** Every part with a move, `field:value` (tests, docs). */
export const JUMPERS: readonly string[] = Object.entries(TABLE).flatMap(([field, moves]) =>
  Object.keys(moves).map((value) => `${field}:${value}`),
);
