import type { RadioSnapshot, RoomList } from "@plaza/contracts";
import { Window } from "happy-dom";
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";

const window = new Window({ url: "https://space.test/" });
let role: "admin" | "member" = "member";
let off: RadioSnapshot["off"] = null;
let blocked: RoomList["create_blocked"] = null;

const person = { sub: "u-1", name: "Ana", avatar_url: null };
const track = (id: number, title: string, sub = "u-2") => ({
  source: "search" as const,
  id,
  video_id: "dQw4w9WgXcQ",
  title,
  channel: "Some Channel",
  duration_s: 200,
  thumbnail_url: "https://i.ytimg.com/vi/dQw4w9WgXcQ/mqdefault.jpg",
  source_label: null,
  requested_by: { sub, name: sub === "u-1" ? "Ana" : "Budi", avatar_url: null },
  requested_at: "2026-12-18T09:00:00.000Z",
});
const queued = (id: number, title: string, sub = "u-2") => ({ ...track(id, title, sub), upvotes: 0, upvoters: [] });

const snapshot = (): RadioSnapshot => ({
  station: {
    id: "main",
    name: "Paradise FM",
    emoji: null,
    kind: "house",
    visibility: "public",
    owner: null,
    enabled: off !== "station_off",
    max_pending_per_person: 3,
    max_track_seconds: 600,
    max_listeners: 50,
  },
  off,
  now_playing: {
    ...track(1, "Playing Now"),
    started_at: new Date(Date.now() - 30_000).toISOString(),
    votes: 0,
    votes_needed: 2,
    voters: [],
    paused: false,
    lyrics: "none",
  },
  queue: [queued(2, "Mine Waiting", "u-1"), queued(3, "Theirs Waiting")],
  listeners: [person],
  server_time: new Date().toISOString(),
});

beforeAll(() => {
  Object.assign(globalThis, {
    window,
    document: window.document,
    HTMLElement: window.HTMLElement,
    Element: window.Element,
    NodeFilter: window.NodeFilter,
    Node: window.Node,
    MutationObserver: window.MutationObserver,
    getComputedStyle: window.getComputedStyle.bind(window),
    requestAnimationFrame: (callback: () => void) => setTimeout(callback, 0),
    cancelAnimationFrame: (id: number) => clearTimeout(id),
    IS_REACT_ACT_ENVIRONMENT: true,
    fetch: async (url: string) => {
      if (url.endsWith("/me")) {
        return Response.json({ sub: "u-1", email: "ana@paradise.test", name: "Ana", avatar_url: null, role });
      }
      if (url.endsWith("/radio/stations")) return Response.json([snapshot().station]);
      if (url.endsWith("/radio/rooms")) return Response.json(rooms());
      if (url.endsWith("/radio/stations/main")) return Response.json(snapshot());
      return new Response(null, { status: 503 });
    },
  });
  for (const name of ["navigator", "localStorage", "Event", "CustomEvent"] as const)
    Object.defineProperty(globalThis, name, { value: window[name], configurable: true });
});
beforeAll(async () => {
  await Promise.all([import("react-dom/client"), import("react-router"), import("../../index")]);
}, 60_000);
afterAll(() => window.close());

const rooms = (): RoomList => ({
  rooms: [
    {
      station: snapshot().station,
      off,
      listeners: 1,
      faces: [person],
      now_playing: {
        title: "Playing Now",
        channel: "Some Channel",
        thumbnail_url: "https://i.ytimg.com/vi/dQw4w9WgXcQ/mqdefault.jpg",
        paused: false,
      },
      queue_length: 2,
    },
  ],
  live: blocked === "full" ? 3 : 1,
  max_live: 3,
  idle_minutes: 10,
  create_blocked: blocked,
});

async function render(path = "/acme/plaza/radio?room=main") {
  const React = await import("react");
  const { act } = React;
  const { createRoot } = await import("react-dom/client");
  const { MemoryRouter, Route, Routes } = await import("react-router");
  const { PlazaApp } = await import("../../index");
  const container = window.document.createElement("div");
  window.document.body.append(container);
  const root = createRoot(container as unknown as Element);
  await act(async () => {
    root.render(
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route
            path="/:workspaceSlug/plaza/*"
            element={<PlazaApp basePath="/acme/plaza" workspaceSlug="acme" getToken={async () => "t"} />}
          />
        </Routes>
      </MemoryRouter>,
    );
  });
  await act(async () => new Promise((resolve) => setTimeout(resolve, 100)));
  return { container: container as unknown as Element, unmount: () => act(async () => root.unmount()) };
}

