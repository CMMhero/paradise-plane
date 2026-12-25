import {
  DEFAULT_PROFILE_THEME,
  DEFAULT_STYLES,
  type CollectionItem,
  type CollectionMe,
  type EquippedStyles,
  type ProfileView,
  type WornStyles,
} from "@plaza/contracts";
import { Window } from "happy-dom";
import { afterAll, beforeAll, expect, test } from "vite-plus/test";
import { createApiClient, setApiClient } from "../../../lib/api-client";

const window = new Window({ url: "https://space.test/" });
/** Every equip sent, and what the server answers to the next one. */
let sent: unknown[] = [];
let refuse = false;

beforeAll(() => {
  Object.assign(globalThis, {
    window,
    document: window.document,
    HTMLElement: window.HTMLElement,
    HTMLFormElement: window.HTMLFormElement,
    Element: window.Element,
    Node: window.Node,
    NodeFilter: window.NodeFilter,
    MutationObserver: window.MutationObserver,
    getComputedStyle: window.getComputedStyle.bind(window),
    requestAnimationFrame: () => 0,
    cancelAnimationFrame: () => {},
    ResizeObserver: class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
    IS_REACT_ACT_ENVIRONMENT: true,
    fetch: async (url: string, init?: RequestInit) => {
      if (init?.method !== "PUT" || !String(url).includes("/collection/equip")) throw new Error("no network in tests");
      const body = JSON.parse(init.body as string) as Partial<EquippedStyles>;
      sent.push(body);
      return refuse
        ? new Response(JSON.stringify({ error: "locked", message: "That needs level 12." }), { status: 403 })
        : new Response(JSON.stringify({ ...DEFAULT_STYLES, ...body }), { status: 200 });
    },
  });
  Object.assign(window, { matchMedia: () => ({ matches: true, addEventListener() {}, removeEventListener() {} }) });
  for (const name of [
    "navigator",
    "Event",
    "CustomEvent",
    "MouseEvent",
    "KeyboardEvent",
    "FocusEvent",
    "PointerEvent",
  ] as const)
    Object.defineProperty(globalThis, name, { value: window[name], configurable: true });
});
// The first import of the page is slow on a busy machine; it is not part of any test.
beforeAll(async () => {
  setApiClient(createApiClient({ getToken: async () => "token" }));
  await import("./customise-page");
}, 60_000);
afterAll(() => window.close());

const SUB = "u-rina";
const profile: ProfileView = {
  sub: SUB,
  avatar_url: null,
  level: null,
  slug: "rina",
  name: "Rina Wulandari",
  display_name: "Rina",
  headline: "",
  bio: "",
  links: [],
  accent: "biru",
  layout: "card",
  theme: DEFAULT_PROFILE_THEME,
  cover_url: null,
  link_icons: {},
  is_self: true,
  is_public: true,
  public_url: null,
  hold: null,
  blocks: [],
};
const item = (id: string, name: string, over: Partial<CollectionItem> = {}): CollectionItem => ({
  id,
  name,
  rarity: "rare",
  owned: true,
  equipped: false,
  rules: [],
  requirement: "Reach level 12.",
  seasons: [],
  grandfathered: false,
  animated: false,
  ...over,
});
const collection = (kept = false) =>
  ({
    equipped: { ...DEFAULT_STYLES, border: "laurel" },
    border: [
      item("none", "None"),
      item("laurel", "Laurel", { equipped: true, grandfathered: kept }),
      item("shimmer", "Shimmer"),
      item("koi", "Koi", { owned: false }),
    ],
    name_style: [item("plain", "Plain", { equipped: true })],
    card_style: [item("default", "Standard", { equipped: true })],
    background: [item("none", "None", { equipped: true }), item("cyber", "Cyber grid")],
    cosmetics: [{ ...item("title:night-owl", "Night Owl Engineer"), field: "title", value: "night-owl" }],
  }) as unknown as CollectionMe;

async function render(options: { kept?: boolean } = {}) {
  sent = [];
  refuse = false;
  const [{ act }, { createRoot }, { QueryClient, QueryClientProvider }, { MemoryRouter }, ctx, page, api] =
    await Promise.all([
      import("react"),
      import("react-dom/client"),
      import("@tanstack/react-query"),
      import("react-router"),
      import("../../../plaza-context"),
      import("./customise-page"),
      import("../../../lib/collection-api"),
    ]);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  const worn = { [SUB]: { ...DEFAULT_STYLES, border: "laurel", chat_bubble: "classic", chat_color: null } };
  client.setQueryData(api.stylesKey([SUB]), worn);
  // A list elsewhere on the page that shows this person too.
  client.setQueryData(api.stylesKey([SUB, "u-budi"]), { ...worn, "u-budi": { ...DEFAULT_STYLES } });
  client.setQueryData(api.COLLECTION_ME_KEY, collection(options.kept));
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <ctx.PlazaLocationProvider
            value={{ basePath: "/acme/plaza", serverBase: "/plaza", workspaceSlug: "acme", mode: "app" }}
          >
            <page.CustomisableProfile sub={SUB} view={profile} />
          </ctx.PlazaLocationProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    ),
  );
  const get = (selector: string) => host.querySelector<HTMLElement>(selector);
  const button = (text: string) =>
    [...host.querySelectorAll<HTMLElement>("button")].find((el) => el.textContent?.trim() === text);
  const pointer = (type: "pointerover" | "pointerout", el: HTMLElement, to: HTMLElement | null = null) =>
    act(async () => {
      // React makes enter and leave out of over and out.
      const init = { bubbles: true, relatedTarget: to, pointerType: "mouse" };
      el.dispatchEvent(new PointerEvent(type, init as unknown as PointerEventInit));
    });
  const click = (el: HTMLElement) =>
    act(async () => {
      el.click();
      await new Promise((resolve) => setTimeout(resolve, 5));
    });
  return {
    get,
    button,
    click,
    option: (id: string) => get(`[data-style-option="${id}"]`)!,
    /** The border on the profile's own photo, not on a tile. */
    border: () => get('[data-testid="profile-body"] [data-border]')?.dataset.border ?? "none",
    elsewhere: () => client.getQueryData<Record<string, EquippedStyles>>(api.stylesKey([SUB, "u-budi"]))![SUB]!.border,
    worn: () => client.getQueryData<Record<string, WornStyles>>(api.stylesKey([SUB]))![SUB]!,
    hover: (el: HTMLElement) => pointer("pointerover", el),
    leave: (el: HTMLElement) => pointer("pointerout", el, document.body),
    unmount: () => act(async () => root.unmount()),
  };
}

