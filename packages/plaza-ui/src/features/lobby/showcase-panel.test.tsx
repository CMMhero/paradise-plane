import { SHOWCASE_MAX, type ShowcaseItem, type ShowcaseRef } from "@plaza/contracts";
import { Window } from "happy-dom";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from "vite-plus/test";
import { ApiError } from "../common/http";

// Loading the panel module the first time is slow on a cold transform cache.
const COLD = 60_000;

// The lobby's Showcase menu: browse what you own, pin and unpin, arrange; saves go through
// `useSaveShowcase` (mocked here, so no network).

const save = vi.hoisted(() => vi.fn());
const state = vi.hoisted(() => ({ pins: [] as ShowcaseItem[], candidates: [] as ShowcaseItem[] }));

vi.mock("./showcase-api", () => ({
  SHOWCASE_KEY: ["lobby", "showcase"],
  useShowcase: () => ({ data: { items: state.pins }, isError: false }),
  useShowcaseCandidates: () => ({
    data: { candidates: state.candidates },
    isPending: false,
    isError: false,
  }),
  useSaveShowcase: () => ({ mutate: save, isPending: false }),
  putShowcase: () => Promise.resolve({ items: [] }),
}));
vi.mock("./use-lobby", () => ({ useLobbyMe: () => ({ data: undefined }) }));

const load = () => import("./showcase-panel");
const loadEditor = () => import("./use-showcase-editor");

const window = new Window({ url: "https://space.test/" });
beforeAll(() => {
  Object.assign(globalThis, {
    window,
    document: window.document,
    HTMLElement: window.HTMLElement,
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
    IntersectionObserver: class {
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
    "InputEvent",
  ] as const)
    Object.defineProperty(globalThis, name, { value: window[name], configurable: true });
});
afterAll(() => window.close());
beforeEach(() => {
  save.mockReset();
  state.pins = [];
  state.candidates = [];
});
afterEach(() => vi.useRealTimers());

const item = (
  kind: ShowcaseItem["kind"],
  ref: string,
  label = ref,
  over: Partial<ShowcaseItem> = {},
): ShowcaseItem => ({
  kind,
  ref,
  label,
  emoji: "🏆",
  tone: "gold",
  art: null,
  finish: null,
  detail: `${label} detail`,
  ...over,
});

const owned = [
  item("card", "c1:holo", "Gate valve", { finish: "holo", tone: "rare" }),
  item("card", "c1:standard", "Gate valve", { finish: "standard", tone: "rare" }),
  item("card", "c2:foil", "Ball valve", { finish: "foil", tone: "epic" }),
  item("trophy", "trophy_season:2026-Q4", "Season trophy"),
  item("achievement", "tepat-waktu:80", "On time"),
  item("badge", "event-1", "Hackday"),
  item("border", "shimmer", "Shimmer", { art: "shimmer" }),
  item("name_style", "gold", "Gold name", { art: "gold" }),
];

describe("filters", () => {
  test(
    "search folds case and accents, kind and finish chips narrow the list",
    async () => {
      const { filterCandidates, kindCounts, finishesOf, NO_FILTER } = await load();
      expect(filterCandidates(owned, { ...NO_FILTER, q: "VALVE" }).map((i) => i.ref)).toEqual([
        "c1:holo",
        "c1:standard",
        "c2:foil",
      ]);
      expect(
        filterCandidates([item("look", "hat:crown", "Topi Mahkotá")], { ...NO_FILTER, q: "mahkota" }),
      ).toHaveLength(1);
      expect(filterCandidates(owned, { ...NO_FILTER, kind: "card", finish: "holo" }).map((i) => i.ref)).toEqual([
        "c1:holo",
      ]);
      expect(filterCandidates(owned, { ...NO_FILTER, kind: "trophy" })).toHaveLength(1);
      expect(filterCandidates(owned, { ...NO_FILTER, kind: "achievement" }).map((i) => i.ref)).toEqual([
        "tepat-waktu:80",
        "event-1",
      ]);
      expect(kindCounts(owned).map((k) => [k.title, k.count])).toEqual([
        ["Cards", 3],
        ["Trophies", 1],
        // An event badge counts under Achievements: one kind, not two.
        ["Achievements", 2],
        ["Borders", 1],
        ["Name styles", 1],
      ]);
      expect(finishesOf(owned)).toEqual(["standard", "foil", "holo"]);
    },
    COLD,
  );
});

describe("editing helpers", () => {
  test("toggle, move and the limit", async () => {
    const { togglePin, movePin, sameRefs, editorErrorMessage } = await loadEditor();
    const r = (ref: string): ShowcaseRef => ({ kind: "card", ref });
    let pins = [r("a")];
    for (const ref of ["b", "c", "d", "e", "f", "g"]) pins = togglePin(pins, r(ref));
    expect(pins.map((p) => p.ref)).toEqual(["a", "b", "c", "d", "e", "f"]);
    expect(SHOWCASE_MAX).toBe(6);
    expect(togglePin(pins, r("c")).map((p) => p.ref)).toEqual(["a", "b", "d", "e", "f"]);
    expect(
      movePin(pins, 0, 1)
        .map((p) => p.ref)
        .slice(0, 2),
    ).toEqual(["b", "a"]);
    expect(movePin(pins, 0, -1)).toEqual(pins);
    expect(sameRefs(pins, [...pins])).toBe(true);
    expect(editorErrorMessage(new ApiError(409, "not_owned"))).toContain("no longer yours");
    expect(editorErrorMessage(new Error("boom"))).toContain("did not save");
  });
});

async function render() {
  const [{ act }, { createRoot }, { QueryClient, QueryClientProvider }, panel] = await Promise.all([
    import("react"),
    import("react-dom/client"),
    import("@tanstack/react-query"),
    load(),
  ]);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <panel.ShowcasePanel name="Ana Test" onClose={() => {}} closeTitle="Close" compact={false} />
      </QueryClientProvider>,
    ),
  );
  const click = (el: Element) => act(async () => (el as HTMLElement).click());
  const candidate = (ref: string) => host.querySelector<HTMLButtonElement>(`[data-candidate$=":${ref}"] button`)!;
  const chip = (label: string) =>
    [...host.querySelectorAll<HTMLButtonElement>('[data-testid="showcase-kinds"] button')].find((b) =>
      b.textContent?.startsWith(label),
    )!;
  return { host, act, click, candidate, chip, unmount: () => act(async () => root.unmount()) };
}

