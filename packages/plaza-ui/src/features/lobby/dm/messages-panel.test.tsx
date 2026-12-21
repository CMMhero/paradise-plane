import { DEFAULT_AVATAR } from "@plaza/contracts";
import { Window } from "happy-dom";
import { afterAll, beforeAll, expect, test } from "vite-plus/test";
import type { HostChat, HostThreadOptions } from "../../../host-chat";

const window = new Window({ url: "https://space.test/" });

beforeAll(() => {
  Object.assign(globalThis, {
    window,
    document: window.document,
    HTMLElement: window.HTMLElement,
    Node: window.Node,
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  for (const name of ["navigator", "Event"] as const)
    Object.defineProperty(globalThis, name, { value: window[name], configurable: true });
});
afterAll(() => window.close());

const threads: { sub: string; options: HostThreadOptions }[] = [];
const chat: HostChat = {
  conversations: [
    { sub: "b", name: "Budi", avatarUrl: null, unread: 3, preview: "Lunch?", lastAt: null },
    { sub: "c", name: "Citra", avatarUrl: null, unread: 0, preview: "You: thanks", lastAt: null },
  ],
  thread: (sub, options) => {
    threads.push({ sub, options });
    return <p>host thread with {sub}</p>;
  },
  subscribe: () => () => {},
};
const online = [
  {
    sub: "c",
    name: "Citra",
    initials: "CI",
    avatar: DEFAULT_AVATAR,
    photo: null,
    badge: null,
    room: "cafe" as const,
    seated: false,
    focus: null,
    idle: false,
    away: false,
  },
  {
    sub: "d",
    name: "Dewi",
    initials: "DE",
    avatar: DEFAULT_AVATAR,
    photo: null,
    badge: null,
    room: "lounge" as const,
    seated: true,
    focus: null,
    idle: false,
    away: false,
  },
];

async function render(openWith: string | null, blocked: string | null = null) {
  const [{ act }, { createRoot }, { QueryClient, QueryClientProvider }, { MessagesPanel }] = await Promise.all([
    import("react"),
    import("react-dom/client"),
    import("@tanstack/react-query"),
    import("./messages-panel"),
  ]);
  const host = document.createElement("div");
  document.body.append(host);
  const opened: (string | null)[] = [];
  const root = createRoot(host);
  await act(async () =>
    root.render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MessagesPanel
          chat={chat}
          online={online}
          you="a"
          openWith={openWith}
          onOpen={(sub) => opened.push(sub)}
          blocked={blocked}
        />
      </QueryClientProvider>,
    ),
  );
  return { host, opened, unmount: () => act(() => root.unmount()) };
}

test("lists conversations with unread counts, then people in the lobby, and opens one", async () => {
  const { host, opened, unmount } = await render(null);
  const labels = [...host.querySelectorAll("li button")].map((button) => button.getAttribute("aria-label"));
  expect(labels).toEqual(["Budi, 3 unread", "Citra", "Dewi"]);
  expect(host.textContent).toContain("In the lobby");
  (host.querySelector("li button") as unknown as HTMLButtonElement).click();
  expect(opened).toEqual(["b"]);
  unmount();
}, 30_000);

test("an open conversation is the host's own view, told when the lobby has muted you", async () => {
  threads.length = 0;
  const { host, opened, unmount } = await render("c", "You're muted in the lobby until 10:30.");
  expect(host.textContent).toContain("host thread with c");
  expect(host.textContent).toContain("In the Cafe");
  expect(threads.at(-1)).toEqual({ sub: "c", options: { blocked: "You're muted in the lobby until 10:30." } });
  (host.querySelector('[aria-label="All messages"]') as unknown as HTMLButtonElement).click();
  expect(opened).toEqual([null]);
  unmount();
}, 30_000);
