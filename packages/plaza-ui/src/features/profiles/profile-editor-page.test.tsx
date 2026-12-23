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
  // The pages are a chunk of their own (plaza-routes.tsx).
  await (await import("../../plaza-routes")).loadPages();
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
    press: async (element: Element, key: string, shiftKey = false) => {
      await act(async () => {
        element.dispatchEvent(
          new window.KeyboardEvent("keydown", { key, shiftKey, bubbles: true }) as unknown as Event,
        );
      });
      await settle();
    },
    pointer: async (element: Element, type: string, x: number, y: number) => {
      await act(async () => {
        element.dispatchEvent(
          new window.PointerEvent(type, {
            pointerId: 7,
            button: 0,
            clientX: x,
            clientY: y,
            bubbles: true,
          }) as unknown as Event,
        );
      });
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

describe("arranging the public page", () => {
  const tiles = (container: { querySelectorAll: (selector: string) => ArrayLike<unknown> }) =>
    Array.from(container.querySelectorAll("[data-card]")).map((el) => (el as HTMLElement).dataset.card);
  const labelled = (container: { querySelector: (selector: string) => unknown }, label: string) =>
    container.querySelector(`button[aria-label="${label}"]`) as unknown as HTMLButtonElement;
  const grip = (container: { querySelector: (selector: string) => unknown }, label: string) =>
    container.querySelector(`[data-resize][aria-label="${label}"]`) as unknown as HTMLElement;

  test("every card switched on is a tile in the bento, with a drag handle, moves, a width and hide", async () => {
    const page = await render();
    const order = DEFAULT_PROFILE_BLOCKS.filter(
      (block) => block.on && !["avatar", "department", "email"].includes(block.key),
    ).map((block) => block.key);
    expect(tiles(page.container)).toEqual(order);
    const grid = page.container.querySelector('[data-testid="profile-bento-editor"]')!;
    expect(grid.className).toContain("@min-[40rem]:grid-cols-4");
    const streak = page.container.querySelector('[data-card="streak"]') as unknown as HTMLElement;
    expect(streak.getAttribute("style")).toContain("--c4:");
    expect(labelled(page.container, "Drag Work-day streak").className).toContain("touch-none");
    expect(labelled(page.container, "Move Work-day streak up").disabled).toBe(true);
    expect(labelled(page.container, "Hide Work-day streak")).toBeTruthy();
    expect(labelled(page.container, "Wider Work-day streak")).toBeTruthy();
    // The heatmap is off by default, so it waits in the tray.
    const tray = page.container.querySelector('[data-testid="block-tray"]')!;
    expect(tray.textContent).toContain("Finished-work heatmap");
    await page.unmount();
  });

  test("buttons and keys move, resize, hide and add tiles, and Save sends that order and width", async () => {
    const page = await render();
    expect(page.button("Save page")!.disabled).toBe(true);
    // Keep tight off: only the card being changed changes.
    await page.click(page.container.querySelector('[role="switch"]') as unknown as HTMLElement);
    expect(page.container.querySelector('[role="switch"]')!.getAttribute("aria-checked")).toBe("false");
    await page.click(labelled(page.container, "Move Links up"));
    expect(tiles(page.container).slice(-2)).toEqual(["links", "about"]);
    const xp = page.container.querySelector('[data-card="xp"]') as unknown as HTMLElement;
    await page.press(xp, "ArrowLeft");
    expect(tiles(page.container).slice(0, 2)).toEqual(["xp", "streak"]);
    await page.press(xp, "ArrowRight", true);
    expect(xp.getAttribute("aria-label")).toContain("2 of 4 columns wide");
    await page.click(labelled(page.container, "Hide Work-day streak"));
    expect(tiles(page.container)).not.toContain("streak");
    const add = [...page.container.querySelectorAll('[data-testid="block-tray"] button')].find((el) =>
      el.textContent?.includes("Finished-work heatmap"),
    ) as unknown as HTMLButtonElement;
    await page.click(add);
    expect(tiles(page.container).at(-1)).toBe("heatmap");
    expect(page.container.textContent).toContain("Unsaved changes");

    await page.click(page.button("Save page"));
    const put = requests.find((r) => r.method === "PUT" && r.path === "/profiles/me");
    const sent = (put!.body as { blocks: { key: string; on: boolean; w?: number }[] }).blocks;
    const sentTiles = sent.filter((b) => b.on && !["avatar", "department", "email"].includes(b.key)).map((b) => b.key);
    expect(sentTiles).toEqual(tiles(page.container));
    expect(sent.find((b) => b.key === "xp")).toEqual({ key: "xp", on: true, w: 2, h: 1 });
    expect(sent.find((b) => b.key === "achievements")).toEqual({ key: "achievements", on: true });
    expect(sent.find((b) => b.key === "streak")).toEqual({ key: "streak", on: false });
    expect(sent[0]).toEqual({ key: "avatar", on: true });
    await page.unmount();
  });

  test("every tile has resize handles on its right edge, bottom edge and corner, and Keep tight starts on", async () => {
    const page = await render();
    for (const key of ["Work-day streak", "Links", "Card showcase"])
      for (const name of [`Resize ${key} width`, `Resize ${key} height`, `Resize ${key}`]) {
        const handle = grip(page.container, name);
        expect(handle).toBeTruthy();
        expect(handle.getAttribute("role")).toBe("separator");
        expect(handle.className).toContain("touch-none");
        expect(handle.hasAttribute("tabindex")).toBe(false);
      }
    const links = page.container.querySelector('[data-card="links"]') as unknown as HTMLElement;
    expect(links.getAttribute("aria-label")).toContain("4 of 4 columns wide, 1 row tall");
    expect(links.getAttribute("style")).toContain("--r4:");
    expect(links.getAttribute("style")).toContain("/ span 1");
    expect(page.container.querySelector('[role="switch"]')!.getAttribute("aria-checked")).toBe("true");
    expect(page.button("Auto arrange")).toBeTruthy();
    await page.unmount();
  });

  test("Shift with Up or Down changes a card's height, within its range", async () => {
    const page = await render();
    const links = page.container.querySelector('[data-card="links"]') as unknown as HTMLElement;
    await page.press(links, "ArrowDown", true);
    expect(links.getAttribute("aria-label")).toContain("2 rows tall");
    await page.press(links, "ArrowDown", true);
    await page.press(links, "ArrowDown", true);
    expect(links.getAttribute("aria-label")).toContain("3 rows tall");
    expect(tiles(page.container).at(-1)).toBe("links");
    await page.unmount();
  });

  test("dragging a bottom handle previews the height with a size badge, and letting go keeps it", async () => {
    const page = await render();
    const handle = grip(page.container, "Resize About (bio as a card) height");
    await page.pointer(handle, "pointerdown", 10, 10);
    expect(page.container.querySelector('[data-testid="size-badge"]')?.textContent).toBe("4×1");
    // The test page has no layout, so one pixel is a row: two down is two more rows, capped at 3.
    await page.pointer(handle, "pointermove", 10, 12);
    expect(page.container.querySelector('[data-testid="size-badge"]')?.textContent).toBe("4×3");
    await page.pointer(handle, "pointerup", 10, 12);
    expect(page.container.querySelector('[data-testid="size-badge"]')).toBeNull();
    const about = page.container.querySelector('[data-card="about"]') as unknown as HTMLElement;
    expect(about.getAttribute("aria-label")).toContain("3 rows tall");
    expect(page.container.textContent).toContain("Unsaved changes");
    await page.unmount();
  });

  test("Esc during a handle drag puts the card back", async () => {
    const page = await render();
    const handle = grip(page.container, "Resize Links height");
    await page.pointer(handle, "pointerdown", 0, 0);
    await page.pointer(handle, "pointermove", 0, 1);
    expect(page.container.querySelector('[data-testid="size-badge"]')?.textContent).toBe("4×2");
    await page.press(window.document.body as unknown as Element, "Escape");
    expect(page.container.querySelector('[data-testid="size-badge"]')).toBeNull();
    const links = page.container.querySelector('[data-card="links"]') as unknown as HTMLElement;
    expect(links.getAttribute("aria-label")).toContain("1 row tall");
    expect(page.button("Discard changes")).toBeUndefined();
    await page.unmount();
  });

  test("Auto arrange fills the rows without moving a card, and can be undone", async () => {
    const page = await render();
    const order = tiles(page.container);
    const seasons = () => page.container.querySelector('[data-card="seasons"]')!.getAttribute("aria-label");
    expect(seasons()).toContain("2 of 4 columns wide");
    await page.click(page.button("Auto arrange"));
    expect(tiles(page.container)).toEqual(order);
    expect(seasons()).not.toContain("2 of 4 columns wide");
    expect(page.button("Auto arrange")!.disabled).toBe(true);
    await page.click(page.button("Undo auto arrange"));
    expect(seasons()).toContain("2 of 4 columns wide");
    expect(page.button("Undo auto arrange")).toBeUndefined();
    await page.unmount();
  });

  test("Discard changes puts the saved layout back", async () => {
    const page = await render();
    await page.click(labelled(page.container, "Move Work-day streak down"));
    expect(tiles(page.container).slice(0, 2)).toEqual(["xp", "streak"]);
    await page.click(page.button("Discard changes"));
    expect(tiles(page.container).slice(0, 2)).toEqual(["streak", "xp"]);
    expect(page.button("Discard changes")).toBeUndefined();
    await page.unmount();
  });
});
