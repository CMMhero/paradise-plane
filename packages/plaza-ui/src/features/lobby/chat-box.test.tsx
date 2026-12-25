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
    HTMLTextAreaElement: window.HTMLTextAreaElement,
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
  const input = host.querySelector<HTMLTextAreaElement>("#lobby-chat")!;
  const type = async (value: string) =>
    React.act(async () => {
      Reflect.set(window.HTMLTextAreaElement.prototype, "value", value, input);
      input.dispatchEvent(new window.Event("input", { bubbles: true }) as unknown as Event);
    });
  const key = async (name: string, more: object = {}) =>
    React.act(async () => {
      input.dispatchEvent(
        new window.KeyboardEvent("keydown", {
          key: name,
          bubbles: true,
          cancelable: true,
          ...more,
        }) as unknown as Event,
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
  expect(bubble!.textContent).toBe("neon words10:00");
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

async function submitForm(input: HTMLTextAreaElement) {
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
  expect(marked?.className).toContain("bg-warning-primary");
  expect(marked?.closest(".border-warning-strong")?.textContent).toContain("ping @Me Myself now");
  await box.unmount();
});

test("Enter sends, Shift+Enter does not; an emoji goes in at the cursor", async () => {
  const React = await import("react");
  const box = await mount(false);
  await box.type("hello");
  await box.key("Enter", { shiftKey: true });
  expect(box.onSend).not.toHaveBeenCalled();
  await box.key("Enter");
  expect(box.onSend).toHaveBeenCalledWith("hello");
  expect(box.input.value).toBe("");
  await box.type("nice");
  box.input.setSelectionRange(0, 0);
  await React.act(async () => box.host.querySelector<HTMLButtonElement>('[aria-label="Insert an emoji"]')!.click());
  await React.act(async () => document.querySelector<HTMLButtonElement>('[aria-label="👍"]')!.click());
  expect(box.input.value).toBe("👍nice");
  await box.unmount();
});

test("yours on the right, the others with their name once and the time at the last", async () => {
  const at = "2026-12-25T09:00:00.000Z";
  const box = await mount(false, {
    unread: 1,
    lines: [
      { id: "1", sub: "ana", name: "Ana Putri", text: "one", at },
      { id: "2", sub: "ana", name: "Ana Putri", text: "two https://a.co/b", at },
      { id: "3", sub: "me", name: "Me", text: "mine", at },
      { id: "4", sub: "budi", name: "Budi", text: "hi", at },
    ],
  });
  const text = box.host.querySelector('[role="log"]')!.textContent!;
  expect(text.match(/16:00/g)).toHaveLength(3);
  expect(box.host.querySelectorAll('[data-testid="person-avatar"]')).toHaveLength(2);
  expect(box.host.querySelector("a")?.getAttribute("rel")).toBe("noopener noreferrer");
  const rows = [...box.host.querySelectorAll('[role="log"] > li')];
  expect(rows.find((row) => row.textContent?.includes("mine"))?.className).toContain("justify-end");
  expect(rows.findIndex((row) => row.textContent === "New messages")).toBeLessThan(
    rows.findIndex((row) => row.textContent?.includes("Budi")),
  );
  await box.unmount();
});

const said = (id: number, sub = "ana", more: object = {}) => ({
  id: String(id),
  sub,
  name: sub,
  text: `line ${id}`,
  at: "2026-12-25T09:00:00.000Z",
  ...more,
});

/** A log 200 px high with 1000 px in it: happy-dom lays nothing out. */
function sized(host: HTMLElement) {
  const view = host.querySelector('[role="log"]')!.parentElement!;
  Object.defineProperty(view, "scrollHeight", { value: 1000, configurable: true });
  Object.defineProperty(view, "clientHeight", { value: 200, configurable: true });
  return view;
}

test("the log follows new lines at the end; scrolled up it stays and counts them, and your own line goes to the end", async () => {
  const React = await import("react");
  const lines = [said(1), said(2)];
  const { host, rerender, unmount } = await mount(false, { lines });
  const view = sized(host);
  const scrollTo = async (top: number) =>
    React.act(async () => {
      view.scrollTop = top;
      view.dispatchEvent(new window.Event("scroll") as unknown as Event);
    });
  const button = () => [...host.querySelectorAll("button")].find((one) => /new message/.test(one.textContent ?? ""));

  await rerender({ lines: [...lines, said(3)] });
  expect(view.scrollTop).toBe(1000);
  await scrollTo(300);
  await rerender({ lines: [said(2), said(3), said(4)] });
  expect(view.scrollTop).toBe(300);
  expect(button()?.textContent).toContain("1 new message");
  await rerender({ lines: [said(3), said(4), said(5), said(6)] });
  expect(button()?.textContent).toContain("3 new messages");
  await React.act(async () => button()!.click());
  expect(view.scrollTop).toBe(1000);
  expect(button()).toBeUndefined();

  await scrollTo(300);
  await rerender({ lines: [said(6), said(7, "me")] });
  expect(view.scrollTop).toBe(1000);
  await unmount();
});

test("pasted files upload, show in the tray, can be tried again, and go out with the line", async () => {
  const React = await import("react");
  const { setApiClient } = await import("../../lib/api-client");
  let refuse = true;
  const asked: string[] = [];
  const file = { id: "f".repeat(32), name: "notes.pdf", kind: "file", size: 2048 };
  setApiClient({
    apiBase: "/plaza/api",
    fetch: async (path: string, init?: RequestInit) => {
      asked.push(`${init?.method} ${path}`);
      return refuse ? Response.json({ error: "failed" }, { status: 500 }) : Response.json(file, { status: 201 });
    },
  });
  const { host, input, rerender, onSend, unmount } = await mount(false);
  const paste = new window.Event("paste", { bubbles: true, cancelable: true });
  Object.assign(paste, { clipboardData: { files: [new File(["%PDF-"], "notes.pdf", { type: "application/pdf" })] } });
  const wait = () => React.act(async () => void (await new Promise((resolve) => setTimeout(resolve, 20))));
  await React.act(async () => void input.dispatchEvent(paste as unknown as Event));
  await wait();
  expect(host.textContent).toContain("Did not upload");
  expect(host.textContent).toContain("Disappears with the chat");
  const send = () => host.querySelector<HTMLButtonElement>('[aria-label="Send"]')!;
  expect(send().disabled).toBe(true);

  refuse = false;
  await React.act(async () => host.querySelector<HTMLButtonElement>('[aria-label="Try notes.pdf again"]')!.click());
  await wait();
  expect(send().disabled).toBe(false);
  await React.act(async () => send().click());
  expect(onSend).toHaveBeenCalledWith("", undefined, [file]);
  expect(host.querySelector('[aria-label="Files to send"]')).toBeNull();
  // Sent, so closing the chat takes nothing back from the server.
  expect(asked).toEqual(["POST /lobby/files", "POST /lobby/files"]);

  // In the log: its sender removes it, and without words there is no filler text.
  await rerender({ lines: [said(1, "me", { text: "shared a file", noText: true, files: [file] })] });
  expect(host.textContent).toContain("notes.pdf");
  expect(host.textContent).not.toContain("shared a file");
  expect(host.querySelector('[aria-label="Remove notes.pdf from the chat"]')).not.toBeNull();
  await rerender({ lines: [said(1, "me", { files: [{ ...file, gone: true }] })] });
  expect(host.textContent).toContain("No longer available");
  await unmount();
});
