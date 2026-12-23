import type { LiveStation, RadioSnapshot, RoomList, RoomSummary } from "@plaza/contracts";
import { Window } from "happy-dom";
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";

/** The 24/7 stations in the rooms grid, on their own page, and in the admins' catalog editor. */

const window = new Window({ url: "https://space.test/" });
let role: "admin" | "member" = "member";
const calls: { url: string; method: string; body: unknown }[] = [];
const budi = { sub: "u-2", name: "Budi", avatar_url: null };

const liveStation = (id: string, name: string, emoji: string): RoomSummary["station"] => ({
  id,
  name,
  emoji,
  kind: "live",
  visibility: "public",
  owner: null,
  enabled: true,
  max_pending_per_person: 0,
  max_track_seconds: 0,
  max_listeners: 0,
  autoplay_preset_id: null,
});

const jazz: RoomSummary = {
  station: liveStation("live-swiss-jazz", "Radio Swiss Jazz", "🎷"),
  off: null,
  listeners: 1,
  faces: [budi],
  now_playing: {
    title: "Jazz",
    channel: "SRG",
    thumbnail_url: null,
    paused: false,
    live: true,
    autoplay: true,
    emoji: "🎷",
  },
  queue_length: 0,
  live_station: {
    genre: "Jazz",
    description: "Jazz, soul and blues around the clock.",
    color: "#9a3412",
    artwork_url: null,
    source: "Radio Swiss Jazz (SRG SSR)",
    homepage_url: "https://www.radioswissjazz.ch",
  },
};

const rooms = (): RoomList => ({
  rooms: [
    {
      station: {
        id: "main",
        name: "Paradise FM",
        emoji: null,
        kind: "house",
        visibility: "public",
        owner: null,
        enabled: true,
        max_pending_per_person: 3,
        max_track_seconds: 600,
        max_listeners: 50,
        autoplay_preset_id: null,
      },
      off: null,
      listeners: 0,
      faces: [],
      now_playing: null,
      queue_length: 0,
      live_station: null,
    },
    jazz,
  ],
  live: 1,
  max_live: 3,
  idle_minutes: 10,
  create_blocked: null,
});

const jazzSnapshot = (): RadioSnapshot => ({
  station: jazz.station,
  off: null,
  now_playing: null,
  queue: [],
  listeners: [budi],
  autoplay: {
    preset: { id: 5, name: "Radio Swiss Jazz", emoji: "🎷", kind: "direct", genre: "Jazz" },
    on_air: true,
    title: null,
  },
  notice: null,
  server_time: new Date().toISOString(),
});

const catalog: LiveStation[] = [
  {
    id: 5,
    slug: "swiss-jazz",
    key: "live-swiss-jazz",
    name: "Radio Swiss Jazz",
    genre: "Jazz",
    description: "Jazz, soul and blues around the clock.",
    stream_url: "https://stream.srg-ssr.ch/srgssr/rsj/mp3/128",
    emoji: "🎷",
    color: "#9a3412",
    artwork_url: null,
    source: "Radio Swiss Jazz (SRG SSR)",
    homepage_url: "https://www.radioswissjazz.ch",
    enabled: true,
    sort: 50,
  },
];

beforeAll(() => {
  Object.assign(globalThis, {
    window,
    document: window.document,
    HTMLElement: window.HTMLElement,
    HTMLFormElement: window.HTMLFormElement,
    DocumentFragment: window.DocumentFragment,
    ResizeObserver: class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
    Element: window.Element,
    NodeFilter: window.NodeFilter,
    Node: window.Node,
    MutationObserver: window.MutationObserver,
    getComputedStyle: window.getComputedStyle.bind(window),
    requestAnimationFrame: (callback: () => void) => setTimeout(callback, 0),
    cancelAnimationFrame: (id: number) => clearTimeout(id),
    IS_REACT_ACT_ENVIRONMENT: true,
    // The player makes one audio element on the first Play; it only needs to exist here.
    Audio: class {
      src = "";
      volume = 1;
      muted = false;
      preload = "";
      play = async () => {};
      pause() {}
      load() {}
      removeAttribute() {}
      addEventListener() {}
    },
    fetch: async (url: string, init?: { method?: string; body?: string }) => {
      calls.push({ url, method: init?.method ?? "GET", body: init?.body ? JSON.parse(init.body) : null });
      if (url.endsWith("/me")) {
        return Response.json({ sub: "u-1", email: "ana@paradise.test", name: "Ana", avatar_url: null, role });
      }
      if (url.endsWith("/radio/rooms")) return Response.json(rooms());
      if (url.endsWith("/radio/stations/live-swiss-jazz")) return Response.json(jazzSnapshot());
      if (url.endsWith("/radio/stations/live-swiss-jazz/listen"))
        return Response.json({
          url: "/radio/live-swiss-jazz/stream?token=t",
          expires_at: new Date(Date.now() + 60_000),
        });
      if (url.endsWith("/radio/live-stations") && (init?.method ?? "GET") === "GET") return Response.json(catalog);
      if (url.includes("/radio/live-stations/5")) return Response.json({ ...catalog[0], enabled: false });
      return new Response(null, { status: 503 });
    },
  });
  for (const name of ["navigator", "localStorage", "Event", "CustomEvent"] as const)
    Object.defineProperty(globalThis, name, { value: window[name], configurable: true });
});
beforeAll(async () => {
  await Promise.all([import("react-dom/client"), import("react-router"), import("../../index")]);
  // The pages are a chunk of their own (plaza-routes.tsx).
  await (await import("../../plaza-routes")).loadPages();
}, 60_000);
afterAll(() => window.close());

