import { useHostPageClick } from "../lobby-openers";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Archive,
  ArrowLeft,
  AtSign,
  BellOff,
  CheckCheck,
  ExternalLink,
  Inbox,
  MailOpen,
  RefreshCw,
} from "lucide-react";
import { useState } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "../../../components/ui/avatar";
import { Button } from "../../../components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "../../../components/ui/dropdown-menu";
import { Skeleton } from "../../../components/ui/skeleton";
import { ToggleGroup, ToggleGroupItem } from "../../../components/ui/toggle-group";
import type { HostInboxFilter, HostInboxItem, HostLobbyTools } from "../../../host-lobby-tools";
import { safeHref } from "../../../lib/safe-href";
import { cn } from "../../../lib/utils";
import { useNow } from "../../common/use-now";
import { useBoard } from "./board-bridge";
import { boardFeed } from "./board-feed";
import { agoLabel } from "./board-format";
import { badgeLabel, INBOX_FILTERS, initials, snoozeUntil, sortInbox } from "./inbox-format";
import { messageOf } from "./work-board-format";

/**
 * The Inbox panel: the person's host inbox inside the lobby, from the host's `inbox*` tools. Rows
 * are unread first; opening one shows it in the panel (and marks it read), with a link to the
 * host's own page in a new tab. Everything goes through the host's API with the person's own
 * session, so what they may see or change is the host's call.
 */

function Who({ item, size }: { item: HostInboxItem; size: "sm" | "lg" }) {
  const name = item.actor?.name ?? "System";
  const src = safeHref(item.actor?.avatar);
  return (
    <Avatar size={size === "lg" ? "default" : "sm"} aria-hidden>
      {src && <AvatarImage src={src} alt="" />}
      <AvatarFallback>{item.actor ? initials(name) : "·"}</AvatarFallback>
    </Avatar>
  );
}

function InboxRow({ item, now, onOpen }: { item: HostInboxItem; now: number; onOpen: () => void }) {
  return (
    <li>
      <Button
        variant="ghost"
        className="h-auto w-full items-start justify-start gap-3 rounded-lg bg-layer-1 px-3 py-2 text-left whitespace-normal"
        onClick={onOpen}
      >
        <Who item={item} size="sm" />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="flex items-center gap-2 text-13">
            {!item.read && (
              <span className="size-2 shrink-0 rounded-full bg-accent-primary" role="img" aria-label="Unread" />
            )}
            <span className={cn("min-w-0 truncate", !item.read && "font-semibold")}>
              {item.actor?.name ?? "System"}
            </span>
            {item.mention && <AtSign className="size-3.5 shrink-0 text-secondary" aria-label="Mentioned you" />}
            <span className="ml-auto shrink-0 text-12 font-regular text-tertiary">{agoLabel(item.at, now)}</span>
          </span>
          <span className={cn("line-clamp-2 text-13", item.read ? "text-secondary" : "font-regular")}>{item.text}</span>
          {(item.subject ?? item.projectName) && (
            <span className="truncate text-12 font-regular text-tertiary">
              {[item.subject, item.projectName].filter(Boolean).join(" · ")}
            </span>
          )}
        </span>
      </Button>
    </li>
  );
}

function InboxDetail({
  item,
  tools,
  now,
  busy,
  onBack,
  onRead,
  onArchive,
  onSnooze,
}: {
  item: HostInboxItem;
  tools: HostLobbyTools;
  now: number;
  busy: boolean;
  onBack: () => void;
  onRead: (read: boolean) => void;
  onArchive: () => void;
  onSnooze: (choice: "later" | "tomorrow") => void;
}) {
  const href = safeHref(item.href);
  const openHere = useHostPageClick(href ?? "");
  return (
    <article className="flex flex-col gap-3" aria-label="Inbox item">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="ghost" size="sm" onClick={onBack}>
          <ArrowLeft aria-hidden /> Inbox
        </Button>
        <div className="ml-auto flex flex-wrap items-center gap-1">
          {tools.markInboxRead && (
            <Button variant="outline" size="sm" disabled={busy} onClick={() => onRead(!item.read)}>
              <MailOpen aria-hidden /> {item.read ? "Mark unread" : "Mark read"}
            </Button>
          )}
          {tools.snoozeInboxItem && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm" disabled={busy}>
                  <BellOff aria-hidden /> Snooze
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" data-lobby-app>
                <DropdownMenuItem onSelect={() => onSnooze("later")}>Later today</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => onSnooze("tomorrow")}>Tomorrow morning</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
          {tools.archiveInboxItem && (
            <Button variant="outline" size="sm" disabled={busy} onClick={onArchive}>
              <Archive aria-hidden /> Archive
            </Button>
          )}
        </div>
      </div>
      <div className="flex items-start gap-3 rounded-lg bg-layer-1 p-3">
        <Who item={item} size="lg" />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <p className="text-14 font-semibold">{item.actor?.name ?? "System"}</p>
          <p className="text-14 break-words whitespace-pre-wrap">{item.text}</p>
          {(item.subject ?? item.projectName) && (
            <p className="text-13 text-secondary">{[item.subject, item.projectName].filter(Boolean).join(" · ")}</p>
          )}
          <p className="text-12 text-tertiary">
            {agoLabel(item.at, now)}
            {item.snoozedUntil && ` · snoozed until ${new Date(item.snoozedUntil).toLocaleString()}`}
          </p>
        </div>
      </div>
      {href && (
        <Button variant="outline" size="sm" className="w-fit" asChild>
          <a href={href} target="_blank" rel="noopener noreferrer" onClick={openHere}>
            Open in {tools.hostName ?? "a new tab"} <ExternalLink aria-hidden />
          </a>
        </Button>
      )}
    </article>
  );
}

