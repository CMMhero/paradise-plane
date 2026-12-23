import { z } from "zod";
import { RARITIES, type Rarity } from "./cards.ts";
import { CARD_COUNTS as C, UNLOCK_LEVELS as L, rule, type UnlockRule } from "./collection-unlocks.ts";
import { withWays } from "./unlock-ways.ts";

/*
 * Profile cosmetics: avatar borders, name styles, profile card styles and profile backgrounds.
 * Ids are stored in the database (`profile.avatar_border` and friends), so an id never changes
 * meaning once shipped; retire one by leaving it in the list with a rule nobody meets. The visual
 * side (the CSS each id paints) lives in plaza-ui (`components/cosmetics`), keyed by these ids, so
 * Space can render the same names later from `PublicCard.styles`.
 *
 * Every item states its requirement with the shared rules (`collection-unlocks.ts`); `withWays` adds the
 * extra ways and the shop price (`unlock-ways.ts`). Released items
 * name their thresholds from `UNLOCK_LEVELS` and `CARD_COUNTS`; items added in 2.43 fill the odd
 * levels between those tiers with plain numbers, so the middle and the top of a year have a step at
 * almost every level. A released item's level may only go down (`tests/unlock-no-raise.test.ts`).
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
export const AVATAR_BORDERS: readonly CosmeticDef[] = withWays("border", [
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
  // Looks pack (p243).
  item("hazard", "Hazard tape", "common", rule.always()),
  item("rope", "Rope knot", "common", rule.always()),
  item("stitch", "Stitched leather", "uncommon", rule.level(9)),
  item("double", "Twin rings", "uncommon", rule.level(13)),
  item("flange", "Bolted flange", "rare", rule.level(17)),
  item("sakura", "Sakura wreath", "epic", rule.level(L.showpiece)),
  item("radar", "Radar sweep", "legendary", rule.level(31), { animated: true }),
  item("voltage", "High voltage", "mythic", rule.level(L.eternal), { animated: true }),
  // Packs (p244): two earned, the rest from the Style pack (`item-pack-pool.ts`).
  item("dashed", "Dashed ring", "common", rule.always()),
  item("sunburst", "Sunburst", "uncommon", [rule.level(8), rule.achievement("tepat-waktu")]),
  item("vines", "Ivy vines", "common", rule.pack("border:vines")),
  item("gears", "Gear train", "common", rule.pack("border:gears")),
  item("neon-tube", "Neon tube", "uncommon", rule.pack("border:neon-tube"), { animated: true }),
  item("crystal", "Crystal facets", "rare", rule.pack("border:crystal")),
  item("galaxy", "Galaxy", "epic", rule.pack("border:galaxy"), { animated: true }),
  item("dragon-coil", "Dragon coil", "legendary", rule.pack("border:dragon-coil"), { animated: true }),
  // 2.46: moving and still rings. Levels fill the gaps between the tiers above.
  item("scallop", "Sticker edge", "common", rule.always()),
  item("checker", "Checkered flag", "common", rule.level(3)),
  item("bamboo", "Bamboo", "uncommon", rule.level(4)),
  item("pixel-marquee", "Marquee bulbs", "uncommon", rule.level(6), { animated: true }),
  item("comet", "Comet", "rare", rule.level(10), { animated: true }),
  item("patina", "Copper patina", "rare", [rule.level(13), rule.achievement("kerja-bareng")]),
  item("gear-turn", "Turning gear", "rare", rule.level(15), { animated: true }),
  item("flange-spin", "Pipe flange", "rare", [rule.level(19), rule.achievement("angkat-berat")], { animated: true }),
  item("aurora-sweep", "Aurora sweep", "epic", [rule.level(24), rule.cards(C.museum)], { animated: true }),
  item("wayang", "Wayang shadow", "epic", [rule.level(26), rule.achievement("pemburu-rahasia")], { animated: true }),
  item("arc-flash", "Arc flash", "epic", [rule.level(28), rule.achievement("sigap-darurat")], { animated: true }),
  item("molten-steel", "Molten steel", "legendary", rule.level(30), { animated: true }),
  item("snow", "Snowfall", "common", rule.pack("border:snow"), { animated: true }),
  item("neon-breath", "Breathing neon", "uncommon", rule.pack("border:neon-breath"), { animated: true }),
  item("equaliser", "Equaliser", "uncommon", rule.pack("border:equaliser"), { animated: true }),
  item("kawung", "Batik kawung", "rare", rule.pack("border:kawung"), { animated: true }),
  item("koi", "Koi pond", "epic", rule.pack("border:koi"), { animated: true }),
  item("sakura-fall", "Falling sakura", "epic", rule.pack("border:sakura-fall"), { animated: true }),
  item("liquid-gold", "Liquid gold", "legendary", rule.pack("border:liquid-gold"), { animated: true }),
]);

/** How the person's name is written. `plain` is the default. */
export const NAME_STYLES: readonly CosmeticDef[] = withWays("name_style", [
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
  // Looks pack (p243).
  item("marker", "Highlighter", "common", rule.always()),
  item("comic", "Comic pop", "common", rule.always()),
  item("stencil", "Stencil", "uncommon", rule.level(L.veteran)),
  item("candy", "Candy stripes", "rare", rule.level(15)),
  item("chrome", "Chrome", "legendary", rule.level(33)),
  item("glitch", "Glitch", "mythic", rule.level(L.ascendant), { animated: true }),
  // Packs (p244).
  item("handwritten", "Handwritten", "common", rule.level(4)),
  item("typewriter", "Typewriter", "common", rule.pack("name_style:typewriter")),
  item("bubble", "Bubble letters", "uncommon", rule.pack("name_style:bubble")),
  item("frost", "Frost", "rare", rule.pack("name_style:frost")),
  item("lava", "Lava", "epic", rule.pack("name_style:lava"), { animated: true }),
  item("hologram", "Hologram", "legendary", rule.pack("name_style:hologram"), { animated: true }),
  // 2.46: moving names.
  item("chalk", "Chalk", "common", rule.level(3), { animated: true }),
  item("sweep", "Gradient sweep", "uncommon", rule.level(8), { animated: true }),
  item("phosphor", "Phosphor", "uncommon", rule.level(9), { animated: true }),
  item("flicker", "Neon flicker", "rare", rule.level(13), { animated: true }),
  item("foil", "Gold foil", "rare", [rule.level(15), rule.achievement("tepat-waktu")], { animated: true }),
  item("glacier", "Glacier", "epic", rule.level(19), { animated: true }),
  item("stardust", "Stardust", "epic", [rule.level(21), rule.cards(C.vault)], { animated: true }),
  item("molten", "Molten metal", "legendary", rule.level(25), { animated: true }),
  item("wave", "Wave letters", "uncommon", rule.pack("name_style:wave"), { animated: true }),
  item("ink", "Ink", "rare", rule.pack("name_style:ink"), { animated: true }),
  item("cinder", "Cinder", "rare", rule.pack("name_style:cinder"), { animated: true }),
  item("thread", "Rainbow thread", "epic", rule.pack("name_style:thread"), { animated: true }),
  item("storm", "Storm", "legendary", rule.pack("name_style:storm"), { animated: true }),
]);

