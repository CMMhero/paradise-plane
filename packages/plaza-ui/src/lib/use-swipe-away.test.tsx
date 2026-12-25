import { Window } from "happy-dom";
import type { ReactNode } from "react";
import { afterAll, beforeAll, expect, test, vi } from "vite-plus/test";

const window = new Window({ url: "https://space.test/" });

beforeAll(() => {
  Object.assign(globalThis, {
    window,
    document: window.document,
    HTMLElement: window.HTMLElement,
    HTMLInputElement: window.HTMLInputElement,
    Element: window.Element,
    Node: window.Node,
    DocumentFragment: window.DocumentFragment,
    MutationObserver: window.MutationObserver,
    CustomEvent: window.CustomEvent,
    getComputedStyle: window.getComputedStyle.bind(window),
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  Object.defineProperty(globalThis, "navigator", { value: window.navigator, configurable: true });
  // No motion here: what leaves is gone at once, as with "reduce motion" on.
  Object.assign(window.HTMLElement.prototype, { animate: undefined });
});
afterAll(() => window.close());

async function mount(node: ReactNode) {
  const [{ act }, { createRoot }] = await Promise.all([import("react"), import("react-dom/client")]);
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  await act(async () => root.render(node));
  let at = 0;
  const point = (el: Element, type: string, x: number, y: number, after = 16) => {
    at += after;
    const event = new window.PointerEvent(type, {
      bubbles: true,
      cancelable: true,
      clientX: x,
      clientY: y,
      button: 0,
      pointerId: 1,
      isPrimary: true,
    });
    Object.defineProperty(event, "timeStamp", { value: at });
    el.dispatchEvent(event as unknown as Event);
  };
  return {
    act,
    host,
    /** A drag in steps from (0,0), let go after `rest` ms, and the click a browser sends after it. */
    drag: (el: Element, dx: number, dy: number, { steps = 8, rest = 200 } = {}) =>
      act(async () => {
        point(el, "pointerdown", 0, 0);
        for (let i = 1; i <= steps; i++) point(el, "pointermove", (dx * i) / steps, (dy * i) / steps);
        point(el, "pointerup", dx, dy, rest);
        el.dispatchEvent(
          new window.MouseEvent("click", { bubbles: true, cancelable: true, detail: 1 }) as unknown as Event,
        );
      }),
    end: () => act(async () => root.unmount()),
  };
}

async function card(ways: readonly ("up" | "down" | "left" | "right")[]) {
  const { useSwipeAway } = await import("./use-swipe-away");
  const onAway = vi.fn();
  const onHold = vi.fn();
  const onPress = vi.fn();
  function Card() {
    const { ref, away } = useSwipeAway<HTMLDivElement>({ ways, onAway, onHold });
    return (
      <div ref={ref} id="card">
        <a href="#x" onClick={onPress}>
          Undo
        </a>
        <button type="button" onClick={away}>
          Dismiss
        </button>
      </div>
    );
  }
  const view = await mount(<Card />);
  // happy-dom lays nothing out.
  const el = view.host.querySelector<HTMLElement>("#card")!;
  Object.defineProperty(el, "offsetWidth", { value: 350 });
  Object.defineProperty(el, "offsetHeight", { value: 80 });
  return { ...view, el, onAway, onHold, onPress, link: view.host.querySelector("a")! };
}

test("a swipe that starts on a button takes the card away and presses nothing", async () => {
  const one = await card(["right", "down"]);
  await one.drag(one.link, 140, 6);
  expect(one.onAway).toHaveBeenCalledTimes(1);
  expect(one.onPress).not.toHaveBeenCalled();
  expect(one.onHold.mock.calls).toEqual([[true], [false]]);
  await one.end();
});

test("let go early it comes back, and that is no click either", async () => {
  const one = await card(["right", "down"]);
  await one.drag(one.link, 30, 0);
  expect(one.onAway).not.toHaveBeenCalled();
  expect(one.onPress).not.toHaveBeenCalled();
  expect(one.el.style.getPropertyValue("translate")).toBe("");
  // The next real click works.
  await one.drag(one.link, 1, 1);
  expect(one.onPress).toHaveBeenCalledTimes(1);
  await one.end();
});

test("a short quick flick throws it", async () => {
  const one = await card(["up", "left", "right"]);
  await one.drag(one.el, 0, -34, { steps: 2, rest: 8 });
  expect(one.onAway).toHaveBeenCalledTimes(1);
  await one.end();
});

test("a flick a busy browser hands over as one single move still throws it", async () => {
  const one = await card(["right", "down"]);
  await one.drag(one.el, 60, 0, { steps: 1, rest: 8 });
  expect(one.onAway).toHaveBeenCalledTimes(1);
  await one.end();
});

test("the wrong way it stays", async () => {
  const one = await card(["up", "left", "right"]);
  await one.drag(one.el, 0, 300, { rest: 8 });
  expect(one.onAway).not.toHaveBeenCalled();
  await one.end();
});

test("the button and Escape send it away once", async () => {
  const one = await card(["up"]);
  const outside = vi.fn();
  document.body.addEventListener("keydown", outside);
  await one.act(async () => {
    one.link.dispatchEvent(
      new window.KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }) as unknown as Event,
    );
    one.host.querySelector("button")!.click();
  });
  expect(one.onAway).toHaveBeenCalledTimes(1);
  // A panel under it does not close with it.
  expect(outside).not.toHaveBeenCalled();
  document.body.removeEventListener("keydown", outside);
  await one.end();
});

test(
  "three toasts of the dock show Clear all, one gesture takes one, Clear all takes the rest",
  { timeout: 60_000 },
  async () => {
    const [{ Toast }, { useState }, { ClearToasts, StackToast, ToastStackViewport }] = await Promise.all([
      import("radix-ui"),
      import("react"),
      import("../components/ui/toast-stack"),
    ]);
    // Radix sends its own events when a toast mounts. Not before React is loaded: it would then keep them for itself.
    Object.defineProperty(globalThis, "Event", { value: window.Event, configurable: true });
    let add: (name: string) => void = () => {};
    function Toaster() {
      const [up, setUp] = useState(["one", "two", "three"]);
      add = (name) => setUp((now) => [...now, name]);
      return (
        <Toast.Provider duration={60_000}>
          {up.map((name) => (
            <StackToast key={name} onGone={() => setUp((now) => now.filter((other) => other !== name))}>
              <Toast.Title>{name}</Toast.Title>
            </StackToast>
          ))}
          <ToastStackViewport order={2} />
          <ClearToasts />
        </Toast.Provider>
      );
    }
    const view = await mount(<Toaster />);
    const dock = document.querySelector("#plaza-toast-dock")!;
    const clear = () => [...dock.querySelectorAll("button")].find((button) => button.textContent === "Clear all");
    expect(dock.querySelectorAll("li")).toHaveLength(3);
    expect(dock.querySelectorAll('button[aria-label="Dismiss"]')).toHaveLength(3);
    expect(clear()).toBeDefined();
    const second = dock.querySelectorAll<HTMLElement>("li")[1]!;
    await view.drag(second, 160, 0);
    expect([...dock.querySelectorAll("li")].map((li) => li.textContent)).toEqual(["one", "three"]);
    expect(clear()).toBeUndefined();
    await view.act(async () => add("four"));
    await view.act(async () => {
      clear()!.click();
      // One after the other, `clear` in swipe-away.ts.
      await new Promise((done) => setTimeout(done, 200));
    });
    expect(dock.querySelectorAll("li")).toHaveLength(0);
    await view.end();
  },
);
