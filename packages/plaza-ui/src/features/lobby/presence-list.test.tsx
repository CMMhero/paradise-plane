import { DEFAULT_AVATAR, type LobbyOnline, type LobbyRoomId } from "@plaza/contracts";
import { Window } from "happy-dom";
import { afterAll, beforeAll, expect, test, vi } from "vite-plus/test";

// The figure code behind a character's head is large: slow to load on a busy machine.
vi.setConfig({ testTimeout: 30_000, hookTimeout: 60_000 });

const window = new Window({ url: "https://space.test/" });

beforeAll(async () => {
  Object.assign(globalThis, {
    window,
    document: window.document,
    HTMLElement: window.HTMLElement,
    Element: window.Element,
    Node: window.Node,
    getComputedStyle: window.getComputedStyle.bind(window),
    requestAnimationFrame: () => 0,
    cancelAnimationFrame: () => {},
    IS_REACT_ACT_ENVIRONMENT: true,
    fetch: () => Promise.reject(new Error("no network in tests")),
  });
  for (const name of ["navigator", "Event", "MouseEvent", "KeyboardEvent"] as const)
    Object.defineProperty(globalThis, name, { value: window[name], configurable: true });
  await import("./avatar-preview");
});
afterAll(() => window.close());

function person(sub: string, name: string, over: Partial<LobbyOnline> = {}): LobbyOnline {
  return {
    sub,
    name,
    initials: name.slice(0, 2).toUpperCase(),
    avatar: DEFAULT_AVATAR,
    photo: null,
    badge: null,
    room: "lounge",
    seated: false,
    focus: null,
    idle: false,
    away: false,
    ...over,
  };
}

async function render(online: LobbyOnline[], { canModerate = false, you = "me" } = {}) {
  const [{ act }, { createRoot }, { QueryClient, QueryClientProvider }, { MemoryRouter }, messaging, { PresenceList }] =
    await Promise.all([
      import("react"),
      import("react-dom/client"),
      import("@tanstack/react-query"),
      import("react-router"),
      import("./lobby-messaging"),
      import("./presence-list"),
    ]);
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  client.setQueryData(["me"], { features: null });
  const went: LobbyRoomId[] = [];
  const messaged: string[] = [];
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <messaging.LobbyMessagingProvider value={{ onMessagePerson: (sub) => messaged.push(sub) }}>
            <PresenceList
              online={online}
              you={you}
              room="lounge"
              division={null}
              canModerate={canModerate}
              onGo={(room) => went.push(room)}
            />
          </messaging.LobbyMessagingProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    ),
  );
  const rows = () => [...host.querySelectorAll<HTMLElement>("[data-person-row]")];
  const row = (name: string) => rows().find((element) => element.textContent?.includes(name))!;
  const click = (element: Element) =>
    act(async () => {
      (element as HTMLElement).click();
    });
  const key = (element: Element, keyName: string) =>
    act(async () => {
      element.dispatchEvent(
        new window.KeyboardEvent("keydown", { key: keyName, bubbles: true, cancelable: true }) as unknown as Event,
      );
    });
  const buttons = () =>
    [...host.querySelectorAll("button, a")].map(
      (element) => element.getAttribute("aria-label") ?? element.textContent?.trim(),
    );
  return {
    host,
    rows,
    row,
    click,
    key,
    buttons,
    went,
    messaged,
    unmount: () => act(async () => root.unmount()),
  };
}

const crowd = [
  person("e", "Eka Prasetyo", { room: "pantry" }),
  person("me", "Marvel", { seated: true }),
  person("w", "Wati", { room: "pantry", away: true }),
  person("a", "Andri Gunawan Setiawan Wijaya Kusuma", { badge: { code: "IT", emoji: "💻" } }),
];

test("you first, then this room, elsewhere and away, each under a counted subheader", async () => {
  const view = await render(crowd);
  expect(view.host.querySelector("h2")!.textContent).toBe("4 online · 2 here");
  expect([...view.host.querySelectorAll("h3")].map((heading) => heading.textContent)).toEqual([
    "In this room · 2",
    "Elsewhere · 1",
    "Away · 1",
  ]);
  expect(view.rows().map((row) => row.dataset.sub)).toEqual(["me", "a", "e", "w"]);
  await view.unmount();
});

test("the full name is in its own element, never replaced by an ellipsis, and rows hold no buttons", async () => {
  const view = await render(crowd);
  const long = view.row("Andri");
  expect(long.querySelector("[data-person-name]")!.textContent).toBe("Andri Gunawan Setiawan Wijaya Kusuma");
  expect(long.textContent).not.toContain("…");
  expect(long.querySelector("[data-person-name]")!.className).toContain("truncate");
  expect(long.querySelectorAll("button, a")).toHaveLength(0);
  expect(view.buttons().some((label) => label?.startsWith("Message") || label === "Moderate")).toBe(false);
  // The quiet line: division emoji (named for screen readers), room and activity.
  expect(long.textContent).toContain("Lounge · Walking around");
  expect(view.row("Marvel").textContent).toContain("(you)");
  await view.unmount();
});

