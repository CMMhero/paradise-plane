import { z } from "zod";
import { rule, rulesOpen, UNLOCK_LEVELS, type UnlockContext, type UnlockRule } from "./collection-unlocks.ts";
import { LobbyHeldCard } from "./lobby-held-card.ts";
import { withWays } from "./unlock-ways.ts";

/**
 * The lobby inventory (v2.41.1): small things a person owns and can carry in their hand. Each item
 * is the pocket version of a prop already in the building (the garden's rubber duck, the lounge's
 * cube and RC car, the office desk fan, the paper stacks and planes), so carrying one and pressing E
 * plays it for the room the way the prop does.
 *
 * No item is sold directly. An item is owned once one of its unlock rules passes (the same
 * any-of rules as every other Collection reward, `collection-unlocks.ts`); the server writes the
 * grant lazily on `GET /api/lobby/inventory` with the moment the rule first passed when the
 * database knows it (so the Collection's "unlocked at" stays honest), else the time of the read.
 * Starter items (`always`) are granted on the first read. A grant is never taken back: a seasonal
 * item stays after its season ends. The 2.44 gadgets use a `pack` rule: owned once drawn from a
 * Gadget pack (`item-packs.ts`), granted with source `pack`.
 *
 * In presence a person carries at most one item: `LobbyPerson.carry`, the item id only. Plays go
 * over the room socket as `{kind: "item", item, act, seed, n?}`: no free text, everything others see
 * is worked out from the item, the act, the seed and the count (like `prop`, lobby-props.ts). The server checks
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
  "juggle",
  "lato",
  "wrap",
  "kendama",
  "diabolo",
  "bekel",
  "takraw",
  "bounce",
  "cradle",
  "slime",
  "popper",
  "angklung",
  "poi",
  "radio",
] as const;
export type ItemPlay = (typeof ITEM_PLAYS)[number];

/** How an item is obtained, for the panel's badge and the admin catalog. Derived from its rules. */
export type ItemSource = "starter" | "level" | "achievement" | "season" | "pack";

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
  /** The prompt's verb when it differs from the play's ("Shake the maracas"), 2.44. */
  verb?: string;
  /** What using it says over the head, one picked by the seed; the play's own line when absent. */
  lines?: readonly string[];
};

