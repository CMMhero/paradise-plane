import type { CollectionMe, ShowcaseItem } from "@plaza/contracts";
import { Window } from "happy-dom";
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vite-plus/test";

// The Collection hub in a real DOM: tiles open a detail dialog with when the item was unlocked, and
// Show off saves through `useSaveShowcase` (mocked here, so no network). Arranging the pins lives in
// the lobby's Showcase menu (features/lobby/showcase-panel.test.tsx).

const save = vi.hoisted(() => vi.fn());
const state = vi.hoisted(() => ({ pins: [] as ShowcaseItem[], pending: false }));

vi.mock("../../features/lobby/showcase-api", () => ({
  useShowcase: () => ({ data: { items: state.pins } }),
  useShowcaseOf: () => ({ data: undefined }),
  useSaveShowcase: () => ({ mutate: save, isPending: state.pending, isError: false, error: null }),
}));
// Profile pins (Pin to profile in an achievement's dialog) read and save through streaks-api.
const pinned = vi.hoisted(() => ({ codes: [] as string[], put: vi.fn() }));
vi.mock("../../lib/streaks-api", async (actual) => ({
  ...(await actual<typeof import("../../lib/streaks-api")>()),
  fetchAchievements: async () => ({
    achievements: [],
    pinned: pinned.codes.map((code) => ({ code, name: code, emoji: "x", tier: 80 })),
    pinned_is_default: false,
    unseen: [],
    registered: [],
    crowns: [],
    held: [{ code: "tepat-waktu", name: "On time", emoji: "⏰", tier: 80 }],
  }),
  putPinned: async (codes: string[]) => {
    pinned.put(codes);
    return [];
  },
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
// The hub's module graph is large: load it once up front so the first test's clock does not pay for it.
beforeAll(() => import("./collection-page"), 60_000);
afterAll(() => window.close());
beforeEach(() => {
  save.mockClear();
  pinned.codes = [];
  pinned.put.mockClear();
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
  equipped: { border: "none", name_style: "plain", card_style: "default", background: "none", title: "none" },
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
    const view = await render("/collection?tab=profile");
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
    const view = await render("/collection?tab=profile");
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
    const view = await render("/collection?tab=profile");
    await view.click(view.tile("holo"));
    const dialog = view.dialog()!;
    expect(text(dialog)).toContain("How to get it");
    expect(dialog.querySelector('[data-preview="border"]')?.getAttribute("data-locked")).toBe("true");
    expect(dialog.querySelector('[data-testid="show-off"]')).toBeNull();
    const equip = [...dialog.querySelectorAll("button")].find((b) => b.textContent === "Equip") as HTMLButtonElement;
    expect(equip.disabled).toBe(true);
    await view.unmount();
  });

  test("Show off pins the item, Remove takes it off, and a full showcase blocks a seventh", async () => {
    const view = await render("/collection?tab=profile");
    await view.click(view.tile("shimmer"));
    await view.click(view.dialog()!.querySelector('[data-testid="show-off"]')!);
    expect(save).toHaveBeenCalledWith([{ kind: "border", ref: "shimmer" }]);
    await view.unmount();

    save.mockClear();
    state.pins = [pin("border", "shimmer"), pin("card", "c1:holo"), pin("trophy", "trophy_season:2026-Q4")];
    const second = await render("/collection?tab=profile");
    await second.click(second.tile("shimmer"));
    const off = second.dialog()!.querySelector<HTMLButtonElement>('[data-testid="show-off"]')!;
    expect(off.textContent).toContain("Remove from showcase");
    await second.click(off);
    expect(save).toHaveBeenCalledWith([
      { kind: "card", ref: "c1:holo" },
      { kind: "trophy", ref: "trophy_season:2026-Q4" },
    ]);
    await second.unmount();

    state.pins = ["a", "b", "c", "d", "e", "f"].map((id) => pin("card", `${id}:foil`));
    const full = await render("/collection?tab=profile");
    await full.click(full.tile("shimmer"));
    const blocked = full.dialog()!.querySelector<HTMLButtonElement>('[data-testid="show-off"]')!;
    expect(blocked.disabled).toBe(true);
    expect(text(full.dialog())).toContain("Your showcase is full");
    await full.unmount();
  });

  test("a lobby look part and an achievement tile open and can be shown off (the achievement at its best tier)", async () => {
    const look = await render("/collection?tab=character");
    expect(look.host.querySelector('[data-item="hat:crown"] [data-preview="look"]')).not.toBeNull();
    await look.click(look.tile("hat:crown"));
    await look.click(look.dialog()!.querySelector('[data-testid="show-off"]')!);
    expect(save).toHaveBeenCalledWith([{ kind: "look", ref: "hat:crown" }]);
    await look.unmount();

    save.mockClear();
    const ach = await render("/collection?tab=awards");
    await ach.click(ach.host.querySelector('[data-testid="achievement"] button')!);
    expect(text(ach.dialog())).toContain("9 / 40 items to SCH 160");
    await ach.click(ach.dialog()!.querySelector('[data-testid="show-off"]')!);
    expect(save).toHaveBeenCalledWith([{ kind: "achievement", ref: "tepat-waktu:80" }]);
    await ach.unmount();
  });
});

describe("achievements in Awards (the old Arena tab)", () => {
  const settle = async (view: Awaited<ReturnType<typeof render>>) => {
    for (let i = 0; i < 5; i += 1) await view.act(async () => new Promise((resolve) => setTimeout(resolve, 0)));
  };
  const open = async (view: Awaited<ReturnType<typeof render>>) => {
    await view.click(view.host.querySelector('[data-testid="achievement"] button')!);
    return view.dialog()!;
  };

  test("the dialog shows the SCH tier ladder with dates, 'not yet' and the share of people", async () => {
    const view = await render("/collection?tab=awards");
    const dialog = await open(view);
    const rows = [...dialog.querySelectorAll('[data-testid="tier-row"]')].map(text);
    expect(rows).toHaveLength(3);
    expect(rows[0]).toContain("SCH 40");
    expect(rows[0]).toContain("10 items");
    expect(rows[0]).toContain("1 Jan 2026");
    expect(rows[2]).toContain("SCH 160");
    expect(rows[2]).toContain("not yet");
    expect(rows[2]).toContain("20% of people have this");
    expect(text(dialog)).not.toMatch(/Bronze|Silver|Gold/);
    expect(text(dialog.querySelector('[data-testid="tier-progress"]'))).toBe("9 / 40 items to SCH 160");
    await view.unmount();
  });

  test("Pin to profile saves the pin; a pinned one says Unpin, carries a marker, and the Pinned chip keeps it", async () => {
    const view = await render("/collection?tab=awards");
    await settle(view);
    const dialog = await open(view);
    const button = dialog.querySelector<HTMLButtonElement>('[data-testid="profile-pin"]')!;
    expect(button.textContent).toContain("Pin to profile");
    expect(button.disabled).toBe(false);
    await view.click(button);
    expect(pinned.put).toHaveBeenCalledWith(["tepat-waktu"]);
    // Show off stays beside it.
    expect(dialog.querySelector('[data-testid="show-off"]')).not.toBeNull();
    await view.unmount();

    pinned.codes = ["tepat-waktu"];
    const again = await render("/collection?tab=awards");
    await settle(again);
    const tile = again.host.querySelector('[data-testid="achievement"]')!;
    expect(tile.getAttribute("data-pinned")).toBe("true");
    expect(tile.querySelector('[data-testid="pinned-marker"]')).not.toBeNull();
    // The Pinned chip sits with the other filters, in the Filters sheet.
    await again.click(again.host.querySelector('[data-testid="filter-open"]')!);
    expect(text(document.querySelector('[data-testid="filter-profile"]'))).toContain("Pinned (1/3)");
    await again.act(async () => {
      document.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Escape", bubbles: true }) as never);
    });
    const unpin = (await open(again)).querySelector<HTMLButtonElement>('[data-testid="profile-pin"]')!;
    expect(unpin.textContent).toContain("Unpin");
    await again.click(unpin);
    expect(pinned.put).toHaveBeenLastCalledWith([]);
    await again.unmount();
  });

  test("?pinned=1 keeps only what is pinned to the profile", async () => {
    const none = await render("/collection?tab=awards&pinned=1");
    await settle(none);
    expect(none.host.querySelector('[data-testid="achievement"]')).toBeNull();
    await none.unmount();
    pinned.codes = ["tepat-waktu"];
    const one = await render("/collection?tab=awards&pinned=1");
    await settle(one);
    expect(one.host.querySelectorAll('[data-testid="achievement"]')).toHaveLength(1);
    await one.unmount();
  });

  test("at the limit Pin to profile is disabled and says why", async () => {
    pinned.codes = ["a", "b", "c"];
    const view = await render("/collection?tab=awards");
    await settle(view);
    const dialog = await open(view);
    expect(dialog.querySelector<HTMLButtonElement>('[data-testid="profile-pin"]')!.disabled).toBe(true);
    expect(text(dialog.querySelector('[data-testid="profile-pin-reason"]'))).toContain("You can pin 3");
    await view.unmount();
  });
});

describe("unlocked date", () => {
  test("an owned item says the day it was unlocked; one with no record says before tracking; locked says nothing", async () => {
    const shimmer = fixture.border[0]!;
    const before = shimmer.unlocked_at;
    shimmer.unlocked_at = "2026-11-02T20:00:00.000Z";
    const view = await render("/collection?tab=borders");
    await view.click(view.tile("shimmer"));
    // 20:00 UTC on 2 November is 3 November in Jakarta.
    expect(text(view.dialog()!.querySelector('[data-testid="detail-unlocked"]'))).toBe("Unlocked 3 Nov 2026");
    await view.unmount();

    shimmer.unlocked_at = null;
    const undated = await render("/collection?tab=borders");
    await undated.click(undated.tile("shimmer"));
    expect(text(undated.dialog()!.querySelector('[data-testid="detail-unlocked"]'))).toBe("Unlocked before tracking");
    await undated.unmount();

    const locked = await render("/collection?tab=borders");
    await locked.click(locked.tile("holo"));
    expect(locked.dialog()!.querySelector('[data-testid="detail-unlocked"]')).toBeNull();
    await locked.unmount();
    shimmer.unlocked_at = before;
  });

  test("an achievement dates from its first award, even from an older server", async () => {
    const view = await render("/collection?tab=achievements");
    await view.click(view.host.querySelector('[data-testid="achievement"] button')!);
    expect(text(view.dialog()!.querySelector('[data-testid="detail-unlocked"]'))).toBe("Unlocked 1 Jan 2026");
    await view.unmount();
  });
});

describe("bookmarks", () => {
  test("four icon bookmarks on the book's edge, named with their count, deep-linked by ?tab= (old keys still land)", async () => {
    const view = await render("/collection?tab=achievements");
    const marks = [...view.host.querySelectorAll<HTMLElement>("[data-mark]")];
    expect(marks.map((mark) => mark.getAttribute("role"))).toEqual(["tab", "tab", "tab", "tab"]);
    // Icon only: the name and count are the accessible name (and the tooltip), the count stays in the DOM.
    expect(marks.map((mark) => mark.getAttribute("aria-label")?.replace(/, \d+ of \d+$/, ""))).toEqual([
      "Cards",
      "Awards",
      "Profile",
      "Character",
    ]);
    expect(marks[1]!.getAttribute("aria-label")).toMatch(/^Awards, \d+ of \d+$/);
    expect(marks.every((mark) => mark.querySelector("svg") !== null)).toBe(true);
    expect(marks.find((mark) => mark.getAttribute("aria-selected") === "true")?.getAttribute("data-mark")).toBe(
      "awards",
    );
    expect(view.host.querySelector('[role="tablist"][aria-label="Collection"]')?.getAttribute("aria-orientation")).toBe(
      "vertical",
    );
    // Awards holds the shelf, achievements under their group headings (badges among them, not a section of their
    // own) and season rewards.
    for (const key of ["trophies", "achievements-work", "season-rewards"])
      expect(view.host.querySelector(`[data-testid="section-${key}"]`)).not.toBeNull();
    expect(view.host.querySelector('[data-testid="section-badges"]')).toBeNull();
    await view.unmount();
  });

  test("in a narrow container (the lobby side panel) on a wide screen the hub shows one page, bookmarks on top", async () => {
    // The screen is wide; only the hub is narrow, as in the lobby's 24-28rem side panel.
    const proto = window.HTMLElement.prototype as unknown as { getBoundingClientRect: () => DOMRect };
    const real = proto.getBoundingClientRect;
    proto.getBoundingClientRect = function (this: HTMLElement) {
      if (this.dataset.testid !== "collection-hub") return real.call(this);
      const width = 416;
      return { x: 0, y: 0, top: 0, left: 0, right: width, bottom: 0, width, height: 0, toJSON: () => ({}) } as DOMRect;
    };
    try {
      const view = await render("/collection?tab=profile");
      expect(view.host.querySelector('[data-testid="collection-hub"]')?.getAttribute("data-mode")).toBe("single");
      expect(view.host.querySelector(".cb-spread")?.getAttribute("data-view")).toBe("single");
      expect(view.host.querySelector('[data-testid="book-pager"]')?.textContent).toMatch(/^Page 1 of/);
      expect(
        view.host.querySelector('[role="tablist"][aria-label="Collection"]')?.getAttribute("aria-orientation"),
      ).toBe("horizontal");
      await view.unmount();
    } finally {
      proto.getBoundingClientRect = real;
    }
  });

  test("a bookmark opens its own book, with its tools above the pages", async () => {
    const view = await render("/collection?tab=profile");
    const book = () => view.host.querySelector('[data-testid="flip-book"]')!;
    expect(book().getAttribute("aria-label")).toBe("Profile");
    await view.act(async () => {
      view.host
        .querySelector('[data-mark="character"]')!
        .dispatchEvent(new MouseEvent("mousedown", { bubbles: true, button: 0 }));
    });
    expect(book().getAttribute("aria-label")).toBe("Character");
    expect(book().querySelector('[data-item="hat:crown"]')).not.toBeNull();
    expect(view.host.querySelector('.cb-tools [data-testid="filter-bar"]')).not.toBeNull();
    await view.unmount();
  });
});
