import { DEFAULT_PHOTO_CONFIG, PHOTO_BACKDROPS, type PhotoPerson } from "@plaza/contracts";
import { Window } from "happy-dom";
import { beforeAll, expect, test } from "vite-plus/test";
import { BACKDROP_NAMES } from "./looks";
import { POSES } from "./poses";

const window = new Window({ url: "https://space.test/" });

beforeAll(() => {
  Object.assign(globalThis, {
    window,
    document: window.document,
    HTMLElement: window.HTMLElement,
    Element: window.Element,
    SVGElement: window.SVGElement,
    Node: window.Node,
    MutationObserver: window.MutationObserver,
    getComputedStyle: window.getComputedStyle.bind(window),
    requestAnimationFrame: () => 0,
    cancelAnimationFrame: () => {},
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  for (const name of ["navigator", "Event", "MouseEvent", "KeyboardEvent", "FocusEvent"] as const)
    Object.defineProperty(globalThis, name, { value: window[name], configurable: true });
});
const people: PhotoPerson[] = [{ sub: "ana", name: "Ana", pose: "wave", expression: "grin" }];

test("switching tab shows that tab's options and hides the previous tab's", async () => {
  const [React, { createRoot }, { MemoryRouter }, { BoothDock }] = await Promise.all([
    import("react"),
    import("react-dom/client"),
    import("react-router"),
    import("./booth-controls"),
  ]);
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const noop = () => {};
  await React.act(async () =>
    root.render(
      React.createElement(
        MemoryRouter,
        null,
        React.createElement(BoothDock, {
          host: true,
          hostSub: "ana",
          people,
          me: people[0],
          config: DEFAULT_PHOTO_CONFIG,
          onPose: noop,
          onExpression: noop,
          onConfig: noop,
          onExit: noop,
        }),
      ),
    ),
  );
  expect(host.querySelector('[role="tabpanel"]:not([hidden])')?.textContent).toContain(POSES.wave.name);
  expect(host.textContent).not.toContain(BACKDROP_NAMES[PHOTO_BACKDROPS[1]!]);

  const tab = host.querySelector('[data-testid="booth-tool-backdrop"]')!;
  await React.act(async () => {
    tab.dispatchEvent(new window.MouseEvent("mousedown", { bubbles: true, button: 0 }) as unknown as Event);
  });
  expect(tab.getAttribute("aria-selected")).toBe("true");
  const panel = host.querySelector('[role="tabpanel"]:not([hidden])')!;
  for (const id of PHOTO_BACKDROPS) expect(panel.textContent).toContain(BACKDROP_NAMES[id]);
  expect(host.querySelector('[data-testid="booth-panel-pose"]')?.textContent ?? "").toBe("");
  await React.act(async () => root.unmount());
});
