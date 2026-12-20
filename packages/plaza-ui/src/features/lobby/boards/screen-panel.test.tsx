import { Window } from "happy-dom";
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vite-plus/test";
import type { HostLobbyTools, HostNas, HostNasEntry, HostScreenApp } from "../../../host-lobby-tools";
import type { ToolSection } from "./lobby-tools-panel";

const window = new Window({ url: "https://space.test/" });

beforeAll(() => {
  Object.assign(globalThis, {
    window,
    document: window.document,
    HTMLElement: window.HTMLElement,
    HTMLFormElement: window.HTMLFormElement,
    HTMLInputElement: window.HTMLInputElement,
    DocumentFragment: window.DocumentFragment,
    Element: window.Element,
    NodeFilter: window.NodeFilter,
    Node: window.Node,
    MutationObserver: window.MutationObserver,
    getComputedStyle: window.getComputedStyle.bind(window),
    requestAnimationFrame: (callback: () => void) => setTimeout(callback, 0),
    cancelAnimationFrame: (id: number) => clearTimeout(id),
    IS_REACT_ACT_ENVIRONMENT: true,
    fetch: async () => new Response(null, { status: 503 }),
  });
  for (const name of ["navigator", "localStorage", "Event", "CustomEvent", "KeyboardEvent"] as const)
    Object.defineProperty(globalThis, name, { value: window[name], configurable: true });
});
beforeAll(async () => {
  await Promise.all([import("react-dom/client"), import("@tanstack/react-query"), import("./lobby-tools-panel")]);
}, 60_000);
beforeEach(() => window.localStorage.clear());
afterAll(() => window.close());

const inquiry: HostScreenApp = {
  id: "app:inquiry",
  title: "Inquiry",
  url: "https://inquiry.example.test/",
  group: "app",
  frame: "try",
  description: "Customer inquiries",
};
const wiki: HostScreenApp = { id: "space:wiki", title: "Wiki", url: "/acme/wiki", group: "space", frame: "never" };
const yard: HostScreenApp = {
  id: "app:yard",
  title: "Yard planner",
  url: "https://yard.example.test/",
  group: "app",
  frame: "try",
};

const file = (path: string, extra: Partial<HostNasEntry> = {}): HostNasEntry => ({
  name: path.split("/").pop()!,
  path,
  dir: false,
  size: 20,
  modifiedAt: "2026-12-01T08:30:00",
  ...extra,
});

function fakeNas(overrides: Partial<HostNas> = {}) {
  const asked: (string | null)[] = [];
  const nas: HostNas = {
    name: "SAP Export",
    list: async (path) => {
      asked.push(path);
      if (path === null || path === "Exports")
        return {
          path: "Exports",
          entries: [
            file("Exports/2026", { dir: true, size: null }),
            file("Exports/stock.txt"),
            file("Exports/stock.xlsx"),
          ],
        };
      if (path === "Exports/2026") return { path, entries: [file("Exports/2026/dec.csv")] };
      return { path, entries: [] };
    },
    downloadUrl: (entry) => `https://nas.example.test/api/nas/file?path=${encodeURIComponent(entry.path)}`,
    read: async () => new Blob(["<b>Flange</b> 12"], { type: "text/html" }),
    appUrl: "https://nas.example.test/nas",
    signInUrl: "https://nas.example.test/api/auth/login?next=/nas",
    ...overrides,
  };
  return { nas, asked };
}

function fakeTools(overrides: Partial<HostLobbyTools> = {}) {
  const resolved: string[] = [];
  const tools: HostLobbyTools = {
    account: "u-1",
    hostName: "Space",
    searchWiki: async () => [],
    screenApps: async () => [inquiry, wiki],
    resolveTab: async (input) => {
      resolved.push(input);
      if (input === yard.url || input === "yard") return yard;
      return [inquiry, wiki].find((page) => page.url === input) ?? null;
    },
    nas: fakeNas().nas,
    ...overrides,
  };
  return { tools, resolved };
}

