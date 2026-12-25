import { Window } from "happy-dom";
import { afterAll, beforeAll, expect, test } from "vite-plus/test";

// The UI kit (Radix) must load after the globals below exist, so nothing here imports it statically.
const window = new Window({ url: "https://space.test/" });
const calm = false;

const stats = { played: 1, won: 1, current_streak: 1, max_streak: 1, distribution: [{ label: "1", count: 1 }] };
const card = (won: boolean) => ({
  today: {
    game: "kata-pipa",
    date: "2026-12-25",
    number: 25,
    status: won ? "won" : "new",
    share: won ? "Kata Pipa 25 1/6" : null,
    won_label: won ? "1" : null,
    word_length: 5,
    max_guesses: 6,
    guesses: won ? [{ word: "CRANE", marks: ["hit", "hit", "hit", "hit", "hit"] }] : [],
    answer: won ? "CRANE" : null,
  },
  stats,
  xp: won ? 6 : null,
  pay: won ? { worth: 6, why: "Solved in 1" } : null,
});
/** The server's answer to the guess, held until the test lets it go. */
let answer: () => void = () => {};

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
    fetch: async (path) => {
      if (path.endsWith("/games")) return Response.json({ games: [card(false)] });
      if (path.endsWith("/moves"))
        return new Promise<Response>((resolve) => (answer = () => resolve(Response.json(card(true)))));
      return Response.json({}, { status: 404 });
    },
  });
  await Promise.all([import("react-dom/client"), import("./kata-pipa-page")]);
}, 60_000);
afterAll(() => window.close());

const wait = async (ms: number) => {
  const { act } = await import("react");
  await act(async () => new Promise((resolve) => setTimeout(resolve, ms)));
};

test("a guess is answered at once, and the end waits until its letters lie face up", async () => {
  const { act } = await import("react");
  const { createRoot } = await import("react-dom/client");
  const { MemoryRouter } = await import("react-router");
  const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
  const { KataPipaPage } = await import("./kata-pipa-page");
  const container = window.document.createElement("div") as unknown as HTMLElement;
  window.document.body.append(container as never);
  const root = createRoot(container);
  await act(async () =>
    root.render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter>
          <KataPipaPage />
        </MemoryRouter>
      </QueryClientProvider>,
    ),
  );
  await wait(20);
  const press = (key: string) =>
    act(async () => void window.dispatchEvent(new window.KeyboardEvent("keydown", { key, bubbles: true })));
  for (const letter of "crane") await press(letter);
  await press("Enter");
  await wait(0);
  expect(container.querySelectorAll(".pz-sent")).toHaveLength(5);

  await act(async () => answer());
  await wait(60);
  expect(container.querySelectorAll(".pz-turn")).toHaveLength(5);
  // Neither the keys nor the words under the board give it away yet.
  expect(container.querySelector('[aria-label="C, correct spot"]')).toBeNull();
  expect(container.textContent).not.toContain("The word was");
  expect(window.document.querySelector("[role=dialog]")).toBeNull();

  await wait(900);
  expect(container.querySelectorAll(".pz-turn")).toHaveLength(0);
  expect(container.querySelectorAll(".pz-hop")).toHaveLength(5);
  expect(container.textContent).toContain("The word was CRANE");
  expect(window.document.querySelector("[role=dialog]")).toBeNull();
  await wait(900);
  expect(window.document.querySelector("[role=dialog]")?.textContent).toContain("Solved in 1");
  await act(async () => root.unmount());
}, 20_000);
