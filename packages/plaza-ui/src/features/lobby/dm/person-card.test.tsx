import { Window } from "happy-dom";
import { afterAll, beforeAll, expect, test } from "vite-plus/test";

const window = new Window({ url: "https://space.test/" });

beforeAll(() => {
  Object.assign(globalThis, {
    window,
    document: window.document,
    HTMLElement: window.HTMLElement,
    MutationObserver: window.MutationObserver,
    NodeFilter: window.NodeFilter,
    Element: window.Element,
    Node: window.Node,
    getComputedStyle: window.getComputedStyle.bind(window),
    requestAnimationFrame: () => 0,
    cancelAnimationFrame: () => {},
    ResizeObserver: class {
      observe() {}
      disconnect() {}
    },
    IS_REACT_ACT_ENVIRONMENT: true,
    fetch: () => Promise.reject(new Error("no network in tests")),
  });
  for (const name of ["navigator", "Event", "CustomEvent", "MouseEvent", "KeyboardEvent", "FocusEvent"] as const)
    Object.defineProperty(globalThis, name, { value: window[name], configurable: true });
});
afterAll(() => window.close());

async function render({ canModerate = false, messaging = true, hasShowcase = false, self = false } = {}) {
  const [
    { act },
    { createRoot },
    { QueryClient, QueryClientProvider },
    { MemoryRouter },
    lobbyMessaging,
    { PersonCard },
  ] = await Promise.all([
    import("react"),
    import("react-dom/client"),
    import("@tanstack/react-query"),
    import("react-router"),
    import("../lobby-messaging"),
    import("./person-card"),
  ]);
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  client.setQueryData(["me"], { features: null });
  let closed = 0;
  const actions: string[] = [];
  const yours = { inventory: () => actions.push("inventory"), look: () => actions.push("look") };
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <lobbyMessaging.LobbyMessagingProvider value={{ onMessagePerson: messaging ? () => {} : null, yours }}>
            <PersonCard
              sub="h"
              name="Herlambang"
              person={null}
              at={{ x: 100, y: 100, feet: 140 }}
              bottomInset={0}
              canInteract
              canModerate={canModerate}
              hasShowcase={hasShowcase}
              self={self}
              onInteract={(action) => actions.push(action)}
              onClose={() => (closed += 1)}
            />
          </lobbyMessaging.LobbyMessagingProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    ),
  );
  const card = host.querySelector<HTMLElement>("[data-lobby-person-card]")!;
  const key = (target: Element, name: string, prevented = false) =>
    act(async () => {
      const event = new window.KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true });
      if (prevented) event.preventDefault();
      target.dispatchEvent(event as unknown as Event);
    });
  return { host, card, key, closed: () => closed, actions, unmount: () => act(async () => root.unmount()) };
}

test("name first, then Message and View profile as two equal, styled buttons", async () => {
  const view = await render();
  expect(view.card.querySelector(".text-16")!.textContent).toBe("Herlambang");
  const pair = view.card.querySelector<HTMLElement>("[data-person-actions]")!;
  expect(pair.className).toContain("grid-cols-2");
  const [message, profile] = [...pair.children] as HTMLElement[];
  expect(message!.textContent).toBe("Message");
  expect(profile!.textContent).toBe("View profile");
  // View profile opens a popup over the room instead of leaving the lobby.
  expect(profile!.tagName).toBe("BUTTON");
  expect(profile!.getAttribute("aria-haspopup")).toBe("dialog");
  for (const button of [message!, profile!]) {
    expect(button.dataset.slot).toBe("button");
    expect(button.className).toContain("h-11");
    expect(button.className).toContain("min-w-0");
  }
  await view.unmount();
});

test("View profile opens the profile popup and keeps the card open under it", async () => {
  const { act } = await import("react");
  const view = await render();
  const profile = view.card.querySelector<HTMLElement>('[aria-label="View Herlambang\'s profile"]')!;
  await act(async () => profile.click());
  expect(document.querySelector("[data-testid=profile-popup]")).not.toBeNull();
  expect(view.closed()).toBe(0);
  await view.unmount();
});

test("your own card opens your inventory and your look", async () => {
  const view = await render({ self: true });
  const labels = [...view.card.querySelectorAll("[data-person-actions] button")].map((button) => button.textContent);
  expect(labels).toEqual(["Inventory", "Look", "View profile"]);
  for (const button of [...view.card.querySelectorAll<HTMLElement>("[data-person-actions] button")].slice(0, 2))
    button.click();
  expect(view.actions).toEqual(["inventory", "look"]);
  expect(view.closed()).toBe(2);
  // Nothing to say to yourself.
  expect(view.card.textContent).not.toContain("Message");
  await view.unmount();
});

test("one action left fills the row", async () => {
  const view = await render({ messaging: false });
  expect(view.card.querySelector("[data-person-actions]")!.className).toContain("grid-cols-1");
  await view.unmount();
});

test("emotes sit in an even grid that wraps instead of overflowing, placed by placeCard", async () => {
  const view = await render();
  const grid = view.card.querySelector<HTMLElement>("[aria-label='Say hello']")!;
  expect(grid.className).toContain("grid-cols-[repeat(auto-fill,minmax(3.75rem,1fr))]");
  const emotes = [...grid.querySelectorAll("button")];
  expect(emotes.map((button) => button.textContent?.replace(/\p{Extended_Pictographic}/gu, "").trim())).toEqual([
    "Wave",
    "High five",
    "Hug",
    "Fist bump",
    "Dance",
    "Cheer on",
    "Poke",
    "Pat",
  ]);
  for (const button of emotes) expect(button.className).toContain("min-w-0");
  emotes[2]!.click();
  expect(view.actions).toEqual(["hug"]);
  await view.unmount();
});

test("Moderate only for moderators", async () => {
  const plain = await render();
  expect(plain.card.querySelector("[aria-label='Moderate Herlambang']")).toBeNull();
  await plain.unmount();
  const mod = await render({ canModerate: true });
  expect(mod.card.querySelector("[aria-label='Moderate Herlambang']")).not.toBeNull();
  await mod.unmount();
});

test("Escape closes the card, unless a menu inside already used it", async () => {
  const view = await render({ canModerate: true });
  const button = view.card.querySelector("button")!;
  await view.key(button, "Escape", true);
  expect(view.closed()).toBe(0);
  await view.key(button, "Escape");
  expect(view.closed()).toBe(1);
  await view.unmount();
});

test("the Showcase button shows only for someone with pins, and opens their showcase", async () => {
  const none = await render();
  expect(none.card.textContent).not.toContain("Showcase");
  await none.unmount();
  const { inspectedShowcase, closeShowcaseInspect } = await import("../showcase-inspect");
  const view = await render({ hasShowcase: true });
  const button = [...view.card.querySelectorAll("button")].find((b) => b.textContent?.includes("Showcase"))!;
  button.click();
  expect(inspectedShowcase()).toBe("h");
  closeShowcaseInspect();
  await view.unmount();
});