async function render(path: string) {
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
  for (let waited = 0; waited < 3_000; waited += 50) {
    const ready = path.includes("room=")
      ? container.querySelector('section[aria-label="Now playing"]')
      : container.textContent?.includes("Live 24/7");
    if (ready) break;
    await act(async () => new Promise((resolve) => setTimeout(resolve, 50)));
  }
  await act(async () => new Promise((resolve) => setTimeout(resolve, 100)));
  return { container: container as unknown as Element, act, unmount: () => act(async () => root.unmount()) };
}

const click = async (act: (run: () => Promise<void>) => Promise<void>, element: Element | null) => {
  expect(element).not.toBeNull();
  await act(async () => {
    (element as unknown as HTMLElement).click();
    await new Promise((resolve) => setTimeout(resolve, 100));
  });
};

describe("24/7 stations in the rooms grid", () => {
  test("a Live 24/7 group after the rooms, with a LIVE badge, details, listeners and Play", async () => {
    role = "member";
    calls.length = 0;
    const { container, act, unmount } = await render("/acme/plaza/radio");
    const heading = [...container.querySelectorAll("h2")].find((h) => h.textContent === "Live 24/7");
    expect(heading).toBeDefined();
    const group = heading!.closest("section")!;
    expect(group.textContent).toContain("Radio Swiss Jazz");
    expect(group.textContent).toContain("LIVE");
    expect(group.textContent).toContain("Jazz · Radio Swiss Jazz (SRG SSR)");
    expect(group.textContent).toContain("Jazz, soul and blues around the clock.");
    expect(group.textContent).toContain("1 listening");
    // The house room stays in the rooms list, not in the 24/7 group.
    expect(group.textContent).not.toContain("Paradise FM");
    expect(container.textContent).toContain("Paradise FM");
    // Members do not get the catalog editor.
    expect(container.textContent).not.toContain("Manage 24/7 stations");

    await click(act, group.querySelector('[aria-label="Play Radio Swiss Jazz"]'));
    expect(calls.some((call) => call.url.endsWith("/radio/stations/live-swiss-jazz/listen"))).toBe(true);
    const { radioPlayer } = await import("./radio-player");
    await act(async () => radioPlayer.pause());
    await unmount();
  });

  test("admins get the catalog editor and can switch a station off", async () => {
    role = "admin";
    calls.length = 0;
    const { container, act, unmount } = await render("/acme/plaza/radio");
    const toggle = [...container.querySelectorAll("button")].find((b) =>
      b.textContent?.includes("Manage 24/7 stations"),
    );
    await click(act, toggle ?? null);
    for (let waited = 0; waited < 2_000 && !container.textContent?.includes("srg-ssr.ch"); waited += 50)
      await act(async () => new Promise((resolve) => setTimeout(resolve, 50)));
    expect(container.textContent).toContain("https://stream.srg-ssr.ch/srgssr/rsj/mp3/128");
    await click(act, container.querySelector('[aria-label="Radio Swiss Jazz on"]'));
    const patch = calls.find((call) => call.method === "PATCH" && call.url.endsWith("/radio/live-stations/5"));
    expect(patch?.body).toEqual({ enabled: false });
    await unmount();
  });
});

describe("a 24/7 station's page", () => {
  test("its description and source, Play, volume and who is listening; no queue or add box", async () => {
    role = "member";
    const { container, unmount } = await render("/acme/plaza/radio?room=live-swiss-jazz");
    const card = container.querySelector('section[aria-label="Now playing"]')!;
    expect(card.textContent).toContain("Jazz, soul and blues around the clock.");
    expect(card.textContent).toContain("Radio Swiss Jazz (SRG SSR)");
    expect(card.querySelector('a[href="https://www.radioswissjazz.ch"]')?.getAttribute("rel")).toContain("noopener");
    expect([...card.querySelectorAll("button")].some((b) => b.textContent?.includes("Play"))).toBe(true);
    expect(container.querySelector('[aria-label="Volume"]')).not.toBeNull();
    expect(container.textContent).toContain("Budi");
    expect(container.textContent).not.toContain("Add a song");
    expect(container.textContent).not.toContain("Radio admin");
    await unmount();
  });
});

describe("changedFields", () => {
  test("only what changed, with empty optional links as none", async () => {
    const { changedFields } = await import("./live-stations-admin");
    const draft = {
      name: "Radio Swiss Jazz",
      genre: "Jazz",
      description: "Jazz, soul and blues around the clock.",
      stream_url: "https://stream.srg-ssr.ch/srgssr/rsj/mp3/128",
      emoji: "🎷",
      color: "#9a3412",
      artwork_url: "",
      source: "Radio Swiss Jazz (SRG SSR)",
      homepage_url: "https://www.radioswissjazz.ch",
    };
    expect(changedFields(catalog[0]!, draft)).toBeNull();
    expect(changedFields(catalog[0]!, { ...draft, name: "Jazz", emoji: "not emoji" })).toEqual({
      name: "Jazz",
      emoji: null,
    });
  });
});
