import { useHostPageClick } from "../lobby-openers";
import { useQuery } from "@tanstack/react-query";
import {
  AppWindow,
  ArrowRight,
  ExternalLink,
  Globe,
  LayoutGrid,
  Plus,
  RefreshCw,
  X,
  type LucideIcon,
} from "lucide-react";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type DragEvent,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { Button } from "../../../components/ui/button";
import { Card } from "../../../components/ui/card";
import { Input } from "../../../components/ui/input";
import { Label } from "../../../components/ui/label";
import { Skeleton } from "../../../components/ui/skeleton";
import type { HostLobbyTools, HostScreenApp } from "../../../host-lobby-tools";
import { safeHref } from "../../../lib/safe-href";
import { cn } from "../../../lib/utils";
import { appForPath, LobbyAppPanel, lobbyApp, useLobbyApps } from "../apps";
import {
  activeTab,
  closeTab,
  dropTab,
  externalUrl,
  matchByName,
  mayFrame,
  moveTab,
  navigate,
  openPageTab,
  openTab,
  takeAsked,
  readPage,
  readScreen,
  switchTab,
  MAX_TABS,
  type ScreenState,
  type ScreenTarget,
  type ScreenTool,
} from "./screen-tabs";

/**
 * The Screen: the desk computers' mini browser. Tabs hold the lobby's work panels, Plaza apps and
 * the host's internal places (its pages and the company's internal apps), never a free URL. An
 * internal app loads in a sandboxed frame when it allows framing; a page that refuses (every host
 * page, sent with `X-Frame-Options: DENY`) or does not load in time shows a card with "Open in a
 * new tab". An address that leaves the company is only ever offered as a new-tab link.
 *
 * The tabs are kept per account in this browser. The panel sits inside the work panel's
 * `data-lobby-app` root, so typing in the address field never moves the character.
 */

/** How long a frame may take before the Screen offers the new tab instead. */
export const FRAME_TIMEOUT_MS = 8_000;
const FRAME_SANDBOX =
  "allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-downloads";

export type ScreenWorkTool = { id: ScreenTool; label: string; icon: LucideIcon };

const storageKey = (account: string) => `plaza.lobby.screen.${account}`;

function useScreenState(account: string): [ScreenState, (change: (state: ScreenState) => ScreenState) => void] {
  const [state, setState] = useState<ScreenState>(() => {
    try {
      return readScreen(JSON.parse(window.localStorage.getItem(storageKey(account)) ?? "null"));
    } catch {
      return readScreen(null);
    }
  });
  useEffect(() => {
    try {
      window.localStorage.setItem(storageKey(account), JSON.stringify(state));
    } catch {
      // Storage off (a private window): the tabs last while the lobby is open.
    }
  }, [account, state]);
  return [state, setState];
}

function PageIcon({ page, className }: { page: HostScreenApp; className?: string }) {
  const icon = page.icon ? safeHref(page.icon) : undefined;
  if (icon) return <img src={icon} alt="" className={cn("size-4 shrink-0 rounded-sm object-contain", className)} />;
  const Icon = page.group === "app" ? AppWindow : Globe;
  return <Icon className={cn("size-4 shrink-0 text-secondary", className)} aria-hidden />;
}

/** Plain-text link to a new tab, cut off from the lobby (`noopener noreferrer`). */
function NewTabLink({ href, children }: { href: string; children: ReactNode }) {
  const safe = safeHref(href);
  const openHere = useHostPageClick(href);
  if (!safe) return null;
  return (
    <Button variant="outline" size="sm" asChild>
      <a href={safe} target="_blank" rel="noopener noreferrer" onClick={openHere}>
        {children} <ExternalLink aria-hidden />
      </a>
    </Button>
  );
}

/** One framed internal app, remounted (by `key`) to reload. Falls back to the card when it does not load in time. */
function PageFrame({ page, card }: { page: HostScreenApp; card: ReactNode }) {
  const [state, setState] = useState<"loading" | "loaded" | "late">("loading");
  useEffect(() => {
    const timer = window.setTimeout(() => setState((now) => (now === "loading" ? "late" : now)), FRAME_TIMEOUT_MS);
    return () => window.clearTimeout(timer);
  }, []);
  if (state === "late") return <>{card}</>;
  return (
    <div className="relative h-[min(70vh,48rem)] min-h-80 w-full overflow-hidden rounded-lg bg-white shadow-raised-100">
      {state === "loading" && <Skeleton className="absolute inset-0" />}
      <iframe
        src={page.url}
        aria-label={page.title}
        sandbox={FRAME_SANDBOX}
        referrerPolicy="strict-origin-when-cross-origin"
        allow=""
        className="relative size-full"
        onLoad={() => setState("loaded")}
      />
    </div>
  );
}

