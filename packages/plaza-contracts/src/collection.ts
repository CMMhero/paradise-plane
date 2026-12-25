import { ITEM_PACK_KINDS, type ItemPackKind } from "./item-pack-pool.ts";
import { z } from "zod";
import { Achievement } from "./achievements.ts";
import { PinnedBadge } from "./public.ts";
import { CardCover, CollectionEnum, RARITIES } from "./cards.ts";
import type { UnlockContext, UnlockRule } from "./collection-unlocks.ts";
import { PACK_KINDS, PackCategory, PackKind } from "./card-packs.ts";
import { OrgLevel } from "./space-api.ts";
import { AvatarBorderId, CardStyleId, EquippedStyles, NameStyleId } from "./cosmetics.ts";
import { HexColor, LobbyAvatar, LobbyChatBubble, ShownAvatar } from "./lobby.ts";
import { SEASON_IDS, type SeasonId } from "./seasons.ts";

/*
 * The Collection hub API (`apps/server/src/modules/collection`). One read aggregates everything a
 * person collects: cards and packs, season trophies, lobby look parts, avatar borders, name styles,
 * profile card styles and backgrounds, badges and achievements. Presets save whole looks.
 */

const RarityEnum = z.enum(RARITIES);

/** One rule, as the server sends it (the same union as `UnlockRule`). */
export const UnlockRuleSchema: z.ZodType<UnlockRule> = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("always") }),
  z.object({ kind: z.literal("level"), level: z.int() }),
  z.object({ kind: z.literal("achievement"), code: z.string() }),
  z.object({ kind: z.literal("cards_owned"), count: z.int() }),
  z.object({ kind: z.literal("trophy"), place: z.union([z.literal(1), z.literal(2), z.literal(3)]) }),
  z.object({ kind: z.literal("season_rank"), rank: z.int() }),
  z.object({ kind: z.literal("season"), season: z.enum(SEASON_IDS) }),
  z.object({ kind: z.literal("pack"), pack: z.enum(ITEM_PACK_KINDS), item: z.string() }),
  z.object({ kind: z.literal("shop"), item: z.string(), price: z.int().nonnegative() }),
  z.object({ kind: z.literal("streak"), days: z.int() }),
  z.object({ kind: z.literal("active_days"), days: z.int() }),
  z.object({ kind: z.literal("games_won"), count: z.int() }),
  z.object({ kind: z.literal("perfect_games"), count: z.int() }),
  z.object({ kind: z.literal("packs_opened"), count: z.int() }),
  z.object({ kind: z.literal("coins_spent"), count: z.int() }),
  z.object({ kind: z.literal("cards_in"), collection: CollectionEnum, count: z.int() }),
  z.object({ kind: z.literal("all"), rules: z.array(z.lazy(() => UnlockRuleSchema)) }),
]);

/** One collectible: what it is, whether the person has it, and what opens it. */
export const CollectionItem = z.object({
  /** Unique inside its section: a cosmetic id, or `field:value` for a lobby look part. */
  id: z.string(),
  name: z.string(),
  rarity: RarityEnum,
  owned: z.boolean(),
  /** Worn right now. */
  equipped: z.boolean(),
  /** The any-of rules, so the simulation can re-evaluate them in the browser. */
  rules: z.array(UnlockRuleSchema),
  /** The requirement in words: "Level 12", "Achievement: Beres", "Collect 20 cards". */
  requirement: z.string(),
  /** Seasons this was won in, with their label ("2026-Q4 Top 10"). Season rewards only. */
  seasons: z.array(z.object({ season: z.string(), label: z.string() })).default([]),
  /** Kept because it was worn before it was gated (grandfathered), though the rules do not pass. */
  grandfathered: z.boolean().default(false),
  animated: z.boolean().default(false),
  /**
   * When the person got it (ISO), read from what the server stored: the achievement award, the
   * card, trophy or season reward row, or the ledger moment their level XP first crossed the level.
   * Null when not owned, free, kept from before (grandfathered), or owned by a rule with no stored
   * date (a season on now). Undefined from older servers: say nothing then.
   */
  unlocked_at: z.string().nullable().optional(),
  /**
   * The one of `rules` that opened it first, a pack or shop one saying which it really came from (2.48).
   * Missing when not owned, free, not known for sure, or from an older server: say nothing then.
   */
  got: UnlockRuleSchema.optional().catch(undefined),
});
export type CollectionItem = z.infer<typeof CollectionItem>;

export const CollectionSectionId = z.enum([
  "cards",
  "cosmetics",
  "border",
  "name_style",
  "card_style",
  "background",
  "achievements",
]);
export type CollectionSectionId = z.infer<typeof CollectionSectionId>;

