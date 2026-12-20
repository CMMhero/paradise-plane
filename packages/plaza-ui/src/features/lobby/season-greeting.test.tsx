import { resolveSeason } from "@plaza/contracts";
import { Window } from "happy-dom";
import { afterAll, beforeAll, expect, test } from "vite-plus/test";

const window = new Window({ url: "https://space.test/" });

beforeAll(() => {
  Object.assign(globalThis, {
    window,
    document: window.document,
    HTMLElement: window.HTMLElement,
    Element: window.Element,
    Node: window.Node,
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  Object.defineProperty(globalThis, "navigator", { value: window.navigator, configurable: true });
});
afterAll(() => window.close());

const lebaran = resolveSeason("auto", new Date("2026-03-21T12:00:00+07:00"))!;

async function mount(season: typeof lebaran | null) {
  const [{ act }, { createRoot }, { QueryClient, QueryClientProvider }, { SeasonGreeting }] = await Promise.all([
    import("react"),
    import("react-dom/client"),
    import("@tanstack/react-query"),
    import("./season-greeting"),
  ]);
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const client = new QueryClient();
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <SeasonGreeting season={season} />
      </QueryClientProvider>,
    ),
  );
  return { host, unmount: () => act(async () => root.unmount()) };
}

test("greets once per season per person", async () => {
  window.localStorage.clear();
  const first = await mount(lebaran);
  expect(first.host.textContent).toContain("Selamat Hari Raya Idulfitri");
  await first.unmount();

  const again = await mount(lebaran);
  expect(again.host.textContent).toBe("");
  await again.unmount();
});

test("an ordinary day shows nothing", async () => {
  const none = await mount(null);
  expect(none.host.textContent).toBe("");
  await none.unmount();
});
