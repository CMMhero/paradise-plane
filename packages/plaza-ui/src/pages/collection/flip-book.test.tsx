import { Window } from "happy-dom";
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";

// The book in a real DOM: a turn lifts a leaf, lands on the next spread, reverses when asked, and fades instead
// under reduced motion. Animation frames run on a timer here, a whole turn per frame.

const window = new Window({ url: "https://space.test/", width: 1280, height: 900 });
const media = { reduced: false, narrow: false };
const frames: FrameRequestCallback[] = [];
beforeAll(() => {
  Object.assign(window, {
    matchMedia: (query: string) => ({
      matches: query.includes("reduced-motion") ? media.reduced : media.narrow,
      media: query,
      addEventListener() {},
      removeEventListener() {},
    }),
  });
  Object.assign(globalThis, {
    window,
    document: window.document,
    HTMLElement: window.HTMLElement,
    Element: window.Element,
    Node: window.Node,
    getComputedStyle: window.getComputedStyle.bind(window),
    requestAnimationFrame: (callback: FrameRequestCallback) => frames.push(callback),
    cancelAnimationFrame: () => frames.splice(0),
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  for (const name of ["navigator", "Event", "MouseEvent", "KeyboardEvent", "PointerEvent"] as const)
    Object.defineProperty(globalThis, name, { value: window[name], configurable: true });
});
afterAll(() => window.close());

async function render() {
  const [{ act }, { createRoot }, { FlipBook, FLIP_MS }] = await Promise.all([
    import("react"),
    import("react-dom/client"),
    import("./flip-book"),
  ]);
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const pages = ["one", "two", "three", "four", "five"].map((word) => <p key={word}>{word}</p>);
  await act(async () => root.render(<FlipBook label="Test" pages={pages} />));
  /** Runs `count` animation frames, each far enough on to be a given share of a turn. */
  const frame = (share = 1) =>
    act(async () => {
      const run = frames.splice(0);
      const now = performance.now() + FLIP_MS * share;
      for (const callback of run) callback(now);
    });
  const press = (label: string) =>
    act(async () => host.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!.click());
  const key = (name: string) =>
    act(async () => {
      host
        .querySelector("p")!
        .dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true }) as unknown as Event);
    });
  return {
    host,
    frame,
    press,
    key,
    pager: () => host.querySelector('[data-testid="book-pager"]')!.textContent,
    leaf: () => host.querySelector<HTMLElement>(".cb-leaf"),
    visible: () => [...host.querySelectorAll(".cb-slot p")].map((p) => p.textContent),
    unmount: () => act(async () => root.unmount()),
  };
}

describe("flip book", () => {
  test("Next lifts the right page as a leaf showing the next left page on its back, then lands on the next spread", async () => {
    media.reduced = false;
    const book = await render();
    expect(book.visible()).toEqual(["one", "two"]);
    expect(book.pager()).toBe("Pages 1–2 of 5");
    await book.press("Next page");
    const leaf = book.leaf()!;
    expect(leaf.getAttribute("data-side")).toBe("right");
    expect(leaf.querySelector(".cb-front p")?.textContent).toBe("two");
    expect(leaf.querySelector(".cb-back p")?.textContent).toBe("three");
    expect(book.visible()).toEqual(["one", "four"]);
    await book.frame(0.5);
    expect(leaf.style.transform).toMatch(/rotateY\(-\d+/);
    await book.frame(2);
    expect(book.leaf()).toBeNull();
    expect(book.pager()).toBe("Pages 3–4 of 5");
    expect(book.visible()).toEqual(["three", "four"]);
    await book.unmount();
  });

  test("the arrow keys turn it, and the other arrow mid-turn sends the leaf back", async () => {
    media.reduced = false;
    const book = await render();
    await book.key("ArrowRight");
    expect(book.leaf()).not.toBeNull();
    await book.frame(0.3);
    await book.key("ArrowLeft");
    await book.frame(2);
    expect(book.leaf()).toBeNull();
    expect(book.pager()).toBe("Pages 1–2 of 5");
    await book.unmount();
  });

  test("a second Next mid-turn lands the leaf at once and lifts the next one", async () => {
    media.reduced = false;
    const book = await render();
    await book.press("Next page");
    await book.frame(0.2);
    await book.press("Next page");
    expect(book.pager()).toBe("Pages 3–4 of 5");
    expect(book.leaf()?.querySelector(".cb-front p")?.textContent).toBe("four");
    await book.frame(2);
    expect(book.pager()).toBe("Page 5 of 5");
    expect(book.host.querySelector<HTMLButtonElement>('button[aria-label="Next page"]')!.disabled).toBe(true);
    await book.unmount();
  });

  test("reduced motion: no leaf, the next spread fades in at once", async () => {
    media.reduced = true;
    const book = await render();
    await book.press("Next page");
    expect(book.leaf()).toBeNull();
    expect(book.pager()).toBe("Pages 3–4 of 5");
    expect(book.host.querySelector(".cb-spread")?.getAttribute("data-fade")).toBe("1");
    await book.unmount();
    media.reduced = false;
  });

  test("a phone shows one page and turns a single leaf away", async () => {
    media.narrow = true;
    const book = await render();
    expect(book.visible()).toEqual(["one"]);
    expect(book.pager()).toBe("Page 1 of 5");
    await book.press("Next page");
    expect(book.leaf()?.getAttribute("data-side")).toBe("single");
    await book.frame(2);
    expect(book.visible()).toEqual(["two"]);
    await book.unmount();
    media.narrow = false;
  });
});
