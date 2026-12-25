import { roomById, SERIES_1, type LobbyInventory } from "@plaza/contracts";
import { Window } from "happy-dom";
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vite-plus/test";

// Loading the panel module the first time is slow on a cold transform cache.
const COLD = 60_000;

// The Inventory panel: owned items with Carry and Put away, the hand's Use and Show, the sketch
// pad, and what is still shut. The API and the room plays are mocked, so no network and no canvas.

const carry = vi.hoisted(() => vi.fn());
const play = vi.hoisted(() => vi.fn());
const hold = vi.hoisted(() => vi.fn());
const state = vi.hoisted(() => ({ data: undefined as LobbyInventory | undefined, error: false }));
const book = vi.hoisted(() => ({
  owned: [] as { card_id: string; finish: string; count: number; first_at: string }[],
}));

vi.mock("./inventory-api", () => ({
  INVENTORY_KEY: ["lobby", "inventory"],
  useInventory: () => ({
    data: state.data,
    isPending: false,
    isError: state.error,
    refetch: () => Promise.resolve(),
  }),
  useCarry: () => ({ mutate: carry, isPending: false }),
  useHoldCard: () => ({ mutate: hold, isPending: false }),
}));
vi.mock("../../lib/collection-api", () => ({ useCollectionMe: () => ({ data: undefined }) }));
vi.mock("../../lib/cards-api", () => ({
  useCardsMe: () => ({
    data: { owned: book.owned },
    isPending: false,
    isError: false,
    refetch: () => Promise.resolve(),
  }),
}));
vi.mock("./world-items", async (original) => ({
  ...(await original<typeof import("./world-items")>()),
  playCarried: play,
}));

const window = new Window({ url: "https://space.test/" });
beforeAll(() => {
  Object.assign(globalThis, {
    window,
    document: window.document,
    HTMLElement: window.HTMLElement,
    HTMLInputElement: window.HTMLInputElement,
    HTMLButtonElement: window.HTMLButtonElement,
    HTMLCanvasElement: window.HTMLCanvasElement,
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
    fetch: () => Promise.reject(new Error("no network in tests")),
  });
  for (const name of ["navigator", "Event", "CustomEvent", "MouseEvent", "KeyboardEvent", "PointerEvent"] as const)
    Object.defineProperty(globalThis, name, { value: window[name], configurable: true });
});
afterAll(() => window.close());
beforeEach(() => {
  carry.mockReset();
  hold.mockReset();
  play.mockReset();
  book.owned = [];
  state.error = false;
  state.data = {
    items: [
      { id: "sketch-pad", source: "starter", granted_at: "2026-12-22T03:00:00.000Z" },
      { id: "paper-plane", source: "starter", granted_at: "2026-12-22T03:00:00.000Z" },
      { id: "rubber-duck", source: "unlock", granted_at: "2026-11-02T05:00:00.000Z" },
    ],
    carried: null,
    locked: [{ id: "rc-car", requirement: "Level 10 or Season bronze trophy" }],
  };
});

async function render({ pad = false } = {}) {
  const [{ act }, { createRoot }, panel] = await Promise.all([
    import("react"),
    import("react-dom/client"),
    import("./panel-inventory"),
  ]);
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const onClose = vi.fn();
  const onPad = vi.fn();
  await act(async () =>
    root.render(
      <panel.InventoryPanel
        room={roomById("lounge")}
        onClose={onClose}
        closeTitle="Close"
        compact={false}
        pad={pad}
        onPad={onPad}
      />,
    ),
  );
  const click = (el: Element | null | undefined) => act(async () => (el as HTMLElement).click());
  const button = (label: string) =>
    [...host.querySelectorAll<HTMLButtonElement>("button")].find(
      (b) => b.getAttribute("aria-label") === label || b.textContent?.trim() === label,
    );
  return { host, act, click, button, onClose, onPad, unmount: () => act(async () => root.unmount()) };
}