/** Ids are stored (`lobby_inventory.item_id`, `lobby_carry`, showcase refs): never rename one. */
const ITEM_DEFS = [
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
  // Packs (p244): the stress ball and the coin for everyone, the rest from the Gadget pack.
  {
    id: "stress-ball",
    name: "Stress ball",
    emoji: "🟠",
    rarity: "common",
    play: "duck",
    blurb: "Squish it during the quarterly review.",
    rules: [rule.always()],
    verb: "Squeeze the stress ball",
    lines: ["🟠 Squish.", "🟠 Ahh, better."],
  },
  {
    id: "lucky-coin",
    name: "Lucky coin",
    emoji: "🪙",
    rarity: "common",
    play: "spin",
    blurb: "Heads you ship it, tails you ship it anyway.",
    rules: [rule.level(6)],
    verb: "Flip the coin",
    lines: ["🪙 Heads!", "🪙 Tails!"],
  },
  {
    id: "spinning-top",
    name: "Spinning top",
    emoji: "🌪️",
    rarity: "common",
    play: "spin",
    blurb: "A wooden top with a red band. Spins longer than the meeting.",
    rules: [rule.pack("item:spinning-top")],
    verb: "Spin the top",
  },
  {
    id: "squeaky-chicken",
    name: "Squeaky chicken",
    emoji: "🐔",
    rarity: "common",
    play: "duck",
    blurb: "The rubber duck's louder cousin.",
    rules: [rule.pack("item:squeaky-chicken")],
    verb: "Squeeze the chicken",
    lines: ["🐔 BAWK!", "🐔 Bwaaak!"],
  },
  {
    id: "pinwheel",
    name: "Pinwheel",
    emoji: "🎐",
    rarity: "uncommon",
    play: "fan",
    blurb: "Four paper sails on a stick. Blow and the room gets a breeze.",
    rules: [rule.pack("item:pinwheel")],
    verb: "Blow the pinwheel",
  },
  {
    id: "maracas",
    name: "Maracas",
    emoji: "🪇",
    rarity: "uncommon",
    play: "snow",
    blurb: "Shake, shake, shake. Instant Friday.",
    rules: [rule.pack("item:maracas")],
    verb: "Shake the maracas",
    lines: ["🪇 Chk-chk-chk!", "🪇 Cha-cha!"],
  },
  {
    id: "music-box",
    name: "Music box",
    emoji: "🎶",
    rarity: "rare",
    play: "spin",
    blurb: "Wind the key, the dancer turns, the tune is almost the one you remember.",
    rules: [rule.pack("item:music-box")],
    verb: "Wind the music box",
    lines: ["🎶 Plink plink plonk...", "🎶 La la la..."],
  },
  {
    id: "toy-robot",
    name: "Wind-up robot",
    emoji: "🤖",
    rarity: "rare",
    play: "pet",
    blurb: "Tin, two antennas and one opinion.",
    rules: [rule.pack("item:toy-robot")],
    verb: "Wind up the robot",
    lines: ["🤖 Beep boop.", "🤖 Task accepted.", "🤖 Low battery."],
  },
  {
    id: "crystal-ball",
    name: "Crystal ball",
    emoji: "🔮",
    rarity: "epic",
    play: "ball8",
    blurb: "Like the 8-ball, but it takes itself seriously.",
    rules: [rule.pack("item:crystal-ball")],
    verb: "Gaze into the ball",
    lines: [
      "🔮 I see... a deadline.",
      "🔮 The mist says yes.",
      "🔮 A parcel arrives soon.",
      "🔮 Ask after lunch.",
      "🔮 Fortune favors the bold.",
    ],
  },
  {
    id: "lava-lamp",
    name: "Lava lamp",
    emoji: "🫧",
    rarity: "epic",
    play: "snow",
    blurb: "Warm blobs rising forever. Shake it and they dance.",
    rules: [rule.pack("item:lava-lamp")],
    verb: "Shake the lava lamp",
    lines: ["🫧 Blub...", "🫧 Groovy."],
  },
  {
    id: "dragon-egg",
    name: "Dragon egg",
    emoji: "🥚",
    rarity: "legendary",
    play: "pet",
    blurb: "Warm to the touch. Something inside is waiting.",
    rules: [rule.pack("item:dragon-egg")],
    verb: "Warm the egg",
    lines: ["🥚 *crack*... not yet.", "🥚 It wiggled!", "🥚 A tiny roar inside."],
  },
  // Toys to keep going (2.46): a press in rhythm builds on the last one (plaza-ui `item-toys.ts`).
  {
    id: "juggling-balls",
    name: "Juggling balls",
    emoji: "🤹",
    rarity: "common",
    play: "juggle",
    blurb: "Three balls, hand to hand. Press in time for a fourth and a fifth. Two bad presses and they all come down.",
    rules: [rule.always()],
  },
  {
    id: "bubble-wrap",
    name: "Bubble wrap",
    emoji: "🫧",
    rarity: "common",
    play: "wrap",
    blurb: "Sixteen bubbles, one pop each. Then, luckily, there is another sheet.",
    rules: [rule.always()],
  },
  {
    id: "bouncy-ball",
    name: "Bouncy ball",
    emoji: "🏐",
    rarity: "common",
    play: "bounce",
    blurb: "Throw it at the floor. Harder each time, until it clears your head.",
    rules: [rule.level(UNLOCK_LEVELS.early)],
  },
  {
    id: "bekel-ball",
    name: "Bekel",
    emoji: "🔴",
    rarity: "common",
    play: "bekel",
    blurb: "One bounce to grab the brass seeds: one, then two, then all five.",
    rules: [rule.level(UNLOCK_LEVELS.settled)],
  },
  {
    id: "lato-lato",
    name: "Lato-lato",
    emoji: "🪩",
    rarity: "uncommon",
    play: "lato",
    blurb: "Tek, tek, tek. Keep the beat and the balls meet over your hand too.",
    rules: [rule.level(UNLOCK_LEVELS.seasoned), rule.achievement("nyala-terus")],
  },
  {
    id: "takraw-ball",
    name: "Takraw ball",
    emoji: "⚽",
    rarity: "uncommon",
    play: "takraw",
    blurb: "Rattan, and it must not touch the floor. Press as it comes down.",
    rules: [rule.level(UNLOCK_LEVELS.elite), rule.achievement("beres")],
  },
  {
    id: "diabolo",
    name: "Diabolo",
    emoji: "⏳",
    rarity: "rare",
    play: "diabolo",
    blurb: "Spin it up on the string, then throw it over your head and catch it.",
    rules: [rule.level(18)],
  },
  {
    id: "glow-poi",
    name: "Glow poi",
    emoji: "🎆",
    rarity: "epic",
    play: "poi",
    blurb: "Two lights on two cords. Each press learns the next pattern.",
    rules: [rule.level(26)],
  },
  {
    id: "pop-it",
    name: "Pop-it",
    emoji: "🌈",
    rarity: "common",
    play: "wrap",
    blurb: "Rainbow silicone. Pop one side, flip it over, pop the other.",
    rules: [rule.pack("item:pop-it")],
    verb: "Pop the pop-it",
  },
  {
    id: "slime",
    name: "Slime",
    emoji: "🟢",
    rarity: "uncommon",
    play: "slime",
    blurb: "Pull it, pull it further, and it snaps back with a slap.",
    rules: [rule.pack("item:slime")],
  },
  {
    id: "angklung",
    name: "Angklung",
    emoji: "🎋",
    rarity: "uncommon",
    play: "angklung",
    blurb: "Shake the bamboo. One note a press, so the tune is up to you.",
    rules: [rule.pack("item:angklung")],
  },
  {
    id: "kendama",
    name: "Kendama",
    emoji: "🏮",
    rarity: "rare",
    play: "kendama",
    blurb: "Big cup, small cup, spike. Wait for the ball to settle before the next one.",
    rules: [rule.pack("item:kendama")],
  },
  {
    id: "newtons-cradle",
    name: "Newton's cradle",
    emoji: "⚖️",
    rarity: "rare",
    play: "cradle",
    blurb: "Click, clack. Press again to lift two balls, then three.",
    rules: [rule.pack("item:newtons-cradle")],
  },
  {
    id: "party-popper",
    name: "Party popper",
    emoji: "🎉",
    rarity: "epic",
    play: "popper",
    blurb: "For closed tickets, birthdays and Tuesdays. Every third one is the big one.",
    rules: [rule.pack("item:party-popper")],
  },
  // v2.47: a pretend walkie talkie. It plays a squelch and says a line; nothing is recorded or sent.
  {
    id: "walkie-talkie",
    name: "Walkie talkie",
    emoji: "📻",
    rarity: "uncommon",
    play: "radio",
    blurb: "An HT from the yard. Press, talk, over. Every other HT in the room crackles.",
    rules: [rule.level(5)],
    lines: [
      "Roger!",
      "Copy that. Over.",
      "Ganti, ganti. Over.",
      "Unit two, come in. Over.",
      "Standing by. Over.",
      "Loud and clear!",
    ],
  },
] as const satisfies readonly InventoryItemDef[];

