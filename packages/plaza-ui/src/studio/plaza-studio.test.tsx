import { COSMETICS, DEFAULT_STYLES, type CollectionStudio } from "@plaza/contracts";
import { Window } from "happy-dom";
import { afterAll, beforeAll, expect, test, vi } from "vite-plus/test";
import type { StudioPack } from "./sandbox";

const window = new Window({ url: "https://space.test/god-mode/" });
const network = vi.fn(async () => new Response(null, { status: 500 }));

const data: CollectionStudio = {
  seasons: [],
  cosmetics: [],
  border: COSMETICS.border.map((def) => ({
    id: def.id,
    name: def.name,
    rarity: def.rarity,
    owned: false,
    equipped: DEFAULT_STYLES.border === def.id,
    rules: [...def.rules],
    requirement: "Level 9",
    seasons: [],
    grandfathered: false,
    animated: false,
  })),
  name_style: [],
  card_style: [],
  background: [],
  achievements: [],
  season_rewards: [],
  covers: [{ id: "bara", name: "Bara", unlocked: true, requirement: "Free" }],
};

beforeAll(async () => {
  Object.assign(globalThis, {
    window,
    document: window.document,
    HTMLElement: window.HTMLElement,
    HTMLFormElement: window.HTMLFormElement,
    HTMLInputElement: window.HTMLInputElement,
    DocumentFragment: window.DocumentFragment,
    Element: window.Element,
    NodeFilter: window.NodeFilter,
    Node: window.Node,
    MutationObserver: window.MutationObserver,
    ResizeObserver: window.ResizeObserver,
    getComputedStyle: window.getComputedStyle.bind(window),
    matchMedia: window.matchMedia.bind(window),
    location: window.location,
    requestAnimationFrame: (callback: () => void) => setTimeout(callback, 0),
    cancelAnimationFrame: (id: number) => clearTimeout(id),
    IS_REACT_ACT_ENVIRONMENT: true,
    fetch: network,
  });
  for (const name of ["navigator", "localStorage", "Event", "CustomEvent"] as const)
    Object.defineProperty(globalThis, name, { value: window[name], configurable: true });
  await import("./plaza-studio");
}, 240_000);
afterAll(() => window.close());

async function render(loadCollection: () => Promise<unknown>) {
  const { act } = await import("react");
  const { createRoot } = await import("react-dom/client");
  const { createMemoryRouter, RouterProvider } = await import("react-router");
  const { PlazaStudio } = await import("./plaza-studio");
  const sent: StudioPack[] = [];
  // Under a data router with a basename, as in God Mode.
  const host = createMemoryRouter(
    [{ path: "*", element: <PlazaStudio loadCollection={loadCollection} onSend={(pack) => sent.push(pack)} /> }],
    { basename: "/god-mode", initialEntries: ["/god-mode/integrations/plaza"] },
  );
  const view = window.document.createElement("div") as unknown as HTMLElement;
  window.document.body.append(view as never);
  const root = createRoot(view);
  const settle = () => act(async () => new Promise((resolve) => setTimeout(resolve, 60)));
  await act(async () => root.render(<RouterProvider router={host} />));
  await settle();
  await settle();
  const button = (name: string) =>
    [...view.querySelectorAll<HTMLElement>("button")].find(
      (el) => (el.getAttribute("aria-label") ?? el.textContent)?.trim() === name,
    );
  return {
    view,
    sent,
    hostAt: () => host.state.location.pathname,
    press: async (name: string) => {
      const el = button(name);
      expect(el, name).toBeTruthy();
      await act(async () => {
        // Radix tabs switch on mousedown.
        el!.dispatchEvent(new window.MouseEvent("mousedown", { bubbles: true, button: 0 }) as never);
        el!.click();
      });
      await settle();
    },
    unmount: () => act(async () => root.unmount()),
  };
}

test("shows the real Collection, switches member, and opens and sends the chosen pack without the host moving", async () => {
  const studio = await render(async () => data);
  const overall = () => studio.view.querySelector('[data-testid="overall"]')?.textContent;
  expect(overall()).toContain("100%");
  await studio.press("New member");
  expect(overall()).not.toContain("100%");

  await studio.press("Open packs");
  await studio.press("Deluxe pack, L, 12 cards");
  await studio.press("Flanges pack, L, 12 cards");
  await studio.press("Send this pack");
  expect(studio.sent).toEqual([{ kind: "deluxe", category: "flanges" }]);
  await studio.press("Open pack");
  expect(studio.view.querySelector('[data-testid="sealed-pack"]')?.getAttribute("data-kind")).toBe("deluxe");

  await studio.press("Wardrobe pack, 3 items");
  await studio.press("Open pack");
  expect(studio.view.querySelector('[data-testid="item-pack-stage"]')).toBeTruthy();
  expect(studio.hostAt()).toBe("/god-mode/integrations/plaza");
  await studio.unmount();
  expect(network).not.toHaveBeenCalled();
});

test("a refused load says why and can be tried again", async () => {
  const load = vi
    .fn<() => Promise<unknown>>()
    .mockRejectedValueOnce({ error: "Plaza is off." })
    .mockResolvedValue(data);
  const studio = await render(load);
  expect(studio.view.querySelector('[role="alert"]')?.textContent).toBe("Plaza is off.");
  await studio.press("Try again");
  expect(studio.view.querySelector('[data-testid="collection-hub"]')).toBeTruthy();
  await studio.unmount();
});
