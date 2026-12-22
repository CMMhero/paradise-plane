import type { DailyPackStatus } from "@plaza/contracts";
import { Window } from "happy-dom";
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vite-plus/test";

// The UI kit (Radix) must load after the globals below exist, so nothing here imports it statically.
const window = new Window({ url: "https://space.test/" });

const hours = (n: number) => new Date(Date.now() + n * 3600_000 + 30_000).toISOString();
const status = (over: Partial<DailyPackStatus> = {}): DailyPackStatus => ({
  enabled: true,
  claimable: true,
  day: "2026-12-21",
  next_reset_at: hours(3),
  category: null,
  streak: 2,
  tier_today: "standard",
  claimed: null,
  next_bonus: { in_days: 5, tier: "premium" },
  ...over,
});

let current: DailyPackStatus = status();
let posts = 0;
let claimResponse: () => Response = () =>
  Response.json(
    { pack_id: "6f1c1f0e-3b8a-4f3e-9a52-2d1a8f6f4a10", tier: "standard", day: "2026-12-21", streak: 3, created: true },
    { status: 201 },
  );

beforeAll(() => {
  Object.assign(globalThis, {
    window,
    document: window.document,
    HTMLElement: window.HTMLElement,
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
  setApiClient({
    apiBase: "/plaza/api",
    fetch: async (path, init) => {
      if (path === "/cards/daily/claim" && init?.method === "POST") {
        posts += 1;
        await new Promise((resolve) => setTimeout(resolve, 20));
        const response = claimResponse();
        if (response.ok)
          current = status({
            claimable: false,
            streak: 3,
            claimed: { pack_id: "6f1c1f0e-3b8a-4f3e-9a52-2d1a8f6f4a10", tier: "standard", opened: false },
          });
        return response;
      }
      if (path === "/cards/daily") return Response.json(current);
      return new Response(null, { status: 404 });
    },
  });
  await Promise.all([import("react-dom/client"), import("react-router"), import("./daily-pack")]);
}, 60_000);
afterAll(() => window.close());
beforeEach(() => {
  current = status();
  posts = 0;
  claimResponse = () =>
    Response.json(
      {
        pack_id: "6f1c1f0e-3b8a-4f3e-9a52-2d1a8f6f4a10",
        tier: "standard",
        day: "2026-12-21",
        streak: 3,
        created: true,
      },
      { status: 201 },
    );
});

const settle = async () => {
  const { act } = await import("react");
  await act(async () => new Promise((resolve) => setTimeout(resolve, 80)));
};

async function mount(which: "card" | "widget") {
  const React = await import("react");
  const { act } = React;
  const { createRoot } = await import("react-dom/client");
  const { MemoryRouter } = await import("react-router");
  const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
  const { DailyPackCard } = await import("./daily-pack");
  const { SESSION_RENDERERS } = await import("../../standby/plaza-widgets");
  const container = window.document.createElement("div") as unknown as HTMLElement;
  window.document.body.append(container as never);
  const root = createRoot(container);
  const Widget = SESSION_RENDERERS.daily_pack;
  await act(async () => {
    root.render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter>{which === "card" ? <DailyPackCard /> : <Widget w={2} h={1} surface="home" />}</MemoryRouter>
      </QueryClientProvider>,
    );
  });
  await settle();
  return { container, unmount: () => act(async () => root.unmount()) };
}

const button = (root: ParentNode, text: string) =>
  [...root.querySelectorAll("button")].find((b) => b.textContent?.trim() === text) as HTMLButtonElement | undefined;

describe("countdown", () => {
  test("hours and minutes above an hour, minutes and seconds below", async () => {
    const { formatCountdown } = await import("./daily-pack");
    expect(formatCountdown(5 * 3600_000 + 12 * 60_000)).toBe("5h 12m");
    expect(formatCountdown(12 * 60_000 + 9_000)).toBe("12m 09s");
    expect(formatCountdown(-5)).toBe("0s");
  });
});

describe("daily pack card", () => {
  test("claimable: shows today's tier, hint, streak and the next bonus", async () => {
    const { container, unmount } = await mount("card");
    const card = container.querySelector('[data-testid="daily-pack"]');
    expect(card?.getAttribute("data-state")).toBe("claimable");
    expect(card?.textContent).toContain("Claim your free daily pack");
    expect(card?.textContent).toContain("Bronze · Standard pack");
    expect(card?.textContent).toContain("5 cards, any rarity");
    expect(card?.textContent).toContain("Claim today for day 3 in a row");
    expect(card?.textContent).toContain("Streak bonus in 5 days: Premium pack");
    expect(button(container, "Claim pack")).toBeTruthy();
    await unmount();
  });

  test("claimed: a countdown to the reset and a button to open the unopened pack", async () => {
    current = status({
      claimable: false,
      streak: 3,
      claimed: { pack_id: "6f1c1f0e-3b8a-4f3e-9a52-2d1a8f6f4a10", tier: "standard", opened: false },
    });
    const { container, unmount } = await mount("card");
    const card = container.querySelector('[data-testid="daily-pack"]');
    expect(card?.getAttribute("data-state")).toBe("claimed");
    expect(card?.textContent).toContain("Claimed");
    expect(container.querySelector('[data-testid="daily-pack-countdown"]')?.textContent).toMatch(
      /Next pack in 3h \d\dm/,
    );
    expect(card?.textContent).toContain("Day 3 in a row");
    expect(button(container, "Claim pack")).toBeUndefined();
    expect(container.querySelector('a[href="/collection/open"]')?.textContent).toBe("Open it");
    await unmount();
  });

  test("claimed and opened: no open button", async () => {
    current = status({
      claimable: false,
      claimed: { pack_id: "6f1c1f0e-3b8a-4f3e-9a52-2d1a8f6f4a10", tier: "standard", opened: true },
    });
    const { container, unmount } = await mount("card");
    expect(container.querySelector('a[href="/collection/open"]')).toBeNull();
    await unmount();
  });

  test("disabled: the card is hidden", async () => {
    current = status({ enabled: false, claimable: false });
    const { container, unmount } = await mount("card");
    expect(container.querySelector('[data-testid="daily-pack"]')).toBeNull();
    await unmount();
  });

  test("a double click sends one claim, then the dialog offers to open it", async () => {
    const { act } = await import("react");
    const { container, unmount } = await mount("card");
    const claim = button(container, "Claim pack")!;
    await act(async () => {
      claim.click();
      claim.click();
    });
    await settle();
    expect(posts).toBe(1);
    expect(window.document.body.textContent).toContain("Bronze · Standard pack added");
    expect(container.querySelector('[data-testid="daily-pack"]')?.getAttribute("data-state")).toBe("claimed");
    await unmount();
  });

  test("a refused claim says why", async () => {
    const { act } = await import("react");
    claimResponse = () => Response.json({ error: "disabled" }, { status: 409 });
    const { container, unmount } = await mount("card");
    await act(async () => button(container, "Claim pack")!.click());
    await settle();
    expect(container.querySelector('[role="alert"]')?.textContent).toContain("switched off");
    await unmount();
  });
});

describe("daily pack widget", () => {
  test("claimable: tier and a Claim button that sends one request", async () => {
    const { act } = await import("react");
    const { container, unmount } = await mount("widget");
    expect(container.textContent).toContain("Bronze");
    const claim = button(container, "Claim")!;
    await act(async () => {
      claim.click();
      claim.click();
    });
    await settle();
    expect(posts).toBe(1);
    expect(container.textContent).toContain("Claimed. Next pack");
    await unmount();
  });
});
