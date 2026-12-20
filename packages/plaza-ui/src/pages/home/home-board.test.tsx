import type { HomeBoard, HomeFeed } from "@plaza/contracts";
import { Window } from "happy-dom";
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vite-plus/test";

const window = new Window({ url: "https://space.test/" });

let features: string[] = ["arena", "games", "sap-lab", "focus", "lobby", "display", "profiles"];
let stored: HomeBoard = { tiles: [] };
let version = 0;
let puts: HomeBoard[] = [];
let failHome = false;

const kanban = {
  columns: [
    { group: "backlog", total: 0, items: [] },
    {
      group: "unstarted",
      total: 1,
      items: [{ ref: "PP-7", name: "Check flange stock", priority: "high", project_name: "Gudang", target_date: null }],
    },
    { group: "started", total: 0, items: [] },
    { group: "completed", total: 0, items: [] },
  ],
};

const feed = (): HomeFeed => ({
  board: stored,
  version,
  generated_at: new Date().toISOString(),
  tiles: Object.fromEntries(
    stored.tiles
      .filter((t) => t.widget === "kanban")
      .map((t) => [t.id, { status: "ok", as_of: new Date().toISOString(), stale: false, data: kanban }]),
  ),
});

beforeAll(() => {
  Object.assign(globalThis, {
    window,
    document: window.document,
    HTMLElement: window.HTMLElement,
    HTMLFormElement: window.HTMLFormElement,
    DocumentFragment: window.DocumentFragment,
    Element: window.Element,
    NodeFilter: window.NodeFilter,
    Node: window.Node,
    MutationObserver: window.MutationObserver,
    getComputedStyle: window.getComputedStyle.bind(window),
    requestAnimationFrame: (callback: () => void) => setTimeout(callback, 0),
    cancelAnimationFrame: (id: number) => clearTimeout(id),
    IS_REACT_ACT_ENVIRONMENT: true,
    fetch: async (url: string, init: RequestInit = {}) => {
      if (url.endsWith("/me"))
        return Response.json({
          sub: "u-1",
          email: "ana@paradise.test",
          name: "Ana Wulandari",
          avatar_url: null,
          role: "member",
          features,
        });
      if (url.endsWith("/boards/home") && failHome) return new Response(null, { status: 503 });
      if (url.endsWith("/boards/home") && init.method === "PUT") {
        stored = JSON.parse(init.body as string) as HomeBoard;
        puts.push(stored);
        version += 1;
        return Response.json({ board: stored, version });
      }
      if (url.endsWith("/boards/home")) return Response.json(feed());
      return new Response(null, { status: 503 });
    },
  });
  for (const name of ["navigator", "localStorage", "Event", "CustomEvent", "KeyboardEvent"] as const)
    Object.defineProperty(globalThis, name, { value: window[name], configurable: true });
});
beforeAll(async () => {
  await Promise.all([import("react-dom/client"), import("react-router"), import("../../index")]);
}, 60_000);
afterAll(() => window.close());
beforeEach(() => {
  features = ["arena", "games", "sap-lab", "focus", "lobby", "display", "profiles"];
  stored = { tiles: [{ id: "kanban", widget: "kanban", x: 0, y: 0, w: 4, h: 2, options: {} }] };
  version = 1;
  puts = [];
  failHome = false;
});

const settle = async () => {
  const { act } = await import("react");
  await act(async () => new Promise((resolve) => setTimeout(resolve, 80)));
};

const button = (root: ParentNode, text: string) =>
  [...root.querySelectorAll("button")].find((b) => b.textContent?.trim() === text) as HTMLButtonElement | undefined;
const click = async (element: Element | undefined) => {
  const { act } = await import("react");
  expect(element).toBeTruthy();
  await act(async () => (element as HTMLElement).click());
  await settle();
};

type BoardProps = Partial<import("../../plaza-home-board").PlazaHomeBoardProps>;