export const CollectionProgress = z.object({ owned: z.int().nonnegative(), total: z.int().nonnegative() });
export type CollectionProgress = z.infer<typeof CollectionProgress>;

/** A season-end reward paid to the viewer. */
export const SeasonRewardView = z.object({
  season: z.string(),
  /** Final rank that season. */
  rank: z.int().positive(),
  /** `pack:god`, `pack:premium:1`, `border:season-champion`, ... */
  reward: z.string(),
  label: z.string(),
  granted_at: z.string(),
});
export type SeasonRewardView = z.infer<typeof SeasonRewardView>;

/** `unlocked_at` on the hub's achievements and badges: the first award of any tier, null when not held. */
const UnlockedAt = { unlocked_at: z.string().nullable().optional() };
export const CollectionAchievement = Achievement.extend(UnlockedAt);
export type CollectionAchievement = z.infer<typeof CollectionAchievement>;
export const CollectionBadge = PinnedBadge.extend(UnlockedAt);
export type CollectionBadge = z.infer<typeof CollectionBadge>;

/** `GET /api/collection/me`. */
export const CollectionMe = z.object({
  /** The context every `owned` above was computed with. Peak level, not this year's. */
  context: z.object({
    level: z.int(),
    cards_owned: z.int().nonnegative(),
    trophy_place: z.int().nullable(),
    season_rank: z.int().nullable(),
    badges: z.array(z.string()),
    seasons: z.array(z.string()),
    /** Pack item keys owned (2.44). */
    pack_items: z.array(z.string()).default([]),
    /** What the 2.46 rules count. */
    best_streak: z.int().nonnegative().default(0),
    active_days: z.int().nonnegative().default(0),
    games_won: z.int().nonnegative().default(0),
    perfect_games: z.int().nonnegative().default(0),
    packs_opened: z.int().nonnegative().default(0),
    coins_spent: z.int().nonnegative().default(0),
    cards_in: z.record(z.string(), z.int().nonnegative()).default({}),
  }),
  equipped: EquippedStyles,
  /** Per section, plus `overall` (everything counted once). */
  progress: z.record(z.string(), CollectionProgress),
  completion: z.number().min(0).max(1),
  cards: z.object({
    unique: z.int().nonnegative(),
    total: z.int().nonnegative(),
    slots: z.int().nonnegative(),
    slot_total: z.int().nonnegative(),
    packs_waiting: z.int().nonnegative(),
    packs_by_kind: z.record(PackKind, z.int().nonnegative()),
    trophies: z.int().nonnegative(),
  }),
  /**
   * Every lobby look part (2.45: free ones too; only the empty choice and free colours are left out), then the
   * gadgets (`field` "gadget") and titles ("title").
   */
  cosmetics: z.array(CollectionItem.extend({ field: z.string(), value: z.string() })),
  border: z.array(CollectionItem),
  name_style: z.array(CollectionItem),
  card_style: z.array(CollectionItem),
  background: z.array(CollectionItem),
  achievements: z.array(CollectionAchievement),
  badges: z.array(CollectionBadge),
  season_rewards: z.array(SeasonRewardView),
});
export type CollectionMe = z.infer<typeof CollectionMe>;

/**
 * `GET /api/collection/admin/studio` (Plaza admin, `no-store`): the whole catalog with nobody's data in it, for
 * the studio (`@plaza/ui/studio`), which decides in the browser what is owned. Item shapes are `CollectionMe`'s;
 * `owned` and `equipped` read as for somebody who joined a second ago.
 */
export const CollectionStudio = CollectionMe.pick({
  cosmetics: true,
  border: true,
  name_style: true,
  card_style: true,
  background: true,
  season_rewards: true,
}).extend({
  /** Lobby seasons on now: their parts are open to everyone. */
  seasons: z.array(z.string()),
  /** Unmasked, with what a secret says before it is found. */
  achievements: z.array(CollectionAchievement.extend({ hint: z.string() })),
  covers: z.array(CardCover),
});
export type CollectionStudio = z.infer<typeof CollectionStudio>;

/** The server's context as the evaluator reads it, so the browser judges a rule exactly as the server did. */
export const contextFrom = (c: CollectionMe["context"]): UnlockContext => ({
  level: c.level,
  seasons: c.seasons as SeasonId[],
  badges: c.badges,
  cardsOwned: c.cards_owned,
  trophyPlace: c.trophy_place,
  seasonRank: c.season_rank,
  packItems: c.pack_items,
  bestStreak: c.best_streak,
  activeDays: c.active_days,
  gamesWon: c.games_won,
  perfectGames: c.perfect_games,
  packsOpened: c.packs_opened,
  coinsSpent: c.coins_spent,
  cardsIn: c.cards_in,
});

