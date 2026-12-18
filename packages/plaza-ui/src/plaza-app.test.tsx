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

async function render(path: string) {
  const React = await import("react");
  const { act } = React;
  const { createRoot } = await import("react-dom/client");
  const { MemoryRouter, Route, Routes } = await import("react-router");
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
            element={<PlazaApp basePath="/acme/plaza" workspaceSlug="acme" getToken={async () => "space-token"} />}
          />
        </Routes>
      </MemoryRouter>,
    );
  });
  await act(async () => new Promise((resolve) => setTimeout(resolve, 50)));
  return { React, container, unmount: () => act(async () => root.unmount()) };
}

describe("PlazaApp under React 18", () => {
  test("runs on React 18", async () => {
    const React = await import("react");
    expect(React.version).toMatch(/^18\.3\./);
  });

  test("renders its frame and the home page at the mount", async () => {
    const { container, unmount } = await render("/acme/plaza");
    expect(container.querySelector("h1")?.textContent).toBe("Home");
    expect(container.textContent).toContain("Standby");
    expect(container.querySelector('[aria-label="Notifications"]')).not.toBeNull();
    await unmount();
  });

  test("routes nested pages and calls the API with the Space token", async () => {
    requests.length = 0;
    const { container, unmount } = await render("/acme/plaza/xp");
    expect(container.querySelector("h1")?.textContent).toBe("XP");
    expect(requests.some((r) => r.url === "/plaza/api/xp/me" && r.authorization === "Bearer space-token")).toBe(true);
    await unmount();
  });

  test("links stay under the mount", async () => {
    const { container, unmount } = await render("/acme/plaza/nowhere");
    const home = [...container.querySelectorAll("a")].find((a) => a.textContent === "Back to Home");
    expect(home?.getAttribute("href")).toBe("/acme/plaza/");
    await unmount();
  });
});

describe("plazaNav", () => {
  test("lists each area with a key, label, path under the mount and a Lucide icon name", async () => {
    const { plazaNav } = await import("./index");
    expect(plazaNav.find((item) => item.key === "games")).toEqual({
      key: "games",
      label: "Games",
      labelKey: "plaza.nav.games",
      path: "/games",
      icon: "gamepad-2",
    });
    expect(plazaNav.map((item) => item.path)).toContain("/");
  });
});
