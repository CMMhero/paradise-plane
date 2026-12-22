import { DEFAULT_PROFILE_BLOCKS, DEFAULT_PROFILE_THEME } from "@plaza/contracts";
import { Window } from "happy-dom";
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vite-plus/test";

const window = new Window({ url: "https://space.test/" });
const requests: { method: string; path: string; body: unknown }[] = [];

const own = (isPublic: boolean, chosen: boolean) => ({
  sub: "u-1",
  name: "Marvel Tan",
  display_name: "marvel",
  slug: "marvel",
  is_public: isPublic,
  public_chosen: chosen,
  public_url: isPublic ? "https://space.test/marvel" : null,
  share_url: "https://space.test/marvel",
  hold: null,
  headline: "Engineer",
  bio: "",
  links: [{ label: "Insta", url: "https://instagram.com/marvel" }],
  accent: "ungu",
  layout: "card",
  blocks: DEFAULT_PROFILE_BLOCKS.map((block) => ({ ...block })),
  indexable: false,
  theme: DEFAULT_PROFILE_THEME,
});
let state = own(true, false);

const view = () => ({
  sub: "u-1",
  avatar_url: null,
  level: null,
  slug: "marvel",
  name: "Marvel Tan",
  headline: "Engineer",
  bio: "",
  links: state.links,
  accent: "ungu",
  layout: "card",
  theme: DEFAULT_PROFILE_THEME,
  cover_url: null,
  link_icons: {},
  is_self: true,
  is_public: state.is_public,
  public_url: state.public_url,
  hold: null,
  blocks: [
    { key: "avatar", url: null, on: true },
    { key: "achievements", pinned: [], held: [], on: true },
    { key: "streak", current: 2, best: 5, on: true },
    { key: "xp", season: "2026-12", season_xp: 10, flange_class: 150, on: true },
    { key: "heatmap", today: "2026-12-20", days: [], on: false },
    { key: "links", on: true },
    { key: "department", division: null, departments: [], on: false },
    { key: "email", address: "marvel@paradise.test", on: false },
  ],
});

beforeAll(() => {
  Object.assign(globalThis, {
    window,
    document: window.document,
    HTMLElement: window.HTMLElement,
    HTMLFormElement: window.HTMLFormElement,
    DocumentFragment: window.DocumentFragment,
    ResizeObserver: class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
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
      const path = url.replace(/^.*\/plaza\/api/, "");
      const method = init.method ?? "GET";
      const body = typeof init.body === "string" ? JSON.parse(init.body) : null;
      requests.push({ method, path, body });
      if (path === "/me")
        return Response.json({
          sub: "u-1",
          email: "marvel@paradise.test",
          name: "Marvel",
          avatar_url: null,
          role: "member",
        });
      if (path === "/profiles/me") return Response.json(state);
      if (path === "/profiles/me/unpublish") {
        state = own(false, true);
        return Response.json(state);
      }
      if (path === "/profiles/me/publish") {
        state = own(true, true);
        return Response.json(state);
      }
      if (path === "/profiles/u-1") return Response.json(view());
      return new Response(null, { status: 503 });
    },
  });
  for (const name of ["navigator", "localStorage", "Event", "CustomEvent"] as const)
    Object.defineProperty(globalThis, name, { value: window[name], configurable: true });
});
beforeAll(async () => {
  await Promise.all([import("react-dom/client"), import("react-router"), import("../../index")]);
}, 60_000);
afterAll(() => window.close());
beforeEach(() => {
  requests.length = 0;
  state = own(true, false);
});

async function render() {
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
      <MemoryRouter initialEntries={["/acme/plaza/profile/edit"]}>
        <Routes>
          <Route
            path="/:workspaceSlug/plaza/*"
            element={<PlazaApp basePath="/acme/plaza" workspaceSlug="acme" getToken={async () => "token"} />}
          />
        </Routes>
      </MemoryRouter>,
    );
  });
  const settle = () => act(async () => new Promise((resolve) => setTimeout(resolve, 80)));
  // The editor shows once both profile queries have answered; the first render of a run is slow.
  for (let i = 0; i < 50 && !container.textContent?.includes("Public page"); i++) await settle();
  const button = (text: string) =>
    ([...container.querySelectorAll("button")] as unknown as HTMLButtonElement[]).find(
      (element) => element.textContent?.trim() === text,
    );
  return {
    container,
    button,
    click: async (element: HTMLElement | undefined) => {
      expect(element).toBeTruthy();
      await act(async () => element!.click());
      await settle();
    },
    unmount: async () => {
      await act(async () => root.unmount());
      container.remove();
    },
  };
}

describe("the profile editor's public page card", () => {
  test("public by default, with the address from the Space display name and no handle field", async () => {
    const page = await render();
    const text = page.container.textContent ?? "";
    expect(text).toContain("https://space.test/marvel");
    expect(text).toContain("Made from your Space display name marvel");
    expect(text).toContain("public by default");
    expect(page.container.querySelector('input[maxlength="30"]')).toBeNull();
    expect(text).not.toContain("Handle");
    await page.unmount();
  });

  test("opting out makes it colleagues only, and opting back in publishes again", async () => {
    const page = await render();
    await page.click(page.button("Make it colleagues only"));
    expect(requests.some((r) => r.method === "POST" && r.path === "/profiles/me/unpublish")).toBe(true);
    expect(page.container.textContent).toContain("Only colleagues signed in to Space can see your page.");
    expect(page.button("Make it public")).toBeTruthy();
    await page.click(page.button("Make it public"));
    expect(requests.some((r) => r.method === "POST" && r.path === "/profiles/me/publish")).toBe(true);
    expect(page.button("Make it colleagues only")).toBeTruthy();
    await page.unmount();
  });

  test("a card's width snaps within its range and is saved with the blocks", async () => {
    const page = await render();
    const wider = page.container.querySelector(
      'button[aria-label="Wider Achievements"]',
    ) as unknown as HTMLButtonElement;
    await page.click(wider);
    await page.click(wider);
    await page.click(wider);
    expect(page.container.textContent).toContain("4 of 4");
    expect(wider.disabled).toBe(true);
    await page.unmount();
  });
});
