import { Window } from "happy-dom";
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";

// The UI kit (Radix) must load after the globals below exist, so nothing here imports it statically.
const window = new Window({ url: "https://space.test/" });

let opens = 0;
let bonus: { xp: number; coins: number } | undefined;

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
beforeAll(async () => {
  const { setApiClient } = await import("../../lib/api-client");
  const { SERIES_1 } = await import("../../components/cards/catalog");
  setApiClient({
    apiBase: "/plaza/api",
    fetch: async (path, init) => {
      if (path.endsWith("/open") && init?.method === "POST") {
        opens += 1;
        return Response.json({
          pack_id: "p1",
          bonus,
          cards: [0, 1, 2].map((i) => ({
            slot: i + 1,
            card_id: SERIES_1[i]!.id,
            rarity: "common",
            finish: "standard",
            serial: null,
            is_new: false,
          })),
        });
      }
      return Response.json({ packs: [], cards: [] });
    },
  });
  await Promise.all([import("react-dom/client"), import("react-router"), import("./pack-opening")]);
}, 60_000);
afterAll(() => window.close());

const settle = async (ms = 80) => {
  const { act } = await import("react");
  await act(async () => new Promise((resolve) => setTimeout(resolve, ms)));
};

async function mount(next: { left: number; open: () => void } | null) {
  const { act } = await import("react");
  const { createRoot } = await import("react-dom/client");
  const { MemoryRouter } = await import("react-router");
  const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
  const { PackStage } = await import("./pack-opening");
  const container = window.document.createElement("div") as unknown as HTMLElement;
  window.document.body.append(container as never);
  const root = createRoot(container);
  await act(async () => {
    root.render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter>
          <PackStage packId="p1" kind="standard" nextPack={next} collectionHref="/collection" />
        </MemoryRouter>
      </QueryClientProvider>,
    );
  });
  await settle();
  const stage = () => container.querySelector('[data-testid="pack-stage"]') as HTMLElement;
  return { container, stage, unmount: () => act(async () => root.unmount()) };
}

const click = async (element: Element) => {
  const { act } = await import("react");
  await act(async () => {
    element.dispatchEvent(new window.MouseEvent("click", { bubbles: true }) as unknown as Event);
  });
};
const pointer = async (element: Element, type: string, x: number, y: number) => {
  const { act } = await import("react");
  await act(async () => {
    element.dispatchEvent(
      new window.PointerEvent(type, { bubbles: true, clientX: x, clientY: y, pointerId: 1, button: 0 }) as never,
    );
  });
};

