import type { HostWidgetKey } from "@plaza/contracts";
import { useHostPageClick } from "../lobby-openers";
import { ExternalLink, RefreshCw } from "lucide-react";
import { useEffect, type ReactNode } from "react";
import { Button } from "../../../components/ui/button";
import { Skeleton } from "../../../components/ui/skeleton";
import { useHostLobbyTools, type HostWorkItem } from "../../../host-lobby-tools";
import { hostBody, useHostWidgets } from "../../../host-widgets";
import { safeHref } from "../../../lib/safe-href";
import { cn } from "../../../lib/utils";
import { usePlazaLocation } from "../../../plaza-context";
import { useOpenItems } from "../../common/use-open-items";
import { fullDate } from "../../common/time";
import { useNow } from "../../common/use-now";
import { TimerCard } from "../../focus/timer-card";
import { useCountdown } from "../../focus/use-focus";
import { useBoard } from "./board-bridge";
import { boardFeed, type BoardKey, type BoardSlot } from "./board-feed";
import {
  agoLabel,
  dueLabel,
  dueStatus,
  DUE_COLORS,
  leaderRows,
  linkHost,
  officeToday,
  sortByDue,
  STATE_CHIP,
  STATE_LABEL,
  STICKY_PAPER,
} from "./board-format";
import { PersonLink } from "../../profiles/profile-popup";

/**
 * The full views the widget screens open in the lobby's side panel. Where the host already has
 * an editable widget (Space's Stickies, Quick links, Announcements), the panel shows the host's
 * own widget, so an edit there is a real edit in the host; the screen in the room picks it up on
 * its next refresh (and at once when the panel closes).
 */

const linkClass = "inline-flex items-center pointer-coarse:min-h-11  gap-1 text-13 text-accent-primary hover:underline";

/** A host page or link, in a new tab so the person stays in their room. */
export function HostLink({ href, children, className }: { href: string; children: ReactNode; className?: string }) {
  const openHere = useHostPageClick(href);
  return (
    <a href={safeHref(href)} target="_blank" rel="noopener" className={cn(linkClass, className)} onClick={openHere}>
      {children}
      {!openHere && <ExternalLink className="size-3.5" aria-hidden />}
    </a>
  );
}

function RefreshButton({ board, slot }: { board: BoardKey; slot: BoardSlot<BoardKey> }) {
  return (
    <Button
      variant="ghost"
      size="icon-sm"
      aria-label="Refresh"
      disabled={slot.status === "loading" || slot.status === "off"}
      onClick={() => boardFeed.refresh(board)}
    >
      <RefreshCw className={cn(slot.status === "loading" && "animate-spin")} aria-hidden />
    </Button>
  );
}

function PanelBody({ heading, actions, children }: { heading: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3 p-4 pt-1" aria-label={heading}>
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-14 font-semibold">{heading}</h3>
        <div className="flex items-center gap-1">{actions}</div>
      </div>
      {children}
    </section>
  );
}

function Rows() {
  return (
    <div className="flex flex-col gap-2" aria-busy="true" aria-label="Loading">
      <Skeleton className="h-10" />
      <Skeleton className="h-10" />
      <Skeleton className="h-10" />
    </div>
  );
}

/** Loading, off and failure states shared by every list. Null once there is data to show. */
function SlotState({ slot, off }: { slot: BoardSlot<BoardKey>; off: string }) {
  if (slot.data) return null;
  if (slot.status === "off") return <p className="text-13 text-secondary">{off}</p>;
  if (slot.status === "error")
    return (
      <p className="text-13 text-secondary" role="alert">
        Couldn't load this right now. It will try again shortly.
      </p>
    );
  return <Rows />;
}

/** The host's own widget at panel size, or null when the host has none for `key`. */
function useHostWidget(key: HostWidgetKey): ReactNode | null {
  const widget = useHostWidgets()[key];
  return widget ? <div className="min-h-64">{hostBody(widget, { w: 2, h: 4 })}</div> : null;
}

/** Refreshes a board when the panel closes, so the screen in the room shows the edits made here. */
function useRefreshOnClose(board: BoardKey) {
  useEffect(() => () => boardFeed.refresh(board), [board]);
}

/** Wall screen 1: the clock, today's date and the focus timer you can run from here. */
export function ClockPanel() {
  const now = useNow(1000);
  const focus = useBoard("focus");
  return (
    <div className="flex flex-col gap-4 p-4">
      <div className="text-center">
        <p className="text-40 font-bold tabular-nums">{clockOf(now)}</p>
        <p className="text-14 text-secondary">{fullDate(now)}</p>
      </div>
      {focus.status === "off" ? (
        <p className="text-13 text-secondary">Focus is switched off.</p>
      ) : (
        // A grid, so the timer card takes the panel's width.
        <div className="grid min-w-0">
          <FocusTimer />
        </div>
      )}
    </div>
  );
}

