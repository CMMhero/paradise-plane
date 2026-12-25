import { createContext, useContext, type ComponentType } from "react";

/**
 * The host's work tools inside the lobby: the boards on the walls (your work items, the
 * announcements, your stickies, your quick links) and the lobby's work panels, one per tool (the
 * work board, new work item, wiki library, quick links, your department's work).
 *
 * Everything is the signed-in person's own view, read in their browser with their host session:
 * the lobby draws it on the screens only they see, and nothing of it goes to Plaza's server or to
 * other people in the room. Every member is optional; the lobby hides what the host leaves out, and
 * a host without any of it passes nothing. The host's own APIs decide what each person may see
 * create or change.
 *
 * `href`s are the host's own routes (`/acme/browse/WH-12/`); the lobby opens them in a new tab so
 * the person stays in their room.
 */

export type HostStateGroup = "backlog" | "unstarted" | "started" | "completed" | "cancelled";
export type HostPriority = "urgent" | "high" | "medium" | "low" | "none";

export type HostWorkItem = {
  id: string;
  /** The key people say out loud: `WH-12`. */
  ref: string;
  name: string;
  projectName: string | null;
  stateName: string | null;
  stateGroup: HostStateGroup | null;
  priority: HostPriority | null;
  /** Due date, `YYYY-MM-DD`. */
  targetDate: string | null;
  href: string;
};

export type HostAnnouncement = {
  id: string;
  /** Plain text, no markup. */
  text: string;
  from: string | null;
  postedAt: string;
  href: string;
};

export type HostSticky = {
  id: string;
  title: string;
  /** Plain text of the note. */
  text: string;
  /** A CSS colour for the paper (`#ffe3cd`), or null for the default yellow. */
  color: string | null;
};

export type HostQuickLink = { id: string; title: string; url: string };

/** The kinds of line a release carries. */
export type HostChangeType = "Added" | "Changed" | "Fixed";

/** One release of the host: its version, when it shipped and what changed. */
export type HostRelease = {
  id: string;
  /** `2.46.0`: the host's own version, not Plaza's. */
  version: string;
  /** The release date as the host writes it (`2026-12-24`), or an empty string. */
  date: string;
  /** Plain text lines, no markup. */
  entries: readonly { type: HostChangeType; text: string }[];
};

export type HostWikiPage = {
  id: string;
  title: string;
  /** Where it lives: a department or folder path. */
  trail: string | null;
  kind: "page" | "material";
  href: string;
};

export type HostWikiFolder = {
  id: string;
  /** The folder it sits in; null for a top-level folder. */
  parentId: string | null;
  name: string;
  /** An emoji for the folder, or null for the default. */
  emoji: string | null;
  /** Pages and materials directly inside it. */
  count: number;
};

/** What the host's own create form gets: call `onCreated` after each work item it creates. */
export type HostCreateWorkItemProps = { onCreated: (item: HostWorkItem) => void };

/** What the host's own stickies get: `onClose` closes the Stickies panel (after opening a note's full page, say). */
export type HostStickyNotesProps = { onClose: () => void };

/** What the host's own reader gets: the page or material the person opened from the library. */
export type HostWikiReaderProps = { page: HostWikiPage };

export type HostProject = {
  id: string;
  name: string;
  /** `WH`: the key prefix. */
  identifier: string;
  /** The department it belongs to, for grouping the picker. */
  department: string | null;
};

export type HostPerson = { id: string; name: string };

export type HostWorkItemDraft = {
  projectId: string;
  title: string;
  priority: HostPriority;
  assigneeId: string | null;
};

/** One of a project's states, for the work board's columns and its state picker. */
export type HostWorkState = {
  id: string;
  name: string;
  group: HostStateGroup;
  /** A CSS colour (`#f59e0b`), or null for the group's default. */
  color: string | null;
};

