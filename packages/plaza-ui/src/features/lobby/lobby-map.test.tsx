import { LOBBY_ROOMS, roomById, type LobbyOnline } from "@plaza/contracts";
import { Window } from "happy-dom";
import type { ComponentProps } from "react";
import { afterAll, beforeAll, expect, test } from "vite-plus/test";
import type { MapPanel } from "./lobby-map";

const window = new Window({ url: "https://space.test/" });

beforeAll(() => {
  Object.assign(globalThis, {
    window,
    document: window.document,
    HTMLElement: window.HTMLElement,
    HTMLInputElement: window.HTMLInputElement,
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
  });
  // happy-dom lays nothing out: say the panel is wide.
  Object.defineProperty(window.HTMLElement.prototype, "clientWidth", { get: () => 900, configurable: true });
  for (const name of [
    "navigator",
    "Event",
    "MouseEvent",
    "KeyboardEvent",
    "PointerEvent",
    "FocusEvent",
    "CustomEvent",
  ] as const)
    Object.defineProperty(globalThis, name, { value: window[name], configurable: true });
});
afterAll(() => window.close());

const EMOJI = /\p{Extended_Pictographic}/u;

async function mount(overrides: Partial<ComponentProps<typeof MapPanel>> = {}) {
  Object.defineProperty(window.HTMLElement.prototype, "clientHeight", { get: () => 600, configurable: true });
  const [{ act }, { createRoot }, panel] = await Promise.all([
    import("react"),
    import("react-dom/client"),
    import("./lobby-map"),
  ]);
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const calls: string[] = [];
  await act(async () =>
    root.render(
      <panel.MapPanel
        onClose={() => calls.push("close")}
        onGone={() => calls.push("gone")}
        closeTitle="Close"
        compact={false}
        room="hallway"
        you="me"
        counts={{ hallway: 2, cafe: roomById("cafe").capacity }}
        online={[]}
        visited={new Set(["lounge"])}
        isAdmin={false}
        positionOf={() => ({ x: 100, y: 100 })}
        onPick={(room) => calls.push(`go ${room}`)}
        onWalk={(target) => (calls.push(`walk ${target.room} ${target.at ? "spot" : "door"}`), true)}
        {...overrides}
      />,
    ),
  );
  const click = (element: Element | null | undefined) => act(async () => (element as HTMLButtonElement).click());
  const search = (value: string) =>
    act(async () => {
      const input = host.querySelector("input")!;
      Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")!.set!.call(input, value);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
  const row = (key: string) => host.querySelector<HTMLButtonElement>(`[data-map-row="${key}"]`);
  return { act, host, calls, click, search, row, unmount: () => act(async () => root.unmount()) };
}

test("one panel: search, a picture per room without pins or emoji, and every room in a list with its count", async () => {
  const { host, row, unmount } = await mount();
  expect(host.querySelector("input")!.getAttribute("aria-label")).toBe("Search rooms, places and people");
  for (const room of LOBBY_ROOMS) expect(row(`room:${room.id}`), room.id).not.toBeNull();
  const tiles = [...host.querySelectorAll("button[data-room]")];
  expect(tiles.length).toBeGreaterThan(2);
  for (const tile of tiles) expect(tile.querySelector("canvas[data-room-thumb]")).not.toBeNull();
  expect(host.querySelectorAll('span[role="img"]')).toHaveLength(0);
  expect(host.textContent).not.toMatch(EMOJI);
  expect(host.querySelector("[aria-current=location][data-room]")!.getAttribute("aria-label")).toBe(
    "Lobby, you are here, 2 here",
  );
  // Your floor first.
  expect(host.querySelector("h3")!.textContent).toBe("Ground floor · this floor");
  expect(row("room:hallway")!.disabled).toBe(true);
  expect(row("room:hallway")!.textContent).toContain("You're here");
  expect(row("walk:hallway")).toBeNull();
  await unmount();
});

test("pressing a room goes straight there; Walk beside it walks; both hand the keys back", async () => {
  const { host, calls, click, row, unmount } = await mount();
  await click(row("room:lounge"));
  await click(row("walk:lounge"));
  await click(host.querySelector("button[data-room=warehouse]"));
  expect(calls).toEqual(["go lounge", "gone", "walk lounge door", "gone", "go warehouse", "gone"]);
  await unmount();
});

test("a full room and an admins' room say so and cannot be entered; an admin gets into the second", async () => {
  const member = await mount();
  for (const [id, why] of [
    ["cafe", "Full"],
    ["server", "Admins only"],
  ]) {
    expect(member.row(`room:${id}`)!.disabled, id).toBe(true);
    expect(member.row(`room:${id}`)!.textContent).toContain(why);
    expect(member.row(`walk:${id}`)).toBeNull();
  }
  await member.unmount();
  const admin = await mount({ isAdmin: true });
  expect(admin.row("room:server")!.disabled).toBe(false);
  await admin.unmount();
});

test("the search finds rooms, places and coworkers, and Enter takes the first", async () => {
  const sari = { sub: "sari", name: "Sari", room: "lounge" } as LobbyOnline;
  const { act, host, calls, click, search, row, unmount } = await mount({ online: [sari] });
  await search("mini golf");
  const place = host.querySelector<HTMLButtonElement>('[aria-label="Results"] button');
  expect(place!.textContent).toContain("Walk");
  await click(place);
  await search("sari");
  await click(row("person:sari"));
  await search("gym");
  await act(async () => {
    host.querySelector("input")!.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  });
  expect(calls).toEqual(["walk garden spot", "gone", "walk lounge door", "gone", "go gym", "gone"]);
  await search("zzz");
  expect(host.textContent).toContain("Nothing matches.");
  await unmount();
});
