import { Window } from "happy-dom";
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";

const window = new Window({ url: "https://space.test/" });
const requests: { url: string; authorization: string | null }[] = [];

/** react-dom reads the DOM globals when it loads, so they go in before any import of it. */
beforeAll(() => {
  Object.assign(globalThis, {
    window,
    document: window.document,
    HTMLElement: window.HTMLElement,
    HTMLFormElement: window.HTMLFormElement,
    DocumentFragment: window.DocumentFragment,
    Node: window.Node,
    MutationObserver: window.MutationObserver,
    getComputedStyle: window.getComputedStyle.bind(window),
    matchMedia: window.matchMedia.bind(window),
    location: window.location,
    requestAnimationFrame: (callback: () => void) => setTimeout(callback, 0),
    cancelAnimationFrame: (id: number) => clearTimeout(id),
    IS_REACT_ACT_ENVIRONMENT: true,
    fetch: async (url: string, init: RequestInit = {}) => {
      requests.push({ url, authorization: new Headers(init.headers).get("Authorization") });
      if (url.endsWith("/me")) {
        return Response.json({ sub: "u-1", email: "ana@paradise.test", name: "Ana", avatar_url: null, role: "member" });
      }
      return new Response(null, { status: 503 });
    },
  });
});
beforeAll(() => {
  // Radix dispatches events built from the globals, which must be the DOM's, not Node's.
  for (const name of ["navigator", "localStorage", "Event", "CustomEvent"] as const)
    Object.defineProperty(globalThis, name, { value: window[name], configurable: true });
});
// The first import of the whole package takes a few seconds; keep it out of the test timeouts.
beforeAll(async () => {
  await Promise.all([import("react-dom/client"), import("react-router"), import("./index")]);
  // The pages, the Collection and the lobby are chunks of their own (plaza-routes.tsx, plaza-app.tsx).
  const routes = await import("./plaza-routes");
  await Promise.all([routes.loadPages(), routes.loadCollection(), routes.loadGames(), import("./features/lobby")]);
}, 120_000);
afterAll(() => window.close());

async function render(path: string, features?: string[], hostWidgets?: import("./host-widgets").HostWidgets) {
  const React = await import("react");
  const { act } = React;
  const { createRoot } = await import("react-dom/client");
  const { MemoryRouter, Route, Routes, useLocation } = await import("react-router");
  const Where = () => {
    const here = useLocation();
    return <output data-testid="where">{here.pathname + here.search}</output>;
  };
  const { PlazaApp } = await import("./index");
  const container = window.document.createElement("div");
  window.document.body.append(container);
  const root = createRoot(container as unknown as Element);
  await act(async () => {
    root.render(
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route
            path="/:workspaceSlug/plaza/*"
            element={
              <PlazaApp
                basePath="/acme/plaza"
                workspaceSlug="acme"
                getToken={async () => "space-token"}
                features={features}
                hostWidgets={hostWidgets}
              />
            }
          />
        </Routes>
        <Where />
      </MemoryRouter>,
    );
  });
  await act(async () => new Promise((resolve) => setTimeout(resolve, 50)));
  const where = () => container.querySelector("[data-testid=where]")?.textContent;
  return { React, container, where, unmount: () => act(async () => root.unmount()) };
}

