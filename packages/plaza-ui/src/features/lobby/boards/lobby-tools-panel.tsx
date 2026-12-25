import { useMutation, useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  BookOpen,
  Briefcase,
  CalendarDays,
  ChevronRight,
  Columns3,
  Compass,
  ExternalLink,
  FilePlus2,
  FileText,
  Folder,
  HardDrive,
  History,
  Inbox,
  Link2,
  Megaphone,
  MonitorSmartphone,
  Paperclip,
  Sparkles,
  StickyNote,
  Users,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useId, useState, type ComponentType, type FormEvent } from "react";
import { Button } from "../../../components/ui/button";
import { Input } from "../../../components/ui/input";
import { Label } from "../../../components/ui/label";
import {
  Select,
  SELECT_NONE,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "../../../components/ui/select";
import { Skeleton } from "../../../components/ui/skeleton";
import { safeHref } from "../../../lib/safe-href";
import {
  isStandaloneTool,
  lobbyToolSections,
  useHostLobbyTools,
  type HostCreateWorkItemProps,
  type HostLobbyTools,
  type HostPriority,
  type HostWikiPage,
  type HostWorkItem,
  type StandaloneTool,
} from "../../../host-lobby-tools";
import { useNow } from "../../common/use-now";
import { boardFeed } from "./board-feed";
import { CalendarPanel } from "./calendar-panel";
import { ChangelogPanel } from "./changelog-panel";
import { WorkBoard } from "./work-board";
import { messageOf, pushRecent, readRecent } from "./work-board-format";
import { groupProjects, officeToday, titleProblem, wikiChildren, wikiQuery, wikiTrail } from "./board-format";
import { AnnouncementsPanel, HostLink, QuickLinksBody, StickiesPanel, WorkItemRow } from "./board-panels";
import { GoToPanel } from "./go-to-panel";
import { InboxPanel } from "./inbox-panel";
import { useHostPageClick, useLobbyOpeners } from "../lobby-openers";
import { NasPanel } from "./nas-browser";
import { ScreenBrowser } from "./screen-panel";
import type { ScreenTool } from "./screen-tabs";

/**
 * The lobby's work panels: the work board, create a work item, the wiki library, your quick links and your
 * department's open work. Each one is its own entry in the Apps menu and opens on its own (see
 * work-panel.tsx); the Monitor Office's work console opens the list of them. Every panel runs on
 * the host's lobby tools and hides when the host leaves its part out; the host's own APIs decide
 * what the person may see or create.
 *
 * The panel root carries `data-lobby-app`, so while the person clicks or types in it the room's
 * keys (walking, emotes) stay out of the way, even on a host's own dropdowns and buttons.
 */

export type ToolSection = "screen" | StandaloneTool | ScreenTool;

export type LobbyTool = { id: ToolSection; label: string; blurb: string; icon: LucideIcon };

export const LOBBY_TOOLS: readonly LobbyTool[] = [
  {
    id: "goto",
    label: "Go to",
    blurb: "Every page and room you can open, in one list with a search.",
    icon: Compass,
  },
  {
    id: "screen",
    label: "Screen",
    blurb: "A small browser: your work, Plaza and the company's apps in tabs.",
    icon: MonitorSmartphone,
  },
  { id: "inbox", label: "Inbox", blurb: "Your notifications: read, mark, snooze and archive them.", icon: Inbox },
  { id: "board", label: "Work board", blurb: "Your work items by state: open, edit and move them.", icon: Columns3 },
  { id: "create", label: "New work item", blurb: "Create a work item with all its details.", icon: FilePlus2 },
  { id: "wiki", label: "Wiki library", blurb: "Browse, search and read the wiki.", icon: BookOpen },
  { id: "links", label: "Quick links", blurb: "Your saved links.", icon: Link2 },
  { id: "department", label: "Department work", blurb: "Open work in your department.", icon: Users },
  { id: "nas", label: "File share", blurb: "Browse, preview and download files on the NAS.", icon: HardDrive },
  // Not a host tool: it shows holidays without the host and is left out of the work console's list.
  {
    id: "calendar",
    label: "Calendar",
    blurb: "A month calendar with holidays and the work due on each day.",
    icon: CalendarDays,
  },
  { id: "stickies", label: "Stickies", blurb: "Your sticky notes: read, add and edit them.", icon: StickyNote },
  { id: "announcements", label: "Announcements", blurb: "The latest company announcements.", icon: Megaphone },
  // Not a work tool either: release notes read on their own, from the wall screen, the Apps menu or /changelog.
  { id: "changelog", label: "What's new", blurb: "The latest releases and what changed in them.", icon: Sparkles },
];

export const lobbyTool = (id: ToolSection): LobbyTool => LOBBY_TOOLS.find((tool) => tool.id === id)!;

/** The work panels the host serves, in menu order. Empty when it serves none. */
export function useLobbyTools(): readonly LobbyTool[] {
  const available = lobbyToolSections(useHostLobbyTools());
  return LOBBY_TOOLS.filter((tool) => available[tool.id]);
}

const PRIORITIES: { id: HostPriority; label: string }[] = [
  { id: "none", label: "No priority" },
  { id: "urgent", label: "Urgent" },
  { id: "high", label: "High" },
  { id: "medium", label: "Medium" },
  { id: "low", label: "Low" },
];

/**
 * One work panel (`tool`), or, without it, the list of them to pick from (the work console). A
 * tool the host does not serve shows that it is not available.
 */
export function LobbyToolsPanel({ tool }: { tool?: ToolSection }) {
  const tools = useHostLobbyTools();
  // The others open from their own entries (the Apps menu, the room's calendars and boards), not this list.
  const shown = useLobbyTools().filter((entry) => !isStandaloneTool(entry.id));
  const [picked, setPicked] = useState<ToolSection | null>(null);
  const active = tool ?? picked;

  if (active === "changelog") return <ChangelogPanel />;
  if (active === "goto") return <GoToPanel />;
  if (active === "announcements") return <AnnouncementsPanel />;
  if (active === "stickies")
    return (
      <div data-lobby-app className="p-3">
        <StickiesTool />
      </div>
    );

  if (active === "calendar")
    return (
      <div className="p-4 pt-1 max-sm:px-2">
        <CalendarPanel tools={tools} />
      </div>
    );

  if (!tools || shown.length === 0 || (active && !shown.some((entry) => entry.id === active)))
    return (
      <p className="p-6 text-center text-14 text-secondary">
        <Briefcase className="mx-auto mb-2 size-8 text-tertiary" aria-hidden />
        Work tools are not available here.
      </p>
    );

  return (
    <div data-lobby-app className="@container flex flex-col">
      {active ? (
        <>
          {!tool && (
            <div className="flex items-center gap-2 px-2 py-1.5">
              <Button variant="ghost" size="sm" onClick={() => setPicked(null)}>
                <ArrowLeft aria-hidden /> Work tools
              </Button>
              <h3 className="min-w-0 truncate text-14 font-semibold">{lobbyTool(active).label}</h3>
            </div>
          )}
          <div className="p-4 pt-2 max-sm:px-3">
            <ToolBody tool={active} tools={tools} />
          </div>
        </>
      ) : (
        <ul className="grid gap-2 p-4 @md:grid-cols-2" aria-label="Work tools">
          {shown.map((entry) => (
            <li key={entry.id}>
              <Button
                variant="outline"
                className="h-auto w-full items-start justify-start gap-3 p-3 text-left whitespace-normal"
                onClick={() => setPicked(entry.id)}
              >
                <entry.icon className="mt-0.5 size-5 text-secondary" aria-hidden />
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span className="text-14 font-semibold">{entry.label}</span>
                  <span className="text-13 font-regular text-secondary">{entry.blurb}</span>
                </span>
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Your stickies: the host's own notes to edit, or the read-only list. */
function StickiesTool() {
  const { close } = useLobbyOpeners();
  const StickyNotes = useHostLobbyTools()?.StickyNotes;
  return StickyNotes ? <StickyNotes onClose={close} /> : <StickiesPanel />;
}

function ToolBody({ tool, tools }: { tool: ScreenTool | "screen"; tools: HostLobbyTools }) {
  switch (tool) {
    case "board":
      return <WorkBoard tools={tools} />;
    case "create":
      return tools.CreateWorkItem ? (
        <HostCreateWorkItem Form={tools.CreateWorkItem} />
      ) : (
        <CreateWorkItem tools={tools} />
      );
    case "wiki":
      return <WikiLibrary tools={tools} />;
    case "links":
      return (
        <div className="flex flex-col gap-3">
          <QuickLinksBody />
          {tools.links?.quickLinks && <HostLink href={tools.links.quickLinks}>Manage quick links</HostLink>}
        </div>
      );
    case "department":
      return <DepartmentWork tools={tools} />;
    case "nas":
      return <NasPanel tools={tools} />;
    case "inbox":
      return <InboxPanel tools={tools} />;
    case "screen":
      return <ScreenTab tools={tools} />;
  }
}

/** The Screen, holding the other work panels the host serves as tabs. */
function ScreenTab({ tools }: { tools: HostLobbyTools }) {
  const workTools = useLobbyTools().flatMap((tool) =>
    tool.id === "screen" || isStandaloneTool(tool.id) ? [] : [{ ...tool, id: tool.id }],
  );
  return (
    <ScreenBrowser tools={tools} workTools={workTools} renderTool={(tool) => <ToolBody tool={tool} tools={tools} />} />
  );
}

function CreatedNote({ item }: { item: HostWorkItem }) {
  return (
    <p className="rounded-lg bg-layer-1 px-3 py-2 text-13" role="status">
      Created <HostLink href={item.href}>{item.ref}</HostLink> <span className="text-secondary">{item.name}</span>
    </p>
  );
}

/** The host's own full create form, with a note linking to each work item it creates. */
function HostCreateWorkItem({ Form }: { Form: ComponentType<HostCreateWorkItemProps> }) {
  const [created, setCreated] = useState<HostWorkItem | null>(null);
  return (
    <div className="flex flex-col gap-3">
      {created && <CreatedNote item={created} />}
      <Form
        onCreated={(item) => {
          setCreated(item);
          boardFeed.refresh("myWork");
        }}
      />
    </div>
  );
}

function CreateWorkItem({ tools }: { tools: HostLobbyTools }) {
  const id = useId();
  const projects = useQuery({
    queryKey: ["lobby-tools", tools.account, "projects"],
    queryFn: () => tools.projects!(),
    staleTime: 5 * 60_000,
  });
  const [projectId, setProjectId] = useState("");
  const [title, setTitle] = useState("");
  const [priority, setPriority] = useState<HostPriority>("none");
  const [assigneeId, setAssigneeId] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [created, setCreated] = useState<HostWorkItem | null>(null);

  // The first project until they pick one, so a single-project person never has to.
  const chosen = projectId || (projects.data?.[0]?.id ?? "");

  const members = useQuery({
    queryKey: ["lobby-tools", tools.account, "members", chosen],
    queryFn: () => tools.members!(chosen),
    enabled: !!tools.members && !!chosen,
    staleTime: 5 * 60_000,
  });

  const create = useMutation({
    mutationFn: () =>
      tools.createWorkItem!({ projectId: chosen, title: title.trim(), priority, assigneeId: assigneeId || null }),
    onSuccess: (item) => {
      setCreated(item);
      setTitle("");
      setAssigneeId("");
      setPriority("none");
      boardFeed.refresh("myWork");
    },
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const wrong = !chosen ? "Pick a project." : titleProblem(title);
    setProblem(wrong);
    if (wrong) return;
    setCreated(null);
    create.mutate();
  };

  if (projects.isPending) return <Skeleton className="h-48" />;
  if (projects.isError)
    return (
      <p className="text-13 text-secondary" role="alert">
        Couldn't load your projects.
      </p>
    );
  if (projects.data.length === 0)
    return <p className="text-13 text-secondary">You are not in any project you can add work items to.</p>;

  return (
    <form className="grid gap-3 @md:grid-cols-2" onSubmit={submit} noValidate>
      <div className="flex flex-col gap-1.5 @md:col-span-2">
        <Label htmlFor={`${id}-title`}>Title</Label>
        <Input
          id={`${id}-title`}
          value={title}
          maxLength={255}
          placeholder="What needs doing?"
          onChange={(event) => setTitle(event.target.value)}
        />
      </div>
      <div className="flex flex-col gap-1.5 @md:col-span-2">
        <Label htmlFor={`${id}-project`}>Department / project</Label>
        <Select
          value={chosen}
          onValueChange={(value) => {
            setProjectId(value);
            setAssigneeId("");
          }}
        >
          <SelectTrigger id={`${id}-project`} className="w-full">
            <SelectValue placeholder="Pick a project" />
          </SelectTrigger>
          <SelectContent>
            {groupProjects(projects.data).map((group) => (
              <SelectGroup key={group.department ?? ""}>
                {group.department && <SelectLabel>{group.department}</SelectLabel>}
                {group.projects.map((project) => (
                  <SelectItem key={project.id} value={project.id}>
                    {project.name} ({project.identifier})
                  </SelectItem>
                ))}
              </SelectGroup>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-priority`}>Priority</Label>
        <Select value={priority} onValueChange={(value) => setPriority(value as HostPriority)}>
          <SelectTrigger id={`${id}-priority`} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {PRIORITIES.map((option) => (
              <SelectItem key={option.id} value={option.id}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {tools.members && (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-assignee`}>Assignee</Label>
          <Select
            value={assigneeId || SELECT_NONE}
            disabled={!members.data}
            onValueChange={(value) => setAssigneeId(value === SELECT_NONE ? "" : value)}
          >
            <SelectTrigger id={`${id}-assignee`} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={SELECT_NONE}>Nobody yet</SelectItem>
              {members.data?.map((person) => (
                <SelectItem key={person.id} value={person.id}>
                  {person.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}
      {(problem || create.isError) && (
        <p className="text-13 text-danger-primary @md:col-span-2" role="alert">
          {problem ?? messageOf(create.error)}
        </p>
      )}
      {created && (
        <div className="@md:col-span-2">
          <CreatedNote item={created} />
        </div>
      )}
      <Button type="submit" className="@md:col-span-2 @md:justify-self-end" disabled={create.isPending}>
        {create.isPending ? "Creating…" : "Create work item"}
      </Button>
    </form>
  );
}

/** Opens a page in the lobby's reader when the host has one, else in the host in a new tab. */
function WikiItem({ page, onOpen }: { page: HostWikiPage; onOpen: ((page: HostWikiPage) => void) | null }) {
  const body = (
    <>
      <span className="flex w-full min-w-0 items-center gap-1 text-14">
        {page.kind === "material" ? (
          <Paperclip aria-hidden className="size-4 shrink-0 text-secondary" />
        ) : (
          <FileText aria-hidden className="size-4 shrink-0 text-secondary" />
        )}
        <span className="min-w-0 flex-1 truncate">{page.title}</span>
        {!onOpen && <ExternalLink className="size-3.5 shrink-0 text-tertiary" aria-hidden />}
      </span>
      {page.trail && <span className="w-full truncate text-12 font-regular text-tertiary">{page.trail}</span>}
    </>
  );
  const rowClass = "flex h-auto w-full flex-col items-start gap-0.5 rounded-lg bg-layer-1 px-3 py-2 text-left";
  const openHere = useHostPageClick(page.href);
  return (
    <li className="min-w-0">
      {onOpen ? (
        <Button variant="ghost" className={`${rowClass} hover:bg-layer-1-hover`} onClick={() => onOpen(page)}>
          {body}
        </Button>
      ) : (
        <a
          href={safeHref(page.href)}
          target="_blank"
          rel="noopener"
          className={`${rowClass} hover:bg-layer-1-hover`}
          onClick={openHere}
        >
          {body}
        </a>
      )}
    </li>
  );
}

function WikiList({
  pages,
  empty,
  onOpen,
}: {
  pages: { isPending: boolean; isError: boolean; data?: readonly HostWikiPage[] };
  empty: string;
  onOpen: ((page: HostWikiPage) => void) | null;
}) {
  if (pages.isPending) return <Skeleton className="h-24" />;
  if (pages.isError || !pages.data)
    return (
      <p className="text-13 text-secondary" role="alert">
        Couldn't reach the wiki right now.
      </p>
    );
  if (pages.data.length === 0) return <p className="text-13 text-secondary">{empty}</p>;
  return (
    <ul className="grid gap-1.5 @lg:grid-cols-2">
      {pages.data.map((page) => (
        <WikiItem key={`${page.kind}-${page.id}`} page={page} onOpen={onOpen} />
      ))}
    </ul>
  );
}

const recentKey = (account: string) => `plaza.lobby.wikiRecent.${account}`;

/** Pages this person read in the lobby's reader, newest first, kept in their browser per account. */
function useRecentPages(account: string): [readonly HostWikiPage[], (page: HostWikiPage) => void] {
  const [pages, setPages] = useState<readonly HostWikiPage[]>(() => {
    try {
      return readRecent(JSON.parse(window.localStorage.getItem(recentKey(account)) ?? "[]"));
    } catch {
      return [];
    }
  });
  const remember = (page: HostWikiPage) =>
    setPages((list) => {
      const next = pushRecent(list, page);
      try {
        window.localStorage.setItem(recentKey(account), JSON.stringify(next));
      } catch {
        // Storage off (private window): the list lasts while the panel is open.
      }
      return next;
    });
  return [pages, remember];
}

/** "Library › Warehouse › SOP", each step a button; the last one is where you are. */
function Crumbs({
  steps,
  label,
}: {
  steps: readonly { key: string; name: string; onGo: (() => void) | null }[];
  label: string;
}) {
  return (
    <nav aria-label={label} className="flex min-w-0 flex-wrap items-center gap-0.5 text-13">
      {steps.map((step, index) => (
        <span key={step.key} className="flex min-w-0 items-center gap-0.5">
          {index > 0 && <ChevronRight className="size-3.5 shrink-0 text-tertiary" aria-hidden />}
          {step.onGo ? (
            <Button
              variant="link"
              size="sm"
              className="max-w-48 truncate px-1 pointer-coarse:min-h-11"
              onClick={step.onGo}
            >
              {step.name}
            </Button>
          ) : (
            <span className="max-w-64 truncate px-1 font-medium" aria-current="page">
              {step.name}
            </span>
          )}
        </span>
      ))}
    </nav>
  );
}

/**
 * The wiki as a library: search it, walk its folders, and read a page or material in the panel
 * with the host's own viewer (or open it in the host when there is none). The reader shows where
 * the page sits (breadcrumbs back to its folder or the search), and the library remembers the
 * pages read here.
 */
function WikiLibrary({ tools }: { tools: HostLobbyTools }) {
  const id = useId();
  const [text, setText] = useState("");
  const [query, setQuery] = useState("");
  const [folderId, setFolderId] = useState<string | null>(null);
  const [reading, setReading] = useState<HostWikiPage | null>(null);
  const [recent, remember] = useRecentPages(tools.account);
  // Waits for a pause in typing, so every key press is not a request.
  useEffect(() => {
    const timer = setTimeout(() => setQuery(wikiQuery(text)), 300);
    return () => clearTimeout(timer);
  }, [text]);
  const results = useQuery({
    queryKey: ["lobby-tools", tools.account, "wiki", query],
    queryFn: () => tools.searchWiki!(query),
    enabled: !!tools.searchWiki && (!!query || !folderId),
    staleTime: 60_000,
  });
  const folders = useQuery({
    queryKey: ["lobby-tools", tools.account, "wiki-folders"],
    queryFn: () => tools.wikiFolders!(),
    enabled: !!tools.wikiFolders,
    staleTime: 5 * 60_000,
  });
  const inFolder = useQuery({
    queryKey: ["lobby-tools", tools.account, "wiki-folder", folderId],
    queryFn: () => tools.wikiFolder!(folderId!),
    enabled: !!tools.wikiFolder && !!folderId,
    staleTime: 60_000,
  });
  const Reader = tools.WikiReader;
  const open = Reader
    ? (page: HostWikiPage) => {
        remember(page);
        setReading(page);
      }
    : null;
  const trail = folders.data ? wikiTrail(folders.data, folderId) : [];
  const toLibrary = () => {
    setReading(null);
    setFolderId(null);
    setText("");
    setQuery("");
  };
  const toFolder = (target: string) => {
    setReading(null);
    setFolderId(target);
  };

  if (Reader && reading) {
    // Where the page was opened from: the search, a folder, or the library's front.
    const from = query
      ? [{ key: "results", name: `Results for “${query}”`, onGo: () => setReading(null) }]
      : trail.map((folder) => ({ key: folder.id, name: folder.name, onGo: () => toFolder(folder.id) }));
    return (
      <article className="flex flex-col gap-3" aria-label={reading.title}>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="ghost" size="sm" onClick={() => setReading(null)}>
            <ArrowLeft aria-hidden /> Back
          </Button>
          <HostLink href={reading.href} className="ml-auto">
            {tools.hostName ? `Open in ${tools.hostName}` : "Open in a new tab"}
          </HostLink>
        </div>
        <Crumbs
          label="Where this page is"
          steps={[
            { key: "library", name: "Library", onGo: toLibrary },
            ...from,
            { key: "page", name: reading.title, onGo: null },
          ]}
        />
        <div className="min-w-0">
          <h4 className="text-16 font-semibold break-words">{reading.title}</h4>
          {reading.trail && <p className="text-12 text-tertiary">{reading.trail}</p>}
        </div>
        <div className="min-w-0">
          <Reader page={reading} />
        </div>
      </article>
    );
  }

  const children = folders.data ? wikiChildren(folders.data, folderId) : [];

  return (
    <div className="flex flex-col gap-3">
      {tools.searchWiki && (
        <>
          <Label className="sr-only" htmlFor={`${id}-q`}>
            Search the wiki
          </Label>
          <Input
            id={`${id}-q`}
            type="search"
            placeholder="Search the wiki"
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
        </>
      )}
      {query ? (
        <>
          <h4 className="text-12 font-semibold text-secondary uppercase">Results</h4>
          <WikiList pages={results} empty="Nothing matches." onOpen={open} />
        </>
      ) : (
        <>
          {tools.wikiFolders && (
            <Crumbs
              label="Folders"
              steps={[
                { key: "library", name: "Library", onGo: folderId ? () => setFolderId(null) : null },
                ...trail.map((folder) => ({
                  key: folder.id,
                  name: folder.name,
                  onGo: folder.id === folderId ? null : () => setFolderId(folder.id),
                })),
              ]}
            />
          )}
          {folders.isPending && tools.wikiFolders ? (
            <Skeleton className="h-20" />
          ) : folders.isError ? (
            <p className="text-13 text-secondary" role="alert">
              Couldn't load the wiki's folders.
            </p>
          ) : (
            children.length > 0 && (
              <ul className="grid gap-1.5 @md:grid-cols-2 @2xl:grid-cols-3" aria-label="Folders here">
                {children.map((folder) => (
                  <li key={folder.id} className="min-w-0">
                    <Button
                      variant="outline"
                      className="h-auto w-full justify-start gap-2 px-3 py-2 text-left"
                      onClick={() => setFolderId(folder.id)}
                    >
                      {folder.emoji ? (
                        <span aria-hidden>{folder.emoji}</span>
                      ) : (
                        <Folder className="text-secondary" aria-hidden />
                      )}
                      <span className="min-w-0 flex-1 truncate">{folder.name}</span>
                      {folder.count > 0 && <span className="text-12 font-regular text-tertiary">{folder.count}</span>}
                    </Button>
                  </li>
                ))}
              </ul>
            )
          )}
          {folderId ? (
            tools.wikiFolder && <WikiList pages={inFolder} empty="Nothing in this folder yet." onOpen={open} />
          ) : (
            <>
              {open && recent.length > 0 && (
                <>
                  <h4 className="flex items-center gap-1.5 text-12 font-semibold text-secondary uppercase">
                    <History className="size-3.5" aria-hidden /> Read here lately
                  </h4>
                  <WikiList pages={{ isPending: false, isError: false, data: recent }} empty="" onOpen={open} />
                </>
              )}
              {tools.searchWiki && (
                <>
                  <h4 className="text-12 font-semibold text-secondary uppercase">Recently opened</h4>
                  <WikiList pages={results} empty="Nothing opened lately." onOpen={open} />
                </>
              )}
            </>
          )}
        </>
      )}
      {tools.links?.wiki && <HostLink href={tools.links.wiki}>Open the wiki</HostLink>}
    </div>
  );
}

function DepartmentWork({ tools }: { tools: HostLobbyTools }) {
  const today = officeToday(useNow(60_000));
  const work = useQuery({
    queryKey: ["lobby-tools", tools.account, "department"],
    queryFn: () => tools.departmentWork!(),
    staleTime: 60_000,
    refetchInterval: 120_000,
  });
  if (work.isPending) return <Skeleton className="h-48" />;
  if (work.isError)
    return (
      <p className="text-13 text-secondary" role="alert">
        Couldn't load your department's work.
      </p>
    );
  const { department, items } = work.data;
  return (
    <div className="flex flex-col gap-3">
      <h4 className="text-14 font-semibold">{department ?? "Your department"}</h4>
      {department === null && <p className="text-13 text-secondary">You are not placed in a department yet.</p>}
      {department !== null && items.length === 0 && <p className="text-13 text-secondary">Nothing open right now.</p>}
      <ul className="grid gap-2 @2xl:grid-cols-2">
        {items.map((item) => (
          <WorkItemRow key={item.id} item={item} today={today} />
        ))}
      </ul>
      {tools.links?.department && <HostLink href={tools.links.department}>See all</HostLink>}
    </div>
  );
}