function PageView({ page, allowed, hostName }: { page: HostScreenApp; allowed: boolean | null; hostName?: string }) {
  const [reloads, setReloads] = useState(0);
  if (allowed === null) return <Skeleton className="h-64" />;
  if (!allowed)
    return (
      <Card className="flex flex-col items-start gap-2 p-4 text-13">
        <p className="font-medium">{page.title} is not available here any more.</p>
        <p className="text-secondary">It is no longer on your list of internal places.</p>
      </Card>
    );
  const framed = mayFrame(page, window.location.origin);
  const card = (
    <Card className="flex flex-col items-start gap-3 p-4">
      <div className="flex items-center gap-2">
        <PageIcon page={page} className="size-6" />
        <h4 className="text-16 font-semibold">{page.title}</h4>
      </div>
      {page.description && <p className="text-13 text-secondary">{page.description}</p>}
      <p className="text-13 text-secondary">
        {framed
          ? "It did not load here. It may need you to sign in first, or it does not allow being shown inside another page."
          : page.group === "space"
            ? `${hostName ?? "This page"} opens in its own tab.`
            : "This app does not allow being shown inside another page."}
      </p>
      <NewTabLink href={page.url}>Open in a new tab</NewTabLink>
    </Card>
  );
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <PageIcon page={page} />
        <span className="min-w-0 flex-1 truncate text-13 font-medium">{page.title}</span>
        {framed && (
          <Button variant="ghost" size="sm" onClick={() => setReloads((count) => count + 1)}>
            <RefreshCw aria-hidden /> Reload
          </Button>
        )}
        <NewTabLink href={page.url}>New tab</NewTabLink>
      </div>
      {framed ? <PageFrame key={`${page.url}#${reloads}`} page={page} card={card} /> : card}
    </div>
  );
}

function Shortcut({ icon, label, onClick }: { icon: ReactNode; label: string; onClick: () => void }) {
  return (
    <li className="min-w-0">
      <Button variant="outline" className="h-auto w-full justify-start gap-2 px-3 py-2 text-left" onClick={onClick}>
        {icon}
        <span className="min-w-0 flex-1 truncate">{label}</span>
      </Button>
    </li>
  );
}

function ShortcutGroup({ heading, children }: { heading: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-1.5">
      <h4 className="text-12 font-semibold text-secondary uppercase">{heading}</h4>
      <ul className="grid gap-1.5 @md:grid-cols-2 @2xl:grid-cols-3">{children}</ul>
    </section>
  );
}

function StartPage({
  workTools,
  pages,
  onGo,
}: {
  workTools: readonly ScreenWorkTool[];
  pages: { isPending: boolean; isError: boolean; data?: readonly HostScreenApp[] } | null;
  onGo: (target: ScreenTarget) => void;
}) {
  const apps = useLobbyApps();
  const list = pages?.data ?? [];
  const space = list.filter((page) => page.group === "space");
  const internal = list.filter((page) => page.group === "app");
  return (
    <div className="flex flex-col gap-4">
      {workTools.length > 0 && (
        <ShortcutGroup heading="Work">
          {workTools.map((tool) => (
            <Shortcut
              key={tool.id}
              icon={<tool.icon className="text-secondary" aria-hidden />}
              label={tool.label}
              onClick={() => onGo({ kind: "tool", tool: tool.id })}
            />
          ))}
        </ShortcutGroup>
      )}
      {internal.length > 0 && (
        <ShortcutGroup heading="Apps">
          {internal.map((page) => (
            <Shortcut
              key={page.id}
              icon={<PageIcon page={page} />}
              label={page.title}
              onClick={() => onGo({ kind: "page", page })}
            />
          ))}
        </ShortcutGroup>
      )}
      {space.length > 0 && (
        <ShortcutGroup heading="Pages">
          {space.map((page) => (
            <Shortcut
              key={page.id}
              icon={<PageIcon page={page} />}
              label={page.title}
              onClick={() => onGo({ kind: "page", page })}
            />
          ))}
        </ShortcutGroup>
      )}
      {apps.length > 0 && (
        <ShortcutGroup heading="Plaza">
          {apps.map((app) => (
            <Shortcut
              key={app.id}
              icon={<app.icon className="text-secondary" aria-hidden />}
              label={app.label}
              onClick={() => onGo({ kind: "plaza", app: app.id })}
            />
          ))}
        </ShortcutGroup>
      )}
      {pages?.isPending && <Skeleton className="h-16" />}
      {pages?.isError && (
        <p className="text-13 text-secondary" role="alert">
          Couldn't load your internal apps.
        </p>
      )}
    </div>
  );
}

