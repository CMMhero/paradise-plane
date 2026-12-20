import { createContext, useContext, type ComponentType } from "react";

/**
 * The host's work tools inside the lobby: the boards on the walls (your work items, the
 * announcements, your stickies, your quick links) and the lobby's work panels, one per tool (new
 * work item, wiki library, quick links, your department's work).
 *
 * Everything is the signed-in person's own view, read in their browser with their host session:
 * the lobby draws it on the screens only they see, and nothing of it goes to Plaza's server or to
 * other people in the room. Every member is optional; the lobby hides what the host leaves out, and
 * a host without any of it passes nothing. The host's own APIs decide what each person may see
 * or create.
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

export type HostDepartmentWork = {
  /** `Warehouse` or `Logistics / Warehouse`; null when the person has no department. */
  department: string | null;
  items: readonly HostWorkItem[];
};

/** Pages of the host the lobby links to ("See all"). */
export type HostLobbyLinks = Partial<
  Record<"announcements" | "stickies" | "quickLinks" | "wiki" | "myWork" | "department", string>
>;

export type HostLobbyTools = {
  /**
   * Whose data this is (the host's user id). The lobby keeps what it read per account and drops
   * it when this changes, so one person's boards never show for another.
   */
  account: string;
  /** Open work assigned to the person; the lobby sorts it by due date. */
  myWork?: () => Promise<readonly HostWorkItem[]>;
  /** Latest announcements, newest first. Reading them must not mark anything read. */
  announcements?: () => Promise<readonly HostAnnouncement[]>;
  /** The person's stickies, newest first. Editing them happens in the host's own widget. */
  stickies?: () => Promise<readonly HostSticky[]>;
  quickLinks?: () => Promise<readonly HostQuickLink[]>;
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
};

const HostLobbyToolsContext = createContext<HostLobbyTools | null>(null);
export const HostLobbyToolsProvider = HostLobbyToolsContext.Provider;

/** The host's lobby tools, or `null` when the host offers none. */
export const useHostLobbyTools = () => useContext(HostLobbyToolsContext);

/** Which work panels the host can serve. */
export function lobbyToolSections(tools: HostLobbyTools | null) {
  return {
    create: !!(tools?.CreateWorkItem || (tools?.createWorkItem && tools.projects)),
    wiki: !!(tools?.searchWiki || tools?.wikiFolders),
    links: !!tools?.quickLinks,
    department: !!tools?.departmentWork,
  };
}

/** Whether the host offers any work panel. */
export const hasLobbyTools = (tools: HostLobbyTools | null): boolean =>
  Object.values(lobbyToolSections(tools)).some(Boolean);
