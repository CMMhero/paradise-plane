import { Window } from "happy-dom";
import { afterAll, beforeAll, expect, test, vi } from "vite-plus/test";
import { scrollToTopOf } from "./scroll-to-top-of";

const window = new Window();
beforeAll(() => {
  Object.assign(globalThis, {
    document: window.document,
    getComputedStyle: window.getComputedStyle.bind(window),
  });
});
afterAll(() => window.close());

const at = (el: Element, top: number) => vi.spyOn(el, "getBoundingClientRect").mockReturnValue({ top } as DOMRect);

test("scrolls its own box, never the clipped ones around it", () => {
  document.body.innerHTML = `<div id="lobby" style="overflow:hidden"><div id="panel" style="overflow-y:auto"><p id="book"></p></div></div>`;
  const [lobby, panel, book] = ["lobby", "panel", "book"].map((id) => document.getElementById(id)!);
  for (const el of [lobby!, panel!]) el.scrollTo = vi.fn();
  panel!.scrollTop = 40;
  at(panel!, 100);
  at(book!, 460);
  scrollToTopOf(book!);
  expect(panel!.scrollTo).toHaveBeenCalledWith({ top: 400, behavior: "auto" });
  expect(lobby!.scrollTo).not.toHaveBeenCalled();
});

test("nothing to scroll to is fine", () => {
  expect(() => scrollToTopOf(null)).not.toThrow();
});
