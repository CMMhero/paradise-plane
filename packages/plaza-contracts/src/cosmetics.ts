import { z } from "zod";
import { RARITIES, type Rarity } from "./cards.ts";
import { CARD_COUNTS as C, UNLOCK_LEVELS as L, rule, type UnlockRule } from "./collection-unlocks.ts";

/*
 * Profile cosmetics: avatar borders, name styles, profile card styles and profile backgrounds.
 * Ids are stored in the database (`profile.avatar_border` and friends), so an id never changes
 * meaning once shipped; retire one by leaving it in the list with a rule nobody meets. The visual
 * side (the CSS each id paints) lives in plaza-ui (`components/cosmetics`), keyed by these ids, so
 * Space can render the same names later from `PublicCard.styles`.
 *
 * Every item states its requirement with the shared rules (`collection-unlocks.ts`); thresholds
 * come from `UNLOCK_LEVELS` and `CARD_COUNTS`, never from literals here.
 */

export const COSMETIC_KINDS = ["border", "name_style", "card_style", "background"] as const;
export type CosmeticKind = (typeof COSMETIC_KINDS)[number];

export type CosmeticDef = {
  id: string;
  name: string;
  rarity: Rarity;
  /** Any-of. */
  rules: readonly UnlockRule[];
  /** Paid by the season-end rewards: the hub lists each season it was won ("2026-Q4 Top 10"). */
  seasonal?: true;
  /** Moves (shimmer, flames, aurora): the renderers stop it under `prefers-reduced-motion`. */
  animated?: true;
};

const item = (
  id: string,
  name: string,
  rarity: Rarity,
  rules: UnlockRule | readonly UnlockRule[],
  extra: Pick<CosmeticDef, "seasonal" | "animated"> = {},
): CosmeticDef => ({ id, name, rarity, rules: Array.isArray(rules) ? rules : [rules as UnlockRule], ...extra });

/** Rings around the avatar photo. `none` is the default. */
export const AVATAR_BORDERS: readonly CosmeticDef[] = [
  item("none", "No border", "common", rule.always()),
  item("plain", "Plain ring", "common", rule.always()),
  item("common", "Steel ring", "common", rule.level(L.starter)),
  item("uncommon", "Stainless ring", "uncommon", rule.level(L.settled)),
  item("rare", "Duplex ring", "rare", rule.level(L.seasoned)),
  item("epic", "Super duplex ring", "epic", rule.level(L.expert)),
  item("legendary", "Inconel ring", "legendary", rule.level(L.master)),
  item("mythic", "Titanium ring", "mythic", rule.level(L.legend)),
  item("gradient-dusk", "Dusk gradient", "uncommon", rule.level(L.keen)),
  item("gradient-sea", "Sea gradient", "rare", rule.cards(C.shelf)),
  item("pixel", "Pixel ring", "rare", rule.cards(C.binder)),
  item("shimmer", "Shimmer", "epic", rule.level(L.elite), { animated: true }),
  item("laurel", "Laurel", "epic", [rule.level(L.champion), rule.achievement("juara-harian")]),
  item("flame", "Flame", "legendary", [rule.level(L.mythic), rule.achievement("maraton-fokus")], { animated: true }),
  item("holo", "Holo foil", "legendary", rule.cards(C.archive), { animated: true }),
  item("trophy-bronze", "Bronze trophy ring", "epic", rule.trophy(3)),
  item("trophy-silver", "Silver trophy ring", "legendary", rule.trophy(2)),
  item("trophy-gold", "Gold trophy ring", "mythic", rule.trophy(1), { animated: true }),
  item("season-top10", "Season top 10", "rare", rule.seasonRank(10), { seasonal: true }),
  item("season-podium", "Season podium", "epic", rule.seasonRank(3), { seasonal: true }),
  item("season-champion", "Season champion", "mythic", rule.seasonRank(1), { seasonal: true, animated: true }),
];

/** How the person's name is written. `plain` is the default. */
export const NAME_STYLES: readonly CosmeticDef[] = [
  item("plain", "Plain", "common", rule.always()),
  item("accent", "Accent colour", "common", rule.level(L.starter)),
  item("outline", "Outline", "uncommon", rule.level(L.basic)),
  item("gold", "Gold", "uncommon", rule.level(L.regular)),
  item("dusk", "Dusk gradient", "rare", rule.level(L.keen)),
  item("serif", "Classic serif", "rare", rule.level(L.skilled)),
  item("terminal", "Terminal", "rare", [rule.level(L.veteran), rule.achievement("sap-ahli")]),
  item("aurora", "Aurora gradient", "epic", rule.level(L.expert)),
  item("neon", "Neon glow", "epic", rule.level(L.elite)),
  item("arcade", "Arcade pixel", "epic", rule.cards(C.vault)),
  item("shimmer", "Shimmer", "legendary", rule.level(L.master), { animated: true }),
  item("ember", "Ember glow", "legendary", [rule.level(L.legend), rule.achievement("tebakan-dewa")], {
    animated: true,
  }),
  item("rainbow", "Rainbow", "mythic", [rule.level(L.showpiece), rule.cards(C.museum)], { animated: true }),
  item("season-runner", "Season podium", "epic", rule.seasonRank(2), { seasonal: true }),
  item("season-champion", "Season champion", "mythic", rule.seasonRank(1), { seasonal: true, animated: true }),
];

