import { z } from "zod";
import { rule, rulesOpen, UNLOCK_LEVELS, type UnlockContext, type UnlockRule } from "./collection-unlocks.ts";

/**
 * The lobby inventory (v2.41.1): small things a person owns and can carry in their hand. Each item
 * is the pocket version of a prop already in the building (the garden's rubber duck, the lounge's
 * cube and RC car, the office desk fan, the paper stacks and planes), so carrying one and pressing E
 * plays it for the room the way the prop does.
 *
 * Shop-less: there is no currency. An item is owned once one of its unlock rules passes (the same
 * any-of rules as every other Collection reward, `collection-unlocks.ts`); the server writes the
 * grant lazily on `GET /api/lobby/inventory` with the moment the rule first passed when the
 * database knows it (so the Collection's "unlocked at" stays honest), else the time of the read.
 * Starter items (`always`) are granted on the first read. A grant is never taken back: a seasonal
 * item stays after its season ends.
 *
 * In presence a person carries at most one item: `LobbyPerson.carry`, the item id only. Plays go
 * over the room socket as `{kind: "item", item, act, seed, n?}`: no free text, everything others see
 * is worked out from the item, the act and the seed (like `prop`, lobby-props.ts). The server checks
 * the person carries that item, rate limits it and adds where they stand and face. Nothing is stored.
 *
 * This file imports only collection-unlocks.ts (no lobby.ts), so lobby.ts can import it.
 */

/** The item's look on the shelf and in the hand. Same words as the card rarities. */
export const ITEM_RARITIES = ["common", "uncommon", "rare", "epic", "legendary"] as const;
export type ItemRarity = (typeof ITEM_RARITIES)[number];

/** What using the item does (plaza-ui `world-items.ts` plays each one). */
export const ITEM_PLAYS = [
  "duck",
  "cube",
  "car",
  "fan",
  "paper",
  "plane",
  "snow",
  "spin",
  "yoyo",
  "kite",
  "ball8",
  "crane",
  "bubbles",
  "drone",
  "pet",
  "hoop",
] as const;
export type ItemPlay = (typeof ITEM_PLAYS)[number];

/** How an item is obtained, for the panel's badge and the admin catalog. Derived from its rules. */
export type ItemSource = "starter" | "level" | "achievement" | "season";

export type InventoryItemDef = {
  id: string;
  name: string;
  emoji: string;
  rarity: ItemRarity;
  play: ItemPlay;
  /** One line for the panel and the showcase popover. */
  blurb: string;
  /** Any-of: owned once one passes. */
  rules: readonly UnlockRule[];
};

