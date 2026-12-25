import {
  ACTIVE_CARDS,
  ACTIVE_COLLECTIONS,
  ALL_CARD_BY_ID,
  BuyItem,
  BuyItemPack,
  CARD_PACK_BONUS,
  contextFrom,
  COSMETIC_KINDS,
  DEFAULT_STYLES,
  editionsAt,
  finishesOf,
  isItemGift,
  ITEM_PACK_BONUS,
  ITEM_PACK_SPECS,
  jakartaDay,
  makeCatalog,
  nextJakartaMidnight,
  PACK_ITEMS,
  PACK_KINDS,
  pityDue,
  hasRarePlus,
  PutCover,
  PutEquip,
  rollItemPack,
  rollPackBonus,
  rollPackOf,
  rulesOpen,
  SERIAL_RUN,
  SERIES,
  shopItem,
  type CardDef,
  type CardsMe,
  type CollectionMe,
  type CollectionStudio,
  type CoverId,
  type EquippedStyles,
  type GiftKind,
  type ItemPackKind,
  type ItemPacksMe,
  type OpenedItemPack,
  type OpenedPack,
  type PackBonus,
  type PackCategory,
  type PackKind,
} from "@plaza/contracts";

/*
 * The studio's pretend Plaza: every endpoint the Collection, the shop and the pack stages call, answered in the
 * browser's memory with the real rolls and the real unlock rules. Nothing is sent anywhere and nothing is kept:
 * a reload starts over.
 */

/** Whose collection is on show: somebody who has everything, or somebody who joined a second ago. */
export type StudioMode = "everything" | "new";
export type StudioPack = { kind: GiftKind; category: PackCategory };

export type Sandbox = {
  fetch: (url: string, init: RequestInit) => Promise<Response>;
  /** Starts that member over: their pulls, purchases and picks are gone. */
  reset: (mode: StudioMode) => void;
  /** Replaces the packs that wait with `count` of `pack`. Returns their ids. */
  stock: (pack: StudioPack, count: number, options?: { unreleased?: boolean }) => string[];
};

const STUDIO_SUB = "studio";
export const STUDIO_NAME = "Studio member";
/** Enough for anything in the shop, a few hundred times. */
const COINS = 100_000;
const EVERY_LEVEL = 999;
const PLENTY = 9_999;

type Owned = CardsMe["owned"][number];
type CardPack = CardsMe["packs"][number];
type ItemPack = ItemPacksMe["packs"][number];

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const bodyOf = (init: RequestInit): unknown => {
  try {
    return JSON.parse(typeof init.body === "string" ? init.body : "null");
  } catch {
    return null;
  }
};
const slot = (cardId: string, finish: string) => `${cardId}:${finish}`;
const cardsOf = (unreleased: boolean): readonly CardDef[] =>
  unreleased ? SERIES.flatMap((series) => series.cards) : ACTIVE_CARDS;
const SLOTS = ACTIVE_CARDS.reduce((sum, card) => sum + finishesOf(card.rarity).length, 0);
const tally = (items: readonly { owned: boolean }[]) => ({
  owned: items.filter((item) => item.owned).length,
  total: items.length,
});

