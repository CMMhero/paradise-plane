import { DEFAULT_AVATAR, isDeskPhone, roomById } from "@plaza/contracts";
import { Window } from "happy-dom";
import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from "vite-plus/test";
import type { HostCallState, HostLobbyTools, HostPhone } from "../../host-lobby-tools";
import { objectAction, objectVerb } from "./world-objects";
import { resetPlay } from "./world-play";

const session = vi.hoisted(() => ({
  view: () => ({
    you: "me",
    room: "office",
    phase: "in",
    people: [],
    directory: {
      kind: "directory",
      rooms: [],
      online: [
        {
          sub: "b",
          name: "Budi",
          initials: "BU",
          avatar: null as unknown,
          photo: null,
          badge: null,
          room: "office",
          seated: false,
          focus: null,
          idle: false,
          away: false,
        },
      ],
    },
  }),
}));
vi.mock("./use-lobby-session", () => ({
  lobbySession: () => ({ getView: session.view, subscribe: () => () => {} }),
  useLobbyView: session.view,
}));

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
    MutationObserver: window.MutationObserver,
    getComputedStyle: window.getComputedStyle.bind(window),
    requestAnimationFrame: () => 0,
    cancelAnimationFrame: () => {},
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  for (const name of ["navigator", "Event", "MouseEvent", "KeyboardEvent", "PointerEvent", "FocusEvent"] as const)
    Object.defineProperty(globalThis, name, { value: window[name], configurable: true });
  session.view().directory.online[0]!.avatar = DEFAULT_AVATAR;
});
afterAll(() => window.close());
beforeEach(async () => {
  resetPlay();
  (await import("./world-phone")).resetPhones();
});
afterEach(() => {
  document.body.innerHTML = "";
});

const office = roomById("office");
const phoneObject = office.objects.find(isDeskPhone)!;

/** A host phone the test drives: `set` changes the call state and tells the subscribers. */
function fakePhone(extra: Partial<HostPhone> = {}) {
  let state: HostCallState = { status: "idle", with: null, name: null, video: false };
  const listeners = new Set<() => void>();
  const phone: HostPhone = {
    call: vi.fn(async () => {}),
    contacts: async () => [{ id: "a", name: "Ani", avatar: null, detail: "Warehouse" }],
    state: () => state,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    answer: vi.fn(),
    hangUp: vi.fn(),
    ...extra,
  };
  const set = (next: Partial<HostCallState>) => {
    state = { ...state, ...next };
    listeners.forEach((listener) => listener());
  };
  return { phone, set };
}

async function mount(tools: HostLobbyTools | null) {
  const [React, { createRoot }, { HostLobbyToolsProvider }, { PhonePanel, PhoneBridge }, query] = await Promise.all([
    import("react"),
    import("react-dom/client"),
    import("../../host-lobby-tools"),
    import("./world-phone"),
    import("@tanstack/react-query"),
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
        query.QueryClientProvider,
        { client: new query.QueryClient() },
        React.createElement(
          HostLobbyToolsProvider,
          { value: tools },
          React.createElement(PhoneBridge),
          React.createElement(PhonePanel, { object: phoneObject, room: office, onClose: () => {} }),
        ),
      ),
    ),
  );
  return { host, act };
}

const button = (host: Element, label: string) =>
  [...host.querySelectorAll("button")].find((b) =>
    (b.getAttribute("aria-label") ?? b.textContent)?.startsWith(label),
  ) as HTMLButtonElement | undefined;

test("a desk phone opens its panel with its own verb", () => {
  expect(objectAction(phoneObject)).toBe("panel");
  expect(objectVerb(phoneObject)).toBe("Use the phone");
});

test("without the host's calls the panel says calls work inside Space", async () => {
  const { host } = await mount(null);
  expect(host.querySelector("[data-lobby-app]")).not.toBeNull();
  expect(host.textContent).toContain("Calls are available inside Space");
});

test("lists coworkers online first, dials through the host and remembers the call", async () => {
  const { phone } = fakePhone();
  const { host, act } = await mount({ account: "me", phone });
  const names = [...host.querySelectorAll("li span.font-medium")].map((n) => n.textContent);
  expect(names).toEqual(["Budi", "Ani"]);
  // Face and name open their profile; the dial buttons sit beside it, never inside.
  const profile = button(host, "Open Ani's profile")!;
  expect(profile.textContent).toContain("Ani");
  expect(profile.querySelector("button")).toBeNull();
  await act(() => button(host, "Video call Ani")!.click());
  expect(phone.call).toHaveBeenCalledWith("a", "video");
  expect(host.textContent).toContain("Recent calls");
});

test("a refused call shows the host's reason", async () => {
  const { phone } = fakePhone({ call: vi.fn(async () => Promise.reject(new Error("Already in a call"))) });
  const { host, act } = await mount({ account: "me", phone });
  await act(() => button(host, "Voice call Budi")!.click());
  expect(host.querySelector("[role=alert]")?.textContent).toBe("Already in a call");
});

test("a ringing call offers answer and decline, and the dial buttons wait", async () => {
  const { phone, set } = fakePhone();
  const { host, act } = await mount({ account: "me", phone });
  const { currentCall } = await import("./world-phone");
  await act(() => set({ status: "ringing", with: "b", name: "Budi" }));
  expect(currentCall().status).toBe("ringing");
  expect(host.textContent).toContain("Budi is calling you");
  expect(button(host, "Voice call Ani")!.disabled).toBe(true);
  await act(() => button(host, "Answer with video")!.click());
  expect(phone.answer).toHaveBeenCalledWith(true);
  await act(() => button(host, "Decline")!.click());
  expect(phone.hangUp).toHaveBeenCalled();
  await act(() => set({ status: "connected" }));
  expect(host.textContent).toContain("On a call with Budi");
  expect(button(host, "Hang up")).toBeDefined();
});

test("the live drawing is skipped off screen", async () => {
  const { drawDeskPhone, phoneStats } = await import("./world-phone");
  const before = phoneStats.drawn;
  const ctx = {
    getTransform: () => ({ a: 1, d: 1, e: -10_000, f: -10_000 }),
    canvas: { width: 100, height: 100 },
  } as unknown as CanvasRenderingContext2D;
  drawDeskPhone(ctx, phoneObject, 0);
  expect(phoneStats.drawn).toBe(before);
});