/** A work item on the work board: the row's fields plus what the board needs to move it. */
export type HostBoardItem = HostWorkItem & {
  projectId: string;
  stateId: string | null;
  assignees: readonly HostPerson[];
  /**
   * Whether the host lets this person change it (state, priority, details). The board only offers
   * moves on editable items; the host's API still decides every change.
   */
  editable: boolean;
};

/** What the work board asks for. Priority is filtered in the lobby. */
export type HostBoardQuery = {
  /** One project, or null for every project the person can see. */
  projectId: string | null;
  /** Only work assigned to the person. */
  mine: boolean;
  /** Also done and cancelled work (otherwise only open work). */
  closed: boolean;
};

/** A change the board makes to one work item: a new state (a move between columns) or priority. */
export type HostWorkItemPatch = { stateId?: string; priority?: HostPriority };

/**
 * What the host's own work item view gets: the item the person opened on the board. Call
 * `onChanged` after an edit (the board refreshes) and `onClose` when the view closes itself.
 */
export type HostWorkItemDetailProps = { item: HostBoardItem; onChanged: () => void; onClose: () => void };

export type HostDepartmentWork = {
  /** `Warehouse` or `Logistics / Warehouse`; null when the person has no department. */
  department: string | null;
  items: readonly HostWorkItem[];
};

/** Which of the person's inbox items the Inbox panel lists. */
export type HostInboxFilter = "all" | "unread" | "mentions" | "assigned";

/** One item in the person's host inbox: who did what, on which work item, and when. */
export type HostInboxItem = {
  id: string;
  /** Who caused it; null for a system item (a deadline reminder). */
  actor: { name: string; /** An `https:` URL or host path, or null for initials. */ avatar: string | null } | null;
  /** What happened, plain text, no markup ("commented: looks good"). */
  text: string;
  /** The work item or thread it is about: `WH-12 Replace the valve`, or null. */
  subject: string | null;
  projectName: string | null;
  /** When it happened (ISO time). */
  at: string;
  read: boolean;
  /** The person was mentioned in it. */
  mention: boolean;
  /** Snoozed until (ISO time), or null. */
  snoozedUntil: string | null;
  /** The host's own page for it, opened in a new tab. */
  href: string;
};

/** What the inbox badge counts. */
export type HostInboxCount = { unread: number; mentions: number };

/** The lobby panels that show what a host page shows, so the "Go to" list opens those instead of the page. */
export type HostDestinationPanel =
  | "inbox"
  | "board"
  | "create"
  | "wiki"
  | "links"
  | "stickies"
  | "announcements"
  | "changelog"
  | "department"
  | "calendar"
  /** An internal app that is on `screenApps` with the same address: a tab of the Screen. */
  | "screen"
  | "messages";

/**
 * One page of the host this person may open, for the lobby's "Go to" list. The host makes the list
 * from its own navigation with its own rules, so a page it hides from someone is not in their list.
 */
export type HostDestination = {
  /** Unique in the list. */
  id: string;
  label: string;
  /** The heading it sits under, in the host's words ("Workspace", a department, "Settings"). Groups show in list order. */
  group: string;
  /** The host's own page. Opened whole in the lobby (`HostPage`) when no lobby panel shows it, else in a new tab. */
  href: string;
  /** A short second line, or null. */
  detail?: string | null;
  /** Other words people look it up by. */
  keywords?: readonly string[];
  icon?: ComponentType<{ className?: string }>;
  /** The lobby panel that shows the same thing, when there is one. */
  panel?: HostDestinationPanel;
  /** Its group starts folded (a long list of departments); the search still finds it. */
  folded?: boolean;
  /** Always a new tab: the host cannot show it in `HostPage`. */
  newTab?: boolean;
};

/** Where the host's page is now (a link inside may have moved it), and a step back inside it. */
export type HostPageState = { href: string; back: (() => void) | null };
export type HostPageProps = {
  /** The page to show. A new value moves the page that shows. */
  href: string;
  onPage: (page: HostPageState) => void;
};