/** `PUT /api/collection/equip`. Any subset; 403 `locked` when a pick is shut (what is worn now may stay). */
export const PutEquip = EquippedStyles.partial().extend({
  /** "Also show it behind the app": the worn background dresses the person's own Plaza and Space (2.48). */
  app_background: z.boolean().optional(),
});
export type PutEquip = z.infer<typeof PutEquip>;

/** What a person wears plus how their chat bubble looks, picked with their character in the lobby (2.47). */
export const WornStyles = EquippedStyles.extend({
  chat_bubble: LobbyChatBubble.catch("classic").default("classic"),
  /** Their body colour, which the `tint` bubble is made of. Null: never picked a look. */
  chat_color: HexColor.nullable().catch(null).default(null),
  /** Their lobby character, for people without a picture. Only with `looks=1`, and only for them. */
  look: ShownAvatar.nullish(),
  /**
   * Whether their background also shows behind the app. Only on the viewer's own entry: it changes nothing anybody
   * else sees, so nobody else is told. Missing is off.
   */
  app_background: z.boolean().optional().catch(undefined),
});
export type WornStyles = z.infer<typeof WornStyles>;

/** `GET /api/collection/styles?sub=a&sub=b&looks=1`: what each person wears, for name tags, rows and chat bubbles. */
export const PeopleStyles = z.object({ styles: z.record(z.string(), WornStyles) });
export type PeopleStyles = z.infer<typeof PeopleStyles>;
export const MAX_STYLE_SUBS = 100;

// Presets

export const MAX_PRESETS = 8;
export const PresetName = z.string().trim().min(1).max(40);

/** What a preset saves: the lobby look and the three styles shown with it. */
export const PresetLook = z.object({
  look: LobbyAvatar,
  border: AvatarBorderId,
  name_style: NameStyleId,
  card_style: CardStyleId,
});
export type PresetLook = z.infer<typeof PresetLook>;

export const CosmeticPreset = PresetLook.extend({
  id: z.string(),
  name: z.string(),
  updated_at: z.string(),
});
export type CosmeticPreset = z.infer<typeof CosmeticPreset>;

/** `GET /api/collection/presets`. `autosave` is the last look before the latest change, for Undo. */
export const PresetList = z.object({
  presets: z.array(CosmeticPreset).max(MAX_PRESETS),
  autosave: PresetLook.extend({ updated_at: z.string() }).nullable(),
});
export type PresetList = z.infer<typeof PresetList>;

/** `POST /api/collection/presets`: 201 with the preset; 409 `full` at `MAX_PRESETS`, 409 `name_taken`. */
export const PostPreset = PresetLook.extend({ name: PresetName });
export type PostPreset = z.infer<typeof PostPreset>;

/** `PATCH /api/collection/presets/:id`: rename, or overwrite the look with the current one. */
export const PatchPreset = PresetLook.partial().extend({ name: PresetName.optional() });
export type PatchPreset = z.infer<typeof PatchPreset>;

/** `PUT /api/collection/presets/autosave`. 204. */
export const PutAutosave = PresetLook;
export type PutAutosave = z.infer<typeof PutAutosave>;

// Admin

/** `POST /api/collection/admin/packs` (Plaza admin): hand anyone packs of any kind. */
export const GrantPacks = z.object({
  sub: z.string().min(1),
  kind: PackKind,
  /** A collection id to roll only that collection's cards; null/absent is Mixed. */
  category: PackCategory.default(null),
  count: z.int().min(1).max(20).default(1),
  note: z.string().max(200).optional(),
});
export type GrantPacks = z.infer<typeof GrantPacks>;

// Gifts: packs for many people at once (God Mode > Plaza > Gift packs)

export const MAX_GIFT_PER_PERSON = 50;
export const MAX_GIFT_SUBS = 2000;
export const GiftMessage = z.string().trim().max(200);

/**
 * Who a gift goes to. Always active members only. `org` matches anyone in any of the listed
 * divisions, departments or levels (an empty list matches nothing on its own); `members` names
 * people by sub.
 */
export const GiftRecipients = z.discriminatedUnion("mode", [
  z.object({ mode: z.literal("all") }),
  z.object({
    mode: z.literal("org"),
    division_ids: z.array(z.string().min(1)).max(200).default([]),
    department_ids: z.array(z.string().min(1)).max(500).default([]),
    levels: z.array(OrgLevel).max(20).default([]),
  }),
  z.object({ mode: z.literal("members"), subs: z.array(z.string().min(1)).min(1).max(MAX_GIFT_SUBS) }),
]);
export type GiftRecipients = z.infer<typeof GiftRecipients>;

