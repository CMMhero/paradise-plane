import { DEFAULT_AVATAR, roomById, type LobbyAvatar, type LockedPart } from "@plaza/contracts";
import { Window } from "happy-dom";
import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from "vite-plus/test";
import type { DrawPerson } from "./lobby-draw";
import { objectAction, objectVerb } from "./world-objects";
import { resetPlay, setPlayFrame, type PlayFrame } from "./world-play";
import { drawReflection, mirrorStats, wardrobeMotion, wearLook } from "./world-wardrobe";

const session = vi.hoisted(() => {
  const look = { value: null as unknown as LobbyAvatar };
  const locked = { value: [] as LockedPart[] };
  const person = { sub: "me", initials: "ME", photo: null, avatar: null as unknown as LobbyAvatar, seat: null };
  const view = () => ({
    me: { avatar: look.value, unlocks: { level: 1, xp: 0, next_level_xp: 100, locked: locked.value } },
    you: "me",
    people: [person],
    room: "hallway",
    phase: "in",
  });
  const state = { current: { you: "me", people: new Map([["me", { person }]]) } };
  return {
    look,
    locked,
    person,
    state,
    saveAvatar: vi.fn(async (avatar: LobbyAvatar) => {
      look.value = avatar;
      return avatar;
    }),
    view,
  };
});
vi.mock("../../lib/collection-api", () => ({ useCollectionMe: () => ({ data: undefined }) }));
vi.mock("./use-lobby-session", () => ({
  lobbySession: () => ({
    getView: session.view,
    subscribe: () => () => {},
    saveAvatar: session.saveAvatar,
    refreshMe: async () => {},
    state: session.state,
    publish: () => true,
  }),
  useLobbyView: session.view,
}));

const window = new Window({ url: "https://space.test/" });

beforeAll(() => {
  Object.assign(globalThis, {
    window,
    document: window.document,
    HTMLElement: window.HTMLElement,
    HTMLCanvasElement: window.HTMLCanvasElement,
    HTMLFormElement: window.HTMLFormElement,
    Element: window.Element,
    SVGElement: window.SVGElement,
    Node: window.Node,
    DocumentFragment: window.DocumentFragment,
    MutationObserver: window.MutationObserver,
    NodeFilter: window.NodeFilter,
    getComputedStyle: window.getComputedStyle.bind(window),
    requestAnimationFrame: () => 0,
    cancelAnimationFrame: () => {},
    ResizeObserver: class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  for (const name of ["navigator", "Event", "MouseEvent", "KeyboardEvent", "PointerEvent", "FocusEvent"] as const)
    Object.defineProperty(globalThis, name, { value: window[name], configurable: true });
});
afterAll(() => window.close());
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
  const avatar: LobbyAvatar = { ...DEFAULT_AVATAR, face: "drawn", shoes: "sneakers" };
  session.look.value = avatar;
  session.person.avatar = avatar;
  session.locked.value = [];
  session.saveAvatar.mockClear();
});
afterEach(() => {
  vi.useRealTimers();
  resetPlay();
  document.body.innerHTML = "";
});

const hall = roomById("hallway");
const rack = hall.objects.find((o) => o.bind === "shoerack")!;
const mirror = hall.objects.find((o) => o.bind === "mirror")!;

async function mount(node: (React: typeof import("react")) => import("react").ReactNode) {
  const [React, { createRoot }] = await Promise.all([import("react"), import("react-dom/client")]);
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  await React.act(async () => root.render(node(React)));
  return {
    host,
    act: (fn: () => void | Promise<void>) =>
      React.act(async () => {
        await fn();
      }),
  };
}

const buttonNamed = (host: Element, name: string) =>
  [...host.querySelectorAll("button")].find((b) =>
    (b.getAttribute("aria-label") ?? b.textContent)?.startsWith(name),
  ) as HTMLButtonElement | undefined;

test("racks and mirrors open their panels with their own verbs", () => {
  expect(objectAction(rack)).toBe("panel");
  expect(objectVerb(rack)).toBe("Change shoes");
  expect(objectVerb(hall.objects.find((o) => o.bind === "mirror")!)).toBe("Look in the mirror");
  expect(objectVerb(roomById("pantry").objects.find((o) => o.bind === "vanity")!)).toBe("Look in the mirror");
  expect(objectVerb(roomById("rest").objects.find((o) => o.bind === "shoerack-small")!)).toBe("Change shoes");
});

test("one tap swaps the shoes in the room at once and saves through the avatar save path", async () => {
  const { ShoeRackPanel } = await import("./world-wardrobe");
  const { host, act } = await mount((React) =>
    React.createElement(ShoeRackPanel, { object: rack, room: hall, onClose: () => {} }),
  );
  expect(host.querySelector("[data-lobby-app]")).not.toBeNull();
  await act(() => buttonNamed(host, "Slippers")!.click());
  // On your figure right away, before the server has it.
  expect(session.state.current.people.get("me")!.person.avatar.shoes).toBe("slippers");
  expect(session.saveAvatar).not.toHaveBeenCalled();
  await act(() => void vi.advanceTimersByTime(400));
  expect(session.saveAvatar).toHaveBeenCalledTimes(1);
  expect(session.saveAvatar.mock.calls[0]![0].shoes).toBe("slippers");
  // The bend plays for your own figure only.
  setPlayFrame({ you: "me" } as PlayFrame);
  expect(wardrobeMotion("me", "right", Date.now() + 10)).not.toBeNull();
  expect(wardrobeMotion("other", "right", Date.now() + 10)).toBeNull();
});

