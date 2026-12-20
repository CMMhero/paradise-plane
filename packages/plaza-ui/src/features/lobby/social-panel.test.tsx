import { Window } from "happy-dom";
import { afterAll, beforeAll, expect, test } from "vite-plus/test";
import type { SocialTab } from "./social-panel";

const window = new Window({ url: "https://space.test/" });

beforeAll(() => {
  Object.assign(globalThis, {
    window,
    document: window.document,
    HTMLElement: window.HTMLElement,
    Node: window.Node,
    getComputedStyle: window.getComputedStyle.bind(window),
    requestAnimationFrame: () => 0,
    cancelAnimationFrame: () => {},
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  for (const name of ["navigator", "Event", "MouseEvent"] as const)
    Object.defineProperty(globalThis, name, { value: window[name], configurable: true });
});
afterAll(() => window.close());

async function render(tab: SocialTab, withMessages = true) {
  const [{ act }, { createRoot }, { SocialPanel }] = await Promise.all([
    import("react"),
    import("react-dom/client"),
    import("./social-panel"),
  ]);
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const picked: SocialTab[] = [];
  let closed = 0;
  await act(async () =>
    root.render(
      <SocialPanel
        tab={tab}
        onTab={(next) => picked.push(next)}
        onClose={() => (closed += 1)}
        closeTitle="Close (Esc)"
        compact={false}
        unread={{ chat: 2, messages: 12 }}
        onlineCount={5}
        chat={<p>chat body</p>}
        messages={withMessages ? <p>messages body</p> : null}
        people={<p>people body</p>}
      />,
    ),
  );
  const tabs = () => [...host.querySelectorAll('[role="tab"]')] as unknown as HTMLElement[];
  const press = async (element: HTMLElement) =>
    act(async () => {
      element.dispatchEvent(new window.MouseEvent("mousedown", { button: 0, bubbles: true }) as unknown as Event);
    });
  return {
    host,
    tabs,
    press,
    picked,
    closed: () => closed,
    unmount: () => act(async () => root.unmount()),
  };
}

test("Chat, Messages and People share one panel, with unread badges and the online count", async () => {
  const { host, tabs, unmount } = await render("chat");
  const labels = tabs().map((tab) => tab.textContent);
  expect(labels).toEqual(["Chat2, 2 unread", "Messages9+, 12 unread", "People, 5 online"]);
  expect(host.querySelector('[role="tablist"]')?.getAttribute("aria-label")).toBe("Chat, messages and people");
  // Only the open tab's body is mounted.
  expect(host.textContent).toContain("chat body");
  expect(host.textContent).not.toContain("messages body");
  expect(host.textContent).not.toContain("people body");
  await unmount();
});

test("opens on the tab it is given (the M and P keys) and reports tab changes", async () => {
  const people = await render("people");
  expect(people.host.textContent).toContain("people body");
  expect(people.tabs()[2]!.getAttribute("aria-selected")).toBe("true");
  await people.press(people.tabs()[1]!);
  expect(new Set(people.picked)).toEqual(new Set(["messages"]));
  await people.unmount();

  const messages = await render("messages");
  expect(messages.host.textContent).toContain("messages body");
  await messages.unmount();
});

test("without a host chat the Messages tab is left out, and a stale messages tab falls back to Chat", async () => {
  const { host, tabs, unmount } = await render("messages", false);
  expect(tabs().map((tab) => tab.textContent?.split(",")[0])).toEqual(["Chat2", "People"]);
  expect(host.textContent).toContain("chat body");
  await unmount();
});

test("the close button closes the panel", async () => {
  const { host, closed, unmount } = await render("chat");
  const close = host.querySelector('button[aria-label="Close"]') as unknown as HTMLButtonElement;
  expect(close.getAttribute("aria-keyshortcuts")).toBe("Escape");
  close.click();
  expect(closed()).toBe(1);
  await unmount();
});
