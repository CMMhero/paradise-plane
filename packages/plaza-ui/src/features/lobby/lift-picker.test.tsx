import type { LobbyFloorId } from "@plaza/contracts";
import { Window } from "happy-dom";
import { afterAll, beforeAll, expect, test } from "vite-plus/test";

const window = new Window({ url: "https://space.test/" });

beforeAll(() => {
  Object.assign(globalThis, {
    window,
    document: window.document,
    HTMLElement: window.HTMLElement,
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
  for (const name of [
    "navigator",
    "Event",
    "MouseEvent",
    "KeyboardEvent",
    "PointerEvent",
    "FocusEvent",
    "CustomEvent",
  ] as const)
    Object.defineProperty(globalThis, name, { value: window[name], configurable: true });
});
afterAll(() => window.close());

async function mount(node: (React: typeof import("react")) => import("react").ReactNode) {
  const [React, { createRoot }] = await Promise.all([import("react"), import("react-dom/client")]);
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  await React.act(async () => root.render(node(React)));
  return {
    host,
    unmount: () => React.act(async () => root.unmount()).then(() => host.remove()),
    click: (button: HTMLButtonElement) => React.act(async () => button.click()),
  };
}

test("the lift panel lists all four floors top first, your own floor lit and disabled", async () => {
  const { LiftPicker } = await import("./lift-picker");
  const picked: LobbyFloorId[] = [];
  const view = await mount(() => (
    <LiftPicker
      room="pantry"
      counts={{ rest: 2, garden: 1 }}
      onPick={(floor) => picked.push(floor)}
      onClose={() => {}}
    />
  ));
  const buttons = [...document.body.querySelectorAll<HTMLButtonElement>("li > button")];
  expect(buttons.map((button) => button.querySelector("span")?.textContent)).toEqual(["3", "2", "1", "G"]);
  const here = buttons[1]!;
  expect(here.disabled).toBe(true);
  expect(here.getAttribute("aria-current")).toBe("location");
  expect(here.textContent).toContain("Pantry");
  expect(buttons[0]!.textContent).toContain("Cafe");
  expect(buttons[0]!.textContent).toContain("3 there");
  await view.click(buttons[0]!);
  await view.click(buttons[3]!);
  expect(picked).toEqual(["l3", "ground"]);
  await view.unmount();
});