export function createSandbox({
  data,
  mode: first = "everything",
  rng = Math.random,
  now = () => new Date(),
}: {
  data: CollectionStudio;
  mode?: StudioMode;
  rng?: () => number;
  now?: () => Date;
}): Sandbox {
  let mode: StudioMode;
  let cards: Map<string, Owned>;
  let items: Map<string, string>;
  let equipped: EquippedStyles;
  let cover: CoverId;
  let cardPacks: CardPack[];
  /** Packs that may hold cards of a series that is not out yet. */
  let unreleasedPacks: ReadonlySet<string>;
  let itemPacks: ItemPack[];
  let coins: { earned: number; spent: number };
  let dry: Record<ItemPackKind, number>;
  let opened: Map<string, OpenedPack | OpenedItemPack>;
  let bought: Map<string, unknown>;
  let serials: Map<string, number>;
  let daily: { pack_id: string; tier: PackKind } | null;

  const reset = (next: StudioMode) => {
    mode = next;
    const at = now().toISOString();
    cards = new Map();
    if (mode === "everything") {
      for (const card of ACTIVE_CARDS)
        for (const finish of finishesOf(card.rarity))
          cards.set(slot(card.id, finish), {
            card_id: card.id,
            finish,
            count: 1,
            first_at: at,
            serials: SERIAL_RUN[finish] === undefined ? [] : [1],
            editions: editionsAt(now()),
          });
    }
    items = new Map(mode === "everything" ? PACK_ITEMS.map((item) => [item.key, at]) : []);
    equipped = { ...DEFAULT_STYLES };
    cover = "bara";
    cardPacks = [];
    unreleasedPacks = new Set();
    itemPacks = [];
    coins = { earned: 0, spent: 0 };
    dry = { wardrobe: 0, gadget: 0, style: 0 };
    opened = new Map();
    bought = new Map();
    serials = new Map();
    daily = null;
  };
  reset(first);

  const balance = () => COINS + coins.earned - coins.spent;
  const uniqueCards = () => new Set([...cards.values()].map((row) => row.card_id));

  const context = (): CollectionMe["context"] => {
    const all = mode === "everything";
    const unique = uniqueCards();
    const cardsIn: Record<string, number> = {};
    for (const id of unique) {
      const collection = ALL_CARD_BY_ID.get(id)?.collection;
      if (collection) cardsIn[collection] = (cardsIn[collection] ?? 0) + 1;
    }
    const plenty = all ? PLENTY : 0;
    return {
      level: all ? EVERY_LEVEL : 1,
      cards_owned: unique.size,
      trophy_place: all ? 1 : null,
      season_rank: all ? 1 : null,
      badges: all ? data.achievements.map((achievement) => achievement.code) : [],
      seasons: data.seasons,
      pack_items: [...items.keys()],
      best_streak: plenty,
      active_days: plenty,
      games_won: plenty,
      perfect_games: plenty,
      packs_opened: all ? PLENTY : opened.size,
      coins_spent: all ? PLENTY : coins.spent,
      cards_in: cardsIn,
    };
  };

  const collectionMe = (): CollectionMe => {
    const ctx = context();
    const judge = contextFrom(ctx);
    const everything = mode === "everything";
    const at = now().toISOString();
    const settle = <T extends CollectionMe["border"][number]>(item: T, worn: boolean, key: string): T => {
      const owned = everything || worn || item.owned || items.has(key) || rulesOpen(item.rules, judge);
      return { ...item, owned, equipped: worn, unlocked_at: owned && !item.owned ? (items.get(key) ?? at) : null };
    };
    const styles = Object.fromEntries(
      COSMETIC_KINDS.map((kind) => [
        kind,
        data[kind].map((item) => settle(item, equipped[kind] === item.id, `${kind}:${item.id}`)),
      ]),
    ) as Pick<CollectionMe, (typeof COSMETIC_KINDS)[number]>;
    const cosmetics = data.cosmetics.map((item) =>
      settle(
        item,
        item.field === "title" ? equipped.title === item.value : item.equipped,
        `${item.field === "gadget" ? "item" : item.field}:${item.value}`,
      ),
    );
    const achievements = data.achievements.map(({ hint, ...achievement }) =>
      everything
        ? {
            ...achievement,
            value: achievement.tiers.at(-1)?.threshold ?? 0,
            tiers: achievement.tiers.map((tier) => ({ ...tier, awarded_at: at })),
            unlocked_at: at,
          }
        : achievement.hidden
          ? { ...achievement, name: "???", emoji: "🔒", description: hint }
          : achievement,
    );
    const progress: CollectionMe["progress"] = {
      cards: { owned: [...cards.values()].filter((row) => isReleased(row.card_id)).length, total: SLOTS },
      cosmetics: tally(cosmetics),
      ...Object.fromEntries(COSMETIC_KINDS.map((kind) => [kind, tally(styles[kind])])),
      achievements: { owned: everything ? achievements.length : 0, total: achievements.length },
    };
    const parts = Object.values(progress).filter((part) => part.total > 0);
    const completion = parts.reduce((sum, part) => sum + part.owned / part.total, 0) / Math.max(1, parts.length);
    progress.overall = {
      owned: parts.reduce((sum, part) => sum + part.owned, 0),
      total: parts.reduce((sum, part) => sum + part.total, 0),
    };
    const byKind = Object.fromEntries(PACK_KINDS.map((kind) => [kind, 0])) as Record<PackKind, number>;
    for (const pack of cardPacks) byKind[pack.kind] += 1;
    return {
      context: ctx,
      equipped,
      progress,
      completion: Math.min(1, completion),
      cards: {
        unique: ctx.cards_owned,
        total: ACTIVE_CARDS.length,
        slots: progress.cards!.owned,
        slot_total: SLOTS,
        packs_waiting: cardPacks.length,
        packs_by_kind: byKind,
        trophies: everything ? 1 : 0,
      },
      cosmetics,
      ...styles,
      achievements,
      badges: [],
      season_rewards: everything ? data.season_rewards : [],
    };
  };

  const cardsMe = (): CardsMe => {
    const owned = [...cards.values()];
    const byCollection = Object.fromEntries(ACTIVE_COLLECTIONS.map((c) => [c.id, { owned: 0, total: 0 }]));
    for (const card of ACTIVE_CARDS) byCollection[card.collection]!.total += finishesOf(card.rarity).length;
    for (const row of owned) {
      const collection = ALL_CARD_BY_ID.get(row.card_id)?.collection;
      if (collection && byCollection[collection] && isReleased(row.card_id)) byCollection[collection].owned += 1;
    }
    return {
      packs: cardPacks,
      owned,
      totals: {
        unique: uniqueCards().size,
        slots: owned.length,
        total_cards: owned.reduce((sum, row) => sum + row.count, 0),
        by_collection: byCollection,
      },
      cover,
      covers: data.covers.map((c) => ({ ...c, unlocked: mode === "everything" || c.unlocked })),
    } as CardsMe;
  };

  const packsMe = (): ItemPacksMe => ({
    coins: {
      balance: balance(),
      earned: coins.earned,
      starting: COINS,
      spent: coins.spent,
      sources: { work: 0, games: 0, streak: 0, login: 0, lobby: 0, packs: coins.earned },
    },
    packs: itemPacks,
    owned: [...items].map(([key, first_at]) => ({ key, first_at })),
    dry,
    visit: { day: jakartaDay(now()), visited: true, stamp: 1, coins: 0, lobby_minutes: 0, lobby_coins: 0 },
  });

  const earn = (bonus: PackBonus): PackBonus => {
    coins.earned += bonus.coins;
    return bonus;
  };

  const openCards = (id: string): OpenedPack | null => {
    const before = opened.get(id);
    if (before) return before as OpenedPack;
    const pack = cardPacks.find((candidate) => candidate.id === id);
    if (!pack) return null;
    const at = now();
    const pulls = rollPackOf(pack.kind, rng, makeCatalog(cardsOf(unreleasedPacks.has(id))), {
      category: pack.category,
    });
    const result: OpenedPack = {
      pack_id: id,
      cards: pulls.map(({ cardId, rarity, finish }, index) => {
        const run = SERIAL_RUN[finish];
        // A number from the run, as a real print has. Runs never sell out here.
        const serial = run === undefined ? null : ((serials.get(cardId) ?? 0) % run) + 1;
        if (serial !== null) serials.set(cardId, serial);
        const key = slot(cardId, finish);
        const held = cards.get(key);
        const editions = editionsAt(at);
        cards.set(key, {
          card_id: cardId,
          finish,
          count: (held?.count ?? 0) + 1,
          first_at: held?.first_at ?? at.toISOString(),
          serials: [...(held?.serials ?? []), ...(serial === null ? [] : [serial])],
          editions: held?.editions ?? editions,
        });
        return { slot: index, card_id: cardId, rarity, finish, serial, editions, is_new: held === undefined };
      }),
      bonus: earn(rollPackBonus(CARD_PACK_BONUS[pack.kind], rng)),
    };
    cardPacks = cardPacks.filter((candidate) => candidate.id !== id);
    opened.set(id, result);
    return result;
  };

  const openItems = (id: string): OpenedItemPack | null => {
    const before = opened.get(id);
    if (before) return before as OpenedItemPack;
    const pack = itemPacks.find((candidate) => candidate.id === id);
    if (!pack) return null;
    const pulls = rollItemPack(pack.kind, rng, pityDue(dry[pack.kind]));
    dry = { ...dry, [pack.kind]: hasRarePlus(pulls) ? 0 : dry[pack.kind] + 1 };
    const at = now().toISOString();
    const drawn = pulls.map((pull, index) => {
      const is_new = !items.has(pull.key);
      if (is_new) items.set(pull.key, at);
      return { slot: index, ...pull, is_new };
    });
    const bonus = earn(rollPackBonus(ITEM_PACK_BONUS, rng));
    const result: OpenedItemPack = { pack_id: id, kind: pack.kind, items: drawn, coins: balance(), bonus };
    itemPacks = itemPacks.filter((candidate) => candidate.id !== id);
    opened.set(id, result);
    return result;
  };

  const cardPack = (kind: PackKind, category: PackCategory, source: string): CardPack => ({
    id: crypto.randomUUID(),
    year: now().getFullYear(),
    level: 0,
    granted_at: now().toISOString(),
    kind,
    category,
    source,
    note: null,
  });
  const itemPack = (kind: ItemPackKind, source: ItemPack["source"]): ItemPack => ({
    id: crypto.randomUUID(),
    kind,
    source,
    note: null,
    granted_at: now().toISOString(),
  });

  const stock: Sandbox["stock"] = ({ kind, category }, count, { unreleased = false } = {}) => {
    const many = Array.from({ length: count });
    if (isItemGift(kind)) {
      itemPacks = many.map(() => itemPack(kind, "admin"));
      return itemPacks.map((pack) => pack.id);
    }
    cardPacks = many.map(() => cardPack(kind, category, "admin"));
    const ids = cardPacks.map((pack) => pack.id);
    unreleasedPacks = new Set(unreleased ? ids : []);
    return ids;
  };

  const dailyStatus = () => ({
    enabled: true,
    claimable: daily === null,
    day: jakartaDay(now()),
    next_reset_at: nextJakartaMidnight(now()).toISOString(),
    streak: daily === null ? 0 : 1,
    tier_today: "standard",
    category: null,
    claimed: daily && { ...daily, opened: opened.has(daily.pack_id) },
    next_bonus: { in_days: daily === null ? 7 : 6, tier: "premium" },
  });

  const claimDaily = () => {
    const created = daily === null;
    if (daily === null) {
      const pack = cardPack("standard", null, "daily");
      cardPacks = [...cardPacks, pack];
      daily = { pack_id: pack.id, tier: "standard" };
    }
    return json({ ...daily, category: null, day: jakartaDay(now()), streak: 1, created }, created ? 201 : 200);
  };

  /** Pays `price` once per request id, as the server does, and answers with what `take` made. */
  const buy = (requestId: string, price: number, take: () => object): Response => {
    const before = bought.get(requestId);
    if (before) return json({ ...before, created: false });
    if (balance() < price) return json({ error: "coins", balance: balance() }, 409);
    coins.spent += price;
    const result = { ...take(), coins: balance(), created: true };
    bought.set(requestId, result);
    return json(result, 201);
  };

  const ownsItem = (key: string) => {
    const [kind = "", value = ""] = key.split(/:(.*)/s);
    const me = collectionMe();
    const style = COSMETIC_KINDS.find((candidate) => candidate === kind);
    if (style) return me[style].some((item) => item.id === value && item.owned);
    const field = kind === "item" ? "gadget" : kind;
    return me.cosmetics.some((item) => item.field === field && item.value === value && item.owned);
  };

  const equip = (init: RequestInit): Response => {
    const pick = PutEquip.safeParse(bodyOf(init));
    if (!pick.success) return json({ error: "bad_request" }, 400);
    for (const [kind, id] of Object.entries(pick.data)) {
      if (id === undefined || id === equipped[kind as keyof EquippedStyles] || ownsItem(`${kind}:${id}`)) continue;
      if (id === DEFAULT_STYLES[kind as keyof EquippedStyles]) continue;
      return json({ error: "locked", message: "That one is still locked." }, 403);
    }
    equipped = { ...equipped, ...pick.data };
    return json(equipped);
  };

  const answer = (method: string, path: string, init: RequestInit): Response => {
    const open = /^\/(cards\/packs|packs\/items)\/([^/]+)\/open$/.exec(path);
    if (method === "POST" && open) {
      const id = decodeURIComponent(open[2]!);
      const result = open[1] === "cards/packs" ? openCards(id) : openItems(id);
      return result ? json(result) : json({ error: "not_found" }, 404);
    }
    switch (`${method} ${path}`) {
      case "GET /me":
        return json({ sub: STUDIO_SUB, email: "", name: STUDIO_NAME, avatar_url: null, role: "member" });
      case "GET /cards/me":
        return json(cardsMe());
      case "PUT /cards/cover": {
        const next = PutCover.safeParse(bodyOf(init));
        if (!next.success) return json({ error: "bad_request" }, 400);
        if (!cardsMe().covers.some((c) => c.id === next.data.cover && c.unlocked))
          return json({ error: "locked" }, 403);
        cover = next.data.cover;
        return new Response(null, { status: 204 });
      }
      case "GET /cards/daily":
        return json(dailyStatus());
      case "POST /cards/daily/claim":
        return claimDaily();
      case "GET /collection/me":
        return json(collectionMe());
      case "PUT /collection/equip":
        return equip(init);
      case "GET /collection/styles":
        return json({ styles: { [STUDIO_SUB]: equipped } });
      case "GET /lobby/showcase":
        return json({ items: [] });
      case "GET /packs/me":
        return json(packsMe());
      case "POST /packs/shop": {
        const body = BuyItemPack.safeParse(bodyOf(init));
        if (!body.success) return json({ error: "bad_request" }, 400);
        const { kind, request_id } = body.data;
        return buy(request_id, ITEM_PACK_SPECS[kind].price, () => {
          const pack = itemPack(kind, "shop");
          itemPacks = [...itemPacks, pack];
          return { pack };
        });
      }
      case "POST /packs/buy": {
        const body = BuyItem.safeParse(bodyOf(init));
        if (!body.success) return json({ error: "bad_request" }, 400);
        const item = shopItem(body.data.item);
        if (!item) return json({ error: "not_sold" }, 404);
        if (!bought.has(body.data.request_id) && ownsItem(item.key))
          return json({ error: "owned", balance: balance() }, 409);
        return buy(body.data.request_id, item.price, () => {
          items.set(item.key, now().toISOString());
          return { item: item.key, price: item.price };
        });
      }
      default:
        return json({ error: "not_in_studio" }, 404);
    }
  };

  return {
    async fetch(url, init) {
      const path = new URL(url, "http://studio").pathname.replace(/^.*?\/api(?=\/)/, "");
      return answer((init.method ?? "GET").toUpperCase(), path, init);
    },
    reset,
    stock,
  };
}

const RELEASED = new Set(ACTIVE_CARDS.map((card) => card.id));
const isReleased = (cardId: string) => RELEASED.has(cardId);