const labels = (container: ParentNode) => [...container.querySelectorAll("button")].map((b) => b.textContent ?? "");

describe("Radio page", () => {
  test("without a room it lists the rooms and offers a new one", async () => {
    role = "member";
    off = null;
    blocked = null;
    const { container, unmount } = await render("/acme/plaza/radio");
    expect(container.querySelector("h1")?.textContent).toBe("Radio");
    expect(container.textContent).toContain("Paradise FM");
    expect(container.textContent).toContain("1 listening · 2 queued");
    const create = [...container.querySelectorAll("button")].find((b) => b.textContent?.includes("New room"));
    expect(create?.hasAttribute("disabled")).toBe(false);
    expect(container.textContent).toContain("1 of 3 rooms live");
    await unmount();
  });

  test("when every room slot is taken it says so and the new-room button is off", async () => {
    role = "member";
    off = null;
    blocked = "full";
    const { container, unmount } = await render("/acme/plaza/radio");
    const create = [...container.querySelectorAll("button")].find((b) => b.textContent?.includes("New room"));
    expect(create?.hasAttribute("disabled")).toBe(true);
    expect(container.textContent).toContain("All 3 rooms are in use");
    blocked = null;
    await unmount();
  });

  test("a member in a room sees the player, upvotes, only their own remove button, and no admin panel", async () => {
    role = "member";
    off = null;
    const { container, unmount } = await render();
    expect(container.textContent).toContain("Playing Now");
    expect(container.textContent).toContain("Mine Waiting");
    expect(container.querySelector('[aria-label="Remove Mine Waiting"]')).not.toBeNull();
    expect(container.querySelector('[aria-label="Remove Theirs Waiting"]')).toBeNull();
    expect(container.querySelector('[aria-label="Upvote Mine Waiting, 0 votes"]')?.hasAttribute("disabled")).toBe(true);
    expect(container.querySelector('[aria-label="Upvote Theirs Waiting, 0 votes"]')).not.toBeNull();
    expect(container.querySelector('[aria-label="Volume"]')).not.toBeNull();
    expect(labels(container).some((text) => text.includes("Join"))).toBe(true);
    expect(labels(container).some((text) => text.includes("Vote skip 0/2"))).toBe(true);
    expect(container.textContent).not.toContain("Radio admin");
    await unmount();
  });

  test("an admin gets the admin panel and a remove button on every song", async () => {
    role = "admin";
    off = null;
    const { container, unmount } = await render();
    expect(container.textContent).toContain("Radio admin");
    expect(container.querySelector('[aria-label="Remove Theirs Waiting"]')).not.toBeNull();
    expect(labels(container).some((text) => text === "Skip")).toBe(true);
    await unmount();
  });

  test("when the station is off it says why and hides play and add", async () => {
    role = "member";
    off = "station_off";
    const { container, unmount } = await render();
    expect(container.textContent).toContain("An admin switched this room off");
    expect(labels(container).some((text) => text.includes("Join"))).toBe(false);
    expect(container.textContent).not.toContain("Add a song");
    await unmount();
  });

  test("the header button opens a list of rooms to join, in its own Plaza root", async () => {
    role = "member";
    off = null;
    const React = await import("react");
    const { act } = React;
    const { createRoot } = await import("react-dom/client");
    const { MemoryRouter } = await import("react-router");
    const { RadioNavButton } = await import("../../index");
    const container = window.document.createElement("div");
    window.document.body.append(container);
    const root = createRoot(container as unknown as Element);
    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={["/acme/projects"]}>
          <RadioNavButton basePath="/acme/plaza" workspaceSlug="acme" getToken={async () => "t"} />
        </MemoryRouter>,
      );
    });
    const trigger = container.querySelector('[aria-label="Radio"]') as unknown as HTMLButtonElement;
    expect(trigger).not.toBeNull();
    await act(async () => {
      trigger.dispatchEvent(new window.PointerEvent("pointerdown", { bubbles: true, button: 0 }) as unknown as Event);
      trigger.click();
      await new Promise((resolve) => setTimeout(resolve, 100));
    });
    const body = window.document.body as unknown as Element;
    expect(body.textContent).toContain("Paradise FM");
    expect(body.querySelector('[aria-label="Join Paradise FM"]')).not.toBeNull();
    await act(async () => root.unmount());
  });
});
