import { Window } from "happy-dom";
import type { ReactNode } from "react";
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import type {
  HostBoardItem,
  HostBoardQuery,
  HostInboxFilter,
  HostInboxItem,
  HostLobbyTools,
  HostWorkItem,
  HostWorkItemDraft,
  HostWorkItemPatch,
} from "../../../host-lobby-tools";
import type { ToolSection } from "./lobby-tools-panel";

const window = new Window({ url: "https://space.test/" });

beforeAll(() => {
  Object.assign(globalThis, {
    window,
    document: window.document,
    HTMLElement: window.HTMLElement,
    HTMLFormElement: window.HTMLFormElement,
    HTMLInputElement: window.HTMLInputElement,
    DocumentFragment: window.DocumentFragment,
    Element: window.Element,
    NodeFilter: window.NodeFilter,
    Node: window.Node,
    MutationObserver: window.MutationObserver,
    getComputedStyle: window.getComputedStyle.bind(window),
    requestAnimationFrame: (callback: () => void) => setTimeout(callback, 0),
    cancelAnimationFrame: (id: number) => clearTimeout(id),
    IS_REACT_ACT_ENVIRONMENT: true,
    fetch: async () => new Response(null, { status: 503 }),
  });
  for (const name of ["navigator", "localStorage", "Event", "CustomEvent", "KeyboardEvent"] as const)
    Object.defineProperty(globalThis, name, { value: window[name], configurable: true });
});
beforeAll(async () => {
  await Promise.all([import("react-dom/client"), import("@tanstack/react-query"), import("./lobby-tools-panel")]);
}, 60_000);
afterAll(() => window.close());

const item = (ref: string, extra: Partial<HostWorkItem> = {}): HostWorkItem => ({
  id: ref,
  ref,
  name: `Item ${ref}`,
  projectName: "Gudang",
  stateName: null,
  stateGroup: "started",
  priority: "none",
  targetDate: null,
  href: `/acme/browse/${ref}/`,
  ...extra,
});

/** Host tools whose calls the test can read back. */
function fakeTools(overrides: Partial<HostLobbyTools> = {}) {
  const drafts: HostWorkItemDraft[] = [];
  const searches: string[] = [];
  const tools: HostLobbyTools = {
    account: "u-1",
    projects: async () => [
      { id: "p-wh", name: "Warehouse ops", identifier: "WH", department: "Warehouse" },
      { id: "p-fin", name: "Books", identifier: "FIN", department: "Finance" },
    ],
    members: async () => [{ id: "u-2", name: "Budi" }],
    createWorkItem: async (draft) => {
      drafts.push(draft);
      return item("WH-42", { name: draft.title });
    },
    searchWiki: async (query) => {
      searches.push(query);
      return query
        ? [
            {
              id: "m-1",
              title: "Forklift SOP",
              trail: "Warehouse / SOP",
              kind: "material",
              href: "/acme/wiki/materi/m-1",
            },
          ]
        : [{ id: "pg-1", title: "Shift handover", trail: null, kind: "page", href: "/acme/projects/p-wh/pages/pg-1" }];
    },
    departmentWork: async () => ({
      department: "Warehouse",
      items: [item("WH-1", { stateGroup: "unstarted", stateName: "Todo", targetDate: "2026-01-01" })],
    }),
    links: { wiki: "/acme/wiki" },
    ...overrides,
  };
  return { tools, drafts, searches };
}

async function render(tools: HostLobbyTools | null, children?: ReactNode) {
  const React = await import("react");
  const { act } = React;
  const { createRoot } = await import("react-dom/client");
  const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
  const { HostLobbyToolsProvider } = await import("../../../host-lobby-tools");
  const { LobbyToolsPanel } = await import("./lobby-tools-panel");
  const queries = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const container = window.document.createElement("div");
  window.document.body.append(container);
  const root = createRoot(container as unknown as Element);
  const settle = () => act(async () => new Promise((resolve) => setTimeout(resolve, 30)));
  await act(async () =>
    root.render(
      <QueryClientProvider client={queries}>
        <HostLobbyToolsProvider value={tools}>{children ?? <LobbyToolsPanel />}</HostLobbyToolsProvider>
      </QueryClientProvider>,
    ),
  );
  await settle();
  const view = container as unknown as HTMLElement;
  const button = (name: string) =>
    [...view.querySelectorAll<HTMLElement>("button")].find((b) => b.textContent?.includes(name));
  return {
    view,
    settle,
    button,
    /** The tools the work console lists. */
    launcher: () =>
      [...view.querySelectorAll('ul[aria-label="Work tools"] button span.font-semibold')].map((t) => t.textContent),
    click: async (el: Element | null | undefined) => {
      expect(el, "the element to click is on screen").toBeTruthy();
      await act(async () => (el as HTMLElement).click());
      await settle();
    },
    type: async (el: Element | null, value: string) => {
      expect(el).toBeTruthy();
      await act(async () => {
        // oxlint-disable-next-line typescript/unbound-method -- called with .call on the input
        const { set } = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")!;
        set!.call(el, value);
        el!.dispatchEvent(new window.Event("input", { bubbles: true }) as unknown as Event);
      });
      await settle();
    },
    unmount: () => act(async () => root.unmount()),
  };
}