describe("PlazaApp under React 18", () => {
  test("runs on React 18", async () => {
    const React = await import("react");
    expect(React.version).toMatch(/^18\.3\./);
  });

  test("has no Home of its own: the mount goes to Space's home, where Plaza's widgets live", async () => {
    for (const path of ["/acme/plaza", "/acme/plaza/"]) {
      const { where, unmount } = await render(path);
      expect(where()).toBe("/acme/");
      await unmount();
    }
  });

  test("renders its frame around a page", async () => {
    const { container, unmount } = await render("/acme/plaza/focus");
    // No header row of buttons any more: no Standby, Pin to Home, radio chip or bell.
    expect(container.textContent).not.toContain("Standby");
    expect(container.textContent).not.toContain("Pin to Home");
    expect(container.querySelector('[aria-label="Notifications"]')).toBeNull();
    await unmount();
  });

  test("routes nested pages and calls the API with the Space token", async () => {
    requests.length = 0;
    // The Arena opens on the leaderboard (171dad3); the XP tab is the one that calls /xp/me.
    const { container, unmount } = await render("/acme/plaza/arena?tab=xp");
    expect(container.querySelector("h1")?.textContent).toBe("Arena");
    expect(container.querySelector('[role="tab"][aria-selected="true"]')?.textContent).toBe("XP");
    expect(requests.some((r) => r.url === "/plaza/api/xp/me" && r.authorization === "Bearer space-token")).toBe(true);
    await unmount();
  });

  test("routes the profile pages: a colleague by handle, the editor and the audit log", async () => {
    requests.length = 0;
    const person = await render("/acme/plaza/profile/rina.w");
    expect(
      requests.some((r) => r.url === "/plaza/api/profiles/rina.w" && r.authorization === "Bearer space-token"),
    ).toBe(true);
    expect(person.container.querySelector("h1")?.textContent).toBe("Profile not available");
    await person.unmount();

    requests.length = 0;
    const editor = await render("/acme/plaza/profile/edit");
    expect(editor.container.querySelector("h1")?.textContent).toBe("Edit your page");
    expect(requests.some((r) => r.url === "/plaza/api/profiles/me")).toBe(true);
    expect(requests.some((r) => r.url === "/plaza/api/profiles/edit")).toBe(false);
    await editor.unmount();

    const audit = await render("/acme/plaza/profile/audit");
    expect(audit.container.querySelector("h1")?.textContent).toBe("Profile audit log");
    await audit.unmount();
  });

  test("the Daily SAP is one of the games, with practice under it and on its own page, calling the API with the Space token", async () => {
    requests.length = 0;
    const games = await render("/acme/plaza/games");
    expect(games.container.querySelector("h1")?.textContent).toBe("Games");
    expect(games.container.querySelectorAll('[role="tab"]')).toHaveLength(0);
    expect(requests.some((r) => r.url === "/plaza/api/sap-lab/daily")).toBe(true);
    await games.unmount();

    requests.length = 0;
    const home = await render("/acme/plaza/games?tab=sap-lab");
    expect(home.where()).toBe("/acme/plaza/sap-lab/daily");
    expect(home.container.querySelector("h1")?.textContent).toContain("Daily SAP");
    expect(home.container.textContent).toContain("Practice by track");
    expect(requests.some((r) => r.url === "/plaza/api/sap-lab/daily" && r.authorization === "Bearer space-token")).toBe(
      true,
    );
    await home.unmount();

    requests.length = 0;
    const practice = await render("/acme/plaza/sap-lab/practice/stock");
    expect(practice.container.querySelector("h1")?.textContent).toBe("Stock availability");
    expect(requests.some((r) => r.url === "/plaza/api/sap-lab/practice/stock/next")).toBe(true);
    await practice.unmount();
  });

  test("old paths land on the merged page and keep the tab in the URL", async () => {
    const cases: [string, string][] = [
      ["/acme/plaza/xp", "/acme/plaza/arena?tab=xp"],
      ["/acme/plaza/leaderboard", "/acme/plaza/arena?tab=leaderboard"],
      ["/acme/plaza/sap-lab", "/acme/plaza/sap-lab/daily"],
      ["/acme/plaza/notes", "/acme/plaza/focus"],
      ["/acme/plaza/standby/devices", "/acme/plaza/display"],
      // The Arena's Achievements tab moved into the Collection's Awards (2.41.4).
      ["/acme/plaza/arena?tab=badges", "/acme/plaza/collection?tab=awards"],
      ["/acme/plaza/arena?tab=achievements", "/acme/plaza/collection?tab=awards"],
    ];
    for (const [from, to] of cases) {
      const page = await render(from);
      expect(page.where()).toBe(to);
      await page.unmount();
    }
  });

  test("Focus is one page: the timer, and the host's Stickies beside it with no tabs", async () => {
    const alone = await render("/acme/plaza/focus");
    expect(alone.container.querySelector("h1")?.textContent).toBe("Focus");
    expect(alone.container.querySelectorAll('[role="tab"]')).toHaveLength(0);
    expect(alone.container.querySelector('[aria-label="Stiker"]')).toBeNull();
    await alone.unmount();

    const React = await import("react");
    const stickies = { "host:my_stickies": { label: "Stiker", body: React.createElement("p", null, "Beli flange") } };
    const page = await render("/acme/plaza/focus", undefined, stickies);
    expect(page.container.querySelector("h1")?.textContent).toBe("Focus");
    expect(page.container.querySelectorAll('[role="tab"]')).toHaveLength(0);
    const aside = page.container.querySelector('section[aria-label="Stiker"]');
    expect(aside?.querySelector("h2")?.textContent).toBe("Stiker");
    expect(aside?.textContent).toContain("Beli flange");
    await page.unmount();
  });

  test("tabs follow ?tab= and the strip scrolls sideways", async () => {
    const page = await render("/acme/plaza/arena?tab=leaderboard");
    // The leaderboard has tabs of its own inside this one.
    const tabs = [...page.container.querySelectorAll('[role="tablist"][aria-label="Arena"] > [role="tab"]')];
    expect(tabs.map((tab) => tab.textContent)).toEqual(["Leaderboard", "XP"]);
    expect(tabs.find((tab) => tab.getAttribute("data-state") === "active")?.textContent).toBe("Leaderboard");
    expect(page.container.querySelector('[role="tablist"]')?.className).toContain("overflow-x-auto");
    await page.unmount();

    const fallback = await render("/acme/plaza/arena?tab=nope");
    const active = fallback.container.querySelector('[aria-label="Arena"] > [role="tab"][data-state="active"]');
    expect(active?.textContent).toBe("Leaderboard");
    await fallback.unmount();
  });

  test("a switched-off feature leaves the page not found and its tab out", async () => {
    const off = await render("/acme/plaza/lobby", ["arena"]);
    expect(off.container.querySelector("h1")?.textContent).toBe("Page not found");
    await off.unmount();

    const notes = await render("/acme/plaza/focus", ["notes"]);
    expect(notes.container.querySelector("h1")?.textContent).toBe("Page not found");
    await notes.unmount();

    const none = await render("/acme/plaza/arena", []);
    expect(none.container.querySelector("h1")?.textContent).toBe("Page not found");
    await none.unmount();
  });

  test("an empty feature list still sends the mount to Space's home", async () => {
    const home = await render("/acme/plaza", []);
    expect(home.where()).toBe("/acme/");
    await home.unmount();
  });

  test("Back to Home goes to Space's home", async () => {
    const { container, unmount } = await render("/acme/plaza/nowhere");
    const home = [...container.querySelectorAll("a")].find((a) => a.textContent === "Back to Home");
    expect(home?.getAttribute("href")).toBe("/acme/");
    await unmount();
  });
});

describe("plazaNav", () => {
  test("lists the eight areas, no Home, with a key, label, path under the mount, a Lucide icon name and its features", async () => {
    const { plazaNav } = await import("./index");
    expect(plazaNav.map((item) => item.key)).toEqual([
      "arena",
      "games",
      "collection",
      "focus",
      "lobby",
      "radio",
      "display",
      "profile",
    ]);
    expect(plazaNav.find((item) => item.key === "games")).toEqual({
      key: "games",
      label: "Games",
      labelKey: "plaza.nav.games",
      path: "/games",
      icon: "gamepad-2",
      features: ["games", "sap-lab"],
    });
  });

  test("plazaNavFor hides areas whose features are all off", async () => {
    const { plazaNavFor } = await import("./index");
    expect(plazaNavFor(undefined)).toHaveLength(8);
    expect(plazaNavFor(null)).toHaveLength(8);
    // Collection rides on the Arena switch, like the server's cards module.
    expect(plazaNavFor([]).map((item) => item.key)).toEqual([]);
    expect(plazaNavFor(["sap-lab", "radio"]).map((item) => item.key)).toEqual(["games", "radio"]);
    expect(plazaNavFor(["arena"]).map((item) => item.key)).toEqual(["arena", "collection"]);
  });
});
