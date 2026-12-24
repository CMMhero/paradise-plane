import { Window } from "happy-dom";
import { afterAll, beforeAll, expect, test, vi } from "vite-plus/test";

/** The chat box's slash-command palette, typed into. React loads after the DOM exists. */

const window = new Window({ url: "https://space.test/" });

beforeAll(() => {
  Object.assign(globalThis, {
    window,
    document: window.document,
    HTMLElement: window.HTMLElement,
    HTMLFormElement: window.HTMLFormElement,
    HTMLInputElement: window.HTMLInputElement,
    Element: window.Element,
    SVGElement: window.SVGElement,
    Node: window.Node,
    DocumentFragment: window.DocumentFragment,
    MutationObserver: window.MutationObserver,
    NodeFilter: window.NodeFilter,
    getComputedStyle: window.getComputedStyle.bind(window),
    requestAnimationFrame: () => 0,
    cancelAnimationFrame: () => {},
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

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

const people = [
  { sub: "ana", name: "Ana Putri", roomName: "Lounge" },
  { sub: "budi", name: "Budi Santoso", roomName: "Cafe" },
];

async function mount(isAdmin: boolean, extra: Record<string, unknown> = {}) {
  const [React, { createRoot }, { ChatBox }] = await Promise.all([
    import("react"),
    import("react-dom/client"),
    import("./chat-box"),
  ]);
  const onSend = vi.fn();
  const onCommand = vi.fn();
  const onClose = vi.fn();
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  await React.act(async () =>
    root.render(
      <ChatBox
        lines={[]}
        you="me"
        mutedUntil={null}
        notice={null}
        online
        onSend={onSend}
        onClose={onClose}
        commands={{ isAdmin, people, rooms: [] }}
        onCommand={onCommand}
        {...extra}
      />,
    ),
  );
  const input = host.querySelector("input")!;
  const type = async (value: string) =>
    React.act(async () => {
      Reflect.set(window.HTMLInputElement.prototype, "value", value, input);
      input.dispatchEvent(new window.Event("input", { bubbles: true }) as unknown as Event);
    });
  const key = async (name: string) =>
    React.act(async () => {
      input.dispatchEvent(
        new window.KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true }) as unknown as Event,
      );
    });
  const options = () => [...host.querySelectorAll('[role="option"]')].map((option) => option.textContent ?? "");
  const groups = () => [...host.querySelectorAll('[role="presentation"]')].map((item) => item.textContent ?? "");
  const unmount = () => React.act(async () => root.unmount());
  const rerender = (props: Record<string, unknown>) =>
    React.act(async () =>
      root.render(
        <ChatBox
          lines={[]}
          you="me"
          mutedUntil={null}
          notice={null}
          online
          onSend={onSend}
          onClose={onClose}
          commands={{ isAdmin, people, rooms: [] }}
          onCommand={onCommand}
          {...extra}
          {...props}
        />,
      ),
    );
  return { host, input, type, key, options, groups, rerender, onSend, onCommand, onClose, unmount };
}

test("a line shows in the bubble its sender wore; a classic one stays plain text", async () => {
  const line = { sub: "a", name: "Ani", at: "2026-12-23T03:00:00.000Z" };
  const { host, unmount } = await mount(false, {
    lines: [
      { ...line, id: "1", text: "plain words" },
      { ...line, id: "2", text: "neon words", bubble: { style: "neon", colour: "#4f8ef7" } },
    ],
  });
  const [bubble, ...rest] = [...host.querySelectorAll("[data-bubble]")];
  expect(rest).toEqual([]);
  expect(bubble!.getAttribute("data-bubble")).toBe("neon");
  expect(bubble!.textContent).toBe("neon words");
  expect(host.querySelector('[role="log"]')!.textContent).toContain("plain words");
  await unmount();
});

test("typing / opens the palette with only the commands you may use; Tab completes, Enter runs", async () => {
  const box = await mount(false);
  await box.type("/");
  expect(box.input.getAttribute("aria-expanded")).toBe("true");
  expect(box.options().some((text) => text.startsWith("/help"))).toBe(true);
  expect(box.options().some((text) => text.startsWith("/kick"))).toBe(false);
  await box.type("/wa");
  await box.key("Tab");
  expect(box.input.value).toBe("/wave ");
  // People next, by name.
  expect(box.options()[0]).toContain("Ana Putri");
  await box.key("ArrowDown");
  await box.key("Enter");
  expect(box.input.value).toBe("/wave Budi Santoso");
  // The line is complete: Enter runs it as a command, never as chat.
  await submitForm(box.input);
  expect(box.onCommand).toHaveBeenCalledWith("/wave Budi Santoso");
  expect(box.onSend).not.toHaveBeenCalled();
  expect(box.input.value).toBe("");
  await box.unmount();
});

test("admins see moderation; Esc hides the palette without closing the chat", async () => {
  const box = await mount(true);
  await box.type("/ki");
  expect(box.options()[0]).toContain("/kick");
  expect(box.options()[0]).toContain("<person> [minutes]");
  await box.key("Escape");
  expect(box.options()).toEqual([]);
  expect(box.onClose).not.toHaveBeenCalled();
  // A second Esc, with the palette gone, closes the chat as before.
  await box.key("Escape");
  expect(box.onClose).toHaveBeenCalledTimes(1);
  await box.unmount();
});

async function submitForm(input: HTMLInputElement) {
  const React = await import("react");
  await React.act(async () => {
    input.form!.dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }) as unknown as Event);
  });
  await React.act(flush);
}