/** Ids are stored (`lobby_inventory.item_id`, `lobby_carry`, showcase refs): never rename one. */
export const INVENTORY_ITEMS = [
  {
    id: "sketch-pad",
    name: "Sketch pad",
    emoji: "📝",
    rarity: "common",
    play: "paper",
    blurb: "A pad and a pen. Doodle, then hold it up for the room.",
    rules: [rule.always()],
  },
  {
    id: "paper-plane",
    name: "Paper plane",
    emoji: "✈️",
    rarity: "common",
    play: "plane",
    blurb: "Folded from the training room's stack. Throws like the real thing.",
    rules: [rule.always()],
  },
  {
    id: "fidget-spinner",
    name: "Fidget spinner",
    emoji: "🌀",
    rarity: "common",
    play: "spin",
    blurb: "For the meeting that could have been an email.",
    rules: [rule.level(UNLOCK_LEVELS.starter)],
  },
  {
    id: "rubber-duck",
    name: "Rubber duck",
    emoji: "🦆",
    rarity: "uncommon",
    play: "duck",
    blurb: "Squeaks. Also listens to your bugs.",
    rules: [rule.achievement("rahasia-rubber-duck"), rule.level(UNLOCK_LEVELS.basic)],
  },
  {
    id: "desk-fan",
    name: "Desk fan",
    emoji: "🌬️",
    rarity: "rare",
    play: "fan",
    blurb: "Pocket breeze: papers fly, hair blows.",
    rules: [rule.level(UNLOCK_LEVELS.regular)],
  },
  {
    id: "rubik-cube",
    name: "Rubik's cube",
    emoji: "🧊",
    rarity: "rare",
    play: "cube",
    blurb: "Twelve twists and it is solved again. Everyone counts along.",
    rules: [rule.achievement("rahasia-rubik-solved"), rule.level(UNLOCK_LEVELS.seasoned)],
  },
  {
    id: "rc-car",
    name: "RC car",
    emoji: "🏎️",
    rarity: "epic",
    play: "car",
    blurb: "Drives a lap across the floor and comes back.",
    rules: [rule.level(UNLOCK_LEVELS.veteran), rule.trophy(3)],
  },
  {
    id: "snow-globe",
    name: "Snow globe",
    emoji: "🔮",
    rarity: "epic",
    play: "snow",
    blurb: "Given out during the Christmas season, kept for good.",
    rules: [{ kind: "season", season: "christmas" }],
  },
  {
    id: "golden-duck",
    name: "Golden duck",
    emoji: "🐤",
    rarity: "legendary",
    play: "duck",
    blurb: "For a season's top three. The squeak is the same, the shine is not.",
    rules: [rule.seasonRank(3), rule.level(UNLOCK_LEVELS.apex)],
  },
  {
    id: "yo-yo",
    name: "Yo-yo",
    emoji: "🪀",
    rarity: "common",
    play: "yoyo",
    blurb: "Down, sleep, and back up to the hand.",
    rules: [rule.level(7)],
  },
  {
    id: "paper-crane",
    name: "Paper crane",
    emoji: "🕊️",
    rarity: "common",
    play: "crane",
    blurb: "One fold short of a thousand. Flaps when nobody is looking.",
    rules: [rule.level(9)],
  },
  {
    id: "bubble-wand",
    name: "Bubble wand",
    emoji: "🫧",
    rarity: "uncommon",
    play: "bubbles",
    blurb: "Blow a row of bubbles across the room.",
    rules: [rule.achievement("penjaga-akuarium"), rule.level(12)],
  },
  {
    id: "magic-8-ball",
    name: "Magic 8-ball",
    emoji: "🎱",
    rarity: "rare",
    play: "ball8",
    blurb: "Ask it anything. Shake. Accept the answer.",
    rules: [rule.level(16)],
  },
  {
    id: "pocket-pet",
    name: "Pocket pet",
    emoji: "👾",
    rarity: "rare",
    play: "pet",
    blurb: "An egg with a screen. Feed it, pet it, do not forget it.",
    rules: [rule.level(20)],
  },
  {
    id: "desk-hoop",
    name: "Desk basketball",
    emoji: "🏀",
    rarity: "epic",
    play: "hoop",
    blurb: "One shot at a time. Swish or clank.",
    rules: [rule.level(24)],
  },
  {
    id: "kite",
    name: "Kite",
    emoji: "🪁",
    rarity: "epic",
    play: "kite",
    blurb: "There is always a breeze indoors if you believe.",
    rules: [rule.level(28)],
  },
  {
    id: "mini-drone",
    name: "Mini drone",
    emoji: "🛸",
    rarity: "legendary",
    play: "drone",
    blurb: "Takes off, circles your head and lands in your hand.",
    rules: [rule.level(34)],
  },
] as const satisfies readonly InventoryItemDef[];

export type InventoryItemId = (typeof INVENTORY_ITEMS)[number]["id"];
export const InventoryItemId = z.enum(
  INVENTORY_ITEMS.map((item) => item.id) as [InventoryItemId, ...InventoryItemId[]],
);

const BY_ID = new Map<string, InventoryItemDef>(INVENTORY_ITEMS.map((item) => [item.id, item]));

/** The item `id`, or null for an id this build does not know (an older browser, a retired item). */
export const inventoryItem = (id: string | null | undefined): InventoryItemDef | null =>
  id ? (BY_ID.get(id) ?? null) : null;

