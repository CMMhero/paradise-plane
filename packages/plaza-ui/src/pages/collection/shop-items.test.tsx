import type { CollectionMe } from "@plaza/contracts";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Window } from "happy-dom";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from "vite-plus/test";
import { PacksApiError } from "../../lib/packs-api";
import { filterShop, NO_SHOP_FILTER, shopEntries } from "./shop-filter";

// The coin shop in a real DOM: browse, open an item, confirm, buy once, wear it. No network.
const api = vi.hoisted(() => ({ buy: vi.fn(), equip: vi.fn(), carry: vi.fn(), save: vi.fn() }));
vi.mock("../../lib/packs-api", async (actual) => ({
  ...(await actual<typeof import("../../lib/packs-api")>()),
  buyShopItem: api.buy,
}));
vi.mock("../../lib/collection-api", async (actual) => ({
  ...(await actual<typeof import("../../lib/collection-api")>()),
  putEquip: api.equip,
}));
vi.mock("../../features/lobby/inventory-api", () => ({ INVENTORY_KEY: ["lobby", "inventory"], putCarry: api.carry }));
vi.mock("../../features/lobby/lobby-api", () => ({
  fetchLobbyMe: async () => ({ avatar: { hat: "none", color: "#c81e2c" } }),
  saveAvatar: api.save,
}));
vi.mock("../../features/lobby/use-lobby", () => ({
  LOBBY_ME_KEY: ["lobby", "me"],
  useLobbyMe: () => ({ data: undefined }),
}));