/** Space's home stand-in: the board with Space's widgets as plain stubs, mounted in a router. */
async function renderBoard(props: BoardProps = {}) {
  const React = await import("react");
  const { act } = React;
  const { createRoot } = await import("react-dom/client");
  const { MemoryRouter } = await import("react-router");
  const { PlazaHomeBoard } = await import("../../index");
  const container = window.document.createElement("div");
  window.document.body.append(container);
  const root = createRoot(container as unknown as Element);
  const draw = (next: BoardProps) =>
    act(async () => {
      root.render(
        <MemoryRouter initialEntries={["/acme/"]}>
          <PlazaHomeBoard basePath="/acme/plaza/" workspaceSlug="acme" getToken={async () => "t"} {...next} />
        </MemoryRouter>,
      );
    });
  await draw(props);
  await settle();
  return {
    container: container as unknown as Element,
    rerender: async (next: BoardProps) => {
      await draw(next);
      await settle();
    },
    unmount: () => act(async () => root.unmount()),
  };
}

const HOSTS = {
  "host:my_stickies": {
    label: "Stiker",
    actions: <button type="button">Tambah stiker</button>,
    body: <p>Beli flange</p>,
  },
  "host:recents": { label: "Terbaru", body: <p>PP-9 Weld map</p> },
} as const;

const cell = (root: Element, id: string) => root.querySelector(`[data-tile="${id}"]`) as unknown as HTMLElement | null;
const sheetRow = (label: string) =>
  [...window.document.querySelectorAll('[aria-label="Widgets"] li')].find(
    (li) => li.querySelector("label span")?.textContent === label,
  ) as unknown as Element | undefined;

