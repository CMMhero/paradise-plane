import type { RadioSnapshot } from "@plaza/contracts";
import { Window } from "happy-dom";
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";

const window = new Window({ url: "https://space.test/" });
let role: "admin" | "member" = "member";
let off: RadioSnapshot["off"] = null;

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

const snapshot = (): RadioSnapshot => ({
  station: {
    id: "main",
    name: "Main",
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
  },
  queue: [track(2, "Mine Waiting", "u-1"), track(3, "Theirs Waiting")],
  listeners: [person],
  server_time: new Date().toISOString(),
});

beforeAll(() => {
  Object.assign(globalThis, {
    window,
    document: window.document,
    HTMLElement: window.HTMLElement,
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

async function render() {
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
      <MemoryRouter initialEntries={["/acme/plaza/radio"]}>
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
  test("a member sees the player, the queue with only their own remove button, and no admin panel", async () => {
    role = "member";
    off = null;
    const { container, unmount } = await render();
    expect(container.querySelector("h1")?.textContent).toBe("Radio");
    expect(container.textContent).toContain("Playing Now");
    expect(container.textContent).toContain("Mine Waiting");
    expect(container.querySelector('[aria-label="Remove Mine Waiting"]')).not.toBeNull();
    expect(container.querySelector('[aria-label="Remove Theirs Waiting"]')).toBeNull();
    expect(container.querySelector('[aria-label="Volume"]')).not.toBeNull();
    expect(labels(container).some((text) => text.includes("Play radio"))).toBe(true);
    expect(labels(container).some((text) => text.includes("Vote to skip (0/2)"))).toBe(true);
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
    expect(container.textContent).toContain("An admin switched this station off");
    expect(labels(container).some((text) => text.includes("Play radio"))).toBe(false);
    expect(container.textContent).not.toContain("Add a song");
    await unmount();
  });
});