describe("InventoryPanel", () => {
  test(
    "lists what you own with rarity and a 44px Carry button each, and what is still shut",
    async () => {
      const view = await render();
      const owned = [...view.host.querySelectorAll("[data-item]")].map((el) => el.getAttribute("data-item"));
      expect(owned).toEqual(["sketch-pad", "paper-plane", "rubber-duck"]);
      expect(view.host.textContent).toContain("Uncommon");
      expect(view.host.textContent).toContain("Yours from the start.");
      expect(view.host.textContent).toContain("Yours since 2 Nov 2026.");
      let carryDuck = view.button("Carry the Rubber duck")!;
      expect(carryDuck.className).toContain("min-h-11");
      expect(carryDuck.getAttribute("aria-pressed")).toBe("false");
      // The locked ones stand in the same grid, right after yours and before the cards, with how to get them.
      const locked = view.host.querySelector('[data-locked="rc-car"]')!;
      expect(locked.textContent).toContain("To unlock: Level 10 or Season bronze trophy.");
      expect(locked.querySelector('[aria-label="Locked"]')).not.toBeNull();
      expect(locked.querySelector("button")).toBeNull();
      expect(locked.parentElement).toBe(view.host.querySelector('[data-item="rubber-duck"]')!.parentElement);
      expect(locked.previousElementSibling!.getAttribute("data-item")).toBe("rubber-duck");
      const cards = view.host.querySelector('[data-testid="inventory-cards"]')!;
      expect(locked.compareDocumentPosition(cards) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      const tiles = () => ["[data-item]", "[data-locked]"].map((all) => view.host.querySelectorAll(all).length);
      const [mine, shut] = tiles();
      expect(view.host.textContent).toContain(`Items ${mine} of ${mine! + shut!}`);
      await view.click(view.button("Locked"));
      expect(tiles()).toEqual([0, shut]);
      await view.click(view.button("Yours"));
      expect(tiles()).toEqual([mine, 0]);
      await view.click(view.button("All"));
      expect(tiles()).toEqual([mine, shut]);
      expect(view.host.querySelector('[data-testid="inventory-hand"]')!.textContent).toContain("Nothing");
      carryDuck = view.button("Carry the Rubber duck")!;
      await view.click(carryDuck);
      expect(carry).toHaveBeenCalledWith("rubber-duck", expect.anything());
      await view.unmount();
    },
    COLD,
  );

  test("the item in hand can be used, shown and put away; the close button closes", async () => {
    state.data = { ...state.data!, carried: "rubber-duck" };
    const view = await render();
    const hand = view.host.querySelector('[data-testid="inventory-hand"]')!;
    expect(hand.textContent).toContain("Rubber duck");
    expect(view.button("Put away the Rubber duck")!.getAttribute("aria-pressed")).toBe("true");
    play.mockReturnValue("done");
    await view.click(view.button("Squeeze the duck"));
    expect(play).toHaveBeenCalledWith("rubber-duck", "use");
    await view.click(view.button("Show"));
    expect(play).toHaveBeenLastCalledWith("rubber-duck", "show");
    await view.click(view.button("Put away"));
    expect(carry).toHaveBeenCalledWith(null, expect.anything());
    await view.click(view.button("Close"));
    expect(view.onClose).toHaveBeenCalled();
    await view.unmount();
  });

  test("using the sketch pad opens the drawing pad, which can be held up", async () => {
    state.data = { ...state.data!, carried: "sketch-pad" };
    play.mockReturnValue("pad");
    const closed = await render();
    await closed.click(closed.button("Doodle on the pad"));
    expect(closed.onPad).toHaveBeenCalledWith(true);
    await closed.unmount();
    const open = await render({ pad: true });
    expect(open.host.querySelector('[data-testid="inventory-pad"]')).not.toBeNull();
    play.mockReturnValue("done");
    await open.click(open.button("Hold it up"));
    expect(play).toHaveBeenLastCalledWith("sketch-pad", "show");
    await open.unmount();
  });

  test("a play outside a room says so", async () => {
    state.data = { ...state.data!, carried: "paper-plane" };
    play.mockReturnValue(null);
    const view = await render();
    await view.click(view.button("Throw the plane"));
    expect(view.host.querySelector('[role="status"]')!.textContent).toMatch(/room first/);
    await view.unmount();
  });

  test("a failed load offers to try again", async () => {
    state.data = undefined;
    state.error = true;
    const view = await render();
    expect(view.host.textContent).toContain("did not load");
    expect(view.button("Try again")).toBeDefined();
    await view.unmount();
  });
  test("held card: shown in the hand with Show card and Put away", async () => {
    const card = SERIES_1.find((c) => c.rarity === "rare")!;
    state.data = { ...state.data!, held_card: { id: card.id, finish: "foil" } };
    play.mockReturnValue("done");
    const view = await render();
    const hand = view.host.querySelector('[data-testid="inventory-held-card"]')!;
    expect(hand.textContent).toContain(card.name);
    expect(hand.textContent).toContain("Foil");
    await view.click(view.button("Show card"));
    expect(play).toHaveBeenCalledWith("held-card", "use");
    await view.click(view.button("Put away"));
    expect(hold).toHaveBeenCalledWith(null, expect.anything());
    await view.unmount();
  });

  test("cards: the rarest first, a tile holds that print, search narrows, the held one can be put away", async () => {
    const common = SERIES_1.find((c) => c.rarity === "common")!;
    const legendary = SERIES_1.find((c) => c.rarity === "legendary")!;
    const rare = SERIES_1.find((c) => c.rarity === "rare")!;
    const at = "2026-12-01T00:00:00Z";
    book.owned = [
      { card_id: common.id, finish: "standard", count: 1, first_at: at },
      { card_id: legendary.id, finish: "holo", count: 1, first_at: at },
      { card_id: rare.id, finish: "foil", count: 2, first_at: at },
    ];
    const view = await render();
    const tiles = () =>
      [...view.host.querySelectorAll("[data-card-tile]")].map((el) => el.getAttribute("data-card-tile"));
    expect(tiles()).toEqual([`${legendary.id}:holo`, `${rare.id}:foil`, `${common.id}:standard`]);
    const tile = view.button(`Hold ${legendary.name}, Legendary, Holo`)!;
    expect(tile.className).toContain("h-auto");
    await view.click(tile);
    expect(hold).toHaveBeenCalledWith({ id: legendary.id, finish: "holo" }, expect.anything());
    const search = view.host.querySelector<HTMLInputElement>('input[type="search"]')!;
    await view.act(async () => {
      Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")!.set!.call(search, "foil");
      search.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(tiles()).toEqual([`${rare.id}:foil`]);
    await view.unmount();
  });
});
