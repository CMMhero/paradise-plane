import { DEFAULT_PROFILE_THEME, DEFAULT_STYLES, type ProfileView } from "@plaza/contracts";
import { Window } from "happy-dom";
import type { ReactNode } from "react";
import { afterAll, beforeAll, expect, test } from "vite-plus/test";
import type { PlazaLocation } from "../../plaza-context";

const window = new Window({ url: "https://space.test/" });

beforeAll(() => {
  Object.assign(globalThis, {
    window,
    document: window.document,
    HTMLElement: window.HTMLElement,
    Element: window.Element,
    Node: window.Node,
    NodeFilter: window.NodeFilter,
    MutationObserver: window.MutationObserver,
    getComputedStyle: window.getComputedStyle.bind(window),
    requestAnimationFrame: () => 0,
    cancelAnimationFrame: () => {},
    ResizeObserver: class {
      observe() {}
      disconnect() {}
    },
    IS_REACT_ACT_ENVIRONMENT: true,
    fetch: () => Promise.reject(new Error("no network in tests")),
  });
  for (const name of ["navigator", "Event", "CustomEvent", "MouseEvent", "KeyboardEvent", "FocusEvent"] as const)
    Object.defineProperty(globalThis, name, { value: window[name], configurable: true });
});
// The popup brings the Collection pieces of Customize: its first import is slow on a busy machine.
beforeAll(() => import("./profile-popup").then(() => undefined), 60_000);
afterAll(() => window.close());

const SUB = "u-rina";
const profile: ProfileView = {
  sub: SUB,
  avatar_url: null,
  level: "supervisor",
  slug: "rina",
  name: "Rina Wulandari",
  headline: "Supervisor",
  bio: "",
  links: [],
  accent: "biru",
  layout: "card",
  theme: DEFAULT_PROFILE_THEME,
  cover_url: null,
  link_icons: {},
  is_self: false,
  is_public: true,
  public_url: null,
  hold: null,
  blocks: [],
};

type Options = {
  router?: boolean;
  features?: readonly string[] | null;
  location?: Partial<Omit<PlazaLocation, "serverBase">>;
};

/** Renders `ui` the way a Plaza root does, with the profile and their styles already loaded. */
async function render(
  ui: (mods: { OpenProfile: typeof import("./profile-popup").OpenProfile }) => ReactNode,
  options: Options = {},
) {
  const [{ act }, { createRoot }, { QueryClient, QueryClientProvider }, { MemoryRouter }, ctx, popup, keys, styles] =
    await Promise.all([
      import("react"),
      import("react-dom/client"),
      import("@tanstack/react-query"),
      import("react-router"),
      import("../../plaza-context"),
      import("./profile-popup"),
      import("./profiles-api"),
      import("../../lib/collection-api"),
    ]);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  client.setQueryData(keys.profileKey(SUB), profile);
  client.setQueryData(styles.stylesKey([SUB]), {
    [SUB]: { ...DEFAULT_STYLES, name_style: "gold", card_style: "silver", background: "dots", title: "none" },
  });
  const location = { basePath: "/acme/plaza", serverBase: "/plaza", workspaceSlug: "acme", mode: "app" as const };
  const body = (
    <QueryClientProvider client={client}>
      <ctx.PlazaLocationProvider value={{ ...location, ...options.location }}>
        <ctx.PlazaFeaturesContext.Provider value={options.features ?? null}>
          {ui({ OpenProfile: popup.OpenProfile })}
        </ctx.PlazaFeaturesContext.Provider>
      </ctx.PlazaLocationProvider>
    </QueryClientProvider>
  );
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  await act(async () => root.render(options.router === false ? body : <MemoryRouter>{body}</MemoryRouter>));
  return {
    host,
    act,
    popup: () => document.querySelector<HTMLElement>("[data-testid=profile-popup]"),
    unmount: () => act(async () => root.unmount()),
  };
}

const person = ({ OpenProfile }: { OpenProfile: typeof import("./profile-popup").OpenProfile }) => (
  <OpenProfile sub={SUB} name="Rina Wulandari">
    <span>Rina Wulandari</span>
  </OpenProfile>
);

test("a person is a real, labelled button that opens their profile in a popup, styled as they dress it", async () => {
  const view = await render(person);
  const button = view.host.querySelector<HTMLButtonElement>('button[aria-label="Open Rina Wulandari\'s profile"]')!;
  expect(button.type).toBe("button");
  expect(button.className).toContain("focus-visible:ring-2");
  expect(view.popup()).toBeNull();

  await view.act(async () => button.click());
  const popup = view.popup()!;
  expect(popup).not.toBeNull();
  // Fits a phone: never taller than the screen, scrolls inside, and the close button stays while it does.
  expect(popup.className).toContain("max-h-[92dvh]");
  expect(popup.className).toContain("sm:max-w-3xl");
  const scroller = popup.querySelector<HTMLElement>("[data-testid=profile-popup-scroll]")!;
  expect(scroller.className).toContain("overflow-y-auto");
  const close = popup.querySelector<HTMLElement>("[data-testid=profile-popup-close]")!;
  expect(close.parentElement!.className).toContain("sticky");
  expect(close.textContent).toContain("Close");
  expect(popup.querySelectorAll("[data-testid=profile-popup-close]")).toHaveLength(1);
  // The plates sit on the card's tray.
  expect(popup.querySelector("[data-testid=profile-body]")).not.toBeNull();
  // Their own cosmetics, not the defaults.
  expect(popup.querySelector("[data-name-style=gold]")?.textContent).toContain("Rina Wulandari");
  expect(popup.querySelector("[data-card-style=silver]")).not.toBeNull();
  // The full page, under the Plaza mount.
  const link = [...popup.querySelectorAll("a")].find((a) => a.textContent === "Open full page")!;
  expect(link.getAttribute("href")).toBe("/acme/plaza/profile/u-rina");
  await view.unmount();
});

test("works without a router (an embed with no router context): the full-page link is a plain link", async () => {
  const view = await render(person, { router: false });
  await view.act(async () => view.host.querySelector("button")!.click());
  const link = [...view.popup()!.querySelectorAll("a")].find((a) => a.textContent === "Open full page")!;
  expect(link.getAttribute("href")).toBe("/acme/plaza/profile/u-rina");
  await view.unmount();
});

test("no button where profiles cannot open: feature off, or a paired screen", async () => {
  for (const options of [{ features: ["lobby"] }, { location: { mode: "device" as const } }]) {
    const view = await render(person, options);
    expect(view.host.querySelector("button")).toBeNull();
    expect(view.host.textContent).toBe("Rina Wulandari");
    await view.unmount();
  }
});

test("PersonLink shows the name in their style and opens the same popup", async () => {
  const { PersonLink } = await import("./profile-popup");
  const view = await render(() => (
    <p>
      Opened by <PersonLink sub={SUB} name="Rina Wulandari" />
    </p>
  ));
  const button = view.host.querySelector("button")!;
  expect(button.getAttribute("aria-label")).toBe("Open Rina Wulandari's profile");
  expect(button.className).toContain("truncate");
  await view.act(async () => button.click());
  expect(view.popup()).not.toBeNull();
  await view.unmount();
});
