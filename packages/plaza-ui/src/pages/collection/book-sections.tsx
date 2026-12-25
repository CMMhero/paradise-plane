import {
  rulesPrice,
  type Achievement,
  type AchievementGroup,
  type CollectionMe,
  type CollectionBadge,
  type SeasonRewardView,
  type SeasonTrophy,
} from "@plaza/contracts";
import { useQuery } from "@tanstack/react-query";
import { Palette, Shirt } from "lucide-react";
import { useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { GROUP_TITLE, groupAchievements, secretsProgress } from "../../components/achievements/badge-groups";
import { TrophyCup } from "../../components/cards/trophy-cup";
import { fetchTrophies } from "../leaderboard/api";
import { ProfilePinButton, TierLadder, useProfilePins, type ProfilePins } from "./achievement-ladder";
import {
  layoutPages,
  PHONE_LAYOUT,
  sectionStarts,
  SPREAD_LAYOUT,
  type PageChunk,
  type PageLayout,
  type PageSection,
  type SectionStart,
} from "./book-pages";
import { CollectibleDetail, type DetailData } from "./collectible-detail";
import { useCollectionActions } from "./collection-context";
import { BuyInShop, CollectTile, EquipButton, InlineError, ItemTile, WearInLobby } from "./collection-items";
import { achievementHeld, countOwned, type StyleKind, type ViewItem } from "./collection-model";
import {
  achievementSubject,
  achievementCaption,
  achievementDetail,
  eventDetail,
  lookDetail,
  styleDetail,
  rewardSubject,
  trophyDetail,
} from "./detail-data";
import { EmptyFilter } from "./filter-toolbar";
import { BookHead, FlipBook, useNarrow } from "./flip-book";
import { achievementMeta, TIER_STEP, timeOf, viewItemMeta, type ItemMeta } from "./item-filter";
import { useItemFilter } from "./item-filters";
import { detailTip } from "./item-how";
import { ItemPreview } from "./item-preview";
import { shopKeyOf } from "./shop-filter";
import { fieldTitle, STYLE_TITLE } from "./style-labels";
import { quarterLabel, trophyView } from "./trophy-shelf";

/** One page of the book: its sections, each a heading over a grid of tiles (or a short note when empty). */
export function BookSheet<T>({
  chunks,
  cols,
  render,
}: {
  chunks: readonly PageChunk<T>[];
  cols: number;
  render: (item: T) => ReactNode;
}) {
  return (
    <div className="cb-sheet" style={{ "--cols": cols } as CSSProperties}>
      {chunks.map((chunk) => (
        <section
          key={`${chunk.key}:${chunk.continued}`}
          aria-label={chunk.title}
          data-testid={`section-${chunk.key}`}
          className="flex flex-col gap-2"
        >
          <h3 className="cb-sheet-h">
            <span>
              {chunk.title}
              {chunk.continued && <span className="sr-only">, continued</span>}
            </span>
            {chunk.count && <small>{chunk.count}</small>}
          </h3>
          {chunk.items.length > 0 ? (
            <ul className="cb-grid">{chunk.items.map(render)}</ul>
          ) : (
            <p className="cb-note">{chunk.empty}</p>
          )}
        </section>
      ))}
    </div>
  );
}

/** The page layout for this hub's width: a page of a spread, or the single page of a narrow hub. */
export function usePageLayout(): PageLayout {
  return useNarrow() ? PHONE_LAYOUT : SPREAD_LAYOUT;
}

/** Sections laid out on pages: the page nodes a `FlipBook` turns, and where each section starts (the strip's chips). */
function useSheetPages<T>(
  sections: readonly PageSection<T>[],
  layout: PageLayout,
  render: (item: T) => ReactNode,
): { pages: ReactNode[]; starts: SectionStart[] } {
  // Laying out only reruns when the sections or the mode change, not on every render of the bookmark.
  const laid = useMemo(() => layoutPages(sections, layout), [sections, layout]);
  const starts = useMemo(() => sectionStarts(laid), [laid]);
  return {
    pages: laid.map((chunks, index) => <BookSheet key={index} chunks={chunks} cols={layout.cols} render={render} />),
    starts,
  };
}

const countLabel = (items: readonly { owned: boolean }[]) => {
  const { owned, total } = countOwned(items);
  return `${owned}/${total}`;
};

const PROFILE_KINDS = ["border", "name_style", "card_style", "background"] as const;
type ProfileRow = { kind: StyleKind; item: ViewItem };
const profileMeta = (row: ProfileRow): ItemMeta => ({ ...viewItemMeta(row.item), category: row.kind });
const PROFILE_CATEGORY: Record<string, string> = {
  border: "Borders",
  name_style: "Name styles",
  card_style: "Card styles",
  background: "Backgrounds",
};
const profileCategory = (value: string) => PROFILE_CATEGORY[value] ?? fieldTitle(value);

/** Profile: avatar borders, name styles, card styles and backgrounds, each equipped from its detail dialog. */
export function ProfileBook({ data, equipError }: { data: CollectionMe; equipError: string | null }) {
  const layout = usePageLayout();
  const rows = useMemo<ProfileRow[]>(
    () => PROFILE_KINDS.flatMap((kind) => data[kind].map((item) => ({ kind, item }))),
    [data],
  );
  const filter = useItemFilter({
    section: "profile",
    label: "Profile",
    items: rows,
    metaOf: profileMeta,
    categoryName: profileCategory,
  });
  const [open, setOpen] = useState<{ kind: StyleKind; id: string } | null>(null);
  const sections = useMemo<PageSection<ProfileRow>[]>(
    () =>
      PROFILE_KINDS.map((kind) => ({
        key: kind,
        title: STYLE_TITLE[kind],
        count: countLabel(data[kind]),
        items: filter.shown.filter((row) => row.kind === kind),
        // While a filter narrows the list, a kind with nothing left is not shown as an empty block.
        empty: filter.filtering ? undefined : "Nothing here yet.",
      })),
    [data, filter.shown, filter.filtering],
  );
  const { pages, starts } = useSheetPages(sections, layout, ({ kind, item }) => (
    <ItemTile
      key={`${kind}:${item.id}`}
      item={item}
      subject={{ kind, id: item.id }}
      onOpen={() => setOpen({ kind, id: item.id })}
    />
  ));
  const current = open && data[open.kind].find((item) => item.id === open.id);
  const { owned, total } = countOwned(rows.map((row) => row.item));
  return (
    <>
      <div className="cb-tools">{filter.bar}</div>
      <FlipBook
        label="Profile"
        resetKey={filter.key}
        head={
          <BookHead
            heading="Profile"
            subtitle="Borders, name styles, card styles, backgrounds"
            owned={owned}
            total={total}
            icon={<Palette className="text-[#a13b6b]" />}
          />
        }
        pages={filter.empty ? [<EmptyFilter key="empty" what="styles" onClear={filter.reset} />] : pages}
        sections={filter.empty ? undefined : starts}
      />
      <CollectibleDetail
        data={
          open && current
            ? styleDetail(
                open.kind,
                current,
                <>
                  {(current.owned || rulesPrice(current.rules) === null) && (
                    <EquipButton kind={open.kind} item={current} />
                  )}
                  <BuyInShop item={current} shopKey={`${open.kind}:${current.id}`} />
                  <InlineError message={equipError} />
                </>,
              )
            : null
        }
        onClose={() => setOpen(null)}
      />
    </>
  );
}

/** Character: every lobby look part by the part of the figure it changes, then gadgets and titles. */
export function CharacterBook({ items }: { items: CollectionMe["cosmetics"] }) {
  const layout = usePageLayout();
  const filter = useItemFilter({
    section: "character",
    label: "Character",
    items,
    metaOf: viewItemMeta,
    categoryLabel: "Part",
  });
  const [open, setOpen] = useState<string | null>(null);
  const sections = useMemo<PageSection<ViewItem>[]>(() => {
    const groups = new Map<string, ViewItem[]>();
    for (const item of filter.shown) groups.set(item.field, [...(groups.get(item.field) ?? []), item]);
    return [...groups].map(([field, group]) => ({
      key: `look-${field}`,
      title: fieldTitle(field),
      count: countLabel(items.filter((item) => item.field === field)),
      items: group,
    }));
  }, [filter.shown, items]);
  const { pages, starts } = useSheetPages(sections, layout, (item) => (
    <ItemTile key={item.id} item={item} subject={{ kind: "look", id: item.id }} onOpen={() => setOpen(item.id)} />
  ));
  const current = items.find((item) => item.id === open) ?? null;
  const { owned, total } = countOwned(items);
  return (
    <>
      <div className="cb-tools">{filter.bar}</div>
      <FlipBook
        label="Character"
        resetKey={filter.key}
        head={
          <BookHead
            heading="Character"
            subtitle="Looks, gadgets and titles"
            owned={owned}
            total={total}
            icon={<Shirt className="text-[#2f6fe0]" />}
          />
        }
        pages={
          filter.empty
            ? [<EmptyFilter key="empty" what="looks, gadgets or titles" onClear={filter.reset} />]
            : items.length === 0
              ? [
                  <p key="none" className="cb-note">
                    Nothing to unlock here yet.
                  </p>,
                ]
              : pages
        }
        sections={filter.empty ? undefined : starts}
      />
      <CollectibleDetail
        data={
          current &&
          lookDetail(
            current,
            current.owned ? (
              <WearInLobby item={current} />
            ) : rulesPrice(current.rules) !== null ? (
              <BuyInShop item={current} shopKey={shopKeyOf(current.id)} />
            ) : undefined,
          )
        }
        onClose={() => setOpen(null)}
      />
    </>
  );
}

/**
 * Everything the Awards bookmark holds, as one filterable list. Badges are not a kind of their own: a badge for a
 * catalog achievement is that achievement (shown once, at its best tier), and an event badge or crown that is not in
 * the catalog is an `event` achievement in the same list.
 */
export type AwardEntry =
  | { kind: "trophy"; key: string; trophy: SeasonTrophy }
  | { kind: "achievement"; key: string; achievement: Achievement }
  | { kind: "event"; key: string; badge: CollectionBadge }
  | { kind: "reward"; key: string; reward: SeasonRewardView };

/** The filter category every event achievement shares. */
export const EVENT_CATEGORY = "event";

/** The profile pin code of an award: an achievement's or event badge's code, null for trophies and rewards. */
export const pinCodeOf = (entry: AwardEntry): string | null =>
  entry.kind === "achievement" ? entry.achievement.code : entry.kind === "event" ? entry.badge.code : null;

const heldMeta = achievementMeta(achievementHeld);
/**
 * Filter facts for an award: trophies and season rewards are always held and have their own category. `pinned`
 * (the profile pin codes) marks what the Pinned chip keeps.
 */
export function awardMeta(entry: AwardEntry, pinned: readonly string[] = []): ItemMeta {
  const base = { rarity: null, owned: true, tier: null };
  const code = pinCodeOf(entry);
  const isPinned = code !== null && pinned.includes(code);
  switch (entry.kind) {
    case "achievement":
      return { ...heldMeta(entry.achievement), pinned: isPinned };
    case "event":
      return {
        ...base,
        pinned: isPinned,
        name: entry.badge.name,
        text: "event achievement",
        category: EVENT_CATEGORY,
        // An event is earned at one tier; the tier chips read it as that step (bronze 1, silver 2, gold 3).
        tier: TIER_STEP[entry.badge.tier] ?? null,
        unlockedAt: timeOf(entry.badge.unlocked_at),
      };
    case "trophy": {
      const view = trophyView(entry.trophy);
      return { ...base, name: view.title, text: `${view.detail} trophy cup`, category: "trophies" };
    }
    case "reward":
      return {
        ...base,
        name: entry.reward.label,
        text: `${entry.reward.season} rank ${entry.reward.rank} season reward`,
        category: "season_rewards",
      };
  }
}

/** Held badges that are not catalog achievements, one per code at its best tier. */
export function eventAchievements(
  badges: readonly CollectionBadge[],
  achievements: readonly Achievement[],
): CollectionBadge[] {
  const catalog = new Set(achievements.map((achievement) => achievement.code));
  const best = new Map<string, CollectionBadge>();
  for (const badge of badges) {
    if (catalog.has(badge.code)) continue;
    const seen = best.get(badge.code);
    if (!seen || badge.tier > seen.tier) best.set(badge.code, badge);
  }
  return [...best.values()];
}

/**
 * All awards in the order the book shows them: trophies (oldest first, as on a shelf), then the achievements
 * (earned catalog ones, event ones, then the rest), then season rewards.
 */
export function awardEntries(
  trophies: readonly SeasonTrophy[],
  badges: readonly CollectionBadge[],
  achievements: readonly Achievement[],
  rewards: readonly SeasonRewardView[],
): AwardEntry[] {
  const shelf = [...trophies].sort(
    (a, b) => a.season.localeCompare(b.season) || Number(a.kind === "division") - Number(b.kind === "division"),
  );
  const toEntry = (achievement: Achievement) => ({
    kind: "achievement" as const,
    key: `achievement:${achievement.code}`,
    achievement,
  });
  return [
    ...shelf.map((trophy) => ({ kind: "trophy" as const, key: `trophy:${trophy.season}:${trophy.kind}`, trophy })),
    ...achievements.filter(achievementHeld).map(toEntry),
    ...eventAchievements(badges, achievements).map((badge) => ({
      kind: "event" as const,
      key: `event:${badge.code}`,
      badge,
    })),
    ...achievements.filter((achievement) => !achievementHeld(achievement)).map(toEntry),
    ...rewards.map((reward) => ({ kind: "reward" as const, key: `reward:${reward.season}:${reward.reward}`, reward })),
  ];
}

/** "Achievements earned" counts: catalog ones earned of the catalog, plus the event ones (always earned). */
export function achievementCounts(badges: readonly CollectionBadge[], achievements: readonly Achievement[]) {
  return {
    earned: achievements.filter(achievementHeld).length,
    total: achievements.length,
    events: eventAchievements(badges, achievements).length,
  };
}

/** What one award is and how it was earned, for its detail dialog and its tile's hint. */
function awardFacts(entry: AwardEntry): DetailData {
  switch (entry.kind) {
    case "achievement":
      return achievementDetail(entry.achievement);
    case "event":
      return eventDetail(entry.badge);
    case "trophy":
      return trophyDetail(entry.trophy);
    case "reward":
      return {
        title: entry.reward.label,
        subject: rewardSubject(entry.reward),
        owned: true,
        how: `Rank #${entry.reward.rank} when the ${entry.reward.season} season closed.`,
      };
  }
}

/**
 * The detail dialog's content for one award. An achievement brings its tier ladder; a held achievement or event
 * badge gets Pin to profile / Unpin beside Show off.
 */
function awardDetail(entry: AwardEntry, pins: ProfilePins): DetailData {
  const facts = awardFacts(entry);
  const code = pinCodeOf(entry);
  return {
    ...facts,
    ladder: entry.kind === "achievement" ? <TierLadder achievement={entry.achievement} /> : undefined,
    actions:
      code !== null && facts.owned && pins.held.has(code) ? <ProfilePinButton pins={pins} code={code} /> : undefined,
  };
}

const AWARD_CATEGORY: Record<string, string> = {
  ...GROUP_TITLE,
  trophies: "Trophies",
  [EVENT_CATEGORY]: "Events",
  season_rewards: "Season rewards",
};
const awardCategory = (value: string) => AWARD_CATEGORY[value] ?? fieldTitle(value);

/**
 * The achievement sections of the book: one per catalog group in catalog order ("Work and streaks", "Games", ...),
 * then the event achievements. Each heading counts earned of all in that group.
 */
export function achievementSections(
  shown: readonly AwardEntry[],
  achievements: readonly Achievement[],
  events: number,
): PageSection<AwardEntry>[] {
  const groupOf = (entry: AwardEntry): AchievementGroup | null =>
    entry.kind === "achievement" ? entry.achievement.group : null;
  const groups = groupAchievements(achievements).map((section) => ({
    key: `achievements-${section.group}`,
    title: section.title,
    count: `${section.achievements.filter(achievementHeld).length}/${section.achievements.length}`,
    items: shown.filter((entry) => groupOf(entry) === section.group),
  }));
  return [
    ...groups,
    {
      key: "achievements-event",
      title: "Events",
      count: String(events),
      items: shown.filter((entry) => entry.kind === "event"),
    },
  ];
}

/**
 * Awards: the trophy shelf, achievements (catalog ones under their group headings, then event ones) and season
 * rewards, in one filterable book. What the Arena's Achievements tab did lives here since 2.41.5: the tier ladder,
 * progress, rarity and profile pins are in each achievement's detail dialog.
 */
export function AwardsBook({ data }: { data: CollectionMe }) {
  const layout = usePageLayout();
  const { name } = useCollectionActions();
  const pins = useProfilePins();
  const pinned = pins.codes;
  const trophies = useQuery({ queryKey: ["cards", "trophies"], queryFn: () => fetchTrophies() });
  const shelf = trophies.data?.trophies;
  const entries = useMemo(
    () => awardEntries(shelf ?? [], data.badges, data.achievements, data.season_rewards),
    [shelf, data.badges, data.achievements, data.season_rewards],
  );
  const metaOf = useMemo(() => (entry: AwardEntry) => awardMeta(entry, pinned), [pinned]);
  const filter = useItemFilter({
    section: "awards",
    label: "Awards",
    items: entries,
    metaOf,
    tiers: true,
    categoryLabel: "Kind",
    categoryName: awardCategory,
    pins: pins.ready ? { count: pinned.length, max: pins.max } : undefined,
  });
  const [open, setOpen] = useState<string | null>(null);
  const counts = useMemo(() => achievementCounts(data.badges, data.achievements), [data.badges, data.achievements]);
  const sections = useMemo<PageSection<AwardEntry>[]>(() => {
    const of = (...kinds: AwardEntry["kind"][]) => filter.shown.filter((entry) => kinds.includes(entry.kind));
    const quiet = filter.filtering;
    return [
      {
        key: "trophies",
        title: "Trophy shelf",
        count: shelf ? String(shelf.length) : undefined,
        items: of("trophy"),
        empty: quiet
          ? undefined
          : trophies.isPending
            ? "Loading…"
            : "No trophies yet. The top three of each quarter get a cup, gold, silver or bronze.",
      },
      ...achievementSections(of("achievement", "event"), data.achievements, counts.events),
      {
        key: "season-rewards",
        title: "Season rewards",
        count: String(data.season_rewards.length),
        items: of("reward"),
        empty: quiet ? undefined : "Finish a season in the top 10 to earn rewards.",
      },
    ];
  }, [
    filter.shown,
    filter.filtering,
    shelf,
    trophies.isPending,
    counts,
    data.achievements,
    data.season_rewards.length,
  ]);
  const { pages, starts } = useSheetPages(sections, layout, (entry) => {
    const code = pinCodeOf(entry);
    return (
      <AwardTile
        key={entry.key}
        entry={entry}
        name={name}
        pinned={code !== null && pinned.includes(code)}
        onOpen={() => setOpen(entry.key)}
      />
    );
  });
  const current = entries.find((entry) => entry.key === open) ?? null;
  const secrets = secretsProgress(data.achievements);
  const extra = [
    `${shelf?.length ?? 0} trophies`,
    ...(counts.events > 0 ? [`${counts.events} event achievement${counts.events === 1 ? "" : "s"}`] : []),
    ...(secrets.total > 0 ? [`lobby secrets ${secrets.found} of ${secrets.total} found`] : []),
    `${data.season_rewards.length} season rewards`,
  ].join(" · ");
  return (
    <>
      <div className="cb-tools">{filter.bar}</div>
      <FlipBook
        label="Awards"
        resetKey={filter.key}
        head={
          <BookHead
            heading="Awards"
            subtitle="Trophies, achievements and season rewards"
            owned={counts.earned}
            total={counts.total}
            extra={extra}
            icon={<TrophyCup tone="gold" />}
          />
        }
        pages={filter.empty ? [<EmptyFilter key="empty" what="awards" onClear={filter.reset} />] : pages}
        sections={filter.empty ? undefined : starts}
      />
      <CollectibleDetail data={current && awardDetail(current, pins)} onClose={() => setOpen(null)} />
    </>
  );
}

/**
 * One award as a tile: a cup or a medal, with its one quiet line. Event achievements look like any other; one pinned
 * to the profile carries a small pin.
 */
function AwardTile({
  entry,
  name,
  pinned,
  onOpen,
}: {
  entry: AwardEntry;
  name: string;
  pinned: boolean;
  onOpen: () => void;
}) {
  const tip = detailTip(awardFacts(entry));
  switch (entry.kind) {
    case "trophy": {
      const view = trophyView(entry.trophy);
      return (
        <CollectTile
          testId="trophy"
          preview={<ItemPreview subject={{ kind: "trophy", tone: view.tone }} name={name} />}
          heading={view.title}
          label={`${view.title}, ${view.detail}`}
          caption={quarterLabel(entry.trophy.season)}
          state="owned"
          stateLabel="Won"
          onOpen={onOpen}
          tip={tip}
        />
      );
    }
    case "event": {
      const { badge } = entry;
      return (
        <CollectTile
          testId="achievement"
          data={{ held: true, event: true }}
          preview={<ItemPreview subject={{ kind: "medal", code: badge.code, tone: String(badge.tier) }} name={name} />}
          heading={badge.name}
          label={`${badge.name}, event achievement, earned`}
          pinned={pinned}
          caption="Event"
          state="owned"
          stateLabel="Earned"
          onOpen={onOpen}
          tip={tip}
        />
      );
    }
    case "reward":
      return (
        <CollectTile
          testId="season-reward"
          preview={<ItemPreview subject={rewardSubject(entry.reward)} name={name} />}
          heading={entry.reward.label}
          label={`${entry.reward.label}, ${entry.reward.season}, rank ${entry.reward.rank}`}
          caption={`${entry.reward.season} · #${entry.reward.rank}`}
          state="owned"
          stateLabel="Earned"
          onOpen={onOpen}
          tip={tip}
        />
      );
    case "achievement": {
      const { achievement } = entry;
      const held = achievementHeld(achievement);
      const title = held || !achievement.hidden ? achievement.name : "Secret achievement";
      return (
        <CollectTile
          testId="achievement"
          data={{ held }}
          preview={<ItemPreview subject={achievementSubject(achievement, "ring")} name={name} locked={!held} />}
          heading={title}
          label={`${title}, ${held ? "earned" : "locked"}`}
          pinned={pinned}
          caption={achievementCaption(achievement)}
          state={held ? "owned" : "locked"}
          stateLabel={held ? "Earned" : undefined}
          unlock={achievement.description}
          onOpen={onOpen}
          tip={tip}
        />
      );
    }
  }
}