describe("Home board", () => {
  test("shows your saved board, with kanban cards linking into Space and Plaza links under the base path", async () => {
    stored = {
      tiles: [
        { id: "kanban", widget: "kanban", x: 0, y: 0, w: 4, h: 2, options: {} },
        { id: "lobby", widget: "lobby", x: 0, y: 2, w: 2, h: 2, options: {} },
      ],
    };
    const { container, unmount } = await renderBoard();
    expect(container.querySelector("h1")).toBeNull();
    expect(container.textContent).toContain("Check flange stock");
    const links = [...container.querySelectorAll("a")].map((a) => a.getAttribute("href") ?? "");
    expect(links).toContain("/acme/browse/PP-7/");
    expect(links.filter((href) => href.startsWith("/acme/plaza/"))).not.toHaveLength(0);
    expect(links.filter((href) => href.startsWith("/plaza"))).toEqual([]);
    await unmount();
  });

  test("the tiles of a switched-off feature leave no hole: the rest pack into it", async () => {
    const { DEFAULT_HOME } = await import("@plaza/contracts");
    stored = DEFAULT_HOME;
    const { container, unmount } = await renderBoard();
    expect(cell(container, "radio")).toBeNull();
    expect([cell(container, "games")?.style.gridColumn, cell(container, "games")?.style.gridRow]).toEqual([
      "1 / span 1",
      "3 / span 1",
    ]);
    expect([cell(container, "kanban")?.style.gridColumn, cell(container, "kanban")?.style.gridRow]).toEqual([
      "1 / span 4",
      "4 / span 2",
    ]);
    await unmount();
  });

  test("a new person's Home has Space's switched-on widgets on top, with the host's label, actions and body", async () => {
    stored = { tiles: [] };
    version = 0;
    const { container, unmount } = await renderBoard({
      hostWidgets: HOSTS,
      hostEnabled: ["host:needs_attention", "host:my_stickies", "host:recents"],
    });
    const stickies = cell(container, "host:my_stickies");
    expect(stickies?.style.gridRow).toBe("1 / span 2");
    expect(stickies?.textContent).toContain("Stiker");
    expect(stickies?.textContent).toContain("Tambah stiker");
    expect(stickies?.textContent).toContain("Beli flange");
    expect(cell(container, "host:recents")?.style.gridRow).toBe("3 / span 2");
    // The host gave no renderer for Needs attention, so it isn't drawn.
    expect(cell(container, "host:needs_attention")).toBeNull();
    expect(cell(container, "stats")?.style.gridRow).toBe("5 / span 2");
    await unmount();
  });

  test("a saved Plaza-only board gets Space's widgets on top, and saving records that it saw them", async () => {
    const { container, unmount } = await renderBoard({ hostWidgets: HOSTS, hostEnabled: ["host:recents"] });
    expect(cell(container, "host:recents")?.style.gridRow).toBe("1 / span 2");
    expect(cell(container, "kanban")?.style.gridRow).toBe("3 / span 2");
    expect(puts).toEqual([]);
    await click(button(container, "Customize"));
    await click(button(container, "Done"));
    expect(puts.at(-1)).toEqual({
      tiles: [
        { id: "host:recents", widget: "host:recents", x: 0, y: 0, w: 4, h: 2, options: {} },
        { id: "kanban", widget: "kanban", x: 0, y: 2, w: 4, h: 2, options: {} },
      ],
      seen_hosts: ["host:my_stickies", "host:recents"],
    });
    await unmount();
  });

  test("hiding a tile keeps its place; outside Customize the rest close up, and showing it puts it back", async () => {
    stored = {
      tiles: [
        { id: "a", widget: "clock", x: 0, y: 0, w: 2, h: 1, options: {} },
        { id: "b", widget: "kanban", x: 0, y: 1, w: 4, h: 2, options: {} },
      ],
    };
    const { container, unmount } = await renderBoard();
    await click(button(container, "Customize"));
    await click(container.querySelector('[aria-label="Hide Clock"]') ?? undefined);
    expect(cell(container, "a")?.textContent).toContain("Hidden");
    await click(button(container, "Done"));
    expect(puts.at(-1)?.tiles[0]).toMatchObject({ id: "a", hidden: true, x: 0, y: 0 });
    expect(cell(container, "a")).toBeNull();
    expect(cell(container, "b")?.style.gridRow).toBe("1 / span 2");

    await click(button(container, "Customize"));
    expect(cell(container, "b")?.style.gridRow).toBe("2 / span 2");
    await click(button(container, "Widgets"));
    const clock = sheetRow("Clock");
    expect(clock?.querySelector('[role="switch"]')?.getAttribute("aria-checked")).toBe("false");
    await click(clock?.querySelector('[role="switch"]') ?? undefined);
    await click(button(container, "Done"));
    expect(puts.at(-1)?.tiles[0]).toMatchObject({ id: "a", widget: "clock", x: 0, y: 0, w: 2, h: 1 });
    expect(puts.at(-1)?.tiles[0]).not.toHaveProperty("hidden");
    await unmount();
  });

  test("the Widgets sheet lists every widget that is on, switches one on and sizes it", async () => {
    const { container, unmount } = await renderBoard({ hostWidgets: HOSTS, hostEnabled: [] });
    await click(button(container, "Customize"));
    await click(button(container, "Widgets"));
    const names = [...window.document.querySelectorAll('[aria-label="Widgets"] li label span:first-child')].map(
      (span) => span.textContent,
    );
    const groups = [...window.document.querySelectorAll("section[aria-label] h3")].map((h) => h.textContent);
    expect(groups).toEqual(["Space", "Plaza"]);
    const plaza = window.document.querySelector('section[aria-label="Plaza"] li label span');
    expect(plaza?.textContent).toBe("Kanban");
    expect(names).toEqual(expect.arrayContaining(["Clock", "Stiker", "Terbaru"]));
    expect(names).not.toContain("Radio");
    expect(names).not.toContain("Company logo");
    expect(names).not.toContain("Needs attention");
    const search = window.document.querySelector('input[aria-label="Search widgets"]') as unknown as HTMLInputElement;
    const { act } = await import("react");
    await act(async () => {
      // React only sees a typed value through the prototype's setter.
      // oxlint-disable-next-line typescript/unbound-method -- called with .call on the input
      const { set } = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")!;
      set!.call(search, "stik");
      search.dispatchEvent(new window.Event("input", { bubbles: true }) as unknown as Event);
    });
    expect(
      [...window.document.querySelectorAll('[aria-label="Widgets"] li label span:first-child')].map(
        (s) => s.textContent,
      ),
    ).toEqual(["Stiker"]);
    await click(sheetRow("Stiker")?.querySelector('[role="switch"]') ?? undefined);
    // Added at its default 4x2; the width stepper takes it to 2 columns, one cell a click.
    const narrower = () => sheetRow("Stiker")?.querySelector('button[aria-label="Narrower Stiker"]') ?? undefined;
    const width = () => sheetRow("Stiker")?.querySelector('[role="spinbutton"][aria-label^="Stiker width"]');
    expect(width()?.getAttribute("aria-valuenow")).toBe("4");
    expect(width()?.getAttribute("aria-valuemin")).toBe("2");
    await click(narrower());
    expect(width()?.getAttribute("aria-valuenow")).toBe("3");
    await click(narrower());
    // Its minimum is 2 columns: the button goes off there.
    expect((narrower() as HTMLButtonElement | undefined)?.disabled).toBe(true);
    await click(button(container, "Done"));
    expect(puts.at(-1)?.tiles.map((t) => [t.widget, t.x, t.y, t.w, t.h])).toEqual([
      ["kanban", 0, 0, 4, 2],
      ["host:my_stickies", 0, 2, 2, 2],
    ]);
    await unmount();
  });

  test("arrow keys move a widget while customizing, and Cancel throws the change away", async () => {
    stored = {
      tiles: [
        { id: "a", widget: "clock", x: 0, y: 0, w: 2, h: 1, options: {} },
        { id: "b", widget: "kanban", x: 0, y: 1, w: 4, h: 2, options: {} },
      ],
    };
    const { act } = await import("react");
    const { container, unmount } = await renderBoard();
    await click(button(container, "Customize"));
    const clock = cell(container, "a")!;
    await act(async () => {
      clock.dispatchEvent(
        new window.KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }) as unknown as Event,
      );
    });
    expect(clock.style.gridColumn).toBe("2 / span 2");
    await click(button(container, "Cancel"));
    expect(puts).toEqual([]);
    expect(cell(container, "a")?.style.gridColumn).toBe("1 / span 2");
    await unmount();
  });

  test("Shift and arrows resize a widget to any size in its range, one cell at a time", async () => {
    stored = {
      tiles: [
        { id: "a", widget: "clock", x: 0, y: 0, w: 2, h: 1, options: {} },
        { id: "b", widget: "kanban", x: 0, y: 1, w: 4, h: 2, options: {} },
      ],
    };
    const { act } = await import("react");
    const { container, unmount } = await renderBoard();
    await click(button(container, "Customize"));
    const key = (target: HTMLElement, init: { key: string; shiftKey?: boolean }) =>
      act(async () => {
        target.dispatchEvent(new window.KeyboardEvent("keydown", { ...init, bubbles: true }) as unknown as Event);
      });
    await key(cell(container, "a")!, { key: "ArrowRight", shiftKey: true });
    expect(cell(container, "a")?.style.gridColumn).toBe("1 / span 3");
    expect(cell(container, "a")?.dataset.size).toBe("wide");
    expect(cell(container, "a")?.style.getPropertyValue("--tw")).toBe("3");
    await key(cell(container, "a")!, { key: "ArrowDown", shiftKey: true });
    expect(cell(container, "a")?.style.gridRow).toBe("1 / span 2");
    expect(cell(container, "a")?.dataset.size).toBe("large");
    // The kanban below was pushed down, not overlapped.
    expect(cell(container, "b")?.style.gridRow).toBe("3 / span 2");
    expect(cell(container, "a")?.querySelector(".sb-edge-x")).toBeTruthy();
    expect(cell(container, "a")?.querySelector(".sb-edge-y")).toBeTruthy();
    await click(button(container, "Done"));
    expect(puts.at(-1)?.tiles.map((t) => [t.id, t.x, t.y, t.w, t.h])).toEqual([
      ["a", 0, 0, 3, 2],
      ["b", 0, 2, 4, 2],
    ]);
    await unmount();
  });

  test("Tidy closes the gaps in a board and says when there are none", async () => {
    stored = {
      tiles: [
        { id: "a", widget: "clock", x: 0, y: 0, w: 2, h: 1, options: {} },
        { id: "w", widget: "weather", x: 3, y: 0, w: 1, h: 1, options: {} },
      ],
    };
    const { container, unmount } = await renderBoard();
    await click(button(container, "Customize"));
    expect(cell(container, "w")?.style.gridColumn).toBe("4 / span 1");
    await click(button(container, "Tidy"));
    expect(cell(container, "w")?.style.gridColumn).toBe("3 / span 1");
    await click(button(container, "Tidy"));
    expect(container.querySelector('[role="status"]')?.textContent).toMatch(/Already tidy/);
    await unmount();
  });

  test("the host's own Customize button drives it, and Done hands control back", async () => {
    const changes: boolean[] = [];
    const props: BoardProps = { customizing: false, onCustomizingChange: (value) => changes.push(value) };
    const { container, rerender, unmount } = await renderBoard(props);
    expect(button(container, "Customize")).toBeUndefined();
    expect(container.querySelector("header")).toBeNull();
    await rerender({ ...props, customizing: true });
    expect(button(container, "Done")).toBeTruthy();
    await click(button(container, "Done"));
    expect(changes).toEqual([false]);
    expect(button(container, "Done")).toBeUndefined();
    await unmount();
  });

  test("when Home can't load, the host's fallback shows instead", async () => {
    failHome = true;
    const { container, unmount } = await renderBoard({ fallback: <p>Space widgets</p> });
    await settle();
    expect(container.textContent).toContain("Space widgets");
    await unmount();
  });
});