const window = new Window({ url: "https://space.test/" });
beforeAll(() => {
  Object.assign(globalThis, {
    window,
    document: window.document,
    HTMLElement: window.HTMLElement,
    HTMLFormElement: window.HTMLFormElement,
    HTMLInputElement: window.HTMLInputElement,
    HTMLButtonElement: window.HTMLButtonElement,
    Element: window.Element,
    SVGElement: window.SVGElement,
    Node: window.Node,
    DocumentFragment: window.DocumentFragment,
    getComputedStyle: window.getComputedStyle.bind(window),
    requestAnimationFrame: () => 0,
    cancelAnimationFrame: () => {},
    ResizeObserver: class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
    MutationObserver: window.MutationObserver,
    NodeFilter: window.NodeFilter,
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  for (const name of [
    "navigator",
    "Event",
    "CustomEvent",
    "MouseEvent",
    "KeyboardEvent",
    "PointerEvent",
    "FocusEvent",
  ] as const)
    Object.defineProperty(globalThis, name, { value: window[name], configurable: true });
});
afterAll(() => window.close());

const row = (id: string, over: object = {}) => ({
  id,
  name: id,
  rarity: "common",
  owned: false,
  equipped: false,
  rules: [],
  requirement: "Streak 7/10 days, or 20 coins, or the Wardrobe pack",
  seasons: [],
  grandfathered: false,
  animated: false,
  ...over,
});
const data = {
  context: { level: 3, badges: [], seasons: [], pack_items: [] },
  achievements: [],
  cosmetics: [
    { ...row("hat:bowler"), field: "hat", value: "bowler" },
    { ...row("hat:crown"), field: "hat", value: "crown" },
    { ...row("hat:hijab", { owned: true }), field: "hat", value: "hijab" },
    { ...row("gadget:kite"), field: "gadget", value: "kite" },
    { ...row("title:pack-rat", { owned: true }), field: "title", value: "pack-rat" },
  ],
  border: [row("vines")],
  name_style: [],
  card_style: [],
  background: [],
} as unknown as CollectionMe;

describe("the shelves", () => {
  const entries = shopEntries(data);
  const keys = (over: object, coins = 1000) =>
    filterShop(entries, { ...NO_SHOP_FILTER, ...over }, coins).map((e) => e.key);

  test("only what is sold and listed; owned ones hide until asked for", () => {
    expect(entries.map((e) => e.key).sort()).toEqual([
      "border:vines",
      "hat:bowler",
      "hat:crown",
      "item:kite",
      "title:pack-rat",
    ]);
    expect(keys({})).not.toContain("title:pack-rat");
    expect(keys({ showOwned: true })).toContain("title:pack-rat");
  });

  test("shelf, rarity, price, search and order", () => {
    expect(keys({ shelf: "hats" })).toEqual(["hat:bowler", "hat:crown"]);
    expect(keys({ rarities: ["legendary"] })).toEqual(["hat:crown"]);
    expect(keys({ affordable: true }, 20)).toEqual(["hat:bowler", "border:vines"]);
    expect(keys({ query: "crown" })).toEqual(["hat:crown"]);
    expect(keys({ sort: "price-desc" })[0]).toBe("hat:crown");
  });
});

describe("buying", () => {
  let host: HTMLElement;
  let root: Root;
  const find = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`);
  // A mutation reports on a timer, so give it one tick.
  const click = (id: string) =>
    act(async () => {
      find(id)!.click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  const show = async (key: string, coins = 30) => {
    const { ShopItems } = await import("./shop-items");
    await act(async () =>
      root.render(
        <QueryClientProvider client={new QueryClient()}>
          <MemoryRouter initialEntries={[`/?item=${encodeURIComponent(key)}`]}>
            <ShopItems data={data} name="Ana" coins={coins} />
          </MemoryRouter>
        </QueryClientProvider>,
      ),
    );
  };
  beforeEach(() => {
    for (const mock of Object.values(api)) mock.mockReset();
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    host.remove();
  });

  test("a link opens the item with its ways and the balance; buying asks first, then offers to wear it", async () => {
    api.buy.mockResolvedValue({ item: "hat:bowler", price: 20, coins: 10, created: true });
    await show("hat:bowler");
    expect(find("shop-ways")!.textContent).toContain("Streak 7/10 days");
    expect(find("shop-balance")!.textContent).toBe("You have 30 coins.");
    await click("shop-buy");
    expect(api.buy).not.toHaveBeenCalled();
    expect(find("shop-balance")!.textContent).toBe("Spend 20 of your 30 coins? You keep 10.");
    await click("shop-confirm");
    expect(api.buy).toHaveBeenCalledTimes(1);
    expect(find("shop-balance")!.textContent).toContain("You have 10 coins left.");
    await click("shop-wear");
    expect(api.save).toHaveBeenCalledWith({ hat: "bowler", color: "#c81e2c" });
    expect(find("shop-wear")!.textContent).toBe("Worn");
  });

  test("a failed purchase is tried again with the same request id, so it can only be paid once", async () => {
    api.buy.mockRejectedValueOnce(new TypeError("offline"));
    api.buy.mockResolvedValue({ item: "border:vines", price: 20, coins: 10, created: false });
    await show("border:vines");
    await click("shop-buy");
    await click("shop-confirm");
    expect(document.querySelector('[role="alert"]')!.textContent).toContain("you will not pay twice");
    await click("shop-confirm");
    expect(api.buy.mock.calls[0]).toEqual(api.buy.mock.calls[1]);
    await click("shop-wear");
    expect(api.equip).toHaveBeenCalledWith({ border: "vines" });
  });

  test("short coins cannot buy; owned by now offers to wear; a gadget is carried", async () => {
    await show("hat:crown");
    expect((find("shop-buy") as unknown as HTMLButtonElement).disabled).toBe(true);
    expect(find("shop-balance")!.textContent).toBe("You have 30 coins, 130 short.");
    api.buy.mockRejectedValue(new PacksApiError(409, "owned"));
    await act(async () => root.unmount());
    root = createRoot(host);
    await show("item:kite", 500);
    await click("shop-buy");
    await click("shop-confirm");
    expect(find("shop-balance")!.textContent).toContain("You already have this one.");
    await click("shop-wear");
    expect(api.carry).toHaveBeenCalledWith("kite");
  });
});