async function panelFor(tool: ToolSection, tools: HostLobbyTools | null) {
  const { LobbyToolsPanel } = await import("./lobby-tools-panel");
  return render(tools, <LobbyToolsPanel tool={tool} />);
}

const waitForSearch = async (panel: Awaited<ReturnType<typeof render>>) => {
  await new Promise((resolve) => setTimeout(resolve, 350));
  await panel.settle();
};

describe("LobbyToolsPanel", () => {
  test("without host tools it says so and offers nothing", async () => {
    const panel = await render(null);
    expect(panel.view.textContent).toContain("Work tools are not available here.");
    expect(panel.launcher()).toEqual([]);
    await panel.unmount();
  });

  test("the work console lists only the tools the host serves, and opens one in place", async () => {
    const { tools } = fakeTools({ departmentWork: undefined, createWorkItem: undefined });
    const panel = await render(tools);
    expect(panel.launcher()).toEqual(["Screen", "Wiki library"]);

    const full = await render(fakeTools().tools);
    expect(full.launcher()).toEqual(["Screen", "New work item", "Wiki library", "Department work"]);
    await full.click(full.button("Department work"));
    expect(full.view.querySelector("h3")?.textContent).toBe("Department work");
    expect(full.view.querySelector('a[href="/acme/browse/WH-1/"]')).toBeTruthy();
    await full.click(full.button("Work tools"));
    expect(full.launcher()).toHaveLength(4);
    await panel.unmount();
    await full.unmount();
  });

  test("a tool the host does not serve is not available", async () => {
    const panel = await panelFor("links", fakeTools().tools);
    expect(panel.view.textContent).toContain("Work tools are not available here.");
    await panel.unmount();
  });

  test("the panel keeps the room's keys away while it is used", async () => {
    const panel = await panelFor("wiki", fakeTools().tools);
    const input = panel.view.querySelector('input[type="search"]');
    expect(input?.closest("[data-lobby-app]")).toBeTruthy();
    await panel.unmount();
  });

  test("creates a work item in the first project and links to it", async () => {
    const { tools, drafts } = fakeTools();
    const panel = await panelFor("create", tools);
    const submit = () => panel.click(panel.view.querySelector('button[type="submit"]'));

    await submit();
    expect(panel.view.querySelector('[role="alert"]')?.textContent).toBe("Give it a title.");
    expect(drafts).toEqual([]);

    await panel.type(panel.view.querySelector('input[placeholder="What needs doing?"]'), "  Recount flanges  ");
    await submit();
    // The host's first project is picked until the person picks another.
    expect(drafts).toEqual([{ projectId: "p-wh", title: "Recount flanges", priority: "none", assigneeId: null }]);
    const created = panel.view.querySelector('[role="status"] a');
    expect(created?.textContent).toBe("WH-42");
    expect(created?.getAttribute("href")).toBe("/acme/browse/WH-42/");
    expect(created?.getAttribute("target")).toBe("_blank");
    expect(panel.view.querySelector<HTMLInputElement>('input[placeholder="What needs doing?"]')?.value).toBe("");
    await panel.unmount();
  });

  test("a refusal from the host shows its message", async () => {
    const { tools } = fakeTools({
      createWorkItem: async () => {
        throw new Error("You can't add work items to this project.");
      },
    });
    const panel = await panelFor("create", tools);
    await panel.type(panel.view.querySelector('input[placeholder="What needs doing?"]'), "Anything");
    await panel.click(panel.view.querySelector('button[type="submit"]'));
    expect(panel.view.querySelector('[role="alert"]')?.textContent).toBe("You can't add work items to this project.");
    await panel.unmount();
  });

  test("the host's own create form replaces the simple one, and each work item it creates is linked", async () => {
    const { Button } = await import("../../../components/ui/button");
    const { tools } = fakeTools({
      createWorkItem: undefined,
      projects: undefined,
      CreateWorkItem: ({ onCreated }) => (
        <Button onClick={() => onCreated(item("WH-77", { name: "Full form item" }))}>Host form submit</Button>
      ),
    });
    const panel = await panelFor("create", tools);
    expect(panel.view.querySelector('input[placeholder="What needs doing?"]')).toBeNull();
    await panel.click(panel.button("Host form submit"));
    const created = panel.view.querySelector('[role="status"] a');
    expect(created?.textContent).toBe("WH-77");
    expect(panel.view.querySelector('[role="status"]')?.textContent).toContain("Full form item");
    await panel.unmount();
  });

  test("the wiki shows recent pages, then searches after two characters", async () => {
    const { tools, searches } = fakeTools();
    const panel = await panelFor("wiki", tools);
    expect(panel.view.textContent).toContain("Recently opened");
    expect(panel.view.textContent).toContain("Shift handover");
    await panel.type(panel.view.querySelector('input[type="search"]'), "f");
    await waitForSearch(panel);
    expect(searches).toEqual([""]);
    await panel.type(panel.view.querySelector('input[type="search"]'), "fork");
    await waitForSearch(panel);
    expect(searches).toEqual(["", "fork"]);
    // Without a host reader a page opens in the host, in a new tab.
    const found = () => [...panel.view.querySelectorAll("a")].find((a) => a.textContent?.includes("Forklift SOP"));
    // The answer is drawn a moment after the search is asked, longer on a busy machine.
    for (let i = 0; i < 50 && !found(); i++) await panel.settle();
    const result = found();
    expect(result?.getAttribute("href")).toBe("/acme/wiki/materi/m-1");
    expect(result?.getAttribute("target")).toBe("_blank");
    expect(panel.view.textContent).toContain("Warehouse / SOP");
    await panel.unmount();
  });

  test("the wiki library walks folders and reads a page in the panel with the host's reader", async () => {
    const opened: string[] = [];
    const { tools } = fakeTools({
      wikiFolders: async () => [
        { id: "f-wh", parentId: null, name: "Warehouse", emoji: "📦", count: 0 },
        { id: "f-sop", parentId: "f-wh", name: "SOP", emoji: null, count: 1 },
      ],
      wikiFolder: async (folderId) => {
        opened.push(folderId);
        return folderId === "f-sop"
          ? [
              {
                id: "m-9",
                title: "Loading dock rules",
                trail: "Warehouse / SOP",
                kind: "material",
                href: "/acme/wiki/materi/m-9",
              },
            ]
          : [];
      },
      WikiReader: ({ page }) => <p data-testid="reader">Reading {page.title}</p>,
    });
    const panel = await panelFor("wiki", tools);
    await panel.click(panel.button("Warehouse"));
    await panel.click(panel.button("SOP"));
    expect(opened).toEqual(["f-wh", "f-sop"]);
    const crumbs = [...panel.view.querySelectorAll('nav[aria-label="Folders"] button')].map((b) => b.textContent);
    // The folder you are in is the last step, not a button.
    expect(crumbs).toEqual(["Library", "Warehouse"]);
    expect(panel.view.querySelector('nav[aria-label="Folders"] [aria-current="page"]')?.textContent).toBe("SOP");

    await panel.click(panel.button("Loading dock rules"));
    expect(panel.view.querySelector('[data-testid="reader"]')?.textContent).toBe("Reading Loading dock rules");
    const newTab = [...panel.view.querySelectorAll("a")].find((a) => a.textContent?.includes("Open in a new tab"));
    expect(newTab?.getAttribute("href")).toBe("/acme/wiki/materi/m-9");
    // The reader's breadcrumbs lead back through the page's folders.
    const where = () =>
      [...panel.view.querySelectorAll('nav[aria-label="Where this page is"] button')].map((b) => b.textContent);
    expect(where()).toEqual(["Library", "Warehouse", "SOP"]);

    // Back returns to the folder it was opened from.
    await panel.click(panel.button("Back"));
    expect(panel.view.querySelector('[data-testid="reader"]')).toBeNull();
    expect(panel.view.querySelector('nav[aria-label="Folders"] [aria-current="page"]')?.textContent).toBe("SOP");

    // A crumb jumps to that folder; Library goes back to the front, where the page shows as read lately.
    await panel.click(panel.button("Loading dock rules"));
    await panel.click([...panel.view.querySelectorAll('nav[aria-label="Where this page is"] button')][1]);
    expect(panel.view.querySelector('nav[aria-label="Folders"] [aria-current="page"]')?.textContent).toBe("Warehouse");
    await panel.click(panel.button("Library"));
    expect(panel.view.textContent).toContain("Read here lately");
    expect(panel.button("Loading dock rules")).toBeTruthy();
    await panel.unmount();
    window.localStorage.clear();
  });

  test("department work lists items with state and due chips", async () => {
    const { tools } = fakeTools();
    const panel = await panelFor("department", tools);
    expect(panel.view.querySelector("h4")?.textContent).toBe("Warehouse");
    const row = panel.view.querySelector('a[href="/acme/browse/WH-1/"]');
    expect(row?.textContent).toContain("Todo");
    expect(row?.textContent).toMatch(/days late/);
    await panel.unmount();
  });
});

