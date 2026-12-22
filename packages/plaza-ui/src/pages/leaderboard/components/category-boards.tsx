import type {
  CategoryBoard,
  CategoryEntry,
  LeaderboardCategory,
  LeaderboardCategoryId,
  LeaderboardPeriodId,
} from "@plaza/contracts";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Badge } from "../../../components/ui/badge";
import { Card } from "../../../components/ui/card";
import { Skeleton } from "../../../components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "../../../components/ui/tabs";
import { cn } from "../../../lib/utils";
import { fetchCategories, fetchCategoryBoard } from "../api";
import { PeopleStyles, PersonName as StyledPersonName } from "../../../components/cosmetics";
import { MovementBadge } from "./movement";
import { PersonAvatar } from "../../../components/person-avatar";
import { PinnedBar, usePinnedRow } from "./pinned";

/** Top three get a coloured rank chip; the rest show the plain number. Ties share the chip. */
const PODIUM = [
  "bg-warning-primary/25 text-warning-primary",
  "bg-layer-3 text-secondary",
  "bg-[#ea580c]/20 text-warning-primary",
] as const;

const rankText = (rank: number | null) => (rank === null ? "–" : String(rank));

function RankChip({ rank }: { rank: number | null }) {
  const podium = rank !== null && rank <= 3 ? PODIUM[rank - 1] : undefined;
  return (
    <span
      className={cn(
        "inline-flex size-7 shrink-0 items-center justify-center rounded-full text-13 font-semibold tabular-nums",
        podium,
      )}
    >
      {rankText(rank)}
    </span>
  );
}

/** One line of a category board: rank, who, the number behind it, and the rank movement when there is one. */
export function CategoryLine({ entry }: { entry: CategoryEntry }) {
  return (
    <div className="flex items-center gap-3">
      <RankChip rank={entry.rank} />
      <PersonAvatar name={entry.name} url={entry.avatar_url} sub={entry.sub} />
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-13 font-medium">
          <StyledPersonName sub={entry.sub}>{entry.name}</StyledPersonName>
          {entry.is_me && <Badge className="ml-2 font-regular">You</Badge>}
        </span>
        {entry.detail && <span className="truncate text-12 text-secondary">{entry.detail}</span>}
      </div>
      <span className="shrink-0 text-14 font-semibold tabular-nums">{entry.display}</span>
      {entry.movement && <MovementBadge movement={entry.movement} />}
    </div>
  );
}

/** The viewer's own standing, always at the top, ranked or not. */
export function OwnRankCard({ board }: { board: CategoryBoard }) {
  const { me } = board;
  if (!me) return null;
  return (
    <div className="rounded-xl bg-accent-primary/10 px-3 py-3" aria-label="Your standing">
      <p className="mb-2 text-12 text-secondary">
        {me.rank === null
          ? `You are not on the ${board.category.label.toLowerCase()} board yet`
          : `You are ${me.rank} of ${board.ranked_count} on ${board.category.label.toLowerCase()}`}
      </p>
      <CategoryLine entry={me} />
    </div>
  );
}

export function CategoryList({ board, empty }: { board: CategoryBoard; empty: string }) {
  const { ref, show } = usePinnedRow<HTMLLIElement>();
  const own = board.entries.find((entry) => entry.is_me);
  if (board.entries.length === 0) return <Card className="text-13 text-secondary">{empty}</Card>;
  return (
    <>
      <ol
        className="overflow-hidden rounded-xl bg-layer-1"
        aria-label={`${board.category.label}, ${board.window_label ?? "all time"}`}
      >
        {board.entries.map((entry) => (
          <li
            key={entry.sub}
            ref={entry.is_me ? ref : undefined}
            aria-current={entry.is_me ? "true" : undefined}
            className={cn(
              "border-t px-3 py-2.5 first:border-t-0",
              entry.is_me && "bg-accent-primary/10",
              !entry.is_me && entry.rank !== null && entry.rank <= 3 && "bg-layer-2/40",
            )}
          >
            <CategoryLine entry={entry} />
          </li>
        ))}
      </ol>
      {own && (
        <PinnedBar show={show}>
          <CategoryLine entry={own} />
        </PinnedBar>
      )}
    </>
  );
}

const emptyText = (category: LeaderboardCategoryId, period: LeaderboardPeriodId) => {
  const when = period === "all" || period === "current" || period === "best" ? "yet" : "in this period";
  switch (category) {
    case "level":
      return `Nobody has level XP ${when}.`;
    case "collection":
      return `Nobody has found a card ${when}.`;
    case "achievements":
      return `Nobody has earned a badge ${when}.`;
    case "games":
      return `Nobody has won a daily game ${when}.`;
    case "streaks":
      return "Nobody is on a streak right now.";
    case "golf":
      return `Nobody has finished a round of mini golf ${when}.`;
  }
};

function Switch({
  label,
  value,
  onChange,
  items,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  items: readonly { id: string; label: string }[];
}) {
  return (
    <Tabs value={value} onValueChange={onChange}>
      <TabsList aria-label={label}>
        {items.map((item) => (
          <TabsTrigger key={item.id} value={item.id}>
            {item.label}
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  );
}

/**
 * The boards beyond work XP: a switch for the category, a switch for the period where the data
 * supports one, the viewer's own rank, and the top 50.
 */
export function CategoryBoards() {
  const [category, setCategory] = useState<LeaderboardCategoryId>("level");
  const [periods, setPeriods] = useState<Partial<Record<LeaderboardCategoryId, LeaderboardPeriodId>>>({});
  const list = useQuery({ queryKey: ["leaderboard", "categories"], queryFn: fetchCategories, staleTime: 5 * 60_000 });
  const current: LeaderboardCategory | undefined = list.data?.categories.find((c) => c.id === category);
  const asked = periods[category];
  const period =
    current && asked && current.periods.some((p) => p.id === asked) ? asked : (current?.default_period ?? "all");
  const board = useQuery({
    queryKey: ["leaderboard", "category", category, period],
    queryFn: () => fetchCategoryBoard(category, period),
    enabled: current !== undefined,
    placeholderData: keepPreviousData,
    // The server caches a minute; there is no point asking faster.
    staleTime: 60_000,
  });

  if (list.isError) return <Card className="text-13 text-danger-primary">Could not load the boards.</Card>;
  if (!list.data) return <Skeleton className="h-48 rounded-xl bg-layer-1" aria-label="Loading" />;

  return (
    <div className="flex flex-col gap-3">
      <Switch
        label="Category"
        value={category}
        onChange={(value) => setCategory(value as LeaderboardCategoryId)}
        items={list.data.categories}
      />
      {current && current.periods.length > 1 && (
        <Switch
          label="Period"
          value={period}
          onChange={(value) => setPeriods((all) => ({ ...all, [category]: value as LeaderboardPeriodId }))}
          items={current.periods}
        />
      )}
      {current && <p className="px-1 text-12 text-secondary">{current.description}</p>}
      {board.isError && <Card className="text-13 text-danger-primary">Could not load the board.</Card>}
      {board.isPending && <Skeleton className="h-48 rounded-xl bg-layer-1" aria-label="Loading" />}
      {board.data && (
        <PeopleStyles
          subs={[...board.data.entries.map((entry) => entry.sub), ...(board.data.me ? [board.data.me.sub] : [])]}
        >
          {board.data.window_label && <p className="px-1 text-12 font-medium">{board.data.window_label}</p>}
          <OwnRankCard board={board.data} />
          <CategoryList board={board.data} empty={emptyText(category, period)} />
        </PeopleStyles>
      )}
    </div>
  );
}
