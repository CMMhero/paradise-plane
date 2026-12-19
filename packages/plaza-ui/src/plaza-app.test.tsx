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
}, 60_000);
afterAll(() => window.close());

async function render(path: string, features?: string[]) {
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

  test("renders its frame and the home page at the mount", async () => {
    const { container, unmount } = await render("/acme/plaza");
    expect(container.querySelector("h1")?.textContent).toMatch(/^Good (morning|afternoon|evening|night), Ana$/);
    expect(container.textContent).toContain("Standby");
    expect(container.querySelector('[aria-label="Notifications"]')).not.toBeNull();
    await unmount();
  });

  test("routes nested pages and calls the API with the Space token", async () => {
    requests.length = 0;
    const { container, unmount } = await render("/acme/plaza/arena");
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

  test("routes SAP Lab: the home page and a practice track, calling the API with the Space token", async () => {
    requests.length = 0;
    const home = await render("/acme/plaza/games?tab=sap-lab");
    expect(home.container.querySelector("h1")?.textContent).toBe("Games");
    expect(home.container.querySelector('[role="tab"][aria-selected="true"]')?.textContent).toBe("SAP Lab");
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
      ["/acme/plaza/sap-lab", "/acme/plaza/games?tab=sap-lab"],
      ["/acme/plaza/notes", "/acme/plaza/focus?tab=notes"],
      ["/acme/plaza/standby/devices", "/acme/plaza/display"],
    ];
    for (const [from, to] of cases) {
      const page = await render(from);
      expect(page.where()).toBe(to);
      await page.unmount();
    }
  });

  test("tabs follow ?tab= and the strip scrolls sideways", async () => {
    const page = await render("/acme/plaza/arena?tab=leaderboard");
    // The leaderboard has tabs of its own inside this one.
    const tabs = [...page.container.querySelectorAll('[role="tablist"][aria-label="Arena"] > [role="tab"]')];
    expect(tabs.map((tab) => tab.textContent)).toEqual(["XP", "Leaderboard", "Badges"]);
    expect(tabs.find((tab) => tab.getAttribute("data-state") === "active")?.textContent).toBe("Leaderboard");
    expect(page.container.querySelector('[role="tablist"]')?.className).toContain("overflow-x-auto");
    await page.unmount();

    const fallback = await render("/acme/plaza/arena?tab=nope");
    const active = fallback.container.querySelector('[aria-label="Arena"] > [role="tab"][data-state="active"]');
    expect(active?.textContent).toBe("XP");
    await fallback.unmount();
  });

  test("a switched-off feature leaves the page not found and its tab out", async () => {
    const off = await render("/acme/plaza/lobby", ["arena"]);
    expect(off.container.querySelector("h1")?.textContent).toBe("Page not found");
    await off.unmount();

    const tabs = await render("/acme/plaza/focus", ["notes"]);
    expect(tabs.container.querySelectorAll('[role="tab"]')).toHaveLength(0);
    expect(tabs.container.querySelector("h1")?.textContent).toBe("Focus");
    expect(tabs.container.textContent).toContain("Your notes");
    await tabs.unmount();

    const none = await render("/acme/plaza/arena", []);
    expect(none.container.querySelector("h1")?.textContent).toBe("Page not found");
    await none.unmount();
  });

  test("an empty feature list keeps Home", async () => {
    const home = await render("/acme/plaza", []);
    expect(home.container.querySelector("h1")?.textContent).toMatch(/^Good /);
    await home.unmount();
  });

  test("links stay under the mount", async () => {
    const { container, unmount } = await render("/acme/plaza/nowhere");
    const home = [...container.querySelectorAll("a")].find((a) => a.textContent === "Back to Home");
    expect(home?.getAttribute("href")).toBe("/acme/plaza/");
    await unmount();
  });
});

describe("plazaNav", () => {
  test("lists the eight areas with a key, label, path under the mount, a Lucide icon name and its features", async () => {
    const { plazaNav } = await import("./index");
    expect(plazaNav.map((item) => item.key)).toEqual([
      "home",
      "arena",
      "games",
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
    expect(plazaNavFor([]).map((item) => item.key)).toEqual(["home"]);
    expect(plazaNavFor(["sap-lab", "radio"]).map((item) => item.key)).toEqual(["home", "games", "radio"]);
  });
});