const boardItem = (ref: string, extra: Partial<HostBoardItem> = {}): HostBoardItem => ({
  ...item(ref),
  stateName: "Todo",
  stateGroup: "unstarted",
  projectId: "p-wh",
  stateId: "s-todo",
  assignees: [{ id: "u-1", name: "Ana" }],
  editable: true,
  ...extra,
});

/** Host tools with a work board whose queries and changes the test can read back. */
function boardTools(overrides: Partial<HostLobbyTools> = {}) {
  const queries: HostBoardQuery[] = [];
  const patches: { ref: string; patch: HostWorkItemPatch }[] = [];
  let items = [
    boardItem("WH-1", { priority: "high", targetDate: "2026-01-01" }),
    boardItem("WH-2", { stateGroup: "started", stateId: "s-doing", stateName: "Doing", editable: false }),
  ];
  const states = [
    { id: "s-todo", name: "Todo", group: "unstarted" as const, color: null },
    { id: "s-doing", name: "Doing", group: "started" as const, color: null },
    { id: "s-done", name: "Done", group: "completed" as const, color: null },
  ];
  const { tools } = fakeTools({
    hostName: "Space",
    boardItems: async (query) => {
      queries.push(query);
      return items;
    },
    workStates: async () => states,
    updateWorkItem: async (target, patch) => {
      patches.push({ ref: target.ref, patch });
      const state = states.find((s) => s.id === patch.stateId);
      const next = {
        ...target,
        ...(state ? { stateId: state.id, stateName: state.name, stateGroup: state.group } : {}),
        ...(patch.priority ? { priority: patch.priority } : {}),
      };
      items = items.map((other) => (other.id === next.id ? next : other));
      return next;
    },
    ...overrides,
  });
  return { tools, queries, patches };
}