test("the palette by role: admins get the Admin group with a badge on each entry; members never", async () => {
  const admin = await mount(true);
  await admin.type("/");
  expect(admin.groups()).toEqual(["Social", "Move", "Status", "Panels", "Admin"]);
  for (const name of ["/tp", "/room", "/bring", "/mute", "/unmute", "/kick"]) {
    const row = admin.options().find((text) => text.startsWith(name));
    expect(row, name).toBeDefined();
    expect(row).toContain("Admin");
  }
  // Harmless commands carry no badge.
  expect(admin.options().find((text) => text.startsWith("/wave"))).not.toContain("Admin");
  await admin.unmount();
  const member = await mount(false);
  await member.type("/");
  expect(member.groups()).not.toContain("Admin");
  expect(member.options().some((text) => text.includes("Admin"))).toBe(false);
  await member.type("/kick");
  expect(member.options()).toEqual([]);
  expect(member.host.textContent).toContain("/kick is for admins only.");
  await member.unmount();
});

test("the room's / key: the box fills with / and opens the palette; Esc clears the lone / and leaves", async () => {
  const onLeave = vi.fn();
  const onPrefilled = vi.fn();
  const box = await mount(false, { onLeave, onPrefilled, prefill: { text: "/", nonce: 1 } });
  expect(box.input.value).toBe("/");
  expect(onPrefilled).toHaveBeenCalledTimes(1);
  expect(box.input.getAttribute("aria-expanded")).toBe("true");
  await box.key("Escape");
  expect(box.input.value).toBe("");
  expect(onLeave).toHaveBeenCalledTimes(1);
  expect(box.onClose).not.toHaveBeenCalled();
  // A second / press fills it again.
  await box.rerender({ onLeave, onPrefilled, prefill: { text: "/", nonce: 2 } });
  expect(box.input.value).toBe("/");
  await box.unmount();
});

test("a bad command is never sent: the reason shows under the box and the line stays", async () => {
  const box = await mount(false);
  await box.type("/wave zed");
  expect(box.host.querySelector("#lobby-chat-problem")?.textContent).toBe('Nobody online matches "zed".');
  expect(box.input.getAttribute("aria-invalid")).toBe("true");
  await submitForm(box.input);
  expect(box.onCommand).not.toHaveBeenCalled();
  expect(box.onSend).not.toHaveBeenCalled();
  expect(box.input.value).toBe("/wave zed");
  await box.unmount();
});

test("ghost text and the usage hint follow the highlighted completion", async () => {
  const box = await mount(true);
  await box.type("/mute bu");
  expect(box.host.textContent).toContain("di Santoso ");
  expect(box.host.querySelector("#lobby-chat-hint")?.textContent).toContain("/mute <person> [minutes]");
  await box.key("Tab");
  expect(box.input.value).toBe("/mute Budi Santoso ");
  expect(box.options()[0]).toContain("5m");
  await box.unmount();
});

test("typing @ offers people; Enter completes the name, then sends the line with who it means", async () => {
  const box = await mount(false, { people });
  await box.type("hi @bu");
  await box.key("Enter");
  expect(box.input.value).toBe("hi @Budi Santoso ");
  expect(box.onSend).not.toHaveBeenCalled();
  await submitForm(box.input);
  expect(box.onSend).toHaveBeenCalledWith("hi @Budi Santoso", ["budi"]);
});

test("a line that mentions you stands out, with your name marked", async () => {
  const line = { id: "1", sub: "ana", name: "Ana Putri", text: "ping @Me Myself now", at: "2026-12-23T03:00:00Z" };
  const box = await mount(false, { lines: [{ ...line, mentions: [{ sub: "me", name: "Me Myself" }] }] });
  const marked = [...box.host.querySelectorAll("li span")].find((span) => span.textContent === "@Me Myself");
  expect(marked?.className).toContain("font-semibold");
  expect(marked?.closest("li")?.className).toContain("bg-accent-primary/10");
  expect(marked?.closest("li")?.textContent).toContain("ping @Me Myself now");
});
