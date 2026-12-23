import { Window } from "happy-dom";
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vite-plus/test";

const window = new Window({ url: "https://space.test/" });
const requests: { method: string; path: string; body: unknown }[] = [];

const settings = { focus_min: 25, break_min: 5, long_break_min: 15, rounds: 4 };
let focus: Record<string, unknown>;
const idle = () => ({
  sub: "u-1",
  timer: null,
  settings: { ...settings },
  today: { date: "2026-12-20", blocks: 1, minutes: 25, items: [] },
  unconfirmed: [],
  server_time: new Date().toISOString(),
});
const running = () => ({
  ...idle(),
  timer: {
    phase: "focus",
    status: "running",
    planned_s: 1500,
    remaining_s: 600,
    ends_at: new Date(Date.now() + 600_000).toISOString(),
    started_at: new Date(Date.now() - 900_000).toISOString(),
    item: null,
  },
});

beforeAll(() => {
  Object.assign(globalThis, {
    window,
    document: window.document,
    HTMLElement: window.HTMLElement,
    HTMLFormElement: window.HTMLFormElement,
    Element: window.Element,
    NodeFilter: window.NodeFilter,
    Node: window.Node,
    MutationObserver: window.MutationObserver,
    getComputedStyle: window.getComputedStyle.bind(window),
    matchMedia: window.matchMedia.bind(window),
    location: window.location,
    requestAnimationFrame: (callback: () => void) => setTimeout(callback, 0),
    cancelAnimationFrame: (id: number) => clearTimeout(id),
    IS_REACT_ACT_ENVIRONMENT: true,
    fetch: async (url: string, init: RequestInit = {}) => {
      const path = url.replace(/^.*\/plaza\/api/, "");
      const method = init.method ?? "GET";
      const body = typeof init.body === "string" ? JSON.parse(init.body) : null;
      requests.push({ method, path, body });
      if (path === "/me") {
        return Response.json({ sub: "u-1", email: "ana@paradise.test", name: "Ana", avatar_url: null, role: "member" });
      }
      if (path === "/focus/heartbeat") return new Response(null, { status: 204 });
      if (path === "/focus/settings") {
        focus = { ...focus, settings: body, server_time: new Date().toISOString() };
        return Response.json(focus);
      }
      if (path === "/focus/start") {
        focus = running();
        return Response.json(focus);
      }
      if (path === "/focus/pause") {
        const timer = focus.timer as Record<string, unknown>;
        focus = { ...focus, timer: { ...timer, status: "paused", ends_at: null } };
        return Response.json(focus);
      }
      if (path === "/focus/me") return Response.json(focus);
      return new Response(null, { status: 503 });
    },
  });
  for (const name of ["navigator", "localStorage", "Event", "CustomEvent"] as const)
    Object.defineProperty(globalThis, name, { value: window[name], configurable: true });
  Object.defineProperty(window.document, "visibilityState", { value: "visible", configurable: true });
});
beforeAll(async () => {
  await Promise.all([import("react-dom/client"), import("react-router"), import("../../index")]);
  // The pages load on demand (plaza-routes.tsx): here already, as a few seconds into a visit.
  await (await import("../../plaza-routes")).loadPages();
}, 60_000);
afterAll(() => window.close());
beforeEach(async () => {
  const { focusQueries } = await import("./use-focus");
  focusQueries.clear();
  requests.length = 0;
  window.localStorage.clear();
  focus = idle();
});

