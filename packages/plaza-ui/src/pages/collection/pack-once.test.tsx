import { Window } from "happy-dom";
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vite-plus/test";

// The UI kit (Radix) must load after the globals below exist, so nothing here imports it statically.
const window = new Window({ url: "https://space.test/" });

const seen = vi.hoisted(() => ({ chimes: [] as number[], bursts: 0 }));
vi.mock("../../components/cards/card-sounds", () => ({
  chime: (level: number) => seen.chimes.push(level),
  crackle() {},
  rip() {},
  riser() {},
  thump() {},
  unlockAudio() {},
  whoosh() {},
}));
vi.mock("./pack-fx", () => ({ createParticles: () => ({ burst: () => (seen.bursts += 1), stop() {} }) }));

beforeAll(() => {
  Object.assign(globalThis, {
    window,
    document: window.document,
    HTMLElement: window.HTMLElement,
    HTMLCanvasElement: window.HTMLCanvasElement,
    DocumentFragment: window.DocumentFragment,
    Element: window.Element,
    SVGElement: window.SVGElement,
    NodeFilter: window.NodeFilter,
    Node: window.Node,
    MutationObserver: window.MutationObserver,
    getComputedStyle: window.getComputedStyle.bind(window),
    requestAnimationFrame: (callback: () => void) => setTimeout(callback, 0),
    cancelAnimationFrame: (id: number) => clearTimeout(id),
    ResizeObserver: class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  Object.assign(window, {
    matchMedia: (query: string) => ({
      matches: query === "",
      addEventListener() {},
      removeEventListener() {},
    }),
  });
  Object.assign(globalThis, { matchMedia: (window as unknown as { matchMedia: unknown }).matchMedia });
  for (const name of [
    "navigator",
    "localStorage",
    "Event",
    "CustomEvent",
    "MouseEvent",
    "KeyboardEvent",
    "PointerEvent",
    "FocusEvent",
  ] as const)
    Object.defineProperty(globalThis, name, { value: window[name], configurable: true });
});

const ITEMS = [
  ["hat:beanie", "common"],
  ["glasses:brass-goggles", "rare"],
  ["outfit:star-robe", "epic"],
  ["hat:star-circlet", "legendary"],
] as const;
const CARDS = ["common", "rare", "rare", "epic"] as const;
const asked: string[] = [];

beforeAll(async () => {
  const { setApiClient } = await import("../../lib/api-client");
  const { ACTIVE_CARDS } = await import("../../components/cards/catalog");
  setApiClient({
    apiBase: "/plaza/api",
    fetch: async (path) => {
      asked.push(path);
      if (path.startsWith("/packs/items/"))
        return Response.json({
          pack_id: "0a000000-0000-4000-8000-000000000001",
          kind: "wardrobe",
          coins: 1,
          items: ITEMS.map(([key, rarity], slot) => ({ slot, key, rarity, is_new: true, pity: false })),
        });
      if (path.endsWith("/open"))
        return Response.json({
          pack_id: "p1",
          cards: CARDS.map((rarity, i) => ({
            slot: i + 1,
            card_id: ACTIVE_CARDS[i]!.id,
            rarity,
            finish: "standard",
            serial: null,
            is_new: true,
          })),
        });
      return Response.json({}, { status: 404 });
    },
  });
  await Promise.all([import("react-dom/client"), import("./item-pack-stage"), import("./pack-opening")]);
}, 60_000);
afterAll(() => window.close());
beforeEach(() => {
  seen.chimes = [];
  seen.bursts = 0;
  asked.length = 0;
});

const wait = async (ms: number) => {
  const { act } = await import("react");
  await act(async () => new Promise((resolve) => setTimeout(resolve, ms)));
};
const until = async (ready: () => boolean) => {
  for (let i = 0; i < 160 && !ready(); i++) await wait(50);
  expect(ready()).toBe(true);
};

/** The stage in StrictMode, as a dev build runs it: effects set up twice. */
async function mount(kind: "items" | "cards") {
  const { act, StrictMode } = await import("react");
  const { createRoot } = await import("react-dom/client");
  const { MemoryRouter } = await import("react-router");
  const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
  const { ItemPackStage } = await import("./item-pack-stage");
  const { PackStage } = await import("./pack-opening");
  const container = window.document.createElement("div") as unknown as HTMLElement;
  window.document.body.append(container as never);
  const root = createRoot(container);
  await act(async () => {
    root.render(
      <StrictMode>
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
          <MemoryRouter>
            {kind === "items" ? (
              <ItemPackStage packId="0a000000-0000-4000-8000-000000000001" kind="wardrobe" name="Ana" />
            ) : (
              <PackStage packId="p1" kind="standard" />
            )}
          </MemoryRouter>
        </QueryClientProvider>
      </StrictMode>,
    );
  });
  const fire = (element: Element, event: unknown) => act(async () => void element.dispatchEvent(event as Event));
  const find = (selector: string) => container.querySelector<HTMLElement>(selector);
  const tear = () =>
    fire(find('[data-testid="sealed-pack"]')!, new window.KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  return { container, fire, find, tear, close: () => act(async () => root.unmount()) };
}

describe("a rare find is announced once, as it turns", () => {
  for (const quick of [false, true])
    test(`item pack, ${quick ? "quick taps" : "left to turn by itself"}: one burst and one chime for each`, async () => {
      const { fire, find, tear, close } = await mount("items");
      await tear();
      await until(() => find('[data-testid="item-reveal"]') !== null);
      const torn = seen.bursts;
      for (const [index, [, rarity]] of ITEMS.entries()) {
        const reveal = () => find('[data-testid="item-reveal"]')!;
        expect(reveal().dataset.rarity).toBe(rarity);
        const before = seen.chimes.length;
        expect(before).toBe(ITEMS.slice(0, index).filter(([, r]) => r !== "common").length);
        const tap = () => fire(reveal(), new window.MouseEvent("click", { bubbles: true }));
        if (quick) for (let i = 0; i < 3; i++) await tap();
        else await until(() => reveal().querySelector("[data-flipped]") !== null);
        await wait(600);
        await tap();
      }
      expect(seen.chimes).toEqual([2, 3, 4]);
      expect(seen.bursts - torn).toBe(3);
      expect(find('[data-testid="item-pack-summary"]')).not.toBeNull();
      await close();
    }, 30_000);

  test("card pack, quick taps: one burst and one chime for each rare card, none for the commons", async () => {
    const { fire, find, tear, container, close } = await mount("cards");
    await tear();
    await until(() => find('[data-testid="card-stack"]') !== null);
    await wait(500);
    const torn = seen.bursts;
    const stage = find('[data-testid="pack-stage"]')!;
    for (let i = 0; i < 80 && stage.dataset.phase === "reveal"; i++) {
      await fire(stage, new window.MouseEvent("click", { bubbles: true }));
      await wait(60);
    }
    expect(stage.dataset.phase).toBe("summary");
    expect(seen.chimes).toEqual([0, 0, 1]);
    expect(seen.bursts - torn).toBe(3);
    expect(container.querySelectorAll('[data-testid="pack-summary"] .tcg-card')).toHaveLength(4);
    await close();
  }, 30_000);
});

describe("the stage is not text", () => {
  for (const kind of ["items", "cards"] as const)
    test(`${kind}: no selection, no dragging out, no Ctrl+A; one tap still opens it`, async () => {
      const { container, find, tear, close } = await mount(kind);
      const root = container.firstElementChild!;
      expect(root.className).toContain("tcg-nosel");
      const stopped = (target: Element, event: unknown) => !target.dispatchEvent(event as Event);
      const text = find(".tcg-hint")!;
      expect(stopped(text, new window.Event("selectstart", { bubbles: true, cancelable: true }))).toBe(true);
      expect(stopped(text, new window.Event("dragstart", { bubbles: true, cancelable: true }))).toBe(true);
      const press = (detail: number) => new window.MouseEvent("mousedown", { bubbles: true, cancelable: true, detail });
      expect(stopped(text, press(1))).toBe(false);
      expect(stopped(text, press(2))).toBe(true);
      const all = { key: "a", ctrlKey: true, bubbles: true, cancelable: true };
      expect(stopped(text, new window.KeyboardEvent("keydown", all))).toBe(true);
      expect(stopped(window.document.body as unknown as Element, new window.KeyboardEvent("keydown", all))).toBe(false);
      await tear();
      expect(asked.filter((path) => path.endsWith("/open"))).toHaveLength(1);
      await close();
    });
});

test("nothing outside the stage hears of the pack before it has been shown", async () => {
  const { find, tear, close } = await mount("items");
  await tear();
  await until(() => find('[data-testid="item-reveal"]') !== null);
  // The figure in the pictures reads the viewer's look; coins, XP and the collection wait for the summary.
  expect(asked.filter((path) => !path.endsWith("/open") && path !== "/lobby/me")).toEqual([]);
  await close();
});

test("a pack its own dialog has shown raises no toast", async () => {
  const { markPackShown, newPacks } = await import("../../components/cards/pack-toaster");
  markPackShown("daily-1");
  const stored = JSON.parse(localStorage.getItem("plaza.cards-pack-ids-seen")!) as string[];
  expect(newPacks(stored, [{ id: "daily-1" }, { id: "level-2" }])).toEqual([{ id: "level-2" }]);
});

describe("one toast for everything that arrived together", () => {
  test("a level, with card and item packs", async () => {
    const { packToastText } = await import("../../components/cards/pack-toaster");
    const level = { source: "level", level: 10 };
    const item = { source: "level", note: "Level 10" } as const;
    expect(packToastText([level], [item, item, item])).toEqual({
      title: "Level 10",
      text: "1 card pack, 3 item packs",
    });
    expect(packToastText([], [{ source: "achievement", note: "Achievement" }])).toEqual({
      title: "Achievement",
      text: "1 item pack",
    });
    expect(packToastText([{ source: "season", level: 0 }], [{ source: "season", note: "2026-Q4 #1" }]).title).toBe(
      "Season reward",
    );
    expect(packToastText([{ source: null, level: 4 }], []).title).toBe("Level 4");
  });

  test("two answers, one toast; packs bought in the shop and packs from before raise none", async () => {
    const { act } = await import("react");
    const { createRoot } = await import("react-dom/client");
    const { MemoryRouter } = await import("react-router");
    const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
    const { setApiClient } = await import("../../lib/api-client");
    const { PackToaster } = await import("../../components/cards/pack-toaster");
    const { CARDS_ME_KEY } = await import("../../lib/cards-api");
    localStorage.clear();
    const at = "2026-12-24T03:00:00.000Z";
    const itemPack = (n: number, source: string) => ({
      id: `0a000000-0000-4000-8000-00000000000${n}`,
      kind: "gadget",
      source,
      note: source === "level" ? "Level 10" : null,
      granted_at: at,
    });
    const cardPack = (id: string) => ({ id, year: 2026, level: 10, granted_at: at, source: "level" });
    let cards = [cardPack("old")];
    let items = [itemPack(1, "level")];
    let rulesSince: string | undefined;
    setApiClient({
      apiBase: "/plaza/api",
      fetch: async (path) =>
        path === "/packs/me"
          ? Response.json({
              coins: { balance: 0, earned: 0, starting: 0, spent: 0 },
              packs: items,
              owned: [],
              dry: { wardrobe: 0, gadget: 0, style: 0 },
            })
          : Response.json({
              packs: cards,
              owned: [],
              totals: { unique: 0, slots: 0, total_cards: 1, by_collection: {} },
              cover: "bara",
              covers: [],
              ...(rulesSince ? { rules_since: rulesSince } : {}),
            }),
    });
    const queries = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const container = window.document.createElement("div") as unknown as HTMLElement;
    window.document.body.append(container as never);
    const root = createRoot(container);
    await act(async () =>
      root.render(
        <QueryClientProvider client={queries}>
          <MemoryRouter>
            <PackToaster />
          </MemoryRouter>
        </QueryClientProvider>,
      ),
    );
    // The first look at each only sets the mark.
    await until(() => queries.getQueryData(["packs", "me"]) !== undefined);
    await wait(100);
    const toasts = () => [...window.document.querySelectorAll('[data-testid="pack-toast"]')];
    expect(toasts()).toHaveLength(0);
    cards = [...cards, cardPack("new")];
    items = [...items, itemPack(2, "level"), itemPack(3, "level"), itemPack(4, "shop")];
    await act(async () => queries.invalidateQueries({ queryKey: CARDS_ME_KEY }));
    await until(() => toasts().length > 0);
    // And no second one follows.
    await wait(1_000);
    expect(toasts()).toHaveLength(1);
    expect(toasts()[0]!.textContent).toContain("Level 10");
    expect(toasts()[0]!.textContent).toContain("1 card pack, 2 item packs");
    // The recount of old work brings more of both: the bell tells that, not a toast.
    rulesSince = "2026-12-28T00:00:00.000Z";
    cards = [...cards, cardPack("recount")];
    items = [...items, itemPack(5, "level")];
    await act(async () => queries.invalidateQueries({ queryKey: CARDS_ME_KEY }));
    await wait(2_000);
    expect(toasts().every((toast) => !toast.textContent!.includes("1 card pack, 1 item pack"))).toBe(true);
    await act(async () => root.unmount());
  }, 20_000);
});
