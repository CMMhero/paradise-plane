import { describe, expect, test } from "vite-plus/test";
import type { HostScreenApp } from "../../../host-lobby-tools";
import {
  activeTab,
  askScreen,
  closeTab,
  computerAt,
  dropTab,
  emptyScreen,
  externalUrl,
  matchByName,
  MAX_TABS,
  mayFrame,
  moveTab,
  navigate,
  openPageTab,
  openTab,
  readPage,
  readScreen,
  switchTab,
  takeAsked,
  type ScreenState,
} from "./screen-tabs";

const inquiry: HostScreenApp = {
  id: "app:inquiry",
  title: "Inquiry",
  url: "https://inquiry.example.test/",
  group: "app",
  frame: "try",
};
const wiki: HostScreenApp = { id: "space:wiki", title: "Wiki", url: "/acme/wiki", group: "space", frame: "never" };

const titles = (state: ScreenState) =>
  state.tabs.map((tab) => (tab.target.kind === "page" ? tab.target.page.title : tab.target.kind));

describe("screen tabs", () => {
  test("open adds after the active tab and switches to it; navigate replaces the active one", () => {
    let state = emptyScreen();
    state = navigate(state, { kind: "page", page: inquiry });
    state = openTab(state, { kind: "tool", tool: "wiki" });
    expect(titles(state)).toEqual(["Inquiry", "tool"]);
    state = switchTab(state, state.tabs[0]!.id);
    state = openTab(state, { kind: "start" });
    expect(titles(state)).toEqual(["Inquiry", "start", "tool"]);
    expect(activeTab(state).target.kind).toBe("start");
  });

  test("at the limit a new tab replaces the active one instead of growing the strip", () => {
    let state = emptyScreen();
    for (let i = 0; i < MAX_TABS + 3; i++) state = openTab(state, { kind: "start" });
    expect(state.tabs).toHaveLength(MAX_TABS);
  });

  test("closing picks the tab to the right, else the left, and the last one leaves a start page", () => {
    let state = emptyScreen();
    state = openTab(state, { kind: "page", page: inquiry });
    state = openTab(state, { kind: "page", page: wiki });
    const [a, b, c] = state.tabs;
    state = switchTab(state, b!.id);
    state = closeTab(state, b!.id);
    expect(state.active).toBe(c!.id);
    state = closeTab(state, c!.id);
    expect(state.active).toBe(a!.id);
    state = closeTab(state, a!.id);
    expect(state.tabs).toHaveLength(1);
    expect(activeTab(state).target.kind).toBe("start");
  });

  test("moves and drops reorder within bounds", () => {
    let state = emptyScreen();
    state = openTab(state, { kind: "page", page: inquiry });
    state = openTab(state, { kind: "page", page: wiki });
    const [start, inq, wik] = state.tabs.map((tab) => tab.id);
    expect(moveTab(state, wik!, -5).tabs.map((tab) => tab.id)).toEqual([wik, start, inq]);
    expect(moveTab(state, start!, 1).tabs.map((tab) => tab.id)).toEqual([inq, start, wik]);
    expect(moveTab(state, wik!, 1)).toBe(state);
    expect(dropTab(state, start!, wik!).tabs.map((tab) => tab.id)).toEqual([inq, wik, start]);
  });

  test("saved tabs are read back, and anything off is dropped", () => {
    const saved = {
      active: "b",
      tabs: [
        { id: "a", target: { kind: "page", page: inquiry } },
        { id: "b", target: { kind: "tool", tool: "nas" } },
        { id: "c", target: { kind: "tool", tool: "screen" } },
        { id: "d", target: { kind: "page", page: { ...inquiry, url: "javascript:alert(1)" } } },
        { id: "e", target: { kind: "page", page: { ...inquiry, url: "//evil.test" } } },
        { id: "f", target: { kind: "page", page: { ...inquiry, frame: "always" } } },
        { id: "g", target: { kind: "plaza", app: "radio" } },
        { id: "h", target: { kind: "plaza", app: "nope" } },
        { id: "a", target: { kind: "start" } },
      ],
    };
    const state = readScreen(saved);
    expect(state.tabs.map((tab) => tab.id)).toEqual(["a", "b", "g"]);
    expect(state.active).toBe("b");
    expect(readScreen("junk").tabs).toHaveLength(1);
    expect(readScreen({ tabs: [] }).tabs[0]!.target.kind).toBe("start");
  });

  test("readPage keeps safe icons only", () => {
    expect(readPage({ ...inquiry, icon: "javascript:x" })?.icon).toBeNull();
    expect(readPage({ ...inquiry, icon: "https://inquiry.example.test/favicon.svg" })?.icon).toBe(
      "https://inquiry.example.test/favicon.svg",
    );
    expect(readPage({ ...inquiry, group: "other" })).toBeNull();
  });
});

describe("what may load in a frame", () => {
  const origin = "https://space.example.test";
  test("only another origin's http(s) app that allows it", () => {
    expect(mayFrame(inquiry, origin)).toBe(true);
    expect(mayFrame(wiki, origin)).toBe(false);
    expect(mayFrame({ ...inquiry, frame: "never" }, origin)).toBe(false);
    expect(mayFrame({ ...inquiry, url: "https://space.example.test/x" }, origin)).toBe(false);
    expect(mayFrame({ ...inquiry, url: "/acme/plaza" }, origin)).toBe(false);
  });
});

describe("the address field", () => {
  test("external addresses are recognized for a new tab only", () => {
    expect(externalUrl("https://example.com/a")).toBe("https://example.com/a");
    expect(externalUrl("example.com")).toBe("https://example.com");
    expect(externalUrl("javascript:alert(1)")).toBeNull();
    expect(externalUrl("/acme/wiki")).toBeNull();
    expect(externalUrl("wiki")).toBeNull();
  });

  test("names match exactly first, then by their start", () => {
    const list = [{ title: "Wiki library" }, { title: "Wiki" }, { title: "Inquiry" }];
    expect(matchByName("wiki", list)?.title).toBe("Wiki");
    expect(matchByName("inq", list)?.title).toBe("Inquiry");
    expect(matchByName("  ", list)).toBeNull();
    expect(matchByName("yard", list)).toBeNull();
  });
});

test("desks and the stage have a computer, other seats do not", () => {
  expect(computerAt({ kind: "desk" })).toBe("Use the computer");
  expect(computerAt({ kind: "podium" })).toBe("Open the presenter laptop");
  expect(computerAt({ kind: "sofa" })).toBeNull();
  expect(computerAt(null)).toBeNull();
});

test("an app asked for from Go to opens once, in the tab that has it", () => {
  const page = { id: "app:sap", title: "SAP", url: "https://sap.test", group: "app", frame: "try" } as const;
  const once = openPageTab(emptyScreen(), page);
  expect(activeTab(once).target).toEqual({ kind: "page", page });
  const away = openTab(once, { kind: "start" });
  const back = openPageTab(away, page);
  expect(back.tabs).toHaveLength(away.tabs.length);
  expect(back.active).toBe(once.active);
  askScreen(page.url);
  expect(takeAsked()).toBe(page.url);
  expect(takeAsked()).toBeNull();
});
