import { Window } from "happy-dom";
import type { ReactNode } from "react";
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import type { HostLobbyTools, HostWorkItem, HostWorkItemDraft } from "../../../host-lobby-tools";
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
    expect(panel.launcher()).toEqual(["Wiki library"]);

    const full = await render(fakeTools().tools);
    expect(full.launcher()).toEqual(["New work item", "Wiki library", "Department work"]);
    await full.click(full.button("Department work"));
    expect(full.view.querySelector("h3")?.textContent).toBe("Department work");
    expect(full.view.querySelector('a[href="/acme/browse/WH-1/"]')).toBeTruthy();
    await full.click(full.button("Work tools"));
    expect(full.launcher()).toHaveLength(3);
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
    const result = [...panel.view.querySelectorAll("a")].find((a) => a.textContent?.includes("Forklift SOP"));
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
    expect(crumbs).toEqual(["Library", "Warehouse", "SOP"]);

    await panel.click(panel.button("Loading dock rules"));
    expect(panel.view.querySelector('[data-testid="reader"]')?.textContent).toBe("Reading Loading dock rules");
    const newTab = [...panel.view.querySelectorAll("a")].find((a) => a.textContent?.includes("Open in a new tab"));
    expect(newTab?.getAttribute("href")).toBe("/acme/wiki/materi/m-9");

    await panel.click(panel.button("Library"));
    expect(panel.view.querySelector('[data-testid="reader"]')).toBeNull();
    expect(panel.button("Loading dock rules")).toBeTruthy();
    await panel.unmount();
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
});
