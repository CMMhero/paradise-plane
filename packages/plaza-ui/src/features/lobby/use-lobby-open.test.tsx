import { createMemoryRouter, RouterProvider } from "react-router";
import { Window } from "happy-dom";
import { afterAll, beforeAll, expect, test, vi } from "vite-plus/test";
import { useLobbyOpen } from "./use-lobby-open";

const window = new Window({ url: "https://space.test/" });
beforeAll(() => {
  Object.assign(globalThis, {
    window,
    document: window.document,
    HTMLElement: window.HTMLElement,
    Element: window.Element,
    Node: window.Node,
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  for (const name of ["navigator", "Event", "CustomEvent", "MouseEvent"] as const)
    Object.defineProperty(globalThis, name, { value: window[name], configurable: true });
});
afterAll(() => window.close());

test("'Edit my look' opens the editor in a lobby that is already up, each time", async () => {
  const [{ act }, { createRoot }] = await Promise.all([import("react"), import("react-dom/client")]);
  const opened = vi.fn();
  const Lobby = () => {
    useLobbyOpen(opened);
    return null;
  };
  const router = createMemoryRouter([{ path: "/lobby", element: <Lobby /> }], { initialEntries: ["/lobby?open=look"] });
  const host = document.createElement("div");
  const root = createRoot(host);
  await act(async () => root.render(<RouterProvider router={router} />));
  // The address the page came with is read by the page itself.
  expect(opened).not.toHaveBeenCalled();
  await act(async () => router.navigate("/lobby"));
  expect(opened).not.toHaveBeenCalled();
  for (const times of [1, 2]) {
    await act(async () => router.navigate("/lobby?open=look"));
    expect(opened).toHaveBeenCalledTimes(times);
  }
  expect(opened).toHaveBeenLastCalledWith("look");
  await act(async () => router.navigate("/lobby?open=nonsense"));
  expect(opened).toHaveBeenCalledTimes(2);
  await act(async () => root.unmount());
}, 60_000);