/** The frame and effect of the profile card. `default` is the card as it was. */
export const CARD_STYLES: readonly CosmeticDef[] = [
  item("default", "Standard", "common", rule.always()),
  item("steel", "Steel frame", "common", rule.level(L.early)),
  item("bronze", "Bronze frame", "uncommon", rule.level(L.regular)),
  item("silver", "Silver frame", "rare", rule.level(L.veteran)),
  item("blueprint", "Blueprint", "rare", rule.cards(C.binder)),
  item("holo", "Holo foil", "epic", rule.cards(C.vault), { animated: true }),
  item("gold", "Gold frame", "epic", rule.level(L.master)),
  item("aurora", "Aurora", "legendary", rule.level(L.champion), { animated: true }),
  item("starfield", "Starfield", "legendary", [rule.level(L.mythic), rule.achievement("pemburu-rahasia")], {
    animated: true,
  }),
  item("season-champion", "Season champion", "mythic", rule.seasonRank(1), { seasonal: true, animated: true }),
];

/** What sits behind the profile card. `none` is Space's page colour. */
export const PROFILE_BACKGROUNDS: readonly CosmeticDef[] = [
  item("none", "None", "common", rule.always()),
  item("dots", "Dots", "common", rule.always()),
  item("grid", "Blueprint grid", "common", rule.level(L.basic)),
  item("waves", "Waves", "uncommon", rule.cards(C.starter)),
  item("dusk", "Dusk", "uncommon", rule.level(L.keen)),
  item("sea", "Deep sea", "rare", rule.cards(C.shelf)),
  item("forest", "Forest", "rare", rule.level(L.expert)),
  item("plate", "Diamond plate", "rare", [rule.level(L.elite), rule.achievement("beres")]),
  item("confetti", "Confetti", "epic", [rule.level(L.master), rule.achievement("hantu-lobi")], { animated: true }),
  item("aurora", "Aurora", "epic", rule.level(L.champion), { animated: true }),
  item("starfield", "Starfield", "legendary", [rule.level(L.legend), rule.cards(C.museum)], { animated: true }),
  item("season-champion", "Season champion", "mythic", rule.seasonRank(1), { seasonal: true, animated: true }),
];

export const COSMETICS: Record<CosmeticKind, readonly CosmeticDef[]> = {
  border: AVATAR_BORDERS,
  name_style: NAME_STYLES,
  card_style: CARD_STYLES,
  background: PROFILE_BACKGROUNDS,
};

export const COSMETIC_DEFAULTS = {
  border: "none",
  name_style: "plain",
  card_style: "default",
  background: "none",
} as const satisfies Record<CosmeticKind, string>;

const ids = (kind: CosmeticKind) => COSMETICS[kind].map((def) => def.id) as [string, ...string[]];
export const AvatarBorderId = z.enum(ids("border"));
export const NameStyleId = z.enum(ids("name_style"));
export const CardStyleId = z.enum(ids("card_style"));
export const ProfileBackgroundId = z.enum(ids("background"));

export const cosmeticDef = (kind: CosmeticKind, id: string): CosmeticDef | undefined =>
  COSMETICS[kind].find((def) => def.id === id);

/** What a person wears, as stored and as everyone sees it. */
export const EquippedStyles = z.object({
  border: AvatarBorderId,
  name_style: NameStyleId,
  card_style: CardStyleId,
  background: ProfileBackgroundId,
});
export type EquippedStyles = z.infer<typeof EquippedStyles>;

export const DEFAULT_STYLES: EquippedStyles = { ...COSMETIC_DEFAULTS };

/** A stored row made whole: an id dropped from a list falls back to its default on its own. */
export function normalizeStyles(stored: Partial<Record<CosmeticKind, string | null | undefined>>): EquippedStyles {
  return {
    border: AvatarBorderId.safeParse(stored.border).data ?? DEFAULT_STYLES.border,
    name_style: NameStyleId.safeParse(stored.name_style).data ?? DEFAULT_STYLES.name_style,
    card_style: CardStyleId.safeParse(stored.card_style).data ?? DEFAULT_STYLES.card_style,
    background: ProfileBackgroundId.safeParse(stored.background).data ?? DEFAULT_STYLES.background,
  };
}

/** Rarity order, for sorting and for the hub's colour scale (the same scale as the cards). */
export const rarityRank = (rarity: Rarity) => RARITIES.indexOf(rarity);