/** Space's header with the Focus button, and optionally Plaza's Focus page under it, as two separate roots. */
async function render({ page }: { page: boolean }) {
  const React = await import("react");
  const { act } = React;
  const { createRoot } = await import("react-dom/client");
  const { MemoryRouter, Route, Routes } = await import("react-router");
  const { FocusNavButton, PlazaApp } = await import("../../index");
  const container = window.document.createElement("div");
  window.document.body.append(container);
  const root = createRoot(container as unknown as Element);
  const getToken = async () => "space-token";
  await act(async () => {
    root.render(
      <MemoryRouter initialEntries={["/acme/plaza/focus"]}>
        <header>
          <FocusNavButton basePath="/acme/plaza" workspaceSlug="acme" getToken={getToken} />
        </header>
        {page && (
          <Routes>
            <Route
              path="/:workspaceSlug/plaza/*"
              element={<PlazaApp basePath="/acme/plaza" workspaceSlug="acme" getToken={getToken} />}
            />
          </Routes>
        )}
      </MemoryRouter>,
    );
  });
  await act(async () => new Promise((resolve) => setTimeout(resolve, 50)));
  const trigger = () =>
    container.querySelector('header button[aria-label*="Focus timer"]') as unknown as HTMLButtonElement | null;
  const inPopover = (text: string) =>
    (
      [...window.document.querySelectorAll("[data-slot=popover-content] button")] as unknown as HTMLButtonElement[]
    ).find((button) => button.textContent?.includes(text));
  const click = async (element: HTMLElement | null | undefined) => {
    expect(element).toBeTruthy();
    await act(async () => {
      element!.click();
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
  };
  return {
    container,
    trigger,
    inPopover,
    click,
    unmount: async () => {
      await act(async () => root.unmount());
      container.remove();
    },
  };
}

const beats = () => requests.filter((r) => r.path === "/focus/heartbeat").length;

describe("FocusNavButton", () => {
  test("is a plain icon while idle and a countdown chip while a timer runs", async () => {
    const idleView = await render({ page: false });
    expect(idleView.trigger()?.getAttribute("aria-label")).toBe("Focus timer");
    expect(idleView.trigger()?.textContent).toBe("");
    await idleView.unmount();

    focus = running();
    const busy = await render({ page: false });
    expect(busy.trigger()?.getAttribute("aria-label")).toMatch(/^Focus, (10:00|9:59) left\. Focus timer$/);
    expect(busy.trigger()?.textContent).toMatch(/^(10:00|9:59)$/);
    await busy.unmount();
  });

  test("its popover starts the timer, shows the round, links to Focus and lists the presets", async () => {
    const view = await render({ page: false });
    await view.click(view.trigger());
    const content = window.document.querySelector("[data-slot=popover-content]") as unknown as HTMLElement | null;
    expect(content?.textContent).toContain("Ready · Round 2 of 4");
    expect(content?.querySelector('a[href="/acme/plaza/focus"]')?.textContent).toBe("Open Focus");
    const presets = [
      ...(content?.querySelectorAll<HTMLButtonElement>('[aria-label="Presets"] button[aria-pressed]') ?? []),
    ];
    expect(presets.map((b) => b.querySelector("span span")?.textContent)).toEqual([
      "Sprint",
      "Short",
      "Classic",
      "Study",
      "45/15",
      "Deep work",
      "52/17",
      "Ultra",
    ]);
    expect(presets.find((b) => b.getAttribute("aria-pressed") === "true")?.textContent).toContain("Classic");

    await view.click(view.inPopover("Start focus"));
    expect(requests.some((r) => r.method === "POST" && r.path === "/focus/start")).toBe(true);
    expect(view.trigger()?.textContent).toMatch(/^(10:00|9:59)$/);
    expect(view.inPopover("Pause")).toBeTruthy();
    expect(view.inPopover("Reset")).toBeTruthy();
    await view.unmount();
  });

  test("picking a preset saves its lengths on the server", async () => {
    const view = await render({ page: false });
    await view.click(view.trigger());
    await view.click(view.inPopover("Deep work"));
    const saved = requests.find((r) => r.method === "PUT" && r.path === "/focus/settings");
    expect(saved?.body).toEqual({ focus_min: 50, break_min: 10, long_break_min: 30, rounds: 3 });
    await view.unmount();
  });

  test("with the Focus page open too, both share one timer and the tab sends one heartbeat", async () => {
    focus = running();
    // Past the 20-second gap an earlier test's heartbeat left, so this render beats afresh.
    const later = Date.now() + 60_000;
    const clock = vi.spyOn(Date, "now").mockImplementation(() => later);
    const view = await render({ page: true });
    const { heartbeatWatchers } = await import("./use-focus");
    // The page, the frame's chip and the navbar button all watch the running block...
    expect(heartbeatWatchers()).toBeGreaterThanOrEqual(2);
    // ...but they share one loop and one timer fetch.
    expect(beats()).toBe(1);
    // (The page opens a moment after the button, so it may ask once more on mounting.)
    expect(requests.filter((r) => r.path === "/focus/me").length).toBeLessThanOrEqual(2);

    // A pause from the navbar shows on the page at once.
    await view.click(view.trigger());
    await view.click(view.inPopover("Pause"));
    const page = view.container.querySelector('[aria-label="Timer"]') as unknown as HTMLElement | null;
    expect(page?.querySelector('[role="img"]')?.getAttribute("aria-label")).toMatch(/^Paused,/);
    await view.unmount();
    clock.mockRestore();
    expect(heartbeatWatchers()).toBe(0);
  });
});