/** Pages of the host the lobby links to ("See all"). */
export type HostLobbyLinks = Partial<
  Record<
    "announcements" | "stickies" | "quickLinks" | "wiki" | "myWork" | "department" | "board" | "inbox" | "changelog",
    string
  >
>;

export type HostLobbyTools = {
  /**
   * Whose data this is (the host's user id). The lobby keeps what it read per account and drops
   * it when this changes, so one person's boards never show for another.
   */
  account: string;
  /** The host's name for links back to it ("Open in Space"). Without it they read "Open in a new tab". */
  hostName?: string;
  /** Open work assigned to the person; the lobby sorts it by due date. */
  myWork?: () => Promise<readonly HostWorkItem[]>;
  /** Latest announcements, newest first. Reading them must not mark anything read. */
  announcements?: () => Promise<readonly HostAnnouncement[]>;
  /** The person's stickies, newest first. Editing them happens in the host's own widget. */
  stickies?: () => Promise<readonly HostSticky[]>;
  /**
   * The host's own stickies (list, add, edit, colour, delete, all on the person's real notes),
   * mounted in the Stickies panel that the sticky note pads on the desks open. Without it the
   * panel lists `stickies` read-only with a link to the host, and without that it says stickies
   * are available inside the host. The lobby keeps the room's keys away while it has focus.
   */
  StickyNotes?: ComponentType<HostStickyNotesProps>;
  quickLinks?: () => Promise<readonly HostQuickLink[]>;
  /**
   * The host's release notes, newest first, at most `limit` of them (asking for more later loads
   * the older ones). Optional: without it the lobby has no "What's new" screen, panel or command.
   */
  changelog?: (limit: number) => Promise<readonly HostRelease[]>;
  /**
   * The person's inbox, unread first then newest first, for the Inbox panel (and the mailbox in
   * the rooms). Reading it must not mark anything read. Without it the lobby has no Inbox panel.
   */
  inbox?: (filter: HostInboxFilter) => Promise<readonly HostInboxItem[]>;
  /** How many items are unread, for the badge on the mailbox and the Apps menu. Cheap to call; polled. */
  inboxCount?: () => Promise<HostInboxCount>;
  /** Marks items read or unread through the host's API. Throws with a readable message on refusal. */
  markInboxRead?: (ids: readonly string[], read: boolean) => Promise<void>;
  /** Marks everything in the inbox read (all of it, not only the loaded page). */
  markAllInboxRead?: () => Promise<void>;
  /** Archives one item (it leaves the inbox). */
  archiveInboxItem?: (id: string) => Promise<void>;
  /** Snoozes one item until `until` (ISO time); it comes back then. */
  snoozeInboxItem?: (id: string, until: string) => Promise<void>;
  /** Open work in the person's department (or division when they have no department). */
  departmentWork?: () => Promise<HostDepartmentWork>;
  /** Projects the person may create work items in. */
  projects?: () => Promise<readonly HostProject[]>;
  /** Who can be assigned in a project. */
  members?: (projectId: string) => Promise<readonly HostPerson[]>;
  /** Creates the work item through the host's API and answers with it. Throws with a readable message on refusal. */
  createWorkItem?: (draft: HostWorkItemDraft) => Promise<HostWorkItem>;
  /**
   * The host's own full create form (rich description, state, labels, dates, attachments…),
   * mounted inside the lobby's New work item panel. Without it the lobby shows its simple form
   * on `projects`, `members` and `createWorkItem`. The lobby keeps the room's keys away from the
   * panel while it has focus, so typing in the form never moves the character.
   */
  CreateWorkItem?: ComponentType<HostCreateWorkItemProps>;
  /**
   * The work board: the person's work items (or a project's) for its columns. Without it the
   * lobby has no Work board panel.
   */
  boardItems?: (query: HostBoardQuery) => Promise<readonly HostBoardItem[]>;
  /** A project's states in the host's order, for the board's columns and moves between them. */
  workStates?: (projectId: string) => Promise<readonly HostWorkState[]>;
  /**
   * Changes one work item through the host's API and answers with it as the host now has it (a
   * move the host holds back, for an approval, answers with the old state). Throws with a
   * readable message on refusal. Without it the board is read-only.
   */
  updateWorkItem?: (item: HostBoardItem, patch: HostWorkItemPatch) => Promise<HostBoardItem>;
  /**
   * The host's own full work item view (title, description, state, priority, assignees, labels,
   * dates, comments, attachments, activity, all editable where the host allows), mounted in the
   * Work board panel when the person opens an item. Without it the lobby shows its simple view
   * with a state and priority picker on `workStates` and `updateWorkItem`.
   */
  WorkItemDetail?: ComponentType<HostWorkItemDetailProps>;
  /** Wiki search; an empty query answers with recently opened pages. */
  searchWiki?: (query: string) => Promise<readonly HostWikiPage[]>;
  /** Every wiki folder the person may open, for browsing the library. */
  wikiFolders?: () => Promise<readonly HostWikiFolder[]>;
  /** The pages and materials directly inside one folder. */
  wikiFolder?: (folderId: string) => Promise<readonly HostWikiPage[]>;
  /**
   * Shows one page or material read-only inside the lobby's Wiki panel, with the host's own
   * viewer. Without it, opening a page opens it in the host in a new tab.
   */
  WikiReader?: ComponentType<HostWikiReaderProps>;
  links?: HostLobbyLinks;
  /**
   * Every page of the host this person may open, for the "Go to" list on the work computers and the
   * screens by the lifts. Without it the list holds Plaza's own pages and the lobby's rooms.
   */
  destinations?: readonly HostDestination[];
  /**
   * Any page of the host, whole and working, rendered by the host inside the lobby's page window.
   * With it the "Go to" list and the "See all" links stay in the lobby; without it they open a tab.
   */
  HostPage?: ComponentType<HostPageProps>;
  /**
   * The internal places the lobby's Screen (the desk computers' mini browser) may open as tabs:
   * the host's own pages and the company's internal apps this person may use. Nothing else can
   * load in a Screen tab; the address field only accepts what `resolveTab` accepts.
   */
  screenApps?: () => Promise<readonly HostScreenApp[]>;
  /**
   * What the person typed in the Screen's address field (`/acme/wiki`, an app's URL, an app's
   * name), as one of the host's internal places, or null when it is not one. The host owns the
   * allowlist; the lobby never frames an address the host did not hand it.
   */
  resolveTab?: (input: string) => Promise<HostScreenApp | null>;
  /**
   * The company's file share (NAS), read in the person's browser through an internal app they may
   * use. Absent when they may not: the lobby then has no NAS panel.
   */
  nas?: HostNas;
  /** The host's own NAS browser, shown instead of the lobby's when given. */
  NasBrowser?: ComponentType;
  /**
   * Voice and video calls through the host's own chat calls, for the desk phones in the rooms.
   * Without it a phone says calls are only available inside the host.
   */
  phone?: HostPhone;
  /**
   * The host's own infrastructure numbers for the server room's Server status panel, shown as an
   * extra tab beside Plaza's own server. Read in the person's browser; the host decides who may see
   * what. Without it the panel shows Plaza's server only.
   */
  serverStats?: HostServerStats;
  /**
   * The host's archived work (closed work items, archived pages) for the archive room's index
   * terminal, shown as an extra tab beside Plaza's own archive. Without it that tab says the
   * archive of work lives in the host.
   */
  archive?: HostArchive;
};