function FocusTimer() {
  const { seconds, me } = useCountdown();
  const items = useOpenItems();
  if (!me) return <Skeleton className="h-64" />;
  return <TimerCard me={me} seconds={seconds} items={items.data} />;
}

const clockFormat = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: false,
  timeZone: "Asia/Jakarta",
});
const clockOf = (date: Date) => clockFormat.format(date);

/** Wall screen 2: this season's leaderboard, top ten and you. */
export function LeaderboardPanel() {
  const slot = useBoard("leaderboard");
  const { href } = usePlazaLocation();
  const { top, me } = leaderRows(slot.data, 10);
  return (
    <PanelBody heading="This season" actions={<RefreshButton board="leaderboard" slot={slot} />}>
      <SlotState slot={slot} off="The leaderboard is switched off." />
      {slot.data && top.length === 0 && <p className="text-13 text-secondary">Nobody has XP this season yet.</p>}
      {top.length > 0 && (
        <ol className="flex flex-col gap-1">
          {[...top, ...(me ? [me] : [])].map((row) => (
            <li
              key={`${row.rank}-${row.name}`}
              className={cn(
                "flex items-center gap-3 rounded-lg px-3 py-2 text-14",
                row.isMe ? "bg-accent-primary/10 font-semibold" : "bg-layer-1",
              )}
            >
              <span className="w-8 tabular-nums text-secondary">{row.rank ? `#${row.rank}` : "–"}</span>
              <span className="min-w-0 flex-1 truncate">
                <PersonLink sub={row.sub} name={row.name}>
                  {row.isMe ? `${row.name} (you)` : row.name}
                </PersonLink>
              </span>
              <span className="tabular-nums text-secondary">{row.xp} XP</span>
            </li>
          ))}
        </ol>
      )}
      <HostLink href={href("/arena?tab=leaderboard")}>Full leaderboard</HostLink>
    </PanelBody>
  );
}

/** Wall screen 3 and the hall notice board: the announcements. */
export function AnnouncementsPanel() {
  const slot = useBoard("announcements");
  const tools = useHostLobbyTools();
  const hosted = useHostWidget("host:announcements");
  const now = useNow(60_000).getTime();
  useRefreshOnClose("announcements");
  const all = tools?.links?.announcements;
  if (hosted)
    return (
      <PanelBody heading="Announcements" actions={all && <HostLink href={all}>All</HostLink>}>
        {hosted}
      </PanelBody>
    );
  return (
    <PanelBody heading="Announcements" actions={<RefreshButton board="announcements" slot={slot} />}>
      <SlotState slot={slot} off="Announcements are not connected here." />
      {slot.data?.length === 0 && <p className="text-13 text-secondary">No announcements yet.</p>}
      <ul className="flex flex-col gap-2">
        {slot.data?.map((item) => (
          <li key={item.id} className="rounded-lg bg-layer-1 p-3">
            <p className="text-14 whitespace-pre-line">{item.text}</p>
            <p className="mt-1 text-12 text-secondary">
              {[item.from, agoLabel(item.postedAt, now)].filter(Boolean).join(" · ")}
            </p>
          </li>
        ))}
      </ul>
      {all && <HostLink href={all}>All announcements</HostLink>}
    </PanelBody>
  );
}

/** One work item as a row: key, name, state and due chips. Opens in the host. */
export function WorkItemRow({ item, today }: { item: HostWorkItem; today: string }) {
  const due = dueStatus(item.targetDate, today);
  const openHere = useHostPageClick(item.href);
  return (
    <li className="min-w-0">
      <a
        href={safeHref(item.href)}
        onClick={openHere}
        target="_blank"
        rel="noopener"
        className="flex flex-col gap-1 rounded-lg bg-layer-1 px-3 py-2 hover:bg-layer-1-hover"
      >
        <span className="flex items-center gap-2 text-14">
          <span className="shrink-0 font-mono text-12 text-secondary">{item.ref}</span>
          <span className="min-w-0 flex-1 truncate">{item.name}</span>
        </span>
        <span className="flex flex-wrap items-center gap-1 text-12">
          {item.stateGroup && (
            <span className={cn("rounded-full px-2 py-0.5", STATE_CHIP[item.stateGroup])}>
              {item.stateName ?? STATE_LABEL[item.stateGroup]}
            </span>
          )}
          {item.targetDate && (
            <span className={cn("rounded-full px-2 py-0.5", DUE_COLORS[due].chip)}>
              {dueLabel(item.targetDate, today)}
            </span>
          )}
          {item.projectName && <span className="truncate text-tertiary">{item.projectName}</span>}
        </span>
      </a>
    </li>
  );
}

