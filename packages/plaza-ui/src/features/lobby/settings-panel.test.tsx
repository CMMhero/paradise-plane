import { Window } from "happy-dom";
import { afterAll, beforeAll, expect, test, vi } from "vite-plus/test";
import { COMMANDS } from "./chat-commands";

// The lobby's own settings, moved out of the look editor.
const saveSettings = vi.hoisted(() => vi.fn());
vi.mock("./use-lobby-session", () => ({ lobbySession: () => ({ saveSettings }) }));

const window = new Window({ url: "https://space.test/" });

beforeAll(() => {
  Object.assign(globalThis, {
    window,
    document: window.document,
    HTMLElement: window.HTMLElement,
    HTMLFormElement: window.HTMLFormElement,
    Element: window.Element,
    Node: window.Node,
    getComputedStyle: window.getComputedStyle.bind(window),
    requestAnimationFrame: () => 0,
    cancelAnimationFrame: () => {},
    ResizeObserver: class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
    MutationObserver: window.MutationObserver,
    NodeFilter: window.NodeFilter,
    IS_REACT_ACT_ENVIRONMENT: true,
    fetch: () => Promise.reject(new Error("no network in tests")),
  });
  for (const name of ["navigator", "Event", "CustomEvent", "MouseEvent", "KeyboardEvent"] as const)
    Object.defineProperty(globalThis, name, { value: window[name], configurable: true });
});
afterAll(() => window.close());

async function render() {
  const [{ act }, { createRoot }, { SettingsPanel }] = await Promise.all([
    import("react"),
    import("react-dom/client"),
    import("./settings-panel"),
  ]);
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  await act(async () =>
    root.render(
      <SettingsPanel view={{ me: { stay_online: true } as never }} onClose={() => {}} closeTitle="Close" compact />,
    ),
  );
  const toggle = host.querySelector<HTMLElement>('[role="switch"]')!;
  return { host, toggle, press: () => act(async () => toggle.click()), unmount: () => act(async () => root.unmount()) };
}

test("staying in the lobby is set here", async () => {
  saveSettings.mockResolvedValueOnce(undefined);
  const view = await render();
  expect(view.host.textContent).toContain("Stay in the lobby while I'm online");
  expect(view.toggle.getAttribute("aria-checked")).toBe("true");
  await view.press();
  expect(saveSettings).toHaveBeenCalledWith({ stay_online: false });
  await view.unmount();
}, 60_000);

test("a save that fails says so", async () => {
  saveSettings.mockRejectedValueOnce(new Error("offline"));
  const view = await render();
  await view.press();
  expect(view.host.textContent).toContain("That did not save. Try again.");
  await view.unmount();
}, 60_000);

test("the chat box opens it, and /look is about the look alone", () => {
  expect(COMMANDS.find((one) => one.name === "settings")?.description).toBe("Lobby settings");
  expect(COMMANDS.find((one) => one.name === "look")?.description).toBe("Change your look");
});