async function panelFor(tool: ToolSection, tools: HostLobbyTools) {
  const React = await import("react");
  const { act } = React;
  const { createRoot } = await import("react-dom/client");
  const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
  const { HostLobbyToolsProvider } = await import("../../../host-lobby-tools");
  const { LobbyToolsPanel } = await import("./lobby-tools-panel");
  const queries = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const container = window.document.createElement("div");
  window.document.body.append(container);
  const root = createRoot(container as unknown as Element);
  const settle = () => act(async () => new Promise((resolve) => setTimeout(resolve, 30)));
  await act(async () =>
    root.render(
      <QueryClientProvider client={queries}>
        <HostLobbyToolsProvider value={tools}>
          <LobbyToolsPanel tool={tool} />
        </HostLobbyToolsProvider>
      </QueryClientProvider>,
    ),
  );
  await settle();
  const view = container as unknown as HTMLElement;
  const button = (name: string) =>
    [...view.querySelectorAll<HTMLElement>("button")].find((b) => b.textContent?.trim() === name) ??
    [...view.querySelectorAll<HTMLElement>("button")].find((b) => b.getAttribute("aria-label") === name);
  return {
    view,
    settle,
    button,
    tabs: () => [...view.querySelectorAll('[role="tab"]')].map((tab) => tab.textContent?.trim()),
    click: async (el: Element | null | undefined) => {
      expect(el, "the element to click is on screen").toBeTruthy();
      await act(async () => (el as HTMLElement).click());
      await settle();
    },
    type: async (el: Element | null, value: string) => {
      expect(el).toBeTruthy();
      await act(async () => {
        // oxlint-disable-next-line typescript/unbound-method -- called with .call on the input
        const { set } = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")!;
        set!.call(el, value);
        el!.dispatchEvent(new window.Event("input", { bubbles: true }) as unknown as Event);
      });
      await settle();
    },
    submit: async () => {
      const form = view.querySelector("form");
      await act(async () => {
        form!.dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }) as unknown as Event);
      });
      await settle();
    },
    key: async (el: Element | null, key: string, extra: { altKey?: boolean; shiftKey?: boolean } = {}) => {
      await act(async () => {
        el!.dispatchEvent(
          new window.KeyboardEvent("keydown", { key, bubbles: true, ...extra }) as unknown as KeyboardEvent,
        );
      });
      await settle();
    },
    unmount: () => act(async () => root.unmount()),
  };
}

const saved = () => JSON.parse(window.localStorage.getItem("plaza.lobby.screen.u-1") ?? "null");

describe("Screen", () => {
  test("the start page lists work panels, apps and pages, inside the room's key guard", async () => {
    const panel = await panelFor("screen", fakeTools().tools);
    const text = panel.view.textContent ?? "";
    for (const heading of ["Work", "Apps", "Pages"]) expect(text).toContain(heading);
    expect(panel.button("Wiki library")).toBeTruthy();
    expect(panel.button("File share")).toBeTruthy();
    expect(panel.button("Screen"), "a Screen cannot open inside itself").toBeFalsy();
    expect(panel.tabs()).toEqual(["New tab"]);
    expect(panel.view.querySelector("input")?.closest("[data-lobby-app]")).toBeTruthy();
    await panel.unmount();
  });

  test("an internal app opens in a sandboxed frame that cannot steer the lobby", async () => {
    const panel = await panelFor("screen", fakeTools().tools);
    await panel.click(panel.button("Inquiry"));
    const frame = panel.view.querySelector("iframe");
    expect(frame?.getAttribute("src")).toBe(inquiry.url);
    const sandbox = frame?.getAttribute("sandbox") ?? "";
    expect(sandbox).toContain("allow-scripts");
    expect(sandbox).not.toContain("allow-top-navigation");
    const newTab = panel.view.querySelector(`a[href="${inquiry.url}"]`);
    expect(newTab?.getAttribute("rel")).toBe("noopener noreferrer");
    expect(panel.tabs()).toEqual(["Inquiry"]);
    expect(saved().tabs[0].target.page.url).toBe(inquiry.url);
    await panel.unmount();
  });

  test("a host page that refuses framing shows a card with a new-tab link, never a frame", async () => {
    const panel = await panelFor("screen", fakeTools().tools);
    await panel.click(panel.button("Wiki"));
    expect(panel.view.querySelector("iframe")).toBeNull();
    expect(panel.view.textContent).toContain("Space opens in its own tab.");
    expect(panel.view.querySelector('a[href="/acme/wiki"]')?.getAttribute("target")).toBe("_blank");
    await panel.unmount();
  });

  test("the address field opens names and host-accepted addresses, and never frames an outside one", async () => {
    const { tools, resolved } = fakeTools();
    const panel = await panelFor("screen", tools);
    const address = () => panel.view.querySelector("form input");

    await panel.type(address(), "https://evil.example.com/login");
    await panel.submit();
    expect(resolved).toContain("https://evil.example.com/login");
    expect(panel.view.querySelector("iframe")).toBeNull();
    expect(panel.view.textContent).toContain("outside the company");
    expect(panel.view.querySelector('a[href="https://evil.example.com/login"]')?.getAttribute("rel")).toBe(
      "noopener noreferrer",
    );

    await panel.type(address(), "not a place");
    await panel.submit();
    expect(panel.view.textContent).toContain("That is not an internal page.");

    await panel.type(address(), "yard");
    await panel.submit();
    expect(panel.view.querySelector("iframe")?.getAttribute("src")).toBe(yard.url);

    await panel.type(address(), "wiki lib");
    await panel.submit();
    expect(panel.tabs()).toEqual(["Wiki library"]);
    await panel.unmount();
  });

  test("tabs open, switch, move with Alt+Shift+arrow, close, and come back from storage", async () => {
    const { tools } = fakeTools();
    const panel = await panelFor("screen", tools);
    await panel.click(panel.button("Inquiry"));
    await panel.click(panel.button("New tab"));
    await panel.click(panel.button("File share"));
    expect(panel.tabs()).toEqual(["Inquiry", "File share"]);

    const tab = () => [...panel.view.querySelectorAll('[role="tab"]')].find((el) => el.textContent?.includes("File"));
    await panel.key(tab()!, "ArrowLeft", { altKey: true, shiftKey: true });
    expect(panel.tabs()).toEqual(["File share", "Inquiry"]);
    await panel.key(tab()!, "ArrowRight");
    expect(panel.view.querySelector('[role="tab"][aria-selected="true"]')?.textContent).toContain("Inquiry");

    await panel.click(panel.button("Close File share"));
    expect(panel.tabs()).toEqual(["Inquiry"]);
    await panel.unmount();

    const again = await panelFor("screen", tools);
    expect(again.tabs()).toEqual(["Inquiry"]);
    await again.unmount();
  });

  test("a saved page the host no longer lists or accepts is not shown", async () => {
    window.localStorage.setItem(
      "plaza.lobby.screen.u-1",
      JSON.stringify({ active: "a", tabs: [{ id: "a", target: { kind: "page", page: { ...yard, id: "app:old" } } }] }),
    );
    const panel = await panelFor("screen", fakeTools({ resolveTab: async () => null }).tools);
    // The listing, then the host's answer for the saved address.
    await panel.settle();
    await panel.settle();
    expect(panel.view.querySelector("iframe")).toBeNull();
    expect(panel.view.textContent).toContain("is not available here any more");
    await panel.unmount();
  });
});