/** One number on the host's server tab: a gauge when `max` is given, else a plain value. */
export type HostServerMetric = {
  id: string;
  /** "API p95", "Database CPU". */
  label: string;
  value: number;
  /** Shown after the value: "%", "ms", "req/s". */
  unit?: string;
  /** The gauge's full scale (100 for a percentage); null or missing for a plain number. */
  max?: number | null;
  /** The host's own judgement; the lobby colours the light by it (missing: no light). */
  level?: "ok" | "warn" | "alarm";
  /** A group heading the metric sits under ("Web", "Database"); missing: "Other". */
  group?: string;
};

export type HostServerStats = {
  /** The tab's name: "Space". */
  name: string;
  /** The numbers now. The lobby polls it while the panel is open (about every 10 seconds). Throws when it cannot. */
  read: () => Promise<readonly HostServerMetric[]>;
};

export type HostArchiveItem = {
  id: string;
  title: string;
  kind: "work-item" | "page" | "other";
  /** A short line under the title: a project, a key, who archived it. */
  detail?: string | null;
  /** When it was archived or closed (ISO time), or null. */
  archivedAt: string | null;
  /** The host's own page for it, opened in a new tab. */
  href: string;
};

export type HostArchive = {
  /** The tab's name: "Space". */
  name: string;
  /** Archived things matching `query`; an empty query answers with the most recently archived. */
  search: (query: string) => Promise<readonly HostArchiveItem[]>;
};

