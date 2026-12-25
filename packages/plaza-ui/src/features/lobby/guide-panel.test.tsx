import { GUIDE_PLACES, LOBBY_ROOM_IDS, type LobbyQuests } from "@plaza/contracts";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Window } from "happy-dom";
import type { ReactElement } from "react";
import { afterAll, beforeAll, beforeEach, expect, test, vi } from "vite-plus/test";
import { cancelJourney, journeyNow, startJourney } from "./map-journey";

const window = new Window({ url: "https://space.test/" });
const asked: { path: string; body: unknown }[] = [];
vi.mock("../../lib/api-client", async (original) => ({
  ...(await original<object>()),
  apiFetch: (path: string, init?: RequestInit) => {
    asked.push({ path, body: init?.body ? JSON.parse(init.body as string) : null });
    return Promise.resolve(new Response(null, { status: 204 }));
  },
}));

const DATA: LobbyQuests = {
  used: ["photos"],
  offer: true,
  welcome: [],
  quests: [
    {
      state: "open",
      hint: "Let Pipo show you around.",
      title: "Pipo's tour",
      story: "Get to know the building.",
      pet: "pipo",
      steps: [
        { text: "Use ten places of the tour", have: 1, need: 10 },
        { text: "Find five secrets", have: 5, need: 5 },
      ],
      done_at: null,
    },
    { state: "hidden", hint: "She has no seam.", title: null, story: null, pet: null, steps: [], done_at: null },
  ],
  secrets: [
    { hint: "Keep feeding it.", found: null },
    {
      hint: "Something in the pond is not a real duck.",
      found: {
        code: "rahasia-rubber-duck",
        name: "Squeak",
        what: "Squeeze the rubber duck.",
        at: "2026-12-20T03:00:00Z",
        people: 3,
      },
    },
  ],
};

beforeAll(() => {
  Object.assign(globalThis, {
    window,
    document: window.document,
    HTMLElement: window.HTMLElement,
    Element: window.Element,
    Node: window.Node,
    getComputedStyle: window.getComputedStyle.bind(window),
    requestAnimationFrame: () => 0,
    cancelAnimationFrame: () => {},
    IntersectionObserver: class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
    ResizeObserver: class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
    MutationObserver: window.MutationObserver,
    NodeFilter: window.NodeFilter,
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  for (const name of ["navigator", "Event", "CustomEvent", "MouseEvent", "KeyboardEvent"] as const)
    Object.defineProperty(globalThis, name, { value: window[name], configurable: true });
});
afterAll(() => window.close());
beforeEach(() => {
  asked.length = 0;
  cancelJourney();
});

async function render(node: ReactElement) {
  const [{ act }, { createRoot }, { QUESTS_KEY }] = await Promise.all([
    import("react"),
    import("react-dom/client"),
    import("./quests-api"),
  ]);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  client.setQueryData(QUESTS_KEY, DATA);
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const show = (next: ReactElement) =>
    act(async () => root.render(<QueryClientProvider client={client}>{next}</QueryClientProvider>));
  await show(node);
  const button = (name: string) =>
    [...host.querySelectorAll("button")].find(
      (one) => one.getAttribute("aria-label") === name || one.textContent.trim() === name,
    );
  return {
    host,
    button,
    press: (name: string) =>
      act(async () => {
        button(name)!.click();
        await new Promise((resolve) => setTimeout(resolve, 5));
      }),
    end: () => act(async () => root.unmount()),
  };
}

const props = { onClose: () => {}, closeTitle: "Close", compact: false, onGo: vi.fn(), onOpen: vi.fn() };

test("Pipo greets you with three choices, and chats line by line", async () => {
  const { GuidePanel } = await import("./guide-panel");
  const onPage = vi.fn();
  const view = await render(<GuidePanel {...props} page="hello" onPage={onPage} />);
  const first = view.host.textContent;
  await view.press("Just chat");
  expect(view.host.textContent).not.toBe(first);
  expect(view.host.querySelector("[aria-live=polite]")).not.toBeNull();
  await view.press("Quests");
  expect(onPage).toHaveBeenLastCalledWith("quests");
  await view.press("Show me around");
  expect(onPage).toHaveBeenLastCalledWith("tour");
  // Asking for the tour is a yes: he need not offer it any more.
  expect(asked).toContainEqual({ path: "/quests/offer", body: { answer: "yes" } });
  await view.end();
  // The first one loads the panel's code, slow on a busy machine.
}, 60_000);

test("the tour lists every place with a walk to it that has a way from every room, and ticks what you tried", async () => {
  const { GuidePanel, placeTarget } = await import("./guide-panel");
  const onGo = vi.fn();
  const view = await render(<GuidePanel {...props} page="tour" onPage={() => {}} onGo={onGo} />);
  for (const place of GUIDE_PLACES) {
    const target = placeTarget(place)!;
    expect(view.button(`Take me there: ${target.label}`), place.id).toBeDefined();
    for (const from of LOBBY_ROOM_IDS) expect(startJourney(target, from, 0), `${place.id} from ${from}`).toBe(true);
  }
  expect(journeyNow()).not.toBeNull();
  await view.press("Take me there: Photo studio");
  expect(onGo).toHaveBeenCalledWith(expect.objectContaining({ room: "lounge", label: "Photo studio" }));
  expect(view.host.textContent.match(/, tried/g)).toHaveLength(1);
  await view.end();
});

test("a hidden quest shows ??? and its hint; a secret not found shows no name", async () => {
  const { GuidePanel } = await import("./guide-panel");
  const list = await render(<GuidePanel {...props} page="quests" onPage={() => {}} />);
  expect(list.host.querySelector("[data-quest=hidden]")!.textContent).toContain("???Hidden questShe has no seam.");
  expect(list.host.textContent).toContain("1 of 10");
  await list.end();
  const secrets = await render(<GuidePanel {...props} page="secrets" onPage={() => {}} />);
  expect(secrets.host.textContent).toContain("1 of 2 found.");
  const [first, second] = secrets.host.querySelectorAll("li");
  expect(first!.textContent).toContain("Squeak");
  expect(first!.textContent).toContain("3 people");
  expect(second!.textContent).toBe("Not found yetKeep feeding it.");
  await secrets.end();
});

test("the offer goes away for good after a no", async () => {
  const { GuideOffer } = await import("./guide-offer");
  const view = await render(<GuideOffer onYes={() => {}} />);
  expect(view.host.textContent).toContain("Shall I show you around?");
  await view.press("No, thanks");
  expect(view.host.textContent).toBe("");
  expect(asked).toEqual([{ path: "/quests/offer", body: { answer: "no" } }]);
  await view.end();
});