describe("File share", () => {
  test("lists the start folder, walks into folders and back, and filters by name", async () => {
    const { nas, asked } = fakeNas();
    const panel = await panelFor("nas", fakeTools({ nas }).tools);
    expect(asked).toEqual([null]);
    const rows = () =>
      [...panel.view.querySelectorAll('ul[aria-label="Files and folders"] li')].map((li) => li.textContent);
    expect(rows()).toHaveLength(3);
    expect(panel.view.querySelector('a[aria-label="Download stock.xlsx"]')?.getAttribute("href")).toBe(
      "https://nas.example.test/api/nas/file?path=Exports%2Fstock.xlsx",
    );

    await panel.click(panel.button("Open folder 2026"));
    expect(asked).toContain("Exports/2026");
    expect(panel.view.querySelector('[aria-current="page"]')?.textContent).toBe("2026");
    await panel.click(panel.button("Exports"));
    expect(rows()).toHaveLength(3);

    await panel.type(panel.view.querySelector('input[type="search"]'), "xlsx");
    expect(rows()).toHaveLength(1);
    await panel.unmount();
  });

  test("previews text with the lobby's own type, so markup is shown as text", async () => {
    const panel = await panelFor("nas", fakeTools().tools);
    await panel.click(panel.button("Preview stock.txt"));
    expect(panel.view.querySelector("pre")?.textContent).toBe("<b>Flange</b> 12");
    expect(panel.view.querySelector("b")).toBeNull();
    await panel.click(panel.button("Back"));
    expect(panel.button("Preview stock.xlsx"), "spreadsheets are download only").toBeFalsy();
    await panel.unmount();
  });

  test("a sign-in error offers the app's sign-in and a retry", async () => {
    const { HostNasError } = await import("../../../host-lobby-tools");
    let signedIn = false;
    const { nas } = fakeNas();
    const list = nas.list;
    nas.list = async (path) => {
      if (!signedIn) throw new HostNasError("signin", "Sign in first.");
      return list(path);
    };
    const panel = await panelFor("nas", fakeTools({ nas }).tools);
    expect(panel.view.textContent).toContain("Sign in to SAP Export first");
    expect(panel.view.querySelector(`a[href="${nas.signInUrl}"]`)).toBeTruthy();
    signedIn = true;
    await panel.click(panel.button("Try again"));
    expect(panel.view.querySelectorAll('ul[aria-label="Files and folders"] li')).toHaveLength(3);
    await panel.unmount();
  });

  test("without a NAS from the host there is no File share panel", async () => {
    const panel = await panelFor("nas", fakeTools({ nas: undefined }).tools);
    expect(panel.view.textContent).toContain("Work tools are not available here.");
    await panel.unmount();
  });
});