export type InventoryItemId = (typeof ITEM_DEFS)[number]["id"];
/** The items with every way in: the rules above, the extra ways and the shop (`unlock-ways.ts`). */
export const INVENTORY_ITEMS: readonly (InventoryItemDef & { id: InventoryItemId })[] = withWays<
  InventoryItemDef & { id: InventoryItemId }
>("item", ITEM_DEFS);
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
  if (first.kind === "pack") return "pack";
  return "achievement";
}

/** Items `ctx` opens now, in catalog order. Owning is the stored grant; this is what a read grants. */
export const openItems = (ctx: UnlockContext): InventoryItemDef[] =>
  (INVENTORY_ITEMS as readonly InventoryItemDef[]).filter((item) => rulesOpen(item.rules, ctx));

// ---------------------------------------------------------------------------------------------
// REST
// ---------------------------------------------------------------------------------------------

/** Why a row exists: a starter given on the first read, or a rule that passed. */
export const InventoryGrantSource = z.enum(["starter", "unlock", "pack"]);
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

/** Rows of items this build knows: a tab older than the server leaves out the newer ones instead of losing the lot. */
const knownRows = <T extends z.ZodType>(row: T) =>
  z.preprocess(
    (rows) => (Array.isArray(rows) ? rows.filter((one: { id?: unknown } | null) => BY_ID.has(String(one?.id))) : rows),
    z.array(row),
  );

/** `GET /api/lobby/inventory`: what the person owns (catalog order), what they carry, what is still shut. */
export const LobbyInventory = z.object({
  items: knownRows(OwnedItem),
  carried: InventoryItemId.nullable().catch(null),
  /** The Paradise TCG card in their hand (lobby-held-card.ts). Optional: an older server sends none. */
  held_card: LobbyHeldCard.optional(),
  locked: knownRows(LockedItem),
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

/**
 * Item plays: ten in a burst, then four a second, so a toy played in rhythm (2.46: the lato-lato's beat,
 * a row of bubbles) reaches the room. Extra ones are dropped quietly; the count travels with every
 * press, so the next one puts everyone right again.
 */
export const ITEM_BURST = 10;
export const ITEM_PER_S = 4;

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
  /** A count the outcome depends on: the cube's twist, the bubbles popped, a combo (plaza-ui `item-rig.ts`). */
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