describe("the Display's widget catalog", () => {
  async function catalog(hostWidgets: import("../../host-widgets").HostWidgets, roomBoard: boolean) {
    const React = await import("react");
    const { act } = React;
    const { createRoot } = await import("react-dom/client");
    const { MemoryRouter } = await import("react-router");
    const { PlazaRoot } = await import("../../plaza-app");
    const { HostWidgetsProvider } = await import("../../host-widgets");
    const { CatalogSheet } = await import("../../standby/catalog-sheet");
    const container = window.document.createElement("div");
    window.document.body.append(container);
    const root = createRoot(container as unknown as Element);
    await act(async () => {
      root.render(
        <MemoryRouter>
          <PlazaRoot
            getToken={async () => "t"}
            location={{ basePath: "/acme/plaza", workspaceSlug: "acme", mode: "app" }}
          >
            <HostWidgetsProvider value={hostWidgets}>
              <CatalogSheet
                open
                onOpenChange={() => {}}
                surface="display"
                allow={(def) => !roomBoard || def.roomSafe}
                onPick={() => {}}
              />
            </HostWidgetsProvider>
          </PlazaRoot>
        </MemoryRouter>,
      );
    });
    await settle();
    const groups = [...window.document.querySelectorAll("section[aria-label] h3")].map((h) => h.textContent);
    const names = [...window.document.querySelectorAll('section[aria-label="Space"] li span.text-14')].map((n) =>
      n.textContent?.replace("On your board", ""),
    );
    await act(async () => root.unmount());
    return { groups, names };
  }

  test("offers Space's features on a personal board opened in Space, and none on a paired screen or a room board", async () => {
    expect(await catalog(HOSTS, false)).toEqual({ groups: ["Space", "Plaza"], names: ["Terbaru", "Stiker"] });
    expect((await catalog({}, false)).groups).toEqual(["Plaza"]);
    expect((await catalog(HOSTS, true)).groups).toEqual(["Plaza"]);
  });
});