/*
 * Titles: a short line under the name (lobby tag, profile, leaderboard rows), one at a time or
 * `none`. Not a `COSMETIC_KINDS` entry (no section or showcase slot of their own; since 2.45 the
 * Collection lists them with the character), but they follow the same rules, grandfathering and server check as the styles.
 */
const title = (id: string, name: string, rarity: Rarity, unlock: UnlockRule) => item(id, name, rarity, unlock);
const earned = (id: string, name: string, rarity: Rarity, code: string) =>
  title(id, name, rarity, rule.achievement(code));

export const TITLES: readonly CosmeticDef[] = withWays("title", [
  title("none", "No title", "common", rule.always()),
  title("fresh-off-the-mill", "Fresh Off the Mill", "common", rule.always()),
  title("coffee-pressure-tester", "Coffee Pressure Tester", "common", rule.always()),
  title("spare-gasket", "Spare Gasket", "common", rule.always()),
  title("thread-tape-enthusiast", "Thread Tape Enthusiast", "common", rule.level(L.early)),
  title("elbow-grease", "Elbow Grease Supplier", "common", rule.level(L.settled)),
  title("tee-junction", "Human Tee Junction", "common", rule.level(L.keen)),
  title("reply-all-survivor", "Reply-All Survivor", "uncommon", rule.level(L.skilled)),
  title("flange-whisperer", "Flange Whisperer", "uncommon", rule.level(L.expert)),
  title("meeting-reducer", "Meeting Reducer", "uncommon", rule.level(13)),
  title("weld-inspector", "Unofficial Weld Inspector", "uncommon", rule.level(15)),
  title("schedule-80", "Schedule 80 Thinker", "rare", rule.level(17)),
  title("torque-boss", "Torque Boss", "rare", rule.level(19)),
  title("head-of-reducers", "Head of Reducers", "rare", rule.level(21)),
  title("pipe-dream-architect", "Pipe Dream Architect", "epic", rule.level(23)),
  title("chief-flange-officer", "Chief Flange Officer", "epic", rule.level(L.summit)),
  title("mill-certified", "Mill Certified Legend", "legendary", rule.level(29)),
  title("pressure-rated", "Pressure Rated 2500#", "legendary", rule.level(32)),
  title("grandmaster-of-gaskets", "Grandmaster of Gaskets", "mythic", rule.level(L.ascendant)),
  title("the-last-bolt", "The Last Bolt", "mythic", rule.level(L.eternal)),
  earned("closer", "Ticket Closer", "uncommon", "beres"),
  earned("deadline-tamer", "Deadline Tamer", "uncommon", "tepat-waktu"),
  earned("leak-stopper", "Leak Stopper", "rare", "sigap-darurat"),
  earned("heavy-wall", "Heavy Wall", "rare", "angkat-berat"),
  earned("team-coupling", "Team Coupling", "uncommon", "kerja-bareng"),
  earned("first-shift", "First Shift Ghost", "rare", "pagi-buta"),
  earned("sap-sorcerer", "SAP Sorcerer", "epic", "sap-ahli"),
  earned("pantry-broadcaster", "Pantry Broadcaster", "uncommon", "tukang-ngobrol"),
  earned("lobby-ghost", "Resident Lobby Ghost", "rare", "hantu-lobi"),
  earned("secret-inspector", "Secret Inspector", "epic", "pemburu-rahasia"),
  earned("straight-down-the-pipe", "Straight Down the Pipe", "epic", "hole-in-one"),
  earned("aquarium-warden", "Aquarium Warden", "rare", "penjaga-akuarium"),
  // Packs (p244): two earned, the rest from the Style pack.
  title("pack-rat", "Pack Rat", "common", rule.level(6)),
  item("unboxing-expert", "Unboxing Expert", "uncommon", [rule.level(12), rule.achievement("beres")]),
  ...(
    [
      ["pallet-jockey", "Pallet Jockey", "common"],
      ["lunch-captain", "Lunch Order Captain", "common"],
      ["stapler-keeper", "Keeper of the Stapler", "common"],
      ["forklift-poet", "Forklift Poet", "uncommon"],
      ["inbox-zero", "Inbox Zero Hero", "uncommon"],
      ["night-owl", "Night Owl Engineer", "rare"],
      ["spec-sage", "Spec Sheet Sage", "rare"],
      ["loading-bay-legend", "Legend of the Loading Bay", "epic"],
    ] as const
  ).map(([id, name, rarity]) => title(id, name, rarity, rule.pack(`title:${id}`))),
]);

