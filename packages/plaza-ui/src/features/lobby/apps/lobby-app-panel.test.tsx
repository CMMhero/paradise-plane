import { Window } from "happy-dom";
import { afterAll, beforeAll, describe, expect, test, vi } from "vite-plus/test";
import type { LobbyAppId } from "./lobby-apps";

const window = new Window({ url: "https://space.test/" });
const posts: string[] = [];

const idleFocus = () => ({
  sub: "u-1",
  timer: null,
  settings: { focus_min: 25, break_min: 5 },
  today: { date: "2026-12-19", blocks: 0, minutes: 0, items: [] },
  unconfirmed: [],
  server_time: new Date().toISOString(),
});

// A games page whose card links into Focus, as an arcade tile would.
vi.mock("../../../pages/areas/games-area", async () => {
  const { Link } = await import("react-router");
  const { usePlazaLocation } = await import("../../../plaza-context");
  return {
    GamesArea: () => <Link to={usePlazaLocation().href("/focus")}>Warm up with a focus block</Link>,
  };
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
    matchMedia: window.matchMedia.bind(window),
    location: window.location,
    requestAnimationFrame: (callback: () => void) => setTimeout(callback, 0),
    cancelAnimationFrame: (id: number) => clearTimeout(id),
    IS_REACT_ACT_ENVIRONMENT: true,
    fetch: async (url: string, init: RequestInit = {}) => {
      if (init.method === "POST") posts.push(url.replace(/^.*\/api/, ""));
      if (url.endsWith("/focus/me") || url.endsWith("/focus/start")) return Response.json(idleFocus());
      if (url.endsWith("/api/me")) {
        return Response.json({ sub: "u-1", email: "ana@paradise.test", name: "Ana", avatar_url: null, role: "member" });
      }
      return new Response(null, { status: 503 });
    },
  });
  for (const name of ["navigator", "localStorage", "Event", "CustomEvent"] as const)
    Object.defineProperty(globalThis, name, { value: window[name], configurable: true });
});
beforeAll(async () => {
  await Promise.all([import("react-dom/client"), import("react-router"), import("../../../plaza-app")]);
  // The pages are a chunk of their own (plaza-routes.tsx).
  const routes = await import("../../../plaza-routes");
  await Promise.all([routes.loadPages(), routes.loadGames()]);
}, 60_000);
afterAll(() => window.close());

/**
 * The panel the way the lobby holds it: under Space's data router (basename `/space`) on the lobby
 * route, inside Plaza's own root.
 */
async function render(start: LobbyAppId) {
  const React = await import("react");
  const { act } = React;
  const { createRoot } = await import("react-dom/client");
  const { createMemoryRouter, RouterProvider } = await import("react-router");
  const { PlazaRoot } = await import("../../../plaza-app");
  const { LobbyAppPanel } = await import("./lobby-app-panel");

  const calls = { closed: 0, apps: [] as LobbyAppId[] };
  let openApp: (app: LobbyAppId) => void = () => {};
  function Lobby() {
    const [app, setApp] = React.useState(start);
    openApp = setApp;
    return (
      <PlazaRoot getToken={async () => "t"} location={{ basePath: "/acme/plaza", workspaceSlug: "acme", mode: "app" }}>
        <LobbyAppPanel
          app={app}
          onClose={() => calls.closed++}
          onAppChange={(next) => {
            calls.apps.push(next);
            setApp(next);
          }}
        />
      </PlazaRoot>
    );
  }
  const router = createMemoryRouter([{ path: "/:workspaceSlug/plaza/*", element: <Lobby /> }], {
    basename: "/space",
    initialEntries: ["/space/acme/plaza/lobby"],
  });
  const container = window.document.createElement("div");
  window.document.body.append(container);
  const root = createRoot(container as unknown as Element);
  const settle = () => act(async () => new Promise((resolve) => setTimeout(resolve, 50)));
  await act(async () => root.render(<RouterProvider router={router} />));
  await settle();

  const view = container as unknown as HTMLElement;
  const find = (selector: string, text: string) =>
    [...view.querySelectorAll<HTMLElement>(selector)].find((el) => el.textContent?.includes(text));
  return {
    view,
    calls,
    title: () => view.querySelector("[data-panel-header] h2")?.textContent,
    lobbyAt: () => router.state.location.pathname,
    newTab: () => view.querySelector<HTMLAnchorElement>('a[aria-label="Open in a new tab"]'),
    find,
    click: async (el: Element | null | undefined) => {
      expect(el, "the element to click is on screen").toBeTruthy();
      await act(async () => (el as HTMLElement).click());
      await settle();
    },
    openApp: async (app: LobbyAppId) => {
      await act(async () => openApp(app));
      await settle();
    },
    unmount: () => act(async () => root.unmount()),
  };
}

