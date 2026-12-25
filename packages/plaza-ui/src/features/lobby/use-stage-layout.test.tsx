import { Window } from "happy-dom";
import { afterAll, beforeAll, expect, test } from "vite-plus/test";

const window = new Window({ url: "https://space.test/", width: 1440, height: 900 });

beforeAll(() => {
  Object.assign(globalThis, {
    window,
    document: window.document,
    HTMLElement: window.HTMLElement,
    getComputedStyle: window.getComputedStyle.bind(window),
    IS_REACT_ACT_ENVIRONMENT: true,
    // Never answers: what counts is what the first measure says.
    ResizeObserver: class {
      observe() {}
      disconnect() {}
    },
  });
});
afterAll(() => window.close());

test("the stage's new height is known from the first measure on, not its height until then", async () => {
  const [{ act, useRef }, { createRoot }, { useStageLayout }] = await Promise.all([
    import("react"),
    import("react-dom/client"),
    import("./use-stage-layout"),
  ]);
  window.HTMLElement.prototype.getBoundingClientRect = () => new window.DOMRect(0, 130, 1000, 560);
  const seen: [number, number][] = [];
  function Stage() {
    const ref = useRef<HTMLDivElement>(null);
    const layout = useStageLayout(ref);
    seen.push([layout.height, layout.fillHeight]);
    return <div ref={ref} />;
  }
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  await act(async () => root.render(<Stage />));
  const { visibleBottom, fitHeight } = await import("./use-stage-layout");
  const fill = fitHeight(130, visibleBottom(host));
  expect(fill).toBeGreaterThan(560);
  expect(seen.at(-1)).toEqual([fill, fill]);
  expect(seen.some(([height]) => height === 560)).toBe(false);
  await act(async () => root.unmount());
});
