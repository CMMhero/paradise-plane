import type { ShowcaseItem } from "@plaza/contracts";
import { Window } from "happy-dom";
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import { ApiError } from "../common/http";

// The component module must load after the happy-dom globals exist: Radix picks its layout-effect
// hook at import time (document present or not), and without it Presence never mounts the dialog.
const load = () => import("./showcase-dialog");

const window = new Window({ url: "https://space.test/" });

beforeAll(() => {
  Object.assign(globalThis, {
    window,
    document: window.document,
    HTMLElement: window.HTMLElement,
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

const item = (kind: ShowcaseItem["kind"], ref: string, label = ref): ShowcaseItem => ({
  kind,
  ref,
  label,
  emoji: "🏆",
  tone: "gold",
  art: null,
  finish: null,
  detail: `${label} detail`,
});

describe("picking", () => {
  test("toggles, keeps order and stops at three", async () => {
    const { pickKey, togglePick } = await load();
    const a = pickKey(item("trophy", "a"));
    const b = pickKey(item("badge", "b"));
    const c = pickKey(item("card", "c"));
    const d = pickKey(item("achievement", "d"));
    let picked: string[] = [];
    for (const key of [a, b, c, d]) picked = togglePick(picked, key);
    expect(picked).toEqual([a, b, c]);
    expect(togglePick(picked, b)).toEqual([a, c]);
  });
  test("groups by kind in a fixed order and drops empty groups", async () => {
    const { groupCandidates } = await load();
    const groups = groupCandidates([item("badge", "b"), item("card", "c1"), item("card", "c2")]);
    expect(groups.map((g) => [g.title, g.items.length])).toEqual([
      ["Cards", 2],
      ["Badges", 1],
    ]);
  });
  test("error messages", async () => {
    const { saveErrorMessage } = await load();
    expect(saveErrorMessage(new ApiError(409, "not_owned"))).toContain("no longer yours");
    expect(saveErrorMessage(new ApiError(429, null))).toContain("Too many");
    expect(saveErrorMessage(new Error("boom"))).toContain("did not save");
  });
});

async function render(seed: (client: import("@tanstack/react-query").QueryClient) => void) {
  const [{ act }, { createRoot }, { QueryClient, QueryClientProvider }, dialog] = await Promise.all([
    import("react"),
    import("react-dom/client"),
    import("@tanstack/react-query"),
    load(),
  ]);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  seed(client);
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <dialog.ShowcaseSection />
      </QueryClientProvider>,
    ),
  );
  return { act, host, unmount: () => act(async () => root.unmount()) };
}

const choose = (host: HTMLElement) => [...host.querySelectorAll("button")].find((b) => b.textContent === "Choose")!;

describe("ShowcaseSection", () => {
  test("shows three slots, filled from what is pinned", async () => {
    const view = await render((client) => {
      client.setQueryData(["lobby", "showcase"], { items: [item("trophy", "t", "Champion")] });
    });
    const slots = [...view.host.querySelectorAll<HTMLElement>("[data-slot-filled]")];
    expect(slots.map((s) => s.dataset.slotFilled)).toEqual(["true", "false", "false"]);
    expect(slots[0]!.textContent).toContain("Champion");
    await view.unmount();
  });

  test("the chooser lists candidates by group, marks picks, and caps at three", async () => {
    const view = await render((client) => {
      client.setQueryData(["lobby", "showcase"], { items: [item("trophy", "t1")] });
      client.setQueryData(["lobby", "showcase", "candidates"], {
        candidates: [
          item("card", "c1"),
          item("trophy", "t1"),
          item("trophy", "t2"),
          item("badge", "b1"),
          item("achievement", "a1"),
        ],
      });
    });
    await view.act(async () => choose(view.host).click());
    const dialog = document.querySelector<HTMLElement>("[role=dialog]")!;
    expect(dialog.textContent).toContain("Choose your showcase");
    const sections = [...dialog.querySelectorAll("section")].map((s) => s.getAttribute("aria-label"));
    expect(sections).toEqual(["Cards", "Trophies", "Badges", "Achievements"]);
    const tiles = [...dialog.querySelectorAll<HTMLButtonElement>("button[aria-pressed]")];
    expect(tiles.map((t) => t.getAttribute("aria-pressed"))).toEqual(["false", "true", "false", "false", "false"]);
    await view.act(async () => tiles[0]!.click());
    await view.act(async () => tiles[3]!.click());
    const after = [...dialog.querySelectorAll<HTMLButtonElement>("button[aria-pressed]")];
    expect(after.filter((t) => t.getAttribute("aria-pressed") === "true")).toHaveLength(3);
    // Three picked: the rest are disabled so a fourth cannot be added.
    expect(after.filter((t) => t.disabled)).toHaveLength(2);
    await view.unmount();
  });

  test("owning nothing shows an empty state", async () => {
    const view = await render((client) => {
      client.setQueryData(["lobby", "showcase"], { items: [] });
      client.setQueryData(["lobby", "showcase", "candidates"], { candidates: [] });
    });
    await view.act(async () => choose(view.host).click());
    expect(document.querySelector("[role=dialog]")!.textContent).toContain("Nothing to show yet");
    await view.unmount();
  });
});