/** The refs in each board column, by the column's label. */
const columnsOf = (view: HTMLElement) =>
  Object.fromEntries(
    [...view.querySelectorAll('[aria-label="Board"] section')].map((section) => [
      section.querySelector("h4 span.truncate")?.textContent,
      [...section.querySelectorAll("li span.font-mono")].map((el) => el.textContent),
    ]),
  );

/** Drags the first card onto the `column`th column, as a browser would (dragstart, dragover, drop). */
async function dragFirstCard(panel: Awaited<ReturnType<typeof render>>, column: number) {
  const { act } = await import("react");
  const fire = async (target: Element, type: string) => {
    const event = new window.Event(type, { bubbles: true, cancelable: true });
    Object.defineProperty(event, "dataTransfer", { value: { setData: () => undefined, effectAllowed: "" } });
    await act(async () => target.dispatchEvent(event as unknown as Event));
  };
  const card = panel.view.querySelector('[aria-label="Board"] li')!;
  const target = [...panel.view.querySelectorAll('[aria-label="Board"] section')][column]!;
  await fire(card, "dragstart");
  await fire(target, "dragover");
  await fire(target, "drop");
  await panel.settle();
}

describe("work board", () => {
  test("is listed first when the host serves it", async () => {
    const panel = await render(boardTools().tools);
    expect(panel.launcher()).toEqual(["Screen", "Work board", "New work item", "Wiki library", "Department work"]);
    await panel.unmount();
  });

  test("shows the person's open work in columns by state group", async () => {
    const { tools, queries } = boardTools();
    const panel = await panelFor("board", tools);
    expect(queries[0]).toEqual({ projectId: null, mine: true, closed: false });
    expect(columnsOf(panel.view)).toEqual({ Backlog: [], "To do": ["WH-1"], "In progress": ["WH-2"] });
    expect(panel.view.textContent).toContain("High");
    expect(panel.view.textContent).toContain("Gudang · Ana");
    // Only items the host lets the person change get the move menu, and only they drag.
    expect(panel.view.querySelector('[aria-label="Move or change WH-1"]')).toBeTruthy();
    expect(panel.view.querySelector('[aria-label="Move or change WH-2"]')).toBeNull();
    const cards = [...panel.view.querySelectorAll('[aria-label="Board"] li')];
    expect(cards.map((li) => li.getAttribute("draggable"))).toEqual(["true", "false"]);
    expect(panel.view.querySelector('[aria-label="Board"]')?.closest("[data-lobby-app]")).toBeTruthy();
    await panel.unmount();
  });

  test("dragging a card to another column moves it through the host", async () => {
    const { tools, patches } = boardTools();
    const panel = await panelFor("board", tools);
    await dragFirstCard(panel, 2);
    expect(patches).toEqual([{ ref: "WH-1", patch: { stateId: "s-doing" } }]);
    // Dated work first in a column.
    expect(columnsOf(panel.view)["In progress"]).toEqual(["WH-1", "WH-2"]);
    await panel.unmount();
  });

  test("a move the host holds back says so, and a refusal shows the host's message", async () => {
    const held = boardTools({ updateWorkItem: async (target) => target });
    const panel = await panelFor("board", held.tools);
    await dragFirstCard(panel, 2);
    expect(panel.view.querySelector('[role="status"]')?.textContent).toContain("WH-1 stays in Todo");
    expect(columnsOf(panel.view)["To do"]).toEqual(["WH-1"]);
    await panel.unmount();

    const refused = boardTools({
      updateWorkItem: async () => {
        throw new Error("Only the assignee can move this.");
      },
    });
    const again = await panelFor("board", refused.tools);
    await dragFirstCard(again, 2);
    expect(again.view.querySelector('[role="alert"]')?.textContent).toBe("Only the assignee can move this.");
    expect(columnsOf(again.view)["To do"]).toEqual(["WH-1"]);
    await again.unmount();
  });

  test("filters ask the host again; the list view groups rows under each state", async () => {
    const { tools, queries } = boardTools();
    const panel = await panelFor("board", tools);
    await panel.click(panel.view.querySelector('[role="switch"]'));
    expect(queries.at(-1)).toEqual({ projectId: null, mine: false, closed: false });
    await panel.click([...panel.view.querySelectorAll('[role="radio"]')].find((r) => r.textContent === "List"));
    expect(panel.view.querySelector('[aria-label="Board"]')).toBeNull();
    const sections = [...panel.view.querySelectorAll("section")].map((s) => s.getAttribute("aria-label"));
    expect(sections).toEqual(["To do, 1", "In progress, 1"]);
    await panel.unmount();
  });

  test("opening a card mounts the host's own work item view, which can refresh and close it", async () => {
    const { Button } = await import("../../../components/ui/button");
    const shown: string[] = [];
    const { tools, queries } = boardTools({
      WorkItemDetail: ({ item, onChanged, onClose }) => {
        shown.push(item.ref);
        return (
          <div data-testid="detail">
            Host view of {item.ref}
            <Button onClick={onChanged}>Host saved</Button>
            <Button onClick={onClose}>Host close</Button>
          </div>
        );
      },
    });
    const panel = await panelFor("board", tools);
    await panel.click(panel.button("Item WH-1"));
    expect(panel.view.querySelector('[data-testid="detail"]')?.textContent).toContain("Host view of WH-1");
    const back = [...panel.view.querySelectorAll("a")].find((a) => a.textContent?.includes("Open in Space"));
    expect(back?.getAttribute("href")).toBe("/acme/browse/WH-1/");
    const before = queries.length;
    await panel.click(panel.button("Host saved"));
    expect(queries.length).toBeGreaterThan(before);
    await panel.click(panel.button("Host close"));
    expect(panel.view.querySelector('[data-testid="detail"]')).toBeNull();
    expect(columnsOf(panel.view)["To do"]).toEqual(["WH-1"]);
    expect(shown[0]).toBe("WH-1");
    await panel.unmount();
  });

  test("without the host's view a simple one shows, read-only when the item is not the person's to change", async () => {
    const { tools } = boardTools();
    const panel = await panelFor("board", tools);
    await panel.click(panel.button("Item WH-2"));
    expect(panel.view.querySelector("article h4")?.textContent).toBe("Item WH-2");
    expect(panel.view.textContent).toContain("Ana");
    expect(panel.view.textContent).toContain("You can look at this work item but not change it here.");
    await panel.click(panel.button("Board"));
    expect(panel.view.querySelector('[aria-label="Board"]')).toBeTruthy();
    await panel.unmount();
  });
});