describe("the pack stage", () => {
  test("the next pack starts a fresh stage inside the same full-screen frame", async () => {
    const React = await import("react");
    const { createRoot } = await import("react-dom/client");
    const { MemoryRouter } = await import("react-router");
    const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
    const { PackStage } = await import("./pack-opening");
    const container = window.document.createElement("div") as unknown as HTMLElement;
    window.document.body.append(container as never);
    const root = createRoot(container);
    const client = new QueryClient();
    const show = (packId: string) =>
      React.act(async () => {
        root.render(
          <QueryClientProvider client={client}>
            <MemoryRouter>
              <PackStage packId={packId} />
            </MemoryRouter>
          </QueryClientProvider>,
        );
      });
    await show("p1");
    const frame = container.firstElementChild;
    const stage = container.querySelector('[data-testid="pack-stage"]');
    await show("p2");
    expect(container.firstElementChild).toBe(frame);
    expect(container.querySelector('[data-testid="pack-stage"]')).not.toBe(stage);
    await React.act(async () => root.unmount());
  });

  test("the sealed pack is a button that opens on a tap, and on Enter", async () => {
    const before = opens;
    const { stage, container, unmount } = await mount(null);
    const pack = container.querySelector('[data-testid="sealed-pack"]')!;
    expect(pack.getAttribute("role")).toBe("button");
    expect(pack.getAttribute("aria-label")).toBe("Open pack");
    expect(pack.getAttribute("tabindex")).toBe("0");
    expect(stage().textContent).toContain("Tap the pack");
    // A press that barely moves is a tap: it tears the pack.
    await pointer(pack, "pointerdown", 100, 300);
    await pointer(pack, "pointermove", 103, 301);
    await pointer(pack, "pointerup", 103, 301);
    await settle();
    expect(stage().dataset.phase).not.toBe("sealed");
    expect(opens).toBe(before + 1);
    await unmount();

    const again = await mount(null);
    const sealed = again.container.querySelector('[data-testid="sealed-pack"]')!;
    const { act } = await import("react");
    await act(async () => {
      sealed.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Enter", bubbles: true }) as never);
    });
    await settle();
    expect(again.stage().dataset.phase).not.toBe("sealed");
    await again.unmount();
  });

  test("a drag across the lower body does not open the pack", async () => {
    const { stage, container, unmount } = await mount(null);
    const pack = container.querySelector('[data-testid="sealed-pack"]')!;
    // happy-dom lays nothing out: the rect is all zeros, so any press counts as "below the tear zone".
    await pointer(pack, "pointerdown", 10, 300);
    await pointer(pack, "pointermove", 120, 300);
    await pointer(pack, "pointerup", 120, 300);
    await settle();
    expect(stage().dataset.phase).toBe("sealed");
    await unmount();
  });

  test("the summary offers the next pack in the stage, and a tap on blank space opens it", async () => {
    let nexts = 0;
    const { stage, container, unmount } = await mount({ left: 2, open: () => (nexts += 1) });
    await click(container.querySelector('[data-testid="pack-open-instant"]')!);
    await settle(150);
    expect(stage().dataset.phase).toBe("summary");
    const next = container.querySelector('[data-testid="pack-next"]')!;
    expect(next.textContent).toContain("(2 left)");
    expect(container.querySelector('[data-testid="pack-collection"]')?.getAttribute("href")).toBe("/collection");
    expect(stage().textContent).toContain("anywhere for the next pack");

    // A tap on a card opens the inspector, not the next pack.
    await click(container.querySelector('[data-testid="pack-summary"] .tcg-card')!);
    expect(nexts).toBe(0);
    const dialog = container.querySelector('[role="dialog"]');
    expect(dialog).not.toBeNull();
    // While it is open, a tap behind it does not move on.
    await click(container.querySelector('[data-testid="pack-summary"]')!);
    expect(nexts).toBe(0);
    // Closing it, then a tap on the empty stage: the next pack.
    await click([...dialog!.querySelectorAll("button")].at(-1)!);
    await settle(500);
    expect(container.querySelector('[role="dialog"]')).toBeNull();
    await click(container.querySelector('[data-testid="pack-summary"]')!);
    expect(nexts).toBe(1);
    await click(next);
    expect(nexts).toBe(2);
    await unmount();
  });

  test("coins and XP in the pack have their own moment after the last card, then stay on the summary", async () => {
    bonus = { xp: 3, coins: 1 };
    const { stage, container, unmount } = await mount({ left: 1, open: () => undefined });
    const find = (id: string) => container.querySelector<HTMLElement>(`[data-testid="${id}"]`);
    const pack = find("sealed-pack")!;
    await pointer(pack, "pointerdown", 100, 300);
    await pointer(pack, "pointerup", 100, 300);
    await settle(1_800);
    for (let i = 0; i < 12 && stage().dataset.phase === "reveal"; i++) {
      await click(stage());
      await settle(500);
    }
    expect(stage().dataset.phase).toBe("summary");
    expect(find("pack-bonus-moment")!.textContent).toContain("+3 XP");
    expect(find("pack-bonus-moment")!.textContent).toContain("+1 coin");
    expect(find("pack-summary")).toBeNull();
    expect(find("pack-next")).toBeNull();
    await click(find("pack-bonus-moment")!);
    expect(find("pack-bonus-moment")).toBeNull();
    expect(find("pack-summary")).not.toBeNull();
    expect(find("pack-bonus")!.textContent).toContain("+3 XP");
    await unmount();
    bonus = undefined;
  }, 20_000);

  test("opened instantly, the bonus is on the summary at once, and a pack without one shows nothing", async () => {
    bonus = { xp: 0, coins: 2 };
    const lucky = await mount(null);
    await click(lucky.container.querySelector('[data-testid="pack-open-instant"]')!);
    await settle(150);
    expect(lucky.container.querySelector('[data-testid="pack-bonus-moment"]')).toBeNull();
    expect(lucky.container.querySelector('[data-testid="pack-bonus"]')!.textContent).toContain("+2 coins");
    await lucky.unmount();
    bonus = undefined;
    const plain = await mount(null);
    await click(plain.container.querySelector('[data-testid="pack-open-instant"]')!);
    await settle(150);
    expect(plain.stage().dataset.phase).toBe("summary");
    expect(plain.container.querySelector('[data-testid="pack-bonus"]')).toBeNull();
    await plain.unmount();
  });

  test("with no pack waiting, the summary has no next button and a blank tap does nothing", async () => {
    const { stage, container, unmount } = await mount({ left: 0, open: () => undefined });
    await click(container.querySelector('[data-testid="pack-open-instant"]')!);
    await settle(150);
    expect(stage().dataset.phase).toBe("summary");
    expect(container.querySelector('[data-testid="pack-next"]')).toBeNull();
    await click(stage());
    expect(stage().dataset.phase).toBe("summary");
    await unmount();
  });
});

test("a pack shows a card of its own collection, never one above legendary", async () => {
  const { packArt } = await import("./pack-opening");
  const { PACK_CATEGORIES } = await import("@plaza/contracts");
  for (const { id } of PACK_CATEGORIES) {
    const art = packArt(id)!;
    expect(art.collection).toBe(id);
    expect(["mythic", "exotic", "class2500"]).not.toContain(art.rarity);
  }
  expect(packArt()?.collection).toBe("valves");
});