/** The frame and effect of the profile card. `default` is the card as it was. */
export const CARD_STYLES: readonly CosmeticDef[] = withWays("card_style", [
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
]);

/** What sits behind the profile card. `none` is Space's page colour. */
export const PROFILE_BACKGROUNDS: readonly CosmeticDef[] = withWays("background", [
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
  // Plaza themes (p243): one per lobby theme (`lobby-themes.ts`), spread from level 3 to 20.
  item("night", "Night shift", "common", rule.level(L.early)),
  item("rain", "Rainy window", "uncommon", rule.level(L.settled), { animated: true }),
  item("sakura", "Sakura", "uncommon", rule.level(L.seasoned), { animated: true }),
  item("sunset", "Sunset", "rare", rule.level(L.expert)),
  item("arcade", "Retro arcade", "rare", rule.level(15)),
  item("cyber", "Cyber grid", "epic", rule.level(L.mythic), { animated: true }),
  // Packs (p244).
  item("stripes", "Awning stripes", "common", rule.always()),
  item("honeycomb", "Honeycomb", "common", rule.pack("background:honeycomb")),
  item("clouds", "Clouds", "common", rule.pack("background:clouds"), { animated: true }),
  item("mosaic", "Mosaic tiles", "uncommon", rule.pack("background:mosaic")),
  item("circuit", "Circuit board", "rare", rule.pack("background:circuit"), { animated: true }),
  item("nebula", "Nebula", "epic", rule.pack("background:nebula"), { animated: true }),
  // 2.46.
  item("snowfall", "Snowfall", "uncommon", rule.level(9), { animated: true }),
  item("fireflies", "Fireflies", "rare", rule.level(13), { animated: true }),
  item("pond", "Koi pond", "epic", rule.pack("background:pond"), { animated: true }),
  item("forge", "Forge", "legendary", rule.pack("background:forge"), { animated: true }),
]);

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

