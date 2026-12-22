import type { CollectionMe, ShowcaseItem } from "@plaza/contracts";
import { Window } from "happy-dom";
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vite-plus/test";

// The Collection hub in a real DOM: tiles open a detail dialog, Show off and the showcase strip save
// through `useSaveShowcase` (mocked here, so no network).

const save = vi.hoisted(() => vi.fn());
const state = vi.hoisted(() => ({ pins: [] as ShowcaseItem[], pending: false }));

vi.mock("../../features/lobby/showcase-api", () => ({
  useShowcase: () => ({ data: { items: state.pins } }),
  useShowcaseOf: () => ({ data: undefined }),
  useSaveShowcase: () => ({ mutate: save, isPending: state.pending, isError: false, error: null }),
}));
vi.mock("../../features/lobby/use-lobby", () => ({ useLobbyMe: () => ({ data: undefined }) }));
vi.mock("../wrapped/wrapped-entry-card", () => ({ WrappedEntryCard: () => null }));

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
    fetch: () => Promise.reject(new Error("no network in tests")),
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
beforeEach(() => {
  save.mockClear();
  state.pins = [];
  state.pending = false;
});

const item = (id: string, over: Partial<CollectionMe["border"][number]> = {}): CollectionMe["border"][number] => ({
  id,
  name: `Ring ${id}`,
  rarity: "epic",
  owned: true,
  equipped: false,
  rules: [{ kind: "level", level: 11 }],
  requirement: "Reach level 11",
  seasons: [],
  grandfathered: false,
  animated: false,
  ...over,
});
const tier = (n: 40 | 80 | 160, awarded: boolean) => ({
  tier: n,
  threshold: n / 4,
  awarded_at: awarded ? "2026-01-01T00:00:00+00:00" : null,
  held_by: 0.2,
});

const fixture = {
  context: { level: 11, cards_owned: 0, trophy_place: null, season_rank: null, badges: [], seasons: [] },
  equipped: { border: "none", name_style: "plain", card_style: "default", background: "none" },
  progress: {},
  completion: 0.5,
  cards: { unique: 0, total: 0, slots: 0, slot_total: 0, packs_waiting: 0, packs_by_kind: {}, trophies: 0 },
  cosmetics: [{ ...item("hat:crown", { name: "Hat: Crown" }), field: "hat", value: "crown" }],
  border: [item("shimmer", { animated: true }), item("holo", { owned: false })],
  name_style: [item("gold")],
  card_style: [item("frame")],
  background: [item("dots")],
  achievements: [
    {
      code: "tepat-waktu",
      group: "work",
      name: "On time",
      emoji: "⏰",
      description: "Finish work before the target.",
      unit: "items",
      value: 9,
      tiers: [tier(40, true), tier(80, true), tier(160, false)],
      hidden: false,
    },
  ],
  badges: [],
  season_rewards: [],
} as unknown as CollectionMe;

const pin = (kind: ShowcaseItem["kind"], ref: string, label = ref): ShowcaseItem => ({
  kind,
  ref,
  label,
  emoji: "🏆",
  tone: "gold",
  art: ref,
  finish: null,
  detail: `${label} detail`,
});

async function render(url: string) {
  const [{ act }, { createRoot }, { QueryClient, QueryClientProvider }, { MemoryRouter }, page] = await Promise.all([
    import("react"),
    import("react-dom/client"),
    import("@tanstack/react-query"),
    import("react-router"),
    import("./collection-page"),
  ]);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={[url]}>
          <page.CollectionHub data={fixture} name="Ana Test" />
        </MemoryRouter>
      </QueryClientProvider>,
    ),
  );
  const click = (el: Element) => act(async () => (el as HTMLElement).click());
  return {
    host,
    act,
    click,
    tile: (id: string) => host.querySelector<HTMLElement>(`[data-item="${id}"] button`)!,
    dialog: () => document.querySelector<HTMLElement>('[data-testid="collectible-detail"]'),
    unmount: () => act(async () => root.unmount()),
  };
}

const text = (el: Element | null) => el?.textContent ?? "";