test("a locked pair says why and is not saved; a run of taps is one request", async () => {
  session.locked.value = [
    {
      field: "shoes",
      value: "safetyboots",
      level: 3,
      seasons: [],
      badge: null,
      pack: null,
      price: null,
      requirement: "",
    },
  ];
  const { ShoeRackPanel } = await import("./world-wardrobe");
  const { host, act } = await mount((React) =>
    React.createElement(ShoeRackPanel, { object: rack, room: hall, onClose: () => {} }),
  );
  await act(() => buttonNamed(host, "Safety boots")!.click());
  expect(host.textContent).toContain("Safety boots is locked");
  await act(() => buttonNamed(host, "Clogs")!.click());
  await act(() => buttonNamed(host, "Loafers")!.click());
  await act(() => void vi.advanceTimersByTime(400));
  expect(session.saveAvatar).toHaveBeenCalledTimes(1);
  expect(session.saveAvatar.mock.calls[0]![0].shoes).toBe("loafers");
});

test("the mirror tries things on without saving, then saves or reverts", async () => {
  const { MirrorPanel } = await import("./world-wardrobe");
  const { host, act } = await mount((React) =>
    React.createElement(MirrorPanel, { object: mirror, room: hall, onClose: () => {} }),
  );
  expect(buttonNamed(host, "Save")!.disabled).toBe(true);
  await act(() => buttonNamed(host, "Cosy")!.click());
  expect(host.textContent).toContain("Trying the Cosy look");
  await act(() => void vi.advanceTimersByTime(400));
  expect(session.saveAvatar).not.toHaveBeenCalled();
  await act(() => buttonNamed(host, "Revert")!.click());
  expect(buttonNamed(host, "Save")!.disabled).toBe(true);
  await act(() => buttonNamed(host, "Cosy")!.click());
  await act(() => buttonNamed(host, "Save")!.click());
  await act(() => void vi.advanceTimersByTime(400));
  expect(session.saveAvatar).toHaveBeenCalledTimes(1);
  expect(session.saveAvatar.mock.calls[0]![0]).toMatchObject({ outfit: "cardigan", shoes: "flats" });
});

test("the gym lockers open the same outfit panel, and the Sporty look saves from there", async () => {
  const gym = roomById("gym");
  const locker = gym.objects.find((o) => o.bind === "locker")!;
  expect(objectAction(locker)).toBe("panel");
  expect(objectVerb(locker)).toBe("Change clothes");
  // The same panel as the mirror's: the registry hands back one component for both.
  const { objectHandler } = await import("./world-objects");
  expect(objectHandler(locker)?.Panel).toBe(objectHandler(mirror)?.Panel);
  const { MirrorPanel } = await import("./world-wardrobe");
  const { host, act } = await mount((React) =>
    React.createElement(MirrorPanel, { object: locker, room: gym, onClose: () => {} }),
  );
  await act(() => buttonNamed(host, "Sporty")!.click());
  await act(() => buttonNamed(host, "Save")!.click());
  await act(() => void vi.advanceTimersByTime(400));
  expect(session.saveAvatar).toHaveBeenCalledTimes(1);
  expect(session.saveAvatar.mock.calls[0]![0]).toMatchObject({ outfit: "jersey", pants: "joggers", shoes: "runners" });
});

/** A 2D context that accepts every call, with a camera transform. */
function fakeCtx(e: number, f: number): CanvasRenderingContext2D {
  const transform = { a: 2, b: 0, c: 0, d: 2, e, f };
  const handler: ProxyHandler<object> = {
    get: (_t, prop) => {
      if (prop === "canvas") return { width: 800, height: 600 };
      if (prop === "getTransform") return () => transform;
      if (prop === "measureText") return () => ({ width: 10 });
      return () => proxy;
    },
    set: () => true,
  };
  const proxy = new Proxy({}, handler);
  return proxy as CanvasRenderingContext2D;
}

test("a mirror draws a reflection only when on screen and someone stands in front", () => {
  const near: DrawPerson = {
    entry: { person: { ...session.person, facing: "up" } } as unknown as DrawPerson["entry"],
    pos: { x: mirror.stand.x, y: mirror.stand.y },
    isYou: true,
    walking: false,
    facing: "up",
  };
  const frame = (drawn: DrawPerson[]) =>
    ({ room: hall, you: "me", drawn, now: 0, reducedMotion: true, font: "sans-serif" }) as unknown as PlayFrame;
  mirrorStats.drawn = 0;
  setPlayFrame(frame([]));
  drawReflection(fakeCtx(0, 0), mirror, 0);
  expect(mirrorStats.drawn).toBe(0);
  setPlayFrame(frame([{ ...near, pos: { x: mirror.stand.x, y: mirror.stand.y + 400 } }]));
  drawReflection(fakeCtx(0, 0), mirror, 0);
  expect(mirrorStats.drawn).toBe(0);
  setPlayFrame(frame([near]));
  // Scrolled far away: off screen, nothing drawn.
  drawReflection(fakeCtx(-5000, 0), mirror, 0);
  expect(mirrorStats.drawn).toBe(0);
  drawReflection(fakeCtx(0, 0), mirror, 0);
  expect(mirrorStats.drawn).toBe(1);
});

test("a refused save puts the saved look back on your figure", async () => {
  session.saveAvatar.mockRejectedValueOnce(new Error("locked"));
  const onFail = vi.fn();
  wearLook({ ...session.look.value, shoes: "boots" }, onFail);
  expect(session.state.current.people.get("me")!.person.avatar.shoes).toBe("boots");
  await vi.advanceTimersByTimeAsync(400);
  expect(onFail).toHaveBeenCalled();
  expect(session.state.current.people.get("me")!.person.avatar.shoes).toBe("sneakers");
});