/** The office team board: your open work, most urgent first. */
export function MyWorkPanel() {
  const slot = useBoard("myWork");
  const tools = useHostLobbyTools();
  const today = officeToday(useNow(60_000));
  const items = slot.data ? sortByDue(slot.data) : [];
  return (
    <PanelBody heading="My work items" actions={<RefreshButton board="myWork" slot={slot} />}>
      <SlotState slot={slot} off="Work items are not connected here." />
      {slot.data && items.length === 0 && <p className="text-13 text-secondary">Nothing open is assigned to you.</p>}
      <ul className="flex flex-col gap-2">
        {items.map((item) => (
          <WorkItemRow key={item.id} item={item} today={today} />
        ))}
      </ul>
      {tools?.links?.myWork && <HostLink href={tools.links.myWork}>All my work</HostLink>}
    </PanelBody>
  );
}

/** The training screen and whiteboard: your stickies, editable through the host's own widget. */
export function StickiesPanel() {
  const slot = useBoard("stickies");
  const tools = useHostLobbyTools();
  const hosted = useHostWidget("host:my_stickies");
  useRefreshOnClose("stickies");
  // Edits in the host widget reach the room's screens while the panel is still open too.
  useEffect(() => {
    if (!hosted) return;
    const id = setInterval(() => boardFeed.refresh("stickies"), 20_000);
    return () => clearInterval(id);
  }, [hosted]);
  const all = tools?.links?.stickies;
  if (hosted)
    return (
      <PanelBody heading="My stickies" actions={all && <HostLink href={all}>All</HostLink>}>
        {hosted}
      </PanelBody>
    );
  return (
    <PanelBody heading="My stickies" actions={<RefreshButton board="stickies" slot={slot} />}>
      <SlotState slot={slot} off="Stickies are not connected here." />
      {slot.data?.length === 0 && <p className="text-13 text-secondary">No stickies yet.</p>}
      <ul className="grid grid-cols-2 gap-2">
        {slot.data?.map((note) => (
          <li
            key={note.id}
            className="min-h-24 rounded-md p-3 text-13 text-[#1f2328] shadow-raised"
            style={{ background: note.color ?? STICKY_PAPER }}
          >
            {note.title && <p className="font-semibold">{note.title}</p>}
            <p className="line-clamp-5 whitespace-pre-line">{note.text}</p>
          </li>
        ))}
      </ul>
      {all && <HostLink href={all}>Edit in Stickies</HostLink>}
    </PanelBody>
  );
}

/** A plain list of quick links (new tab each). */
export function QuickLinkList() {
  const slot = useBoard("quickLinks");
  return (
    <>
      <SlotState slot={slot} off="Quick links are not connected here." />
      {slot.data?.length === 0 && <p className="text-13 text-secondary">No quick links yet.</p>}
      <ul className="flex flex-col gap-1">
        {slot.data?.map((link) => (
          <li key={link.id}>
            <a
              href={safeHref(link.url)}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-2 rounded-lg bg-layer-1 px-3 py-2 text-14 hover:bg-layer-1-hover pointer-coarse:min-h-11"
            >
              <span className="min-w-0 flex-1 truncate">{link.title}</span>
              <span className="max-w-[40%] shrink-0 truncate text-12 text-tertiary">{linkHost(link.url)}</span>
              <ExternalLink className="size-3.5 shrink-0 text-tertiary" aria-hidden />
            </a>
          </li>
        ))}
      </ul>
    </>
  );
}

/** Your quick links: the host's own (editable) widget when it has one, else the plain list. */
export function QuickLinksBody() {
  const hosted = useHostWidget("host:quick_links");
  useRefreshOnClose("quickLinks");
  return hosted ?? <QuickLinkList />;
}

/** The garden board: your quick links, editable through the host's own widget. */
export function QuickLinksPanel() {
  const slot = useBoard("quickLinks");
  const tools = useHostLobbyTools();
  const hosted = !!useHostWidgets()["host:quick_links"];
  const all = tools?.links?.quickLinks;
  return (
    <PanelBody
      heading="Quick links"
      actions={hosted ? all && <HostLink href={all}>All</HostLink> : <RefreshButton board="quickLinks" slot={slot} />}
    >
      <QuickLinksBody />
    </PanelBody>
  );
}