describe("ShowcasePanel", () => {
  test("lists everything owned with a chip per kind, and pins at once, saving shortly after", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    state.candidates = owned;
    state.pins = [owned[3]!];
    const view = await render();
    expect(view.host.querySelectorAll("[data-candidate]")).toHaveLength(owned.length);
    expect(view.host.querySelector('[data-testid="showcase-count"]')!.textContent).toContain(`1 of ${SHOWCASE_MAX}`);
    expect(view.host.querySelectorAll('[data-testid="showcase-empty"]')).toHaveLength(SHOWCASE_MAX - 1);
    expect(view.candidate("trophy_season:2026-Q4").getAttribute("aria-pressed")).toBe("true");

    await view.click(view.candidate("shimmer"));
    // Shown pinned straight away, saved once the taps settle.
    expect(view.candidate("shimmer").getAttribute("aria-pressed")).toBe("true");
    expect(view.host.querySelectorAll('[data-testid="showcase-pin"]')).toHaveLength(2);
    expect(save).not.toHaveBeenCalled();
    await view.act(async () => void vi.advanceTimersByTime(3000));
    expect(save).toHaveBeenCalledTimes(1);
    expect(save.mock.calls[0]![0]).toEqual([
      { kind: "trophy", ref: "trophy_season:2026-Q4" },
      { kind: "border", ref: "shimmer" },
    ]);

    await view.click(view.chip("Cards"));
    expect(view.host.querySelectorAll("[data-candidate]")).toHaveLength(3);
    const finish = [...view.host.querySelectorAll<HTMLButtonElement>('[aria-label="Finish"] button')].find(
      (b) => b.textContent === "Foil",
    )!;
    await view.click(finish);
    expect(view.host.querySelectorAll("[data-candidate]")).toHaveLength(1);
    await view.unmount();
  });

  test("a full showcase disables the rest; a pinned tile moves and comes off from the slots", async () => {
    state.candidates = owned;
    state.pins = owned.slice(2, 2 + SHOWCASE_MAX);
    const view = await render();
    expect(view.host.querySelector('[data-testid="showcase-full"]')).not.toBeNull();
    expect(view.candidate("c1:holo").disabled).toBe(true);
    expect(view.candidate("shimmer").disabled).toBe(false);

    const slots = () => [...view.host.querySelectorAll<HTMLButtonElement>('[data-testid="showcase-pin"] button')];
    await view.click(slots()[0]!);
    const actions = () => view.host.querySelector('[data-testid="showcase-pin-actions"]')!;
    expect(actions().querySelector<HTMLButtonElement>('button[aria-label="Move Ball valve earlier"]')!.disabled).toBe(
      true,
    );
    await view.click(actions().querySelector('button[aria-label="Move Ball valve later"]')!);
    expect(slots()[1]!.getAttribute("aria-label")).toContain("Ball valve");
    await view.click(actions().querySelector('button[aria-label="Remove Ball valve from showcase"]')!);
    expect(slots()).toHaveLength(SHOWCASE_MAX - 1);
    expect(view.candidate("c1:holo").disabled).toBe(false);
    await view.unmount();
  });

  test("owning nothing shows an empty state", async () => {
    const view = await render();
    expect(view.host.textContent).toContain("Nothing to show yet");
    await view.unmount();
  });
});
