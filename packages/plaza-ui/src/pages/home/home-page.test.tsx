import type { HomeBoard, HomeFeed } from "@plaza/contracts";
import { Window } from "happy-dom";
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vite-plus/test";

const window = new Window({ url: "https://space.test/" });

let features: string[] = ["arena", "games", "sap-lab", "focus", "notes", "lobby", "display", "profiles"];
let stored: HomeBoard = { tiles: [] };
let version = 0;
let puts: HomeBoard[] = [];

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
  features = ["arena", "games", "sap-lab", "focus", "notes", "lobby", "display", "profiles"];
  stored = { tiles: [{ id: "kanban", widget: "kanban", x: 0, y: 0, w: 4, h: 2, options: {} }] };
  version = 1;
  puts = [];
});

const settle = async () => {
  const { act } = await import("react");
  await act(async () => new Promise((resolve) => setTimeout(resolve, 80)));
};

async function render(path: string) {
  const React = await import("react");
  const { act } = React;
  const { createRoot } = await import("react-dom/client");
  const { MemoryRouter, Route, Routes } = await import("react-router");
  const { PlazaApp } = await import("../../index");
  const container = window.document.createElement("div");
  window.document.body.append(container);
  const root = createRoot(container as unknown as Element);
  await act(async () => {
    root.render(
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route
            path="/:workspaceSlug/plaza/*"
            element={<PlazaApp basePath="/acme/plaza" workspaceSlug="acme" getToken={async () => "t"} />}
          />
        </Routes>
      </MemoryRouter>,
    );
  });
  await settle();
  return { container: container as unknown as Element, unmount: () => act(async () => root.unmount()) };
}

const button = (root: ParentNode, text: string) =>
  [...root.querySelectorAll("button")].find((b) => b.textContent?.trim() === text) as HTMLButtonElement | undefined;
const click = async (element: Element | undefined) => {
  const { act } = await import("react");
  expect(element).toBeTruthy();
  await act(async () => (element as HTMLElement).click());
  await settle();
};

describe("Home", () => {
  test("greets you and shows your saved board, with kanban cards linking into Space", async () => {
    const { container, unmount } = await render("/acme/plaza");
    expect(container.querySelector("h1")?.textContent).toMatch(/, Ana$/);
    expect(container.textContent).toContain("Check flange stock");
    const card = [...container.querySelectorAll("a")].find((a) => a.textContent?.includes("PP-7"));
    expect(card?.getAttribute("href")).toBe("/acme/browse/PP-7/");
    await unmount();
  });

  test("the tiles of a switched-off feature leave no hole: the rest pack into it", async () => {
    const { DEFAULT_HOME } = await import("@plaza/contracts");
    stored = DEFAULT_HOME;
    const { container, unmount } = await render("/acme/plaza");
    const cell = (id: string) => container.querySelector(`[data-tile="${id}"]`) as unknown as HTMLElement | null;
    expect(cell("radio")).toBeNull();
    expect([cell("games")?.style.gridColumn, cell("games")?.style.gridRow]).toEqual(["1 / span 1", "3 / span 1"]);
    expect([cell("kanban")?.style.gridColumn, cell("kanban")?.style.gridRow]).toEqual(["1 / span 4", "4 / span 2"]);
    await unmount();
  });

  test("the catalog leaves out widgets whose feature is off and adds the one you pick", async () => {
    const { container, unmount } = await render("/acme/plaza");
    await click(button(container, "Edit layout"));
    await click(button(container, "Add widget"));
    const sheet = window.document.querySelector('[aria-label="Widgets"]') as unknown as Element;
    const names = [...sheet.querySelectorAll("button")].map((b) =>
      b.querySelector("span span")?.textContent?.replace("On your board", ""),
    );
    expect(names).toContain("Clock");
    expect(names).toContain("Kanban");
    expect(names).not.toContain("Radio");
    expect(names).not.toContain("Company logo");
    await click([...sheet.querySelectorAll("button")].find((b) => b.textContent?.startsWith("Clock")));
    await click(button(container, "Done"));
    expect(puts.at(-1)?.tiles.map((t) => [t.widget, t.x, t.y, t.w, t.h])).toEqual([
      ["kanban", 0, 0, 4, 2],
      ["clock", 0, 2, 2, 1],
    ]);
    await unmount();
  });

  test("arrow keys move a widget while editing, and Cancel throws the change away", async () => {
    stored = {
      tiles: [
        { id: "a", widget: "clock", x: 0, y: 0, w: 2, h: 1, options: {} },
        { id: "b", widget: "kanban", x: 0, y: 1, w: 4, h: 2, options: {} },
      ],
    };
    const { act } = await import("react");
    const { container, unmount } = await render("/acme/plaza");
    await click(button(container, "Edit layout"));
    const clock = container.querySelector('[data-tile="a"]') as unknown as HTMLElement;
    await act(async () => {
      clock.dispatchEvent(
        new window.KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }) as unknown as Event,
      );
    });
    expect(clock.style.gridColumn).toBe("2 / span 2");
    await click(button(container, "Cancel"));
    expect(puts).toEqual([]);
    expect((container.querySelector('[data-tile="a"]') as unknown as HTMLElement).style.gridColumn).toBe("1 / span 2");
    await unmount();
  });
});

