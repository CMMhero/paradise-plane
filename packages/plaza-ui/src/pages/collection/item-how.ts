import {
  packCategoryName,
  ruleLabel,
  ruleOpen,
  type CollectionMe,
  type UnlockContext,
  type UnlockRule,
} from "@plaza/contracts";
import { RARITY_INFO, type CardDef } from "../../components/cards/card-model";
import type { DetailData } from "./collectible-detail";
import type { ViewItem } from "./collection-model";

/** What a tile says on hover or focus: what it is, and how it was got or how to get it. */
export type TileTip = { name: string; rarity: string | null; how: string };

const DAY = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Jakarta",
});
/** "3 Nov 2026", or null without a (readable) date. */
const dayOf = (iso: string | null | undefined): string | null => {
  const at = iso ? new Date(iso) : null;
  return at && !Number.isNaN(at.getTime()) ? DAY.format(at) : null;
};
const withDay = (text: string, iso: string | null | undefined) => {
  const day = dayOf(iso);
  return day ? `${text} · ${day}` : text;
};

/** The counts the server judged the collection with, as the unlock rules read them. */
const contextOf = (c: CollectionMe["context"]): UnlockContext => ({
  level: c.level,
  cardsOwned: c.cards_owned,
  trophyPlace: c.trophy_place,
  seasonRank: c.season_rank,
  badges: new Set(c.badges),
  seasons: c.seasons as UnlockContext["seasons"],
  packItems: new Set(c.pack_items),
  bestStreak: c.best_streak,
  activeDays: c.active_days,
  gamesWon: c.games_won,
  perfectGames: c.perfect_games,
  packsOpened: c.packs_opened,
  coinsSpent: c.coins_spent,
  cardsIn: c.cards_in as UnlockContext["cardsIn"],
});

/**
 * How an owned item was got, in words. A thing from a pack or the shop wins over the other ways that are open too,
 * since that is where it really came from; the server does not keep which of the two it was.
 */
function gotBy(rules: readonly UnlockRule[], ctx: UnlockContext, achievement: (code: string) => string): string | null {
  const open = rules.filter((rule) => ruleOpen(rule, ctx));
  const pack = open.find((rule) => rule.kind === "pack");
  if (pack) return `From ${ruleLabel(pack, achievement).replace(/^The /, "the ")} or the shop`;
  if (open.some((rule) => rule.kind === "shop")) return "Bought in the shop";
  const [first] = open;
  if (!first) return null;
  return first.kind === "level" ? `Reached level ${first.level}` : ruleLabel(first, achievement);
}

const isFree = (rules: readonly UnlockRule[]) => rules.length === 0 || rules.some((rule) => rule.kind === "always");

/** The line for each of a person's collectibles, judged once with their own counts. */
export function howFor(me: Pick<CollectionMe, "context" | "achievements">): (item: ViewItem) => string {
  const ctx = contextOf(me.context);
  const names = new Map(me.achievements.map((a) => [a.code, a.name]));
  return (item) => {
    if (!item.owned) return `How to get it: ${item.requirement}`;
    if (isFree(item.rules)) return "Free for everyone";
    if (item.seasons.length > 0)
      return withDay(`Won in ${item.seasons.map((s) => s.label).join(", ")}`, item.unlocked_at);
    if (item.grandfathered) return withDay("Kept from before", item.unlocked_at);
    return withDay(gotBy(item.rules, ctx, (code) => names.get(code) ?? code) ?? "Yours", item.unlocked_at);
  };
}

/** A look, style, gadget or title. */
export const itemTip = (item: ViewItem, how: (item: ViewItem) => string, name = item.name): TileTip => ({
  name,
  rarity: RARITY_INFO[item.rarity].label,
  how: how(item),
});

/** Anything with a detail dialog (achievements, trophies, season rewards): the dialog's own words, short. */
export const detailTip = (detail: DetailData): TileTip => ({
  name: detail.title,
  rarity: detail.rarity ? RARITY_INFO[detail.rarity].label : null,
  how: detail.owned ? withDay(detail.how.replace(/\.$/, ""), detail.unlockedAt) : `How to get it: ${detail.how}`,
});

/** A card in the book. */
export const cardTip = (card: CardDef, owned: { count: number; first_at: string } | null | undefined): TileTip => ({
  name: card.name,
  rarity: RARITY_INFO[card.rarity].label,
  how: owned
    ? withDay(owned.count > 1 ? `From card packs, ${owned.count} copies` : "From a card pack", owned.first_at)
    : `How to get it: a ${packCategoryName(card.collection)} pack or a Mixed pack`,
});