test("pressing a row expands it with Go, Message and View profile; pressing again collapses", async () => {
  const view = await render(crowd);
  const eka = view.row("Eka");
  expect(eka.getAttribute("aria-expanded")).toBe("false");
  await view.click(eka);
  expect(eka.getAttribute("aria-expanded")).toBe("true");
  const group = view.host.querySelector(`[id="${eka.getAttribute("aria-controls")}"]`)!;
  expect(group.getAttribute("aria-label")).toBe("Actions for Eka Prasetyo");
  const labels = [...group.querySelectorAll("button, a")].map((element) => element.textContent?.trim());
  expect(labels).toEqual(["Go to Pantry", "Message", "View profile"]);
  await view.click(group.querySelector("button")!);
  expect(view.went).toEqual(["pantry"]);
  await view.click(group.querySelectorAll("button")[1]!);
  expect(view.messaged).toEqual(["e"]);

  // Only one row open at a time.
  await view.click(view.row("Andri"));
  expect(eka.getAttribute("aria-expanded")).toBe("false");
  await view.click(view.row("Andri"));
  expect(view.row("Andri").getAttribute("aria-expanded")).toBe("false");
  await view.unmount();
});

test("someone in your room gets no Go; your own row has only View profile", async () => {
  const view = await render(crowd);
  await view.click(view.row("Andri"));
  expect(view.buttons()).not.toContain("Go to Lounge");
  await view.click(view.row("Marvel"));
  const group = view.host.querySelector("[role=group]")!;
  expect([...group.querySelectorAll("button, a")].map((element) => element.textContent?.trim())).toEqual([
    "View profile",
  ]);
  await view.unmount();
});

test("Moderate shows only for moderators, and never on your own row", async () => {
  const plain = await render(crowd);
  await plain.click(plain.row("Eka"));
  expect(plain.buttons()).not.toContain("Moderate Eka Prasetyo");
  await plain.unmount();

  const mod = await render(crowd, { canModerate: true });
  await mod.click(mod.row("Eka"));
  expect(mod.buttons()).toContain("Moderate Eka Prasetyo");
  await mod.click(mod.row("Marvel"));
  expect(mod.buttons().some((label) => label?.startsWith("Moderate"))).toBe(false);
  await mod.unmount();
});

test("keyboard: one tab stop, arrows move, Escape collapses and is used up", async () => {
  const view = await render(crowd);
  expect(view.rows().map((row) => row.tabIndex)).toEqual([0, -1, -1, -1]);
  view.rows()[0]!.focus();
  await view.key(view.rows()[0]!, "ArrowDown");
  expect(document.activeElement).toBe(view.rows()[1]);
  expect(view.rows().map((row) => row.tabIndex)).toEqual([-1, 0, -1, -1]);
  await view.key(view.rows()[1]!, "End");
  expect(document.activeElement).toBe(view.rows()[3]);
  await view.key(view.rows()[3]!, "ArrowDown");
  expect(document.activeElement).toBe(view.rows()[3]);
  await view.key(view.rows()[3]!, "Home");
  expect(document.activeElement).toBe(view.rows()[0]);

  // Enter and Space press the native button, so they toggle like a click.
  const andri = view.row("Andri");
  await view.click(andri);
  const inside = view.host.querySelector("[role=group] button, [role=group] a")!;
  let escape: Event | null = null;
  window.addEventListener("keydown", (event) => (escape = event as unknown as Event), { once: true });
  await view.key(inside, "Escape");
  expect(andri.getAttribute("aria-expanded")).toBe("false");
  expect(document.activeElement).toBe(andri);
  // lobby-layers' escapeAction ignores a prevented Escape, so the panel stays open this time.
  expect(escape!.defaultPrevented).toBe(true);

  // Collapsed, Escape is left alone for the lobby to close the panel.
  let second: Event | null = null;
  window.addEventListener("keydown", (event) => (second = event as unknown as Event), { once: true });
  await view.key(andri, "Escape");
  expect(second!.defaultPrevented).toBe(false);
  await view.unmount();
});

test("one row per person: a ghost session does not list you twice", async () => {
  const view = await render([
    person("me", "Marvel", { seated: true }),
    person("me", "Marvel", { room: "pantry", away: true }),
    person("a", "Andri"),
  ]);
  expect(view.rows().map((row) => row.dataset.sub)).toEqual(["me", "a"]);
  expect(view.row("Marvel").textContent).toContain("Lounge · Sitting");
  expect(view.host.querySelector("h2")!.textContent).toBe("2 online · 2 here");
  await view.unmount();
});

test("a search box past eight people filters by name; Escape clears it", async () => {
  const many = Array.from({ length: 10 }, (_, index) => person(`p${index}`, `Person ${index}`, { room: "pantry" }));
  const small = await render(many.slice(0, 8));
  expect(small.host.querySelector("input[type=search]")).toBeNull();
  await small.unmount();

  const view = await render([...many, person("b", "Budi")]);
  const input = view.host.querySelector<HTMLInputElement>("input[type=search]")!;
  const { act } = await import("react");
  await act(async () => {
    // Through the prototype's setter, so React's value tracker sees a change.
    Reflect.set(window.HTMLInputElement.prototype, "value", "bud", input);
    input.dispatchEvent(new window.Event("input", { bubbles: true }) as unknown as Event);
  });
  expect(view.rows().map((row) => row.dataset.sub)).toEqual(["b"]);
  expect(view.host.querySelector("h2")!.textContent).toBe("11 online · 1 here");
  await view.key(input, "ArrowDown");
  expect(document.activeElement).toBe(view.rows()[0]);
  await view.key(input, "Escape");
  expect(view.rows()).toHaveLength(11);
  await view.unmount();
});

test("a row without a profile picture shows the lobby character's head with the online dot", async () => {
  const view = await render([person("me", "Marvel"), person("b", "Budi Santoso", { picture: null })]);
  const row = view.row("Budi");
  expect(row.querySelector('[data-testid="person-avatar"]')).not.toBeNull();
  expect(row.querySelector('[aria-label="Online"]')).not.toBeNull();
  expect(row.querySelector('[data-testid="person-avatar"] canvas')).not.toBeNull();
  await view.unmount();
});
