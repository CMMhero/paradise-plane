import { isStickyPad, roomById } from "@plaza/contracts";
import { Window } from "happy-dom";
import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from "vite-plus/test";
import type { HostLobbyTools, HostStickyNotesProps } from "../../host-lobby-tools";
import { objectAction, objectVerb } from "./world-objects";
import { resetPlay } from "./world-play";

const window = new Window({ url: "https://space.test/" });

beforeAll(() => {
  Object.assign(globalThis, {
    window,
    document: window.document,
    HTMLElement: window.HTMLElement,
    Element: window.Element,
    Node: window.Node,
    DocumentFragment: window.DocumentFragment,
    MutationObserver: window.MutationObserver,
    getComputedStyle: window.getComputedStyle.bind(window),
    requestAnimationFrame: () => 0,
    cancelAnimationFrame: () => {},
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  for (const name of ["navigator", "Event", "MouseEvent", "KeyboardEvent", "PointerEvent", "FocusEvent"] as const)
    Object.defineProperty(globalThis, name, { value: window[name], configurable: true });
});
afterAll(() => window.close());
beforeEach(async () => {
  resetPlay();
  (await import("./world-stickies")).resetStickyPads();
});
afterEach(() => {
  document.body.innerHTML = "";
});

const office = roomById("office");
const pad = office.objects.find(isStickyPad)!;

async function mount(tools: HostLobbyTools | null, onClose = () => {}) {
  const [React, { createRoot }, { HostLobbyToolsProvider }, { StickiesPanel }] = await Promise.all([
    import("react"),
    import("react-dom/client"),
    import("../../host-lobby-tools"),
    import("./world-stickies"),
  ]);
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const act = (fn: () => void | Promise<void>) =>
    React.act(async () => {
      await fn();
    });
  await act(() =>
    root.render(
      React.createElement(
        HostLobbyToolsProvider,
        { value: tools },
        React.createElement(StickiesPanel, { object: pad, room: office, onClose }),
      ),
    ),
  );
  return { host, act, unmount: () => act(() => root.unmount()) };
}

test("a sticky pad opens its panel with its own verb", () => {
  expect(objectAction(pad)).toBe("panel");
  expect(objectVerb(pad)).toBe("Open your stickies");
});

test("without the host's stickies the panel says they work inside Space", async () => {
  const { host } = await mount(null);
  expect(host.querySelector("[data-lobby-app]")).not.toBeNull();
  expect(host.textContent).toContain("Stickies are available inside Space");
});

test("mounts the host's own stickies inside the panel and hands it the close", async () => {
  const onClose = vi.fn();
  function HostNotes({ onClose: close }: HostStickyNotesProps) {
    return (
      <button type="button" onClick={close}>
        Space stickies
      </button>
    );
  }
  const { host, act } = await mount({ account: "me", StickyNotes: HostNotes, stickies: async () => [] }, onClose);
  const button = host.querySelector("[data-lobby-app] button") as HTMLButtonElement;
  expect(button.textContent).toBe("Space stickies");
  await act(() => button.click());
  expect(onClose).toHaveBeenCalled();
});

test("with only the read-only list it shows the notes and links to the host", async () => {
  const { host } = await mount({
    account: "me",
    hostName: "Space",
    links: { stickies: "/acme/stickies" },
    stickies: async () => [{ id: "1", title: "Call Budi", text: "About the valve", color: "#ffe3cd" }],
  });
  expect(host.textContent).toContain("Call Budi");
  expect(host.textContent).toContain("About the valve");
  const link = host.querySelector("a") as HTMLAnchorElement;
  expect(link.textContent).toBe("Edit in Space");
  expect(link.getAttribute("target")).toBe("_blank");
});

test("the pad is marked open while its panel is", async () => {
  const { openStickyPad, stickyPadKey } = await import("./world-stickies");
  const { unmount } = await mount(null);
  expect(openStickyPad()).toBe(stickyPadKey("office", pad.id));
  await unmount();
  expect(openStickyPad()).toBeNull();
});

test("the live drawing is skipped off screen", async () => {
  const { drawStickyPad, stickyStats } = await import("./world-stickies");
  const before = stickyStats.drawn;
  const ctx = {
    getTransform: () => ({ a: 1, d: 1, e: -10_000, f: -10_000 }),
    canvas: { width: 100, height: 100 },
  } as unknown as CanvasRenderingContext2D;
  drawStickyPad(ctx, pad, 0);
  expect(stickyStats.drawn).toBe(before);
});