export type HostCallKind = "voice" | "video";

/**
 * Where the person's call stands, as the host's call feature sees it: `calling` (they rang
 * someone, it rings there), `ringing` (someone rings them), `connecting`, `connected`, or `idle`.
 */
export type HostCallStatus = "idle" | "calling" | "ringing" | "connecting" | "connected";

export type HostCallState = {
  status: HostCallStatus;
  /** The other person (the host's user id, the same as their Plaza `sub`), or null. */
  with: string | null;
  /** Their name for the panel, or null when the host does not know it. */
  name: string | null;
  video: boolean;
};

/** Someone the phone can call: a coworker in the host (offline people too). */
export type HostPhoneContact = {
  /** The host's user id, the same as their Plaza `sub`. */
  id: string;
  name: string;
  /** An `https:` URL or host path, or null for initials. */
  avatar: string | null;
  /** A short line under the name (a department, a job title), or null. */
  detail?: string | null;
};

/**
 * The host's calls. The call itself (ringing, the call screen, the camera and microphone) is the
 * host's own and shows over the lobby; the lobby only dials, mirrors the state on the desk phones
 * (the handset lifts, the phone rings) and offers answer and hang up.
 */
export type HostPhone = {
  /**
   * Rings `personId` (a host user id). Resolves once the call is placed; the host shows the call.
   * Throws with a readable message when it cannot (no connection, already in a call, not allowed).
   */
  call: (personId: string, kind: HostCallKind) => Promise<void>;
  /** Everyone the person may call, for the contact list; the lobby adds who is online. */
  contacts?: () => Promise<readonly HostPhoneContact[]>;
  /** The call state now: the same object until it changes (React reads it as a store snapshot). */
  state: () => HostCallState;
  /** Calls `listener` on every change of the call state. Returns the unsubscribe. */
  subscribe: (listener: () => void) => () => void;
  /** Picks up a ringing call. */
  answer?: (video: boolean) => void;
  /** Ends the call, or declines a ringing one. */
  hangUp?: () => void;
};

/**
 * A Screen destination. `frame` says whether it may load inside the lobby: `try` loads it in a
 * sandboxed frame and falls back to an "Open in a new tab" card when it does not load; `never` (a
 * page that refuses framing, such as every host page sent with `X-Frame-Options: DENY`) shows the
 * card at once.
 */
export type HostScreenApp = {
  id: string;
  title: string;
  /** A host route (`/acme/wiki`) or an internal app's absolute `https:` URL. */
  url: string;
  /** `space`: the host's own pages; `app`: an internal app. Groups the start page. */
  group: "space" | "app";
  frame: "try" | "never";
  description?: string | null;
  /** A logo: an `https:` URL or a host path. */
  icon?: string | null;
};

/** One file or folder on the NAS. `path` is relative to the share and is what the host reads by. */
export type HostNasEntry = {
  name: string;
  path: string;
  dir: boolean;
  /** Bytes; null for folders. */
  size: number | null;
  /** ISO time, or null when the share does not say. */
  modifiedAt: string | null;
};

export type HostNasFolder = { path: string; entries: readonly HostNasEntry[] };

