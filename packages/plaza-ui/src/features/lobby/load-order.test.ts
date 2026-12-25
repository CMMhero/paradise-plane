import { afterEach, expect, test, vi } from "vite-plus/test";

// The lobby's modules lean on each other in circles, so one that loads first can meet a neighbour that is not
// there yet and take the whole page down with it. Whatever chunk opens first, it must load on its own.
const DOORS: Record<string, () => Promise<object>> = {
  "the lobby page": () => import("./lobby-page"),
  "the session in the background": () => import("./auto-presence"),
  "the header's menu": () => import("./lobby-presence"),
  "the unlock toast": () => import("./unlock-toaster"),
  "the panels about you": () => import("./you-panels"),
  "a collectible's stage": () => import("./item-stage"),
  "a still of the figure": () => import("./avatar-preview"),
  "a gadget's art": () => import("./item-art-view"),
  "the wardrobe": () => import("./world-wardrobe"),
  "the arrivals": () => import("./arrival-fx-more"),
  "Plaza's pages": () => import("../../plaza-pages"),
};

afterEach(() => vi.resetModules());

for (const [name, open] of Object.entries(DOORS))
  test(`${name} can load first`, async () => {
    vi.resetModules();
    expect(Object.keys(await open()).length).toBeGreaterThan(0);
  }, 120_000);