test("a pencil opens Customize on its own part; pointing at an option shows it on the profile and saves nothing", async () => {
  const ui = await render();
  expect(ui.get("[data-testid=style-panel]")).toBeNull();
  await ui.click(ui.get('[data-edit-part="border"]')!);
  expect(ui.get('[role="radiogroup"]')!.getAttribute("aria-label")).toBe("Border");
  expect(ui.border()).toBe("laurel");
  await ui.hover(ui.option("shimmer"));
  expect(ui.border()).toBe("shimmer");
  await ui.leave(ui.option("shimmer"));
  expect(ui.border()).toBe("laurel");
  expect(ui.elsewhere()).toBe("laurel");
  expect(sent).toEqual([]);
  await ui.unmount();
});

test("a click wears it at once everywhere, and Undo puts the old one back", async () => {
  const ui = await render();
  await ui.click(ui.button("Customize")!);
  await ui.click(ui.option("shimmer"));
  expect(sent).toEqual([{ border: "shimmer" }]);
  expect(ui.border()).toBe("shimmer");
  expect(ui.elsewhere()).toBe("shimmer");
  expect(ui.option("shimmer").getAttribute("aria-checked")).toBe("true");
  expect(ui.get("[data-testid=style-status]")!.textContent).toContain("Now wearing Shimmer");
  await ui.click(ui.button("Undo")!);
  expect(sent).toEqual([{ border: "shimmer" }, { border: "laurel" }]);
  expect(ui.border()).toBe("laurel");
  expect(ui.elsewhere()).toBe("laurel");
  await ui.unmount();
});

test("a locked one can be tried and says how to unlock it, but is never sent", async () => {
  const ui = await render();
  await ui.click(ui.button("Customize")!);
  expect(ui.option("koi").getAttribute("aria-label")).toBe("Koi, Rare, locked. Reach level 12.");
  await ui.click(ui.option("koi"));
  expect(ui.border()).toBe("koi");
  expect(ui.get("[data-testid=style-locked]")!.textContent).toContain("Koi is locked. Reach level 12.");
  expect(sent).toEqual([]);
  // Closing leaves nothing of the try behind.
  await ui.click(ui.button("Done")!);
  expect(ui.border()).toBe("laurel");
  await ui.unmount();
});

test("a refusal takes the choice back and says why", async () => {
  const ui = await render();
  await ui.click(ui.button("Customize")!);
  refuse = true;
  await ui.click(ui.option("shimmer"));
  expect(sent).toEqual([{ border: "shimmer" }]);
  expect(ui.border()).toBe("laurel");
  expect(ui.elsewhere()).toBe("laurel");
  expect(ui.get("[role=alert]")!.textContent).toBe("That needs level 12.");
  await ui.unmount();
});

test("something kept from before asks first, because Undo could not bring it back", async () => {
  const ui = await render({ kept: true });
  await ui.click(ui.button("Customize")!);
  await ui.click(ui.option("shimmer"));
  expect(sent).toEqual([]);
  expect(ui.get("[role=alert]")!.textContent).toContain("You kept Laurel from before");
  await ui.click(ui.button("Change anyway")!);
  expect(sent).toEqual([{ border: "shimmer" }]);
  expect(ui.button("Undo")).toBeUndefined();
  await ui.unmount();
});

test("the background can go behind the app too: off at first, one switch, and trying one on never moves it", async () => {
  const ui = await render();
  await ui.click(ui.get('[data-edit-part="background"]')!);
  const toggle = () => ui.get('[data-testid=style-panel] [role="switch"]')!;
  expect(toggle().getAttribute("aria-checked")).toBe("false");
  await ui.click(toggle());
  expect(sent).toEqual([{ app_background: true }]);
  expect(toggle().getAttribute("aria-checked")).toBe("true");
  // The app reads what is worn: the option under the pointer shows on the profile only.
  const { appBackground } = await import("../../../components/cosmetics");
  await ui.hover(ui.option("cyber"));
  expect(ui.get("[data-testid=profile-body]")!.dataset.stage).toBe("true");
  expect(appBackground(ui.worn())).toBeNull();
  await ui.click(ui.option("cyber"));
  expect(appBackground(ui.worn())).toBe("cyber");
  refuse = true;
  await ui.click(toggle());
  expect(toggle().getAttribute("aria-checked")).toBe("true");
  await ui.unmount();
});

test("titles can be taken off; the options come from the Collection", async () => {
  const { partItems, withWorn } = await import("./style-items");
  const me = collection();
  expect(partItems(me, "title").map((entry) => entry.id)).toEqual(["none", "night-owl"]);
  expect(partItems(me, "border").map((entry) => entry.id)).toEqual(["none", "laurel", "shimmer", "koi"]);
  const after = withWorn(me, "title", "night-owl");
  expect(partItems(after, "title").map((entry) => entry.equipped)).toEqual([false, true]);
  expect(after.equipped.title).toBe("night-owl");
});