describe("board panels", () => {
  test("my work lists the feed's items, most urgent first", async () => {
    const { boardFeed } = await import("./board-feed");
    const { MyWorkPanel } = await import("./board-panels");
    boardFeed.setSources("panel-test", {
      myWork: async () => [item("WH-2", { targetDate: null }), item("WH-3", { targetDate: "2026-01-02" })],
    });
    const panel = await render(fakeTools().tools, <MyWorkPanel />);
    await panel.settle();
    const refs = [...panel.view.querySelectorAll("li a span.font-mono")].map((el) => el.textContent);
    expect(refs).toEqual(["WH-3", "WH-2"]);
    await panel.unmount();
    boardFeed.setSources(null, {});
  });

  test("stickies use the host's own widget when there is one", async () => {
    const { HostWidgetsProvider } = await import("../../../host-widgets");
    const { StickiesPanel } = await import("./board-panels");
    const panel = await render(
      fakeTools().tools,
      <HostWidgetsProvider value={{ "host:my_stickies": { label: "Stickies", body: <p>Host stickies editor</p> } }}>
        <StickiesPanel />
      </HostWidgetsProvider>,
    );
    expect(panel.view.textContent).toContain("Host stickies editor");
    await panel.unmount();
  });

  test("without a source a board says it is not connected", async () => {
    const { QuickLinksPanel } = await import("./board-panels");
    const panel = await render(null, <QuickLinksPanel />);
    expect(panel.view.textContent).toContain("Quick links are not connected here.");
    await panel.unmount();
  });

  describe("Inbox", () => {
    const mail = (id: string, extra: Partial<HostInboxItem> = {}): HostInboxItem => ({
      id,
      actor: { name: "Ana Budi", avatar: null },
      text: `commented on ${id}`,
      subject: "WH-1 Recount flanges",
      projectName: "Gudang",
      at: new Date().toISOString(),
      read: false,
      mention: false,
      snoozedUntil: null,
      href: `/acme/notifications/${id}`,
      ...extra,
    });

    function inboxTools() {
      const calls = {
        filters: [] as HostInboxFilter[],
        read: [] as [string[], boolean][],
        all: 0,
        archived: [] as string[],
      };
      let rows = [mail("n-1", { read: true }), mail("n-2"), mail("n-3", { mention: true })];
      const tools = fakeTools({
        inbox: async (filter) => {
          calls.filters.push(filter);
          return rows.filter((r) => (filter === "unread" ? !r.read : filter === "mentions" ? r.mention : true));
        },
        inboxCount: async () => ({ unread: rows.filter((r) => !r.read).length, mentions: 1 }),
        markInboxRead: async (ids, read) => {
          calls.read.push([[...ids], read]);
          rows = rows.map((r) => (ids.includes(r.id) ? { ...r, read } : r));
        },
        markAllInboxRead: async () => {
          calls.all++;
          rows = rows.map((r) => ({ ...r, read: true }));
        },
        archiveInboxItem: async (id) => {
          calls.archived.push(id);
          rows = rows.filter((r) => r.id !== id);
        },
        links: { inbox: "/acme/notifications/" },
      }).tools;
      return { tools, calls };
    }

    test("is a work tool only when the host serves an inbox", async () => {
      const without = await render(fakeTools().tools);
      expect(without.launcher()).not.toContain("Inbox");
      const { tools } = inboxTools();
      const withInbox = await render(tools);
      expect(withInbox.launcher()).toContain("Inbox");
      await without.unmount();
      await withInbox.unmount();
    });

    test("lists unread first, filters, and keeps the room's keys away", async () => {
      const { tools, calls } = inboxTools();
      const panel = await panelFor("inbox", tools);
      const rows = () =>
        [...panel.view.querySelectorAll('ul[aria-label="Inbox items"] li')].map((li) => li.textContent);
      expect(rows()).toHaveLength(3);
      expect(rows()[2]).toContain("commented on n-1");
      expect(rows()[0]).toContain("Ana Budi");
      expect(panel.view.closest("[data-lobby-app]") ?? panel.view.querySelector("[data-lobby-app]")).toBeTruthy();
      await panel.click(panel.button("Mentions"));
      expect(calls.filters.at(-1)).toBe("mentions");
      expect(rows()).toHaveLength(1);
      await panel.unmount();
    });

    test("opening an item shows it in the panel, marks it read and links to the host", async () => {
      const { tools, calls } = inboxTools();
      const panel = await panelFor("inbox", tools);
      await panel.click(panel.button("commented on n-2"));
      expect(calls.read).toEqual([[["n-2"], true]]);
      expect(panel.view.querySelector('article[aria-label="Inbox item"]')?.textContent).toContain("commented on n-2");
      expect(panel.view.querySelector('a[href="/acme/notifications/n-2"]')?.getAttribute("target")).toBe("_blank");
      await panel.click(panel.button("Mark unread"));
      expect(calls.read.at(-1)).toEqual([["n-2"], false]);
      await panel.click(panel.button("Archive"));
      expect(calls.archived).toEqual(["n-2"]);
      expect(panel.view.querySelector('article[aria-label="Inbox item"]')).toBeNull();
      await panel.unmount();
    });

    test("mark all read goes through the host", async () => {
      const { tools, calls } = inboxTools();
      const panel = await panelFor("inbox", tools);
      await panel.click(panel.button("Mark all read"));
      expect(calls.all).toBe(1);
      await panel.unmount();
    });

    test("a refusal from the host shows as an alert", async () => {
      const { tools } = inboxTools();
      tools.markAllInboxRead = async () => {
        throw new Error("Not allowed.");
      };
      const panel = await panelFor("inbox", tools);
      await panel.click(panel.button("Mark all read"));
      expect(panel.view.querySelector('[role="alert"]')?.textContent).toBe("Not allowed.");
      await panel.unmount();
    });
  });
});