export function ScreenBrowser({
  tools,
  workTools,
  renderTool,
}: {
  tools: HostLobbyTools;
  /** The work panels the host serves (without the Screen itself), for the start page and the address field. */
  workTools: readonly ScreenWorkTool[];
  /** Draws one work panel inside a tab. */
  renderTool: (tool: ScreenTool) => ReactNode;
}) {
  const id = useId();
  const [state, change] = useScreenState(tools.account);
  const [address, setAddress] = useState("");
  const [notice, setNotice] = useState<{ text: string; external: string | null } | null>(null);
  const plazaApps = useLobbyApps();
  const dragged = useRef<string | null>(null);
  const tabRefs = useRef(new Map<string, HTMLButtonElement>());
  const pages = useQuery({
    queryKey: ["lobby-tools", tools.account, "screen-apps"],
    queryFn: () => tools.screenApps!(),
    enabled: !!tools.screenApps,
    staleTime: 5 * 60_000,
    // Whatever the host hands over is checked like saved data: a bad entry is dropped, not shown.
    select: (list) => list.flatMap((entry) => readPage(entry) ?? []),
  });
  const current = activeTab(state);
  useEffect(() => {
    if (!pages.data) return;
    const url = takeAsked();
    const page = pages.data.find((entry) => entry.url === url);
    if (page) change((now) => openPageTab(now, page));
  }, [pages.data, change]);

  const titleOf = (target: ScreenTarget): string => {
    switch (target.kind) {
      case "start":
        return "New tab";
      case "tool":
        return workTools.find((tool) => tool.id === target.tool)?.label ?? "Work";
      case "plaza":
        return lobbyApp(target.app).label;
      case "page":
        return target.page.title;
    }
  };

  const go = (target: ScreenTarget) => {
    setNotice(null);
    setAddress("");
    change((now) => navigate(now, target));
  };

  /** A saved or typed destination is shown only while the host still lists it or accepts it. */
  const accepted = useQuery({
    queryKey: [
      "lobby-tools",
      tools.account,
      "screen-accept",
      current.target.kind === "page" ? current.target.page.url : null,
    ],
    queryFn: async () => {
      if (current.target.kind !== "page" || !tools.resolveTab) return false;
      const page = readPage(await tools.resolveTab(current.target.page.url));
      return page !== null && page.url === current.target.page.url;
    },
    enabled: current.target.kind === "page" && !!tools.resolveTab && pages.isFetched,
    staleTime: 5 * 60_000,
  });
  const allowed = (page: HostScreenApp): boolean | null => {
    if (pages.data?.some((entry) => entry.id === page.id && entry.url === page.url)) return true;
    if (tools.screenApps && !pages.isFetched) return null;
    if (!tools.resolveTab) return false;
    return accepted.isPending ? null : accepted.data === true;
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const typed = address.trim();
    if (!typed) return;
    const named = matchByName(typed, [
      ...workTools.map((tool) => ({ title: tool.label, target: { kind: "tool", tool: tool.id } as ScreenTarget })),
      ...plazaApps.map((app) => ({ title: app.label, target: { kind: "plaza", app: app.id } as ScreenTarget })),
      ...(pages.data ?? []).map((page) => ({ title: page.title, target: { kind: "page", page } as ScreenTarget })),
    ]);
    if (named) return go(named.target);
    const plaza = typed.startsWith("/") ? appForPath(typed) : null;
    if (plaza && plazaApps.some((app) => app.id === plaza)) return go({ kind: "plaza", app: plaza });
    try {
      const page = tools.resolveTab ? readPage(await tools.resolveTab(typed)) : null;
      if (page) return go({ kind: "page", page });
    } catch {
      // A host that cannot answer refuses, the same as one that says no.
    }
    const external = externalUrl(typed);
    setNotice(
      external
        ? { text: "That address is outside the company, so it opens in its own tab.", external }
        : { text: "That is not an internal page. Pick one from the start page.", external: null },
    );
  };

  const focusTab = (tabId: string) => requestAnimationFrame(() => tabRefs.current.get(tabId)?.focus());
  const onTabKey = (event: KeyboardEvent, tabId: string) => {
    const index = state.tabs.findIndex((tab) => tab.id === tabId);
    const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (step !== 0 && event.altKey && event.shiftKey) {
      event.preventDefault();
      change((now) => moveTab(now, tabId, step));
      focusTab(tabId);
    } else if (step !== 0) {
      event.preventDefault();
      const next = state.tabs[(index + step + state.tabs.length) % state.tabs.length]!;
      change((now) => switchTab(now, next.id));
      focusTab(next.id);
    } else if (event.key === "Delete") {
      event.preventDefault();
      change((now) => closeTab(now, tabId));
    }
  };
  const onDrop = (event: DragEvent, onto: string) => {
    event.preventDefault();
    const from = dragged.current;
    dragged.current = null;
    if (from && from !== onto) change((now) => dropTab(now, from, onto));
  };

  const target = current.target;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex min-w-0 items-center gap-1 pb-1">
        <div role="tablist" aria-label="Screen tabs" className="flex min-w-0 flex-1 gap-1 overflow-x-auto">
          {state.tabs.map((tab) => {
            const selected = tab.id === current.id;
            const title = titleOf(tab.target);
            return (
              <div
                key={tab.id}
                className={cn(
                  "flex max-w-44 min-w-24 shrink-0 items-center rounded-t-lg",
                  selected ? "bg-layer-1" : "hover:bg-layer-1-hover",
                )}
                draggable
                onDragStart={() => {
                  dragged.current = tab.id;
                }}
                onDragOver={(event) => event.preventDefault()}
                onDrop={(event) => onDrop(event, tab.id)}
              >
                <Button
                  ref={(element) => {
                    if (element) tabRefs.current.set(tab.id, element);
                    else tabRefs.current.delete(tab.id);
                  }}
                  role="tab"
                  variant="ghost"
                  size="sm"
                  aria-selected={selected}
                  tabIndex={selected ? 0 : -1}
                  className="min-w-0 flex-1 justify-start gap-1.5 px-2 hover:bg-transparent"
                  onClick={() => change((now) => switchTab(now, tab.id))}
                  onKeyDown={(event) => onTabKey(event, tab.id)}
                >
                  {tab.target.kind === "page" ? (
                    <PageIcon page={tab.target.page} className="size-3.5" />
                  ) : (
                    <LayoutGrid className="size-3.5 shrink-0 text-tertiary" aria-hidden />
                  )}
                  <span className="min-w-0 truncate">{title}</span>
                </Button>
                <Button
                  variant="ghost"
                  size="icon-xs"
                  aria-label={`Close ${title}`}
                  className="mr-1 shrink-0"
                  onClick={() => change((now) => closeTab(now, tab.id))}
                >
                  <X aria-hidden />
                </Button>
              </div>
            );
          })}
        </div>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="New tab"
          disabled={state.tabs.length >= MAX_TABS}
          onClick={() => {
            setNotice(null);
            change((now) => openTab(now, { kind: "start" }));
          }}
        >
          <Plus aria-hidden />
        </Button>
      </div>

      <form className="flex items-center gap-1.5" onSubmit={(event) => void submit(event)}>
        <Label className="sr-only" htmlFor={`${id}-address`}>
          Go to an internal page
        </Label>
        <Input
          id={`${id}-address`}
          value={address}
          placeholder={target.kind === "page" ? target.page.url : "Type an app, a page or an internal address"}
          autoComplete="off"
          spellCheck={false}
          onChange={(event) => setAddress(event.target.value)}
        />
        <Button type="submit" variant="secondary" size="icon" aria-label="Go">
          <ArrowRight aria-hidden />
        </Button>
      </form>
      {notice && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg bg-layer-1 px-3 py-2 text-13" role="status">
          <span>{notice.text}</span>
          {notice.external && <NewTabLink href={notice.external}>Open in a new tab</NewTabLink>}
        </div>
      )}

      <div role="tabpanel" aria-label={titleOf(target)} className="min-w-0">
        {target.kind === "start" ? (
          <StartPage workTools={workTools} pages={tools.screenApps ? pages : null} onGo={go} />
        ) : target.kind === "tool" ? (
          workTools.some((tool) => tool.id === target.tool) ? (
            renderTool(target.tool)
          ) : (
            <p className="text-13 text-secondary">That work panel is not available here.</p>
          )
        ) : target.kind === "plaza" ? (
          plazaApps.some((app) => app.id === target.app) ? (
            <div className="flex h-[min(70vh,48rem)] min-h-80 flex-col overflow-hidden rounded-lg bg-layer-1">
              <LobbyAppPanel
                app={target.app}
                onClose={() => change((now) => closeTab(now, current.id))}
                onAppChange={(app) => change((now) => navigate(now, { kind: "plaza", app }))}
              />
            </div>
          ) : (
            <p className="text-13 text-secondary">That Plaza app is switched off.</p>
          )
        ) : (
          <PageView page={target.page} allowed={allowed(target.page)} hostName={tools.hostName} />
        )}
      </div>
    </div>
  );
}