/** What a gift can hold: a card pack of any tier, or an item pack (since 2.48). */
export const GIFT_KINDS = [...PACK_KINDS, ...ITEM_PACK_KINDS] as const;
export const GiftKind = z.enum(GIFT_KINDS);
export type GiftKind = z.infer<typeof GiftKind>;
export const isItemGift = (kind: GiftKind): kind is ItemPackKind =>
  (ITEM_PACK_KINDS as readonly string[]).includes(kind);

/**
 * `POST /api/collection/admin/gift` (Plaza admin) and `.../gift/preview` (the same body, nothing
 * written). `gift_id` is made by the client once per form: sending it again (a double submit, a
 * retry after a timeout) sends nothing new and answers with the first send.
 */
export const GiftPacks = z
  .object({
    gift_id: z.uuid(),
    recipients: GiftRecipients,
    kind: GiftKind,
    /** A collection id to roll only that collection's cards; null/absent is Mixed. Always null for an item pack. */
    category: PackCategory.default(null),
    count: z.int().min(1).max(MAX_GIFT_PER_PERSON),
    message: GiftMessage.optional(),
  })
  .refine((gift) => gift.category === null || !isItemGift(gift.kind), {
    path: ["category"],
    message: "an item pack has no category",
  });
export type GiftPacks = z.infer<typeof GiftPacks>;

export const GiftPerson = z.object({ sub: z.string(), name: z.string() });

/** `POST .../gift/preview`. */
export const GiftPreview = z.object({
  recipients: z.int().nonnegative(),
  total_packs: z.int().nonnegative(),
  kind: GiftKind,
  category: PackCategory.default(null),
  count: z.int().positive(),
  /** The first 20 recipients by name. */
  sample: z.array(GiftPerson),
  /** Named people (`members` mode) skipped as inactive or unknown. */
  skipped: z.int().nonnegative(),
  /** True when this `gift_id` was already sent: sending again changes nothing. */
  already_sent: z.boolean(),
});
export type GiftPreview = z.infer<typeof GiftPreview>;

/** `POST .../gift`: 201 on the first send, 200 when this `gift_id` was sent before. */
export const GiftResult = z.object({
  gift_id: z.uuid(),
  recipients: z.int().nonnegative(),
  total_packs: z.int().nonnegative(),
  /** Packs written by this call (0 on a repeat). */
  created: z.int().nonnegative(),
  already_sent: z.boolean(),
});
export type GiftResult = z.infer<typeof GiftResult>;

/** One gift in the history (`GET .../gifts`, newest first). */
export const GiftHistoryEntry = z.object({
  id: z.uuid(),
  sent_by: GiftPerson,
  kind: GiftKind,
  category: PackCategory.default(null),
  count: z.int().positive(),
  message: z.string().nullable(),
  /** "All active members", "2 divisions, 1 level", "3 people". */
  audience: z.string(),
  recipients: z.int().nonnegative(),
  total_packs: z.int().nonnegative(),
  created_at: z.iso.datetime(),
});
export type GiftHistoryEntry = z.infer<typeof GiftHistoryEntry>;
export const GiftHistory = z.object({ gifts: z.array(GiftHistoryEntry) });
export type GiftHistory = z.infer<typeof GiftHistory>;

/** `GET .../gift/options`: what the recipient picker offers, active members only. */
export const GiftOptions = z.object({
  active_members: z.int().nonnegative(),
  divisions: z.array(z.object({ id: z.string(), name: z.string(), emoji: z.string(), members: z.int() })),
  departments: z.array(
    z.object({ id: z.string(), name: z.string(), division: z.string().nullable(), members: z.int() }),
  ),
  levels: z.array(z.object({ level: OrgLevel, members: z.int() })),
  members: z.array(GiftPerson.extend({ division: z.string().nullable() })),
});
export type GiftOptions = z.infer<typeof GiftOptions>;

/** One line of a season's reward run (`GET .../season-rewards/:season` previews, `POST` pays). */
export const SeasonRewardLine = z.object({
  sub: z.string(),
  name: z.string(),
  rank: z.int().positive(),
  xp: z.number(),
  rewards: z.array(z.string()),
  /** Already paid before this run. */
  paid: z.array(z.string()),
});
export const SeasonRewardRun = z.object({
  season: z.string(),
  final: z.boolean(),
  dry_run: z.boolean(),
  lines: z.array(SeasonRewardLine),
  written: z.int().nonnegative(),
});
export type SeasonRewardRun = z.infer<typeof SeasonRewardRun>;