describe("PlazaHomeBoard", () => {
  test("shows the Home board for the host's own page, with no greeting and links under the base path", async () => {
    stored = {
      tiles: [
        { id: "kanban", widget: "kanban", x: 0, y: 0, w: 4, h: 2, options: {} },
        { id: "notes", widget: "notes", x: 0, y: 2, w: 2, h: 2, options: {} },
      ],
    };
    const React = await import("react");
    const { act } = React;
    const { createRoot } = await import("react-dom/client");
    const { MemoryRouter } = await import("react-router");
    const { PlazaHomeBoard } = await import("../../index");
    const container = window.document.createElement("div");
    window.document.body.append(container);
    const root = createRoot(container as unknown as Element);
    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={["/acme/home"]}>
          <PlazaHomeBoard basePath="/acme/plaza/" workspaceSlug="acme" getToken={async () => "t"} />
        </MemoryRouter>,
      );
    });
    await settle();
    expect(container.querySelector("h1")).toBeNull();
    expect(container.textContent).toContain("Check flange stock");
    expect(button(container as unknown as Element, "Edit layout")).toBeTruthy();
    const links = [...container.querySelectorAll("a")].map((a) => a.getAttribute("href") ?? "");
    expect(links).toContain("/acme/browse/PP-7/");
    expect(links.filter((href) => href.startsWith("/acme/plaza/"))).not.toHaveLength(0);
    expect(links.filter((href) => href.startsWith("/plaza"))).toEqual([]);
    await act(async () => root.unmount());
  });
});

describe("Pin to Home", () => {
  test("a page pins its widget, and pinning again takes it off", async () => {
    const { container, unmount } = await render("/acme/plaza/focus?tab=notes");
    await click(button(container, "Pin to Home"));
    expect(puts.at(-1)?.tiles.map((t) => t.widget)).toEqual(["kanban", "notes"]);
    expect(button(container, "Pinned to Home")?.getAttribute("aria-pressed")).toBe("true");
    await click(button(container, "Pinned to Home"));
    expect(puts.at(-1)?.tiles.map((t) => t.widget)).toEqual(["kanban"]);
    await unmount();
  });

  test("a page whose widget is switched off shows no pin", async () => {
    features = ["arena"];
    const { container, unmount } = await render("/acme/plaza/arena?tab=badges");
    expect(button(container, "Pin to Home")).toBeTruthy();
    await unmount();
    const radio = await render("/acme/plaza/radio");
    expect(button(radio.container, "Pin to Home")).toBeUndefined();
    await radio.unmount();
  });
});
