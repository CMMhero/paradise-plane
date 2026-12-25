import { afterEach, expect, test, vi } from "vite-plus/test";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

test("many tiles share one observer, each is told once, and a cancelled one never", async () => {
  const seen = new Set<Element>();
  let made = 0;
  let fire: (entries: { target: Element; isIntersecting: boolean }[]) => void = () => {};
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(callback: typeof fire) {
        made++;
        fire = callback;
      }
      observe = (element: Element) => void seen.add(element);
      unobserve = (element: Element) => void seen.delete(element);
    },
  );
  const { whenNear } = await import("./near-view");
  const [a, b, c] = [{}, {}, {}] as [Element, Element, Element];
  const told: string[] = [];
  whenNear(a, () => told.push("a"));
  whenNear(b, () => told.push("b"));
  whenNear(c, () => told.push("c"))();
  expect(made).toBe(1);
  fire([
    { target: a, isIntersecting: true },
    { target: b, isIntersecting: false },
    { target: c, isIntersecting: true },
  ]);
  fire([{ target: a, isIntersecting: true }]);
  expect(told).toEqual(["a"]);
  expect([...seen]).toEqual([b]);
});

test("without the observer a tile counts as near at once", async () => {
  vi.stubGlobal("IntersectionObserver", undefined);
  const { whenNear } = await import("./near-view");
  const near = vi.fn();
  whenNear({} as Element, near);
  expect(near).toHaveBeenCalledOnce();
});