describe("Go to", () => {
  test("lists the host's pages, opens panels in place and the rest in a new tab, and searches", async () => {
    const { LobbyOpenersContext } = await import("../lobby-openers");
    const { LobbyToolsPanel } = await import("./lobby-tools-panel");
    const opened: string[] = [];
    const openers = {
      openPath: (path: string) => opened.push(path),
      openTool: (tool: string) => opened.push(tool),
      openPanel: (panel: string) => opened.push(panel),
      openPage: (href: string) => opened.push(href),
      goToRoom: (room: string) => opened.push(room),
      close: () => undefined,
      room: null,
      messages: false,
    };
    const { tools } = fakeTools({
      destinations: [
        { id: "wiki", label: "Wiki", group: "Workspace", href: "/acme/wiki/", panel: "wiki" },
        { id: "kpi", label: "KPI", group: "Workspace", href: "/acme/kinerja/" },
        { id: "god", label: "God Mode", group: "Workspace", href: "/god-mode/", newTab: true },
        { id: "wh", label: "Trashbin", group: "Night shift", href: "/acme/settings/projects/wh/trash/", folded: true },
      ],
    });
    const panel = await render(
      tools,
      <LobbyOpenersContext.Provider value={openers}>
        <LobbyToolsPanel tool="goto" />
      </LobbyOpenersContext.Provider>,
    );
    const row = (id: string) => panel.view.querySelector(`[data-go-to="host:${id}"]`);
    await panel.click(row("wiki"));
    await panel.click(panel.button("Item shop"));
    await panel.click(row("kpi"));
    expect(opened).toEqual(["wiki", "/collection/shop", "/acme/kinerja/"]);
    expect(row("god")?.getAttribute("href")).toBe("/god-mode/");
    expect(row("god")?.getAttribute("target")).toBe("_blank");
    expect(row("wh")).toBeNull();
    await panel.click(panel.button("Night shift"));
    expect(row("wh")).toBeTruthy();
    await panel.type(panel.view.querySelector("input"), "trash");
    expect(panel.view.querySelectorAll("[data-go-to]")).toHaveLength(1);
    await panel.type(panel.view.querySelector("input"), "qqqq");
    expect(panel.view.querySelector('[role="status"]')?.textContent).toContain("qqqq");
    await panel.unmount();
  });
});