/** Why the NAS could not answer: the panel words each one and offers what helps. */
export type HostNasErrorCode = "signin" | "denied" | "unreachable" | "failed";

/** What `HostNas` functions throw. `signin`: the person must sign in to the app first (`signInUrl`). */
export class HostNasError extends Error {
  readonly code: HostNasErrorCode;
  constructor(code: HostNasErrorCode, message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "HostNasError";
    this.code = code;
  }
}

const NAS_ERROR_CODES: readonly HostNasErrorCode[] = ["signin", "denied", "unreachable", "failed"];

/**
 * The code of a NAS error, read from its `code` field so any error the host throws works (a
 * `HostNasError`, or its own `Error` with `code` set), even from another copy of this package.
 */
export function nasErrorCode(error: unknown): HostNasErrorCode {
  const code = typeof error === "object" && error !== null ? (error as { code?: unknown }).code : undefined;
  return NAS_ERROR_CODES.includes(code as HostNasErrorCode) ? (code as HostNasErrorCode) : "failed";
}

export type HostNas = {
  /** The app that serves it, for the panel's words ("Open in SAP Export"). */
  name: string;
  /** One folder, folders first. `null` asks for the share's start folder. */
  list: (path: string | null) => Promise<HostNasFolder>;
  /** A link that downloads the file (the lobby opens it in a new tab). */
  downloadUrl: (entry: HostNasEntry) => string;
  /**
   * The file's bytes, for a preview. The lobby only asks for small images, PDFs and text files and
   * sets the type itself from the extension. Without it there is no preview, only the download.
   */
  read?: (entry: HostNasEntry) => Promise<Blob>;
  /** The share in the app itself, for when the lobby cannot read it. */
  appUrl?: string;
  /** Where the person signs in to the app (a new tab), after a `signin` error. */
  signInUrl?: string;
};

const HostLobbyToolsContext = createContext<HostLobbyTools | null>(null);
export const HostLobbyToolsProvider = HostLobbyToolsContext.Provider;

/** The host's lobby tools, or `null` when the host offers none. */
export const useHostLobbyTools = () => useContext(HostLobbyToolsContext);

/** Which work panels the host can serve. */
export function lobbyToolSections(tools: HostLobbyTools | null) {
  const sections = {
    board: !!tools?.boardItems,
    create: !!(tools?.CreateWorkItem || (tools?.createWorkItem && tools.projects)),
    wiki: !!(tools?.searchWiki || tools?.wikiFolders),
    links: !!tools?.quickLinks,
    department: !!tools?.departmentWork,
    nas: !!(tools?.nas || tools?.NasBrowser),
    inbox: !!tools?.inbox,
  };
  // The Screen holds the others as tabs, so it shows whenever there is anything to open in it.
  // The calendar needs nothing from the host (it shows holidays without it), so it is always there
  // and does not count as a host tool.
  return {
    screen: !!tools?.screenApps || Object.values(sections).some(Boolean),
    ...sections,
    calendar: true,
    // Release notes read on their own: they neither open the Screen nor count as a work tool.
    changelog: !!tools?.changelog,
    // Plaza's pages and the rooms are always there to go to.
    goto: true,
    stickies: !!(tools?.StickyNotes || tools?.stickies),
    announcements: !!tools?.announcements,
  };
}

/** Panels that stand on their own: not a work tool, not a tab of the Screen. */
export const STANDALONE_TOOLS = ["calendar", "changelog", "goto", "stickies", "announcements"] as const;
export type StandaloneTool = (typeof STANDALONE_TOOLS)[number];
export const isStandaloneTool = (id: string): id is StandaloneTool =>
  (STANDALONE_TOOLS as readonly string[]).includes(id);

/** Whether the host offers any work panel. */
export const hasLobbyTools = (tools: HostLobbyTools | null): boolean =>
  Object.entries(lobbyToolSections(tools)).some(([id, shown]) => !isStandaloneTool(id) && shown);
