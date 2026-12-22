import type { Achievement, CollectionMe, CollectionBadge, SeasonRewardView, SeasonTrophy } from "@plaza/contracts";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { fetchTrophies } from "../leaderboard/api";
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
import { CollectTile, EquipButton, InlineError, ItemTile, WearInLobby } from "./collection-items";
import { achievementHeld, countOwned, type StyleKind, type ViewItem } from "./collection-model";
import { achievementDetail, lookDetail, styleDetail, topTier, trophyDetail } from "./detail-data";
import { EmptyFilter } from "./filter-toolbar";
import { BookHead, FlipBook, useNarrow } from "./flip-book";
import { achievementMeta, viewItemMeta, type ItemMeta } from "./item-filter";
import { useItemFilter } from "./item-filters";
import { ItemPreview } from "./item-preview";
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

/** The page layout for this screen: a page of a spread, or a phone's single page. */
export function usePageLayout(): PageLayout {
  return useNarrow() ? PHONE_LAYOUT : SPREAD_LAYOUT;
}

/** Sections laid out on pages: the page nodes a `FlipBook` turns, and where each section starts (the strip's chips). */
function useSheetPages<T>(
  sections: readonly PageSection<T>[],
  layout: PageLayout,
  render: (item: T) => ReactNode,
): { pages: ReactNode[]; starts: SectionStart[] } {
  const laid = layoutPages(sections, layout);
  return {
    pages: laid.map((chunks, index) => <BookSheet key={index} chunks={chunks} cols={layout.cols} render={render} />),
    starts: sectionStarts(laid),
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
            icon="🪪"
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
                  <EquipButton kind={open.kind} item={current} />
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

/** Character: the lobby look parts, grouped by the part of the figure they change. */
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
        head={<BookHead heading="Character" subtitle="Lobby look parts" owned={owned} total={total} icon="🧍" />}
        pages={
          filter.empty
            ? [<EmptyFilter key="empty" what="lobby look parts" onClear={filter.reset} />]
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
        data={current && lookDetail(current, current.owned ? <WearInLobby item={current} /> : undefined)}
        onClose={() => setOpen(null)}
      />
    </>
  );
}

/** Everything the Awards bookmark holds, as one filterable list. */
export type AwardEntry =
  | { kind: "trophy"; key: string; trophy: SeasonTrophy }
  | { kind: "badge"; key: string; badge: CollectionBadge }
  | { kind: "achievement"; key: string; achievement: Achievement }
  | { kind: "reward"; key: string; reward: SeasonRewardView };

const heldMeta = achievementMeta(achievementHeld);
/** Filter facts for an award: trophies, badges and season rewards are always held and have their own category. */
export function awardMeta(entry: AwardEntry): ItemMeta {
  const base = { rarity: null, owned: true, tier: null };
  switch (entry.kind) {
    case "achievement":
      return heldMeta(entry.achievement);
    case "trophy": {
      const view = trophyView(entry.trophy);
      return { ...base, name: view.title, text: `${view.detail} trophy cup`, category: "trophies" };
    }
    case "badge":
      return { ...base, name: entry.badge.name, text: "badge", category: "badges" };
    case "reward":
      return {
        ...base,
        name: entry.reward.label,
        text: `${entry.reward.season} rank ${entry.reward.rank} season reward`,
        category: "season_rewards",
      };
  }
}

/** All awards in the order the book shows them: trophies (oldest first, as on a shelf), badges, achievements earned first, season rewards. */
export function awardEntries(
  trophies: readonly SeasonTrophy[],
  badges: readonly CollectionBadge[],
  achievements: readonly Achievement[],
  rewards: readonly SeasonRewardView[],
): AwardEntry[] {
  const shelf = [...trophies].sort(
    (a, b) => a.season.localeCompare(b.season) || Number(a.kind === "division") - Number(b.kind === "division"),
  );
  const earnedFirst = [...achievements].sort((a, b) => Number(achievementHeld(b)) - Number(achievementHeld(a)));
  return [
    ...shelf.map((trophy) => ({ kind: "trophy" as const, key: `trophy:${trophy.season}:${trophy.kind}`, trophy })),
    ...badges.map((badge) => ({ kind: "badge" as const, key: `badge:${badge.code}:${badge.tier}`, badge })),
    ...earnedFirst.map((achievement) => ({
      kind: "achievement" as const,
      key: `achievement:${achievement.code}`,
      achievement,
    })),
    ...rewards.map((reward) => ({ kind: "reward" as const, key: `reward:${reward.season}:${reward.reward}`, reward })),
  ];
}

/** The detail dialog's content for one award. */
function awardDetail(entry: AwardEntry, catalog: ReadonlySet<string>): DetailData {
  switch (entry.kind) {
    case "achievement":
      return achievementDetail(entry.achievement);
    case "trophy":
      return trophyDetail(entry.trophy);
    case "badge": {
      const { badge } = entry;
      const listed = catalog.has(badge.code);
      return {
        title: badge.name,
        subject: { kind: "medal", emoji: badge.emoji, tone: String(badge.tier) },
        owned: true,
        how: "A badge you hold.",
        unlockedAt: badge.unlocked_at,
        // A catalog tier is shown off as the achievement; an event badge or crown as itself.
        show: { kind: listed ? "achievement" : "badge", ref: listed ? `${badge.code}:${badge.tier}` : badge.code },
      };
    }
    case "reward":
      return {
        title: entry.reward.label,
        subject: { kind: "medal", emoji: "🏅" },
        owned: true,
        how: `Rank #${entry.reward.rank} when the ${entry.reward.season} season closed.`,
        show: null,
      };
  }
}

const AWARD_CATEGORY: Record<string, string> = {
  trophies: "Trophies",
  badges: "Badges",
  season_rewards: "Season rewards",
};
const awardCategory = (value: string) => AWARD_CATEGORY[value] ?? fieldTitle(value);

/** Awards: the trophy shelf, badges, achievements and season rewards, in one filterable book. */
export function AwardsBook({ data }: { data: CollectionMe }) {
  const layout = usePageLayout();
  const { name } = useCollectionActions();
  const trophies = useQuery({ queryKey: ["cards", "trophies"], queryFn: () => fetchTrophies() });
  const shelf = trophies.data?.trophies;
  const entries = useMemo(
    () => awardEntries(shelf ?? [], data.badges, data.achievements, data.season_rewards),
    [shelf, data.badges, data.achievements, data.season_rewards],
  );
  const filter = useItemFilter({
    section: "awards",
    label: "Awards",
    items: entries,
    metaOf: awardMeta,
    tiers: true,
    categoryLabel: "Kind",
    categoryName: awardCategory,
  });
  const [open, setOpen] = useState<string | null>(null);
  const held = data.achievements.filter(achievementHeld).length;
  const sections = useMemo<PageSection<AwardEntry>[]>(() => {
    const of = <K extends AwardEntry["kind"]>(kind: K) => filter.shown.filter((entry) => entry.kind === kind);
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
      {
        key: "badges",
        title: "Badges held",
        count: String(data.badges.length),
        items: of("badge"),
        empty: quiet ? undefined : "No badges yet. Earn achievements to collect them.",
      },
      {
        key: "achievements",
        title: "Achievements",
        count: `${held}/${data.achievements.length}`,
        items: of("achievement"),
      },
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
    data.badges.length,
    data.achievements.length,
    data.season_rewards.length,
    held,
  ]);
  const { pages, starts } = useSheetPages(sections, layout, (entry) => (
    <AwardTile key={entry.key} entry={entry} name={name} onOpen={() => setOpen(entry.key)} />
  ));
  const catalog = useMemo(() => new Set(data.achievements.map((a) => a.code)), [data.achievements]);
  const current = entries.find((entry) => entry.key === open) ?? null;
  return (
    <>
      <div className="cb-tools">{filter.bar}</div>
      <FlipBook
        label="Awards"
        resetKey={filter.key}
        head={
          <BookHead
            heading="Awards"
            subtitle="Trophies, badges, achievements and season rewards"
            owned={held}
            total={data.achievements.length}
            extra={`${shelf?.length ?? 0} trophies · ${data.badges.length} badges`}
            icon="🏆"
          />
        }
        pages={filter.empty ? [<EmptyFilter key="empty" what="awards" onClear={filter.reset} />] : pages}
        sections={filter.empty ? undefined : starts}
      />
      <CollectibleDetail data={current && awardDetail(current, catalog)} onClose={() => setOpen(null)} />
    </>
  );
}

/** One award as a tile: a cup, a medal or a badge, with its one quiet line. */
function AwardTile({ entry, name, onOpen }: { entry: AwardEntry; name: string; onOpen: () => void }) {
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
        />
      );
    }
    case "badge":
      return (
        <CollectTile
          testId="badge"
          preview={
            <ItemPreview
              subject={{ kind: "medal", emoji: entry.badge.emoji, tone: String(entry.badge.tier) }}
              name={name}
            />
          }
          heading={entry.badge.name}
          label={`${entry.badge.name}, badge held`}
          state="owned"
          stateLabel="Held"
          onOpen={onOpen}
        />
      );
    case "reward":
      return (
        <CollectTile
          testId="season-reward"
          preview={<ItemPreview subject={{ kind: "medal", emoji: "🏅" }} name={name} />}
          heading={entry.reward.label}
          label={`${entry.reward.label}, ${entry.reward.season}, rank ${entry.reward.rank}`}
          caption={`${entry.reward.season} · #${entry.reward.rank}`}
          state="owned"
          stateLabel="Earned"
          onOpen={onOpen}
        />
      );
    case "achievement": {
      const { achievement } = entry;
      const held = achievementHeld(achievement);
      const best = topTier(achievement);
      const next = achievement.tiers.find((tier) => tier.awarded_at === null);
      const title = held || !achievement.hidden ? achievement.name : "Secret achievement";
      return (
        <CollectTile
          testId="achievement"
          data={{ held }}
          preview={
            <ItemPreview
              subject={{ kind: "medal", emoji: achievement.emoji, tone: best === null ? undefined : String(best) }}
              name={name}
              locked={!held}
            />
          }
          heading={title}
          label={`${title}, ${held ? "earned" : "locked"}`}
          caption={!held && !achievement.hidden && next ? `${achievement.value} / ${next.threshold}` : undefined}
          state={held ? "owned" : "locked"}
          stateLabel={held ? "Earned" : undefined}
          onOpen={onOpen}
        />
      );
    }
  }
}