describe("tiles and detail dialogs", () => {
  test("a border tile draws the ring on an avatar; a locked one is dimmed and says Locked", async () => {
    const view = await render("/collection?tab=borders");
    const owned = view.host.querySelector('[data-item="shimmer"]')!;
    expect(owned.querySelector('[data-preview="border"] .pz-border--shimmer')).not.toBeNull();
    const locked = view.host.querySelector('[data-item="holo"]')!;
    expect(locked.querySelector('[data-preview="border"]')?.getAttribute("data-locked")).toBe("true");
    expect(text(locked)).toContain("Locked");
    expect(text(locked)).not.toContain("Reach level 11");
    await view.unmount();
  });

  test("each profile style shows the style itself: name style on the name, card style and background on a mini card", async () => {
    const view = await render("/collection?tab=profile");
    expect(view.host.querySelector('[data-item="gold"] .pz-name--gold')?.textContent).toBe("Ana Test");
    expect(view.host.querySelector('[data-item="frame"] [data-card-style="frame"]')).not.toBeNull();
    expect(view.host.querySelector('[data-item="dots"] .pz-bg--dots')).not.toBeNull();
    await view.unmount();
  });

  test("tapping a tile opens a dialog with a large preview, rarity, how to get it and Show off", async () => {
    const view = await render("/collection?tab=borders");
    await view.click(view.tile("shimmer"));
    const dialog = view.dialog()!;
    expect(dialog).not.toBeNull();
    expect(text(dialog)).toContain("Ring shimmer");
    expect(text(dialog)).toContain("Epic");
    expect(text(dialog)).toContain("How you got it");
    expect(text(dialog)).toContain("Reach level 11");
    expect(dialog.querySelector('[data-preview="border"]')).not.toBeNull();
    expect(dialog.querySelector('[data-testid="show-off"]')?.textContent).toContain("Show off");
    await view.unmount();
  });

  test("a locked item's dialog says how to get it, shows the dimmed preview and offers no Show off or Equip", async () => {
    const view = await render("/collection?tab=borders");
    await view.click(view.tile("holo"));
    const dialog = view.dialog()!;
    expect(text(dialog)).toContain("How to get it");
    expect(dialog.querySelector('[data-preview="border"]')?.getAttribute("data-locked")).toBe("true");
    expect(dialog.querySelector('[data-testid="show-off"]')).toBeNull();
    const equip = [...dialog.querySelectorAll("button")].find((b) => b.textContent === "Equip") as HTMLButtonElement;
    expect(equip.disabled).toBe(true);
    await view.unmount();
  });

  test("Show off pins the item, Remove takes it off, and a full showcase blocks a fourth", async () => {
    const view = await render("/collection?tab=borders");
    await view.click(view.tile("shimmer"));
    await view.click(view.dialog()!.querySelector('[data-testid="show-off"]')!);
    expect(save).toHaveBeenCalledWith([{ kind: "border", ref: "shimmer" }]);
    await view.unmount();

    save.mockClear();
    state.pins = [pin("border", "shimmer"), pin("card", "c1:holo"), pin("trophy", "trophy_season:2026-Q4")];
    const second = await render("/collection?tab=borders");
    await second.click(second.tile("shimmer"));
    const off = second.dialog()!.querySelector<HTMLButtonElement>('[data-testid="show-off"]')!;
    expect(off.textContent).toContain("Remove from showcase");
    await second.click(off);
    expect(save).toHaveBeenCalledWith([
      { kind: "card", ref: "c1:holo" },
      { kind: "trophy", ref: "trophy_season:2026-Q4" },
    ]);
    await second.unmount();

    state.pins = [pin("card", "a:foil"), pin("card", "b:foil"), pin("card", "c:foil")];
    const full = await render("/collection?tab=borders");
    await full.click(full.tile("shimmer"));
    const blocked = full.dialog()!.querySelector<HTMLButtonElement>('[data-testid="show-off"]')!;
    expect(blocked.disabled).toBe(true);
    expect(text(full.dialog())).toContain("Your showcase is full");
    await full.unmount();
  });

  test("a lobby look part and an achievement tile open and can be shown off (the achievement at its best tier)", async () => {
    const look = await render("/collection?tab=cosmetics");
    expect(look.host.querySelector('[data-item="hat:crown"] [data-preview="look"]')).not.toBeNull();
    await look.click(look.tile("hat:crown"));
    await look.click(look.dialog()!.querySelector('[data-testid="show-off"]')!);
    expect(save).toHaveBeenCalledWith([{ kind: "look", ref: "hat:crown" }]);
    await look.unmount();

    save.mockClear();
    const ach = await render("/collection?tab=achievements");
    await ach.click(ach.host.querySelector('[data-testid="achievement"] button')!);
    expect(text(ach.dialog())).toContain("Next tier");
    await ach.click(ach.dialog()!.querySelector('[data-testid="show-off"]')!);
    expect(save).toHaveBeenCalledWith([{ kind: "achievement", ref: "tepat-waktu:80" }]);
    await ach.unmount();
  });
});

describe("showcase strip", () => {
  test("lists the pins in order, three slots, with 44px move and remove buttons", async () => {
    state.pins = [pin("border", "shimmer", "Shimmer"), pin("name_style", "gold", "Gold name")];
    const view = await render("/collection");
    const strip = view.host.querySelector('[data-testid="showcase-strip"]')!;
    expect(text(strip.querySelector('[data-testid="showcase-count"]'))).toBe("2 of 3");
    expect(
      [...strip.querySelectorAll('[data-testid="showcase-pin"]')].map((el) => el.getAttribute("data-kind")),
    ).toEqual(["border", "name_style"]);
    expect(strip.querySelectorAll('[data-testid="showcase-empty"]')).toHaveLength(1);
    const up = strip.querySelector<HTMLButtonElement>('button[aria-label="Move Shimmer up"]')!;
    const down = strip.querySelector<HTMLButtonElement>('button[aria-label="Move Shimmer down"]')!;
    expect(up.disabled).toBe(true);
    expect(down.className).toContain("size-11");
    await view.click(down);
    expect(save).toHaveBeenCalledWith([
      { kind: "name_style", ref: "gold" },
      { kind: "border", ref: "shimmer" },
    ]);
    save.mockClear();
    await view.click(strip.querySelector('button[aria-label="Remove Gold name from showcase"]')!);
    expect(save).toHaveBeenCalledWith([{ kind: "border", ref: "shimmer" }]);
    await view.unmount();
  });
});

describe("section menu", () => {
  test("a scrolling row of tabs with a count each, deep-linked by ?tab=, 48px tall on a phone", async () => {
    const view = await render("/collection?tab=achievements");
    const tabs = [...view.host.querySelectorAll<HTMLElement>('[role="tab"]')];
    expect(tabs.map((t) => t.textContent?.replace(/\d+\/\d+$/, ""))).toEqual([
      "Cards",
      "Cosmetics",
      "Borders",
      "Profile",
      "Achievements",
    ]);
    expect(tabs.find((t) => t.getAttribute("aria-selected") === "true")?.textContent).toContain("Achievements");
    for (const tab of tabs) expect(tab.className).toContain("h-12");
    expect(view.host.querySelector('[role="tablist"]')?.className).toContain("overflow-x-auto");
    await view.unmount();
  });
});
