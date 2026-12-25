import { Window } from "happy-dom";
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";

// The UI kit (Radix) must load after the globals below exist, so nothing here imports it statically.
const window = new Window({ url: "https://space.test/" });
let calm = false;

const PULLS = [
  ["hat:beanie", "common"],
  ["glasses:round", "uncommon"],
  ["title:spare-gasket", "rare"],
  ["border:flame", "epic"],
  ["item:rubber-duck", "legendary"],
] as const;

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
      matches: calm && query.includes("reduce"),
      addEventListener() {},
      removeEventListener() {},
    }),
  });
  Object.assign(globalThis, { matchMedia: (window as unknown as { matchMedia: unknown }).matchMedia });
  for (const name of ["navigator", "Event", "CustomEvent", "MouseEvent", "KeyboardEvent", "FocusEvent"] as const)
    Object.defineProperty(globalThis, name, { value: window[name], configurable: true });
});
beforeAll(async () => {
  const { setApiClient } = await import("../../lib/api-client");
  setApiClient({
    apiBase: "/plaza/api",
    fetch: async (path) =>
      path.endsWith("/open")
        ? Response.json({
            pack_id: "0a000000-0000-4000-8000-000000000001",
            kind: "style",
            coins: 1,
            items: PULLS.map(([key, rarity], slot) => ({ slot, key, rarity, is_new: true, pity: false })),
          })
        : Response.json({}, { status: 404 }),
  });
  await Promise.all([import("react-dom/client"), import("./item-pack-stage")]);
}, 60_000);
afterAll(() => window.close());

const wait = async (ms: number) => {
  const { act } = await import("react");
  await act(async () => new Promise((resolve) => setTimeout(resolve, ms)));
};

/** Opens a pack and hands out the reveal, noting every item that ever turned from its face to its back. */
async function open() {
  const { act } = await import("react");
  const { createRoot } = await import("react-dom/client");
  const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
  const { ItemPackStage } = await import("./item-pack-stage");
  const container = window.document.createElement("div") as unknown as HTMLElement;
  window.document.body.append(container as never);
  const turnedBack: string[] = [];
  // Which side each item had up in the very commit that added it.
  const born: boolean[] = [];
  const watch = new window.MutationObserver((records) => {
    for (const record of records)
      for (const node of record.addedNodes as unknown as Iterable<HTMLElement>)
        if (node.dataset?.testid === "item-reveal") born.push(node.querySelector("[data-flipped]") !== null);
    for (const record of records)
      if (record.oldValue === "true") turnedBack.push((record.target as unknown as HTMLElement).className);
  });
  watch.observe(container as never, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeOldValue: true,
    attributeFilter: ["data-flipped"],
  });
  const root = createRoot(container);
  await act(async () => {
    root.render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <ItemPackStage packId="0a000000-0000-4000-8000-000000000001" kind="style" name="Ana Test" />
      </QueryClientProvider>,
    );
  });
  const fire = (element: Element, event: unknown) => act(async () => void element.dispatchEvent(event as Event));
  await fire(
    container.querySelector('[data-testid="sealed-pack"]')!,
    new window.KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
  );
  const reveal = () => container.querySelector<HTMLElement>('[data-testid="item-reveal"]');
  for (let i = 0; i < 60 && !reveal(); i++) await wait(50);
  return {
    container,
    reveal,
    turnedBack,
    born,
    up: () => reveal()?.querySelector("[data-flipped]") != null,
    tap: () => fire(reveal()!, new window.MouseEvent("click", { bubbles: true })),
    press: (key: string) => fire(reveal()!, new window.KeyboardEvent("keydown", { key, bubbles: true })),
    close: () => act(async () => root.unmount()),
  };
}

describe("every item starts on its back", () => {
  test("common to legendary: a new item is face down when it arrives and never turns from face to back", async () => {
    const pack = await open();
    for (const [index, [, rarity]] of PULLS.entries()) {
      expect(pack.reveal()!.dataset.rarity).toBe(rarity);
      // Face down it says nothing about what it is.
      if (!pack.up()) {
        expect(pack.reveal()!.getAttribute("aria-label")).toContain("face down");
        await pack.tap();
      }
      expect(pack.up()).toBe(true);
      await wait(600);
      if (index < PULLS.length - 1) await pack.tap();
    }
    expect(pack.born).toEqual(PULLS.map(() => false));
    expect(pack.turnedBack).toEqual([]);
    await pack.tap();
    expect(pack.container.querySelector('[data-testid="item-pack-summary"]')).not.toBeNull();
    await pack.close();
  }, 20_000);

  test("quick taps turn an item over but cannot send it away unseen", async () => {
    const pack = await open();
    if (!pack.up()) await pack.tap();
    await pack.tap();
    await pack.tap();
    expect(pack.reveal()!.dataset.rarity).toBe("common");
    expect(pack.up()).toBe(true);
    expect(pack.turnedBack).toEqual([]);
    await pack.close();
  }, 20_000);

  test("the keyboard turns and moves on", async () => {
    const pack = await open();
    if (!pack.up()) await pack.press("Enter");
    expect(pack.up()).toBe(true);
    await wait(600);
    await pack.press("ArrowRight");
    expect(pack.reveal()!.dataset.rarity).toBe("uncommon");
    expect(pack.born).toEqual([false, false]);
    await pack.close();
  }, 20_000);

  test("reduced motion too: the back first, then the face, no turn", async () => {
    calm = true;
    const pack = await open();
    expect(pack.born).toEqual([false]);
    await wait(700);
    expect(pack.up()).toBe(true);
    await pack.close();
    calm = false;
  }, 20_000);
});