/** Where an item comes from, by its first rule: the panel shows it as "Starter", "Level 6"... */
export function itemSource(item: Pick<InventoryItemDef, "rules">): ItemSource {
  const first = item.rules[0];
  if (!first || first.kind === "always") return "starter";
  if (first.kind === "level") return "level";
  if (first.kind === "season" || first.kind === "season_rank" || first.kind === "trophy") return "season";
  return "achievement";
}

/** Items `ctx` opens now, in catalog order. Owning is the stored grant; this is what a read grants. */
export const openItems = (ctx: UnlockContext): InventoryItemDef[] =>
  (INVENTORY_ITEMS as readonly InventoryItemDef[]).filter((item) => rulesOpen(item.rules, ctx));

// ---------------------------------------------------------------------------------------------
// REST
// ---------------------------------------------------------------------------------------------

/** Why a row exists: a starter given on the first read, or a rule that passed. */
export const InventoryGrantSource = z.enum(["starter", "unlock"]);
export type InventoryGrantSource = z.infer<typeof InventoryGrantSource>;

export const OwnedItem = z.object({
  id: InventoryItemId,
  source: InventoryGrantSource,
  granted_at: z.iso.datetime(),
});
export type OwnedItem = z.infer<typeof OwnedItem>;

/** An item not owned yet, with its requirement in words ("Level 10 or Season trophy"). */
export const LockedItem = z.object({ id: InventoryItemId, requirement: z.string().max(200) });
export type LockedItem = z.infer<typeof LockedItem>;

/** `GET /api/lobby/inventory`: what the person owns (catalog order), what they carry, what is still shut. */
export const LobbyInventory = z.object({
  items: z.array(OwnedItem),
  carried: InventoryItemId.nullable(),
  locked: z.array(LockedItem),
});
export type LobbyInventory = z.infer<typeof LobbyInventory>;

/** `PUT /api/lobby/inventory/carry`: carry an owned item, or put it away (null). 409 when not owned. */
export const PutCarry = z.object({ item: InventoryItemId.nullable() });
export type PutCarry = z.infer<typeof PutCarry>;

/** One carry change per person this often; faster ones get 429. */
export const CARRY_MIN_GAP_MS = 500;

// ---------------------------------------------------------------------------------------------
// Playing an item for the room
// ---------------------------------------------------------------------------------------------

/** Item plays: four in a burst, then one a second (the same as props). Extra ones are dropped quietly. */
export const ITEM_BURST = 4;
export const ITEM_PER_S = 1;

/** `use` plays it (the squeak, the lap, the twist); `show` holds it up with a bubble and a pop. */
export const ItemAct = z.enum(["use", "show"]);
export type ItemAct = z.infer<typeof ItemAct>;

/** Browser → server: you played with the item you carry. */
export const LobbyItemRequest = z.object({
  kind: z.literal("item"),
  item: InventoryItemId,
  act: ItemAct,
  /** What made the outcome, so every browser draws the same one. Letters, digits and `:._-` only. */
  seed: z
    .string()
    .max(64)
    .regex(/^[\w:.-]*$/),
  /** A count the outcome depends on (the cube's twist). */
  n: z.int().min(0).max(100_000).optional(),
});
export type LobbyItemRequest = z.infer<typeof LobbyItemRequest>;

const coord = z.number().min(-512).max(8192);

/** Server → room: `sub`, standing at `x`, `y` facing `f`, played `item` at server time `at`. */
export const LobbyItemEvent = LobbyItemRequest.extend({
  sub: z.string(),
  at: z.number(),
  x: coord,
  y: coord,
  f: z.enum(["up", "down", "left", "right"]),
});
export type LobbyItemEvent = z.infer<typeof LobbyItemEvent>;

/** Presence: the carried item id. A string, not the enum, so a newer item never breaks an older browser. */
export const LobbyCarry = z.string().max(32).nullable();
