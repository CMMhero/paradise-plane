import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { RefreshCw, Sparkles } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Button } from "../../../components/ui/button";
import { Skeleton } from "../../../components/ui/skeleton";
import { useHostLobbyTools, type HostChangeType, type HostRelease } from "../../../host-lobby-tools";
import { cn } from "../../../lib/utils";
import { useBoard } from "./board-bridge";
import { boardFeed } from "./board-feed";
import { HostLink } from "./board-panels";
import {
  CHANGE_LABEL,
  changelogSeen,
  groupEntries,
  isUnseen,
  RELEASES_PAGE,
  releaseTitle,
  unseenCount,
} from "./changelog-format";

/**
 * The "What's new" panel: the host's release notes, newest first, each with its lines grouped as
 * new, changed and fixed. It starts with a few releases and loads older ones on request. Opening it
 * counts as seeing the current version, which clears the NEW mark on the wall screen and the menu.
 */

const TONE: Record<HostChangeType, string> = {
  Added: "bg-success-primary/10 text-success-primary",
  Changed: "bg-accent-primary/10 text-accent-primary",
  Fixed: "bg-warning-primary/10 text-warning-primary",
};

function ReleaseCard({ release, fresh }: { release: HostRelease; fresh: boolean }) {
  return (
    <article className="flex flex-col gap-2 rounded-lg bg-layer-1 p-3">
      <header className="flex items-center gap-2">
        <h4 className="text-14 font-semibold tabular-nums">{releaseTitle(release)}</h4>
        {fresh && <NewChip />}
      </header>
      {groupEntries(release).map((group) => (
        <section key={group.type} className="flex flex-col gap-1">
          <h5 className={cn("w-fit rounded px-1.5 text-12 font-medium", TONE[group.type])}>
            {CHANGE_LABEL[group.type]}
          </h5>
          <ul className="flex list-disc flex-col gap-1 pl-5 text-13 marker:text-tertiary">
            {group.lines.map((line, i) => (
              <li key={i} className="[overflow-wrap:anywhere]">
                {line}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </article>
  );
}

/** The current release is one this person has not opened the notes for (the NEW mark in the Apps menu). */
export function useChangelogUnseen(): boolean {
  const slot = useBoard("changelog");
  const seen = useSyncExternalStore(
    (listener) => changelogSeen.subscribe(listener),
    () => changelogSeen.read(boardFeed.account()),
    () => null,
  );
  return isUnseen(slot.data?.[0]?.version, seen);
}

/** The small NEW chip beside "What's new". */
export function NewChip({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "rounded-full bg-danger-primary px-1.5 text-[10px] leading-4 font-semibold text-on-color uppercase",
        className,
      )}
    >
      New
    </span>
  );
}

export function ChangelogPanel() {
  const tools = useHostLobbyTools();
  const read = tools?.changelog;
  const [limit, setLimit] = useState(RELEASES_PAGE);
  // What the person had seen when the panel opened: the cards after it are the new ones.
  const [seenAtOpen] = useState(() => changelogSeen.read(boardFeed.account()));
  const query = useQuery({
    queryKey: ["lobby-tools", tools?.account, "changelog", limit],
    // One more than shown, only to know whether older releases exist.
    queryFn: () => read!(limit + 1),
    enabled: !!read,
    staleTime: 60_000,
    placeholderData: keepPreviousData,
  });
  const latest = query.data?.[0]?.version;
  useEffect(() => {
    if (latest) changelogSeen.mark(boardFeed.account(), latest);
  }, [latest]);

  if (!read)
    return (
      <p className="p-6 text-center text-14 text-secondary">
        <Sparkles className="mx-auto mb-2 size-8 text-tertiary" aria-hidden />
        Release notes are not available here.
      </p>
    );

  const releases = query.data?.slice(0, limit) ?? [];
  const more = (query.data?.length ?? 0) > limit;
  const fresh = unseenCount(
    releases.map((release) => release.version),
    seenAtOpen,
  );
  const link = tools?.links?.changelog;

  return (
    <section className="flex flex-col gap-3 p-4" aria-label="What's new" data-lobby-app>
      <div className="flex items-center justify-end gap-2">
        {/* The panel's own header already names it. */}
        <h3 className="sr-only">What's new</h3>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Refresh"
          disabled={query.isFetching}
          onClick={() => void query.refetch()}
        >
          <RefreshCw className={cn(query.isFetching && "animate-spin")} aria-hidden />
        </Button>
      </div>
      {query.isPending && (
        <div className="flex flex-col gap-2" aria-busy="true" aria-label="Loading">
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
        </div>
      )}
      {query.isError && !query.data && (
        <p className="text-13 text-secondary" role="alert">
          Couldn't load the release notes right now.
        </p>
      )}
      {query.data && releases.length === 0 && <p className="text-13 text-secondary">No releases yet.</p>}
      <div className="flex flex-col gap-2">
        {releases.map((release, i) => (
          <ReleaseCard key={release.id} release={release} fresh={i < fresh} />
        ))}
      </div>
      {more && (
        <Button variant="outline" disabled={query.isFetching} onClick={() => setLimit((n) => n + RELEASES_PAGE)}>
          Older releases
        </Button>
      )}
      {link && <HostLink href={link}>All release notes</HostLink>}
    </section>
  );
}