export const TitleId = z.enum(TITLES.map((def) => def.id) as [string, ...string[]]);
export const titleDef = (id: string): CosmeticDef | undefined => TITLES.find((def) => def.id === id);
/** The words shown under a name; null for `none` and unknown ids. */
export const titleText = (id: string | null | undefined): string | null =>
  !id || id === "none" ? null : (titleDef(id)?.name ?? null);

export const cosmeticDef = (kind: CosmeticKind, id: string): CosmeticDef | undefined =>
  COSMETICS[kind].find((def) => def.id === id);

/** What a person wears, as stored and as everyone sees it. */
export const EquippedStyles = z.object({
  border: AvatarBorderId,
  name_style: NameStyleId,
  card_style: CardStyleId,
  background: ProfileBackgroundId,
  title: TitleId,
});
export type EquippedStyles = z.infer<typeof EquippedStyles>;

export const DEFAULT_STYLES: EquippedStyles = { ...COSMETIC_DEFAULTS, title: "none" };

/** A stored row made whole: an id dropped from a list falls back to its default on its own. */
export function normalizeStyles(
  stored: Partial<Record<keyof EquippedStyles, string | null | undefined>>,
): EquippedStyles {
  return {
    border: AvatarBorderId.safeParse(stored.border).data ?? DEFAULT_STYLES.border,
    name_style: NameStyleId.safeParse(stored.name_style).data ?? DEFAULT_STYLES.name_style,
    card_style: CardStyleId.safeParse(stored.card_style).data ?? DEFAULT_STYLES.card_style,
    background: ProfileBackgroundId.safeParse(stored.background).data ?? DEFAULT_STYLES.background,
    title: TitleId.safeParse(stored.title).data ?? DEFAULT_STYLES.title,
  };
}

/** Rarity order, for sorting and for the hub's colour scale (the same scale as the cards). */
export const rarityRank = (rarity: Rarity) => RARITIES.indexOf(rarity);
