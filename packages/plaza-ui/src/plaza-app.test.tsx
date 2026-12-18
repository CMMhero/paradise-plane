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

  test("routes Events: the list and an event page, calling the API with the Space token", async () => {
    requests.length = 0;
    const list = await render("/acme/plaza/events");
    expect(list.container.querySelector("h1")?.textContent).toBe("Events");
    expect(requests.some((r) => r.url === "/plaza/api/events" && r.authorization === "Bearer space-token")).toBe(true);
    await list.unmount();

    requests.length = 0;
    const page = await render("/acme/plaza/events/0b0f6c1e-5f43-4a3f-9a4e-2f6f0f1d9c11");
    expect(requests.some((r) => r.url === "/plaza/api/events/0b0f6c1e-5f43-4a3f-9a4e-2f6f0f1d9c11")).toBe(true);
    await page.unmount();
  });

  test("routes SAP Lab: the home page and a practice track, calling the API with the Space token", async () => {
    requests.length = 0;
    const home = await render("/acme/plaza/sap-lab");
    expect(home.container.querySelector("h1")?.textContent).toBe("SAP Lab");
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

  test("routes Pesan Bareng: the list page and an order page, calling the API with the Space token", async () => {
    requests.length = 0;
    const list = await render("/acme/plaza/pesan-bareng");
    expect(list.container.querySelector("h1")?.textContent).toBe("Pesan Bareng");
    expect(
      requests.some((r) => r.url === "/plaza/api/pesan-bareng?view=open" && r.authorization === "Bearer space-token"),
    ).toBe(true);
    await list.unmount();

    requests.length = 0;
    const order = await render("/acme/plaza/pesan-bareng/6f1c0d8e-0000-4000-8000-000000000001");
    expect(requests.some((r) => r.url === "/plaza/api/pesan-bareng/6f1c0d8e-0000-4000-8000-000000000001")).toBe(true);
    expect(
      [...order.container.querySelectorAll("a")].some((a) => a.getAttribute("href") === "/acme/plaza/pesan-bareng"),
    ).toBe(true);
    await order.unmount();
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
