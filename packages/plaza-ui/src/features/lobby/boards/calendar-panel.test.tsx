import { Window } from "happy-dom";
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import type { HostLobbyTools, HostWorkItem } from "../../../host-lobby-tools";
import { addDays, localYmd, monthTitle } from "./calendar-format";

const window = new Window({ url: "https://space.test/" });

beforeAll(() => {
  Object.assign(globalThis, {
    window,
    document: window.document,
    HTMLElement: window.HTMLElement,
    Element: window.Element,
    Node: window.Node,
    NodeFilter: window.NodeFilter,
    DocumentFragment: window.DocumentFragment,
    MutationObserver: window.MutationObserver,
    getComputedStyle: window.getComputedStyle.bind(window),
    requestAnimationFrame: (callback: () => void) => setTimeout(callback, 0),
    cancelAnimationFrame: (id: number) => clearTimeout(id),
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  for (const name of ["navigator", "localStorage", "Event", "CustomEvent", "KeyboardEvent"] as const)
    Object.defineProperty(globalThis, name, { value: window[name], configurable: true });
});
beforeAll(async () => {
  await Promise.all([import("react-dom/client"), import("@tanstack/react-query"), import("./calendar-panel")]);
}, 60_000);
afterAll(() => window.close());

const item = (ref: string, targetDate: string | null): HostWorkItem => ({
  id: ref,
  ref,
  name: `Item ${ref}`,
  projectName: "Gudang",
  stateName: null,
  stateGroup: "started",
  priority: "none",
  targetDate,
  href: `/acme/browse/${ref}/`,
});

async function render(tools: HostLobbyTools | null) {
  const React = await import("react");
  const { act } = React;
  const { createRoot } = await import("react-dom/client");
  const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
  const { CalendarPanel } = await import("./calendar-panel");
  const queries = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const container = window.document.createElement("div");
  window.document.body.append(container);
  const root = createRoot(container as unknown as Element);
  const settle = () => act(async () => new Promise((resolve) => setTimeout(resolve, 30)));
  await act(async () =>
    root.render(
      <QueryClientProvider client={queries}>
        <CalendarPanel tools={tools} />
      </QueryClientProvider>,
    ),
  );
  await settle();
  const view = container as unknown as HTMLElement;
  const day = (ymd: string) => view.querySelector<HTMLElement>(`button[data-ymd="${ymd}"]`);
  return {
    view,
    day,
    selected: () => view.querySelector<HTMLElement>('button[aria-pressed="true"]')?.dataset.ymd,
    heading: () => view.querySelector("h4")?.textContent,
    button: (label: string) => view.querySelector<HTMLElement>(`button[aria-label="${label}"]`),
    click: async (el: Element | null | undefined) => {
      expect(el, "the element to click is on screen").toBeTruthy();
      await act(async () => (el as HTMLElement).click());
      await settle();
    },
    key: async (el: Element | null | undefined, key: string, init: { shiftKey?: boolean } = {}) => {
      expect(el).toBeTruthy();
      await act(async () => {
        el!.dispatchEvent(
          new window.KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...init }) as unknown as Event,
        );
      });
      await settle();
    },
    unmount: () => act(async () => root.unmount()),
  };
}

describe("CalendarPanel", () => {
  test("works without host tools: the month grid with today on the device's date, Monday first", async () => {
    const today = localYmd(new Date());
    const panel = await render(null);
    expect(panel.view.querySelector("[data-lobby-app]")).toBeTruthy();
    expect(panel.heading()).toBe(monthTitle(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 1));
    expect(panel.selected()).toBe(today);
    expect(panel.day(today)?.getAttribute("aria-current")).toBe("date");
    expect([...panel.view.querySelectorAll("thead th")].map((th) => th.textContent)).toEqual([
      "WeekWk",
      ...["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"].map(
        (name) => `${name}${name.slice(0, 2)}`,
      ),
    ]);
    expect(panel.view.querySelectorAll("tbody tr")).toHaveLength(6);
    expect(panel.view.querySelectorAll("tbody button")).toHaveLength(42);
    await panel.unmount();
  });

  test("a holiday shows its name and kind when the day is picked", async () => {
    const panel = await render(null);
    // Move to Christmas of the year being shown, by month keys from today.
    const christmas = `${localYmd(new Date()).slice(0, 4)}-12-25`;
    for (let i = 0; i < 24 && !panel.day(christmas); i++) await panel.click(panel.button("Next month"));
    await panel.click(panel.day(christmas));
    const section = panel.view.querySelector("section");
    expect(section?.textContent).toContain("Natal");
    expect(section?.textContent).toContain("Public holiday");
    expect(panel.day(christmas)?.getAttribute("aria-label")).toContain("Natal");
    await panel.unmount();
  });

  test("arrows, Page Up and Page Down, Home and End move the day; the Today button comes back", async () => {
    const today = localYmd(new Date());
    const panel = await render(null);
    await panel.key(panel.day(today), "ArrowRight");
    expect(panel.selected()).toBe(addDays(today, 1));
    await panel.key(panel.day(addDays(today, 1)), "ArrowDown");
    expect(panel.selected()).toBe(addDays(today, 8));
    await panel.key(panel.day(addDays(today, 8)), "End");
    const sunday = panel.selected()!;
    expect(new Date(`${sunday}T00:00:00Z`).getUTCDay()).toBe(0);
    await panel.key(panel.day(sunday), "Home");
    expect(new Date(`${panel.selected()}T00:00:00Z`).getUTCDay()).toBe(1);
    const before = panel.heading();
    await panel.key(panel.day(panel.selected()!), "PageDown");
    expect(panel.heading()).not.toBe(before);
    await panel.key(panel.day(panel.selected()!), "PageUp");
    expect(panel.heading()).toBe(before);
    await panel.click([...panel.view.querySelectorAll("button")].find((b) => b.textContent === "Today"));
    expect(panel.selected()).toBe(today);
    // Only the selected day is a tab stop.
    expect(panel.view.querySelectorAll('tbody button[tabindex="0"]')).toHaveLength(1);
    await panel.unmount();
  });

  test("work due on a day shows as a link that opens in a new tab", async () => {
    const today = localYmd(new Date());
    const tools: HostLobbyTools = {
      account: "u-1",
      departmentWork: async () => ({
        department: "Warehouse",
        items: [item("WH-1", today), item("WH-2", addDays(today, 1)), item("WH-3", null)],
      }),
    };
    const panel = await render(tools);
    expect(panel.day(today)?.getAttribute("aria-label")).toContain("1 work item due");
    const link = panel.view.querySelector('section a[href="/acme/browse/WH-1/"]');
    expect(link?.getAttribute("target")).toBe("_blank");
    expect(panel.view.querySelector('section a[href="/acme/browse/WH-2/"]')).toBeNull();
    expect(panel.view.querySelector("section")?.textContent).toContain("Due, your department");
    await panel.key(panel.day(today), "ArrowRight");
    expect(panel.view.querySelector('section a[href="/acme/browse/WH-2/"]')).toBeTruthy();
    expect(panel.view.querySelector('section a[href="/acme/browse/WH-3/"]')).toBeNull();
    await panel.unmount();
  });
});
