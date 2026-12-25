import { Crowns, SeasonBoard, type WeekId } from "@plaza/contracts";
import { Archive, FileText, Package, SquareKanban, type LucideIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { TrophyCup } from "../../components/cards/trophy-cup";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../components/ui/tabs";
import { useHostLobbyTools, type HostArchive, type HostArchiveItem } from "../../host-lobby-tools";
import { safeHref } from "../../lib/safe-href";
import { seasonAt, seasonLabel, shiftSeason, shiftWeek, weekLabel } from "../../pages/leaderboard/api";
import { apiJson } from "../common/http";
import { PersonLink } from "../profiles/profile-popup";

/**
 * The archive's index terminal: what Plaza already keeps of the past, read from the routes that
 * serve it elsewhere. Past weeks' crowns (`GET /api/leaderboard/crowns?week=`, written by the
 * crown job, retired in 2.36: history only) and past seasons' class boards (`GET /api/leaderboard/season?season=`). A host that
 * offers `archive` (archived work items and pages) gets an extra tab; Plaza on its own says
 * where archived work lives. Nothing here writes anything.
 */

/** How far back the shelves go. */
export const ARCHIVE_WEEKS = 6;
export const ARCHIVE_SEASONS = 3;

const PLACE_CUP = ["gold", "silver", "bronze"] as const;

type Load<T> = { state: "loading" } | { state: "failed" } | { state: "ok"; data: T };

/** Runs `load` once (pass a module function, not a fresh closure). */
function useLoad<T>(load: () => Promise<T>): Load<T> {
  const [result, setResult] = useState<Load<T>>({ state: "loading" });
  useEffect(() => {
    let live = true;
    load()
      .then((data) => live && setResult({ state: "ok", data }))
      .catch(() => live && setResult({ state: "failed" }));
    return () => {
      live = false;
    };
  }, [load]);
  return result;
}

/** The last closed week's crowns, then the weeks before it; weeks before the first crown are skipped. */
export async function loadCrownWeeks(weeks = ARCHIVE_WEEKS): Promise<Crowns[]> {
  const latest = await apiJson(Crowns, "/leaderboard/crowns");
  const older = await Promise.all(
    Array.from({ length: weeks - 1 }, (_, i) =>
      apiJson(Crowns, `/leaderboard/crowns?week=${shiftWeek(latest.week as WeekId, -(i + 1))}`).catch(() => null),
    ),
  );
  return [latest, ...older].filter(
    (week): week is Crowns => week !== null && (week.people.length > 0 || !!week.division),
  );
}

/** The seasons (quarters) before the current one, newest first; a season nobody played is left out. */
export async function loadPastSeasons(now = new Date(), count = ARCHIVE_SEASONS): Promise<SeasonBoard[]> {
  const current = seasonAt(now);
  const boards = await Promise.all(
    Array.from({ length: count }, (_, i) =>
      apiJson(SeasonBoard, `/leaderboard/season?season=${shiftSeason(current, -(i + 1))}`).catch(() => null),
    ),
  );
  if (boards.every((board) => board === null)) throw new Error("seasons unavailable");
  return boards.filter(
    (board): board is SeasonBoard => board !== null && board.classes.some((c) => c.members.length > 0),
  );
}

function Pending({ what }: { what: string }) {
  return (
    <p className="text-14 text-secondary" role="status">
      Pulling the {what} off the shelf…
    </p>
  );
}

function Unavailable({ what }: { what: string }) {
  return (
    <p className="text-14 text-secondary" role="alert">
      The {what} are not available right now.
    </p>
  );
}

function CrownsShelf() {
  const result = useLoad(loadCrownWeeks);
  if (result.state === "loading") return <Pending what="crowns" />;
  if (result.state === "failed") return <Unavailable what="crowns" />;
  if (result.data.length === 0) return <p className="text-14 text-secondary">No weeks have been crowned yet.</p>;
  return (
    <ol className="flex flex-col gap-2">
      {result.data.map((week) => (
        <li key={week.week} className="rounded-lg bg-layer-transparent-hover p-2">
          <p className="text-12 font-semibold text-secondary">{weekLabel(week.week as WeekId)}</p>
          <ul className="mt-1 flex flex-col gap-0.5 text-13">
            {week.people.map((person) => (
              <li key={person.sub} className="flex items-center gap-2">
                <span role="img" aria-label={`Place ${person.place}`}>
                  <TrophyCup tone={PLACE_CUP[person.place - 1] ?? "bronze"} className="h-4 w-auto" />
                </span>
                <span className="min-w-0 flex-1 truncate">
                  <PersonLink sub={person.sub} name={person.name} />
                </span>
                <span className="text-12 text-secondary tabular-nums">{person.xp} XP</span>
              </li>
            ))}
            {week.division && (
              <li className="flex items-center gap-2">
                <TrophyCup tone="gold" className="h-4 w-auto shrink-0" />
                <span className="min-w-0 flex-1 truncate">{week.division.division.nama}</span>
                <span className="text-12 text-secondary">top division</span>
              </li>
            )}
          </ul>
        </li>
      ))}
    </ol>
  );
}

function SeasonsShelf() {
  const result = useLoad(loadPastSeasons);
  if (result.state === "loading") return <Pending what="season boards" />;
  if (result.state === "failed") return <Unavailable what="season boards" />;
  if (result.data.length === 0) return <p className="text-14 text-secondary">No past seasons on file yet.</p>;
  return (
    <ol className="flex flex-col gap-2">
      {result.data.map((board) => (
        <li key={board.season} className="rounded-lg bg-layer-transparent-hover p-2">
          <p className="text-12 font-semibold text-secondary">{seasonLabel(board.season)}</p>
          <ul className="mt-1 flex flex-col gap-1 text-13">
            {board.classes
              .filter((entry) => entry.members.length > 0)
              .map((entry) => (
                <li key={entry.flange_class} className="flex items-baseline gap-2">
                  <span className="w-20 shrink-0 text-12 text-secondary">Class {entry.flange_class}</span>
                  <span className="min-w-0 flex-1 truncate">
                    {entry.members
                      .slice(0, 3)
                      .map((member) => member.name)
                      .join(", ")}
                    {entry.members.length > 3 ? ` +${entry.members.length - 3}` : ""}
                  </span>
                </li>
              ))}
          </ul>
        </li>
      ))}
    </ol>
  );
}

const KIND_GLYPH: Record<HostArchiveItem["kind"], LucideIcon> = {
  "work-item": SquareKanban,
  page: FileText,
  other: Package,
};

/** The host's archived work: a search box and the results, each opening in the host. */
export function HostShelf({ archive }: { archive: HostArchive }) {
  const [query, setQuery] = useState("");
  const [asked, setAsked] = useState("");
  const [found, setFound] = useState<{ items: readonly HostArchiveItem[] | null; failed: boolean }>({
    items: null,
    failed: false,
  });
  useEffect(() => {
    let live = true;
    archive.search(asked).then(
      (list) => {
        if (live) setFound({ items: list, failed: false });
      },
      () => {
        if (live) setFound({ items: null, failed: true });
      },
    );
    return () => {
      live = false;
    };
  }, [archive, asked]);
  return (
    <div className="flex flex-col gap-2">
      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          const next = query.trim();
          // The same search again keeps what is shown (its effect would not run again).
          if (next === asked) return;
          setFound({ items: null, failed: false });
          setAsked(next);
        }}
      >
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={`Search ${archive.name}'s archive`}
          aria-label={`Search ${archive.name}'s archive`}
        />
        <Button type="submit" size="sm" variant="outline">
          Search
        </Button>
      </form>
      {found.failed ? (
        <p className="text-14 text-secondary" role="alert">
          {archive.name} did not answer. Try again in a moment.
        </p>
      ) : found.items === null ? (
        <Pending what="archived work" />
      ) : found.items.length === 0 ? (
        <p className="text-14 text-secondary">Nothing archived{asked ? ` matches "${asked}"` : " yet"}.</p>
      ) : (
        <ul className="flex flex-col gap-1">
          {found.items.map((item) => {
            const href = safeHref(item.href);
            const Glyph = KIND_GLYPH[item.kind];
            return (
              <li
                key={item.id}
                className="flex items-start gap-2 rounded-md p-1.5 text-13 hover:bg-[rgba(127,127,127,0.08)]"
              >
                <Glyph aria-hidden className="size-4 shrink-0 text-secondary" />
                <span className="min-w-0 flex-1">
                  {href ? (
                    <a
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block truncate font-medium underline-offset-2 hover:underline"
                    >
                      {item.title}
                    </a>
                  ) : (
                    <span className="block truncate font-medium">{item.title}</span>
                  )}
                  {(item.detail || item.archivedAt) && (
                    <span className="block truncate text-12 text-secondary">
                      {[item.detail, item.archivedAt ? new Date(item.archivedAt).toLocaleDateString() : null]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/** Plaza on its own: where archived work lives. */
function NoHostShelf() {
  return (
    <div className="flex flex-col items-center gap-2 p-4 text-center">
      <Archive aria-hidden className="size-8 text-secondary" />
      <p className="text-14 font-medium">Archived work lives in Space</p>
      <p className="text-12 text-secondary">
        Open the lobby from Space to search closed work items and archived pages here. Plaza keeps the crowns and
        seasons on the other shelves.
      </p>
    </div>
  );
}

export function ArchivePanel() {
  const archive = useHostLobbyTools()?.archive;
  return (
    <div data-lobby-app className="flex flex-col gap-3 p-4">
      <Tabs defaultValue="crowns">
        <TabsList>
          <TabsTrigger value="crowns">Crowns</TabsTrigger>
          <TabsTrigger value="seasons">Seasons</TabsTrigger>
          <TabsTrigger value="work">{archive?.name ?? "Work"}</TabsTrigger>
        </TabsList>
        <TabsContent value="crowns" className="pt-3">
          <CrownsShelf />
        </TabsContent>
        <TabsContent value="seasons" className="pt-3">
          <SeasonsShelf />
        </TabsContent>
        <TabsContent value="work" className="pt-3">
          {archive ? <HostShelf archive={archive} /> : <NoHostShelf />}
        </TabsContent>
      </Tabs>
    </div>
  );
}
