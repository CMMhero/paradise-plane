import { Window } from "happy-dom";
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";

// The book in a real DOM: a turn lifts a leaf, lands on the next spread, reverses when asked, and fades instead
// under reduced motion. Animation frames run on a timer here, a whole turn per frame.

const window = new Window({ url: "https://space.test/", width: 1280, height: 900 });
const media = { reduced: false, narrow: false };
// The hub's measured mode, given to the book the way the hub gives it (BookModeContext).
const frames: FrameRequestCallback[] = [];
beforeAll(() => {
  Object.assign(window, {
    matchMedia: (query: string) => ({
      matches: query.includes("reduced-motion") ? media.reduced : false,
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

async function render(extra: { sections?: { key: string; title: string; page: number }[]; pager?: string } = {}) {
  const [{ act }, { createRoot }, { BookPagerExtra, FlipBook, FLIP_MS }, { BookModeContext }] = await Promise.all([
    import("react"),
    import("react-dom/client"),
    import("./flip-book"),
    import("./book-mode"),
  ]);
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const pages = ["one", "two", "three", "four", "five"].map((word) => <p key={word}>{word}</p>);
  await act(async () =>
    root.render(
      <BookModeContext.Provider value={media.narrow ? "single" : "spread"}>
        <BookPagerExtra.Provider value={extra.pager ? <button type="button">{extra.pager}</button> : null}>
          <FlipBook label="Test" pages={pages} sections={extra.sections} />
        </BookPagerExtra.Provider>
      </BookModeContext.Provider>,
    ),
  );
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
  test("Next peels the right page showing the next left page on its back, then lands on the next spread", async () => {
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
    // Peeled from the corner: the flat part is clipped at the crease, the back of the fold is carried by a matrix.
    const front = leaf.querySelector<HTMLElement>(".cb-front")!;
    const back = leaf.querySelector<HTMLElement>(".cb-back")!;
    expect(front.style.clipPath).toMatch(/^polygon\(/);
    expect(back.style.clipPath).toMatch(/^polygon\(/);
    expect(back.style.transform).toMatch(/^matrix\(/);
    await book.frame(2);
    expect(book.leaf()).toBeNull();
    expect(book.pager()).toBe("Pages 3–4 of 5");
    expect(book.visible()).toEqual(["three", "four"]);
    await book.unmount();
  });

  test("the arrow keys work from the page itself, not only inside the book, but not in a text field", async () => {
    media.reduced = false;
    const [{ act }] = await Promise.all([import("react")]);
    const book = await render();
    const press = (target: Element, name: string) =>
      act(async () => {
        target.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true }) as unknown as Event);
      });
    const field = document.createElement("input");
    document.body.append(field);
    await press(field, "ArrowRight");
    expect(book.leaf()).toBeNull();
    await press(document.body, "ArrowRight");
    expect(book.leaf()).not.toBeNull();
    await book.frame(2);
    expect(book.pager()).toBe("Pages 3–4 of 5");
    field.remove();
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

  test("a narrow hub (phone, lobby panel) shows one page and turns a single leaf away", async () => {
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

  test("every part of the book is always drawn, so its height never depends on what it holds", async () => {
    const book = await render();
    for (const part of [".cb-head", ".cb-strip", ".cb-spread", ".cb-pager"])
      expect(book.host.querySelector(part), part).not.toBeNull();
    await book.unmount();
  });

  test("section chips in the strip open the book where a section starts, and mark the one in view", async () => {
    const book = await render({
      sections: [
        { key: "a", title: "Alpha", page: 0 },
        { key: "b", title: "Bravo", page: 3 },
      ],
    });
    const chip = (title: string) =>
      [...book.host.querySelectorAll<HTMLButtonElement>(".cb-strip .cb-chip")].find((b) => b.textContent === title)!;
    expect(chip("Alpha").getAttribute("aria-current")).toBe("true");
    const { act } = await import("react");
    await act(async () => chip("Bravo").click());
    expect(book.leaf()).toBeNull();
    expect(book.pager()).toBe("Pages 3–4 of 5");
    expect(chip("Bravo").getAttribute("aria-current")).toBe("true");
    expect(chip("Alpha").getAttribute("aria-current")).toBeNull();
    await book.unmount();
  });

  test("the hub's pager control (the cover) sits in every book's pager", async () => {
    const book = await render({ pager: "Cover" });
    expect(book.host.querySelector(".cb-pager .cb-pager-extra")?.textContent).toBe("Cover");
    await book.unmount();
  });
});

describe("fixed book size", () => {
  test("the book, its parts and the page are set heights per mode, from one set of variables", async () => {
    const { readFileSync } = await import("node:fs");
    const { SINGLE_MAX_PX } = await import("./book-mode");
    const css = readFileSync(new URL("./flip-book.css", import.meta.url), "utf8");
    // Every top-level rule whose selector ends with `selector`, bodies joined.
    const rule = (selector: string) =>
      [...css.matchAll(new RegExp(`\\n${selector.replace(".", "\\.")} \\{([^}]*)\\}`, "g"))]
        .map((m) => m[1])
        .join("\n");
    expect(rule(".cb-book")).toContain("height: var(--cb-book-h)");
    expect(rule(".cb-spread")).toContain("height: var(--cb-page-h)");
    expect(rule(".cb-head")).toContain("height: var(--cb-head-h)");
    expect(rule(".cb-strip")).toContain("height: var(--cb-strip-h)");
    expect(rule(".cb-pager")).toContain("height: var(--cb-pager-h)");
    expect(rule(".cb-book-ghost")).toContain("height: var(--cb-book-h)");
    expect(rule(".cb-page")).toContain("overflow: hidden");
    // The hub, not the viewport, is the query container; its one-page mode redefines the same variables, so both
    // sizes come from one formula. No viewport width query is left to put a spread in a narrow panel.
    expect(css).toMatch(/\.cb-hub \{\s*container: cb-hub \/ inline-size;/);
    expect(css).not.toMatch(/@media[^{]*width/);
    const single = css.slice(css.indexOf(`@container cb-hub (width <= ${SINGLE_MAX_PX}px)`));
    expect(single.length).toBeLessThan(css.length);
    for (const name of ["--cb-page-h", "--cb-head-h", "--cb-strip-h"]) expect(single).toContain(`${name}:`);
  });
});