describe("LobbyAppPanel", () => {
  test("opens on the app's page with a new-tab link under the host's basename", async () => {
    const panel = await render("leaderboard");
    expect(panel.title()).toBe("Leaderboard");
    const link = panel.newTab();
    expect(link?.getAttribute("href")).toBe("/space/acme/plaza/arena?tab=leaderboard");
    expect(link?.getAttribute("target")).toBe("_blank");
    expect(link?.getAttribute("rel")).toBe("noopener");
    expect(panel.view.querySelector('button[aria-label="Back"]')).toBeNull();
    await panel.unmount();
  });

  test("a link inside moves the panel, never the lobby, and Back returns", async () => {
    const panel = await render("display");
    await panel.click(panel.find("a", "Type the code instead"));
    expect(panel.find("h1", "Pair a screen")).toBeTruthy();
    expect(panel.lobbyAt()).toBe("/space/acme/plaza/lobby");
    expect(panel.newTab()?.getAttribute("href")).toBe("/space/acme/plaza/standby/pair");

    await panel.click(panel.view.querySelector('button[aria-label="Back"]'));
    expect(panel.find("a", "Type the code instead")).toBeTruthy();
    expect(panel.view.querySelector('button[aria-label="Back"]')).toBeNull();
    expect(panel.lobbyAt()).toBe("/space/acme/plaza/lobby");
    await panel.unmount();
  });

  test("a page the panel cannot show offers a new tab instead of leaving the lobby", async () => {
    const panel = await render("display");
    await panel.click(panel.find("button", "Start Standby"));
    expect(panel.view.textContent).toContain("This page opens outside the lobby");
    const open = panel.find("a", "Open in a new tab");
    expect(open?.getAttribute("href")).toMatch(/^\/space\/acme\/plaza\/standby\?from=/);
    expect(open?.getAttribute("target")).toBe("_blank");
    expect(panel.lobbyAt()).toBe("/space/acme/plaza/lobby");
    await panel.unmount();
  });

  test("a link to another app's page switches the panel to that app", async () => {
    const panel = await render("games");
    expect(panel.title()).toBe("Games");
    await panel.click(panel.find("a", "Warm up with a focus block"));
    expect(panel.title()).toBe("Focus");
    expect(panel.calls.apps).toEqual(["focus"]);
    expect(panel.find("button", "Start focus")).toBeTruthy();
    expect(panel.lobbyAt()).toBe("/space/acme/plaza/lobby");
    await panel.unmount();
  });

  test("a new app from the lobby opens its start page", async () => {
    const panel = await render("display");
    await panel.openApp("leaderboard");
    expect(panel.title()).toBe("Leaderboard");
    expect(panel.newTab()?.getAttribute("href")).toBe("/space/acme/plaza/arena?tab=leaderboard");
    await panel.unmount();
  });

  test("a seated person can start a focus block from the panel", async () => {
    posts.length = 0;
    const panel = await render("focus");
    await panel.click(panel.find("button", "Start focus"));
    expect(posts).toContain("/focus/start");
    await panel.unmount();
  });

  test("Close calls onClose", async () => {
    const panel = await render("radio");
    await panel.click(panel.view.querySelector('button[aria-label="Close"]'));
    expect(panel.calls.closed).toBe(1);
    await panel.unmount();
  });
});
