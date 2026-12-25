import {
  contextFrom,
  ITEM_PACK_NAMES,
  RARITIES,
  ruleLabel,
  ruleOpen,
  SEASONS,
  unlockRules,
  type CollectionItem,
  type CollectionMe,
  type LobbyAvatar,
  type Rarity,
  type ShowcaseItem,
  type UnlockField,
  type UnlockRule,
} from "@plaza/contracts";
import { partLabel } from "./avatar-parts";
import { isAnimated, moveWords } from "./live-moves";
import { rarityOfPart } from "./look-filter";

/** What a tile says about its item: the name, how rare it is, and how you got it or can. */
export type ItemFacts = {
  name: string;
  rarity: Rarity | null;
  how: string;
  /** What it does by itself, for one that is animated. */
  does?: string;
};

const FREE = "Yours from the start.";
const UNKNOWN = "Yours.";
const KEPT = "Kept from before. Locked again once you switch away.";

/** One formatter: making one per date costs more than everything else on a tile. */
const DAY = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });
const day = (iso: string) => DAY.format(new Date(iso));

/** `Unlocked at level 12`: the rule that opened an item, told as something that happened. */
function gotWords(rule: UnlockRule, name: (code: string) => string): string {
  switch (rule.kind) {
    case "always":
      return "Yours from the start";
    case "level":
      return `Unlocked at level ${rule.level}`;
    case "achievement":
      return `From the ${name(rule.code)} achievement`;
    case "pack":
      return `Found in the ${ITEM_PACK_NAMES[rule.pack]}`;
    case "shop":
      return "Bought in the item shop";
    case "season":
      return `Unlocked during ${SEASONS[rule.season].name}`;
    case "season_rank":
    case "trophy":
      return `Won with a ${ruleLabel(rule).replace(/^Season/, "season")} finish`;
    default: {
      const label = ruleLabel(rule, name);
      return `Unlocked by: ${label.charAt(0).toLowerCase()}${label.slice(1)}`;
    }
  }
}

/** How an owned item came to be yours. Says "Yours." alone when the server cannot tell which way it was. */
export function howGot(item: CollectionItem, me: CollectionMe): string {
  // A gadget once given is kept, whatever its rule says now.
  const given = item.grandfathered && item.id.startsWith("gadget:");
  if (item.grandfathered && !given) return KEPT;
  if (item.rules.some((rule) => rule.kind === "always" || (rule.kind === "level" && rule.level <= 1))) return FREE;
  const context = contextFrom(me.context);
  const open = item.rules.filter((rule) => ruleOpen(rule, context));
  // A pack and the shop open on the same thing: which of the two it was, only the server knows.
  const ways = given ? item.rules : open;
  const rule = item.got ?? (ways.length === 1 ? ways[0] : undefined);
  const at = item.unlocked_at ? ` on ${day(item.unlocked_at)}` : "";
  if (!rule) return at ? `Yours since${at.slice(3)}.` : UNKNOWN;
  return `${gotWords(rule, (code) => me.achievements.find((one) => one.code === code)?.name ?? code)}${at}.`;
}

type Section = "cosmetics" | "border" | "name_style" | "card_style" | "background";
const indexes = new WeakMap<CollectionMe, Map<string, CollectionItem>>();
/** `<field>:<value>` (a look part, a gadget, a title) or `<kind>:<id>` (a border, a name style...) to its row. */
export function collectionItem(me: CollectionMe | undefined, key: string): CollectionItem | undefined {
  if (!me) return undefined;
  let index = indexes.get(me);
  if (!index) {
    index = new Map();
    for (const item of me.cosmetics) index.set(item.id, item);
    for (const section of ["border", "name_style", "card_style", "background"] as const satisfies readonly Section[])
      for (const item of me[section]) index.set(`${section}:${item.id}`, item);
    indexes.set(me, index);
  }
  return index.get(key);
}

const sentence = (words: string) => `${words.replace(/\.$/, "")}.`;

/** A look part on a tile. `lock` is why it is shut (`lockReason`), null when it can be worn. */
export function partFacts(
  me: CollectionMe | undefined,
  field: UnlockField,
  value: string,
  lock: string | null,
  kept = false,
): ItemFacts {
  const item = collectionItem(me, `${field}:${value}`);
  const free = unlockRules(field, value as LobbyAvatar[typeof field]).some(
    (rule) => rule.kind === "level" && rule.level <= 1,
  );
  return {
    name: partLabel(field, value),
    rarity: value === "none" || (free && !item) ? null : rarityOfPart(field, value),
    how: lock ? sentence(lock) : kept ? KEPT : free ? FREE : item && me ? howGot(item, me) : UNKNOWN,
    ...(isAnimated(field, value) && { does: moveWords(field, value) }),
  };
}

/** A border, name style, title or gadget: its own name and rarity, and its row in the Collection. */
export function thingFacts(
  me: CollectionMe | undefined,
  key: string,
  def: { name: string; rarity: Rarity },
  lock: string | null,
): ItemFacts {
  const item = collectionItem(me, key);
  return { ...def, how: lock ? sentence(lock) : item?.owned && me ? howGot(item, me) : UNKNOWN };
}

/** A gadget you own. `granted` is the inventory's own date, for as long as the Collection has not loaded. */
export function gadgetFacts(
  me: CollectionMe | undefined,
  item: { id: string; name: string; rarity: Rarity },
  owned: { source: string; granted_at: string } | undefined,
  requirement?: string,
): ItemFacts {
  const facts = thingFacts(me, `gadget:${item.id}`, item, owned ? null : `To unlock: ${requirement ?? "keep playing"}`);
  if (!owned || facts.how !== UNKNOWN) return facts;
  return { ...facts, how: owned.source === "starter" ? FREE : `Yours since ${day(owned.granted_at)}.` };
}

/** A card in your book. */
export const cardFacts = (
  card: { name: string; rarity: Rarity },
  finish: string,
  firstAt?: string | null,
): ItemFacts => ({
  name: `${card.name}, ${finish.toLowerCase()}`,
  rarity: card.rarity,
  how: firstAt ? `In your card book since ${day(firstAt)}.` : "In your card book.",
});

const isRarity = (tone: string): tone is Rarity => (RARITIES as readonly string[]).includes(tone);

/** One of the things in your showcase. */
export function showcaseFacts(me: CollectionMe | undefined, item: ShowcaseItem): ItemFacts {
  const rarity = isRarity(item.tone) ? item.tone : null;
  const row = collectionItem(
    me,
    item.kind === "look" ? item.ref : `${item.kind === "item" ? "gadget" : item.kind}:${item.ref}`,
  );
  if (row && me) return { name: item.label, rarity, how: howGot(row, me) };
  if (item.kind === "card") return { name: item.label, rarity, how: "From your card book." };
  if (item.kind === "trophy") return { name: item.label, rarity, how: `Won: ${item.detail}.` };
  if (item.kind === "badge" || item.kind === "achievement") {
    const code = item.ref.split(":")[0];
    const earned = me?.achievements.find((one) => one.code === code);
    const at = earned?.unlocked_at ? ` First earned on ${day(earned.unlocked_at)}.` : "";
    return { name: item.label, rarity, how: `${earned ? sentence(earned.description) : `${item.detail}.`}${at}` };
  }
  return { name: item.label, rarity, how: UNKNOWN };
}

export const rarityWord = (rarity: Rarity): string => rarity.charAt(0).toUpperCase() + rarity.slice(1);
/** The same in one line, for the status under the stage and screen readers. */
export const factsLine = ({ name, rarity, how }: ItemFacts): string => `${name}${rarity ? `, ${rarity}` : ""}. ${how}`;