/** The Inbox work panel. */
export function InboxPanel({ tools }: { tools: HostLobbyTools }) {
  const openInbox = useHostPageClick(tools.links?.inbox ?? "");
  const client = useQueryClient();
  const now = useNow(60_000).getTime();
  const [filter, setFilter] = useState<HostInboxFilter>("all");
  const [openId, setOpenId] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const key = ["lobby-tools", tools.account, "inbox"] as const;

  const list = useQuery({
    queryKey: [...key, filter],
    queryFn: async () => sortInbox(await tools.inbox!(filter)),
    staleTime: 30_000,
    refetchInterval: 60_000,
  });

  const changed = () => {
    setProblem(null);
    void client.invalidateQueries({ queryKey: key });
    boardFeed.refresh("inbox");
  };
  const failed = (error: unknown) => setProblem(messageOf(error));

  const read = useMutation({
    mutationFn: ({ ids, value }: { ids: readonly string[]; value: boolean }) => tools.markInboxRead!(ids, value),
    onSuccess: changed,
    onError: failed,
  });
  const readAll = useMutation({ mutationFn: () => tools.markAllInboxRead!(), onSuccess: changed, onError: failed });
  const archive = useMutation({
    mutationFn: (id: string) => tools.archiveInboxItem!(id),
    onSuccess: () => {
      setOpenId(null);
      changed();
    },
    onError: failed,
  });
  const snooze = useMutation({
    mutationFn: ({ id, choice }: { id: string; choice: "later" | "tomorrow" }) =>
      tools.snoozeInboxItem!(id, snoozeUntil(choice, Date.now())),
    onSuccess: () => {
      setOpenId(null);
      changed();
    },
    onError: failed,
  });
  const busy = read.isPending || readAll.isPending || archive.isPending || snooze.isPending;

  const open = (item: HostInboxItem) => {
    setOpenId(item.id);
    // Reading it in the panel is reading it; the host decides whether that is allowed.
    if (!item.read && tools.markInboxRead) read.mutate({ ids: [item.id], value: true });
  };

  const items = list.data ?? [];
  const current = openId ? items.find((item) => item.id === openId) : undefined;
  const unread = items.filter((item) => !item.read).length;

  return (
    <section className="flex flex-col gap-3" aria-label="Inbox">
      {problem && (
        <p className="rounded-lg bg-layer-1 px-3 py-2 text-13 text-danger-primary" role="alert">
          {problem}
        </p>
      )}
      {current ? (
        <InboxDetail
          item={{ ...current, read: current.read || read.isPending }}
          tools={tools}
          now={now}
          busy={busy}
          onBack={() => setOpenId(null)}
          onRead={(value) => read.mutate({ ids: [current.id], value })}
          onArchive={() => archive.mutate(current.id)}
          onSnooze={(choice) => snooze.mutate({ id: current.id, choice })}
        />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <ToggleGroup
              type="single"
              variant="outline"
              size="sm"
              value={filter}
              onValueChange={(value) => value && setFilter(value as HostInboxFilter)}
              aria-label="Filter the inbox"
            >
              {INBOX_FILTERS.map((entry) => (
                <ToggleGroupItem key={entry.id} value={entry.id}>
                  {entry.label}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
            <div className="ml-auto flex items-center gap-1">
              {tools.markAllInboxRead && (
                <Button variant="outline" size="sm" disabled={busy || unread === 0} onClick={() => readAll.mutate()}>
                  <CheckCheck aria-hidden /> Mark all read
                </Button>
              )}
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Refresh"
                disabled={list.isFetching}
                onClick={() => void list.refetch()}
              >
                <RefreshCw className={cn(list.isFetching && "animate-spin")} aria-hidden />
              </Button>
            </div>
          </div>
          {list.isPending ? (
            <div className="flex flex-col gap-2" aria-busy="true" aria-label="Loading">
              <Skeleton className="h-16" />
              <Skeleton className="h-16" />
              <Skeleton className="h-16" />
            </div>
          ) : list.isError && !list.data ? (
            <p className="text-13 text-secondary" role="alert">
              Couldn't load your inbox.
            </p>
          ) : items.length === 0 ? (
            <p className="flex flex-col items-center gap-2 py-8 text-center text-13 text-secondary">
              <Inbox className="size-8 text-tertiary" aria-hidden />
              {filter === "all" ? "Your inbox is empty." : "Nothing here."}
            </p>
          ) : (
            <ul className="flex flex-col gap-2" aria-label="Inbox items">
              {items.map((item) => (
                <InboxRow key={item.id} item={item} now={now} onOpen={() => open(item)} />
              ))}
            </ul>
          )}
          {tools.links?.inbox && safeHref(tools.links.inbox) && (
            <Button variant="link" size="sm" className="w-fit px-0 pointer-coarse:min-h-11" asChild>
              <a href={safeHref(tools.links.inbox)} target="_blank" rel="noopener noreferrer" onClick={openInbox}>
                Open the full inbox <ExternalLink aria-hidden />
              </a>
            </Button>
          )}
        </>
      )}
    </section>
  );
}

/** Unread count as a small pill for menus; nothing when there is none. */
export function InboxBadge({ count, className }: { count: number; className?: string }) {
  const label = badgeLabel(count);
  if (!label) return null;
  return (
    <span
      className={cn(
        "inline-flex min-w-5 items-center justify-center rounded-full bg-danger-primary px-1.5 text-[10px] leading-5 font-semibold text-on-color tabular-nums",
        className,
      )}
      role="img"
      aria-label={`${count} unread`}
    >
      {label}
    </span>
  );
}

/** The unread count of the host inbox (0 until it loads or when the host has none). Keeps itself fresh while mounted. */
export function useInboxUnread(): number {
  return useBoard("inbox").data?.unread ?? 0;
}
