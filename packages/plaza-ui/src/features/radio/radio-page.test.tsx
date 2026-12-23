import { NOTICE_SHOW_MS, type RadioPreset, type RadioSnapshot, type RoomList } from "@plaza/contracts";
import { Window } from "happy-dom";
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";

const window = new Window({ url: "https://space.test/" });
let role: "admin" | "member" = "member";
let off: RadioSnapshot["off"] = null;
let blocked: RoomList["create_blocked"] = null;
/** Per-test overrides of the snapshot: a live item on air, an autoplay station, a notice. */
let liveNow = false;
let autoplayOn = false;
let notice: RadioSnapshot["notice"] = null;
/** The room is paused for everyone by this person (the server's station pause). */
let stationPause: string | null = null;
const calls: { url: string; method: string; body: unknown }[] = [];
const presets: RadioPreset[] = [
  {
    id: 7,
    name: "Lofi Girl",
    emoji: "🎧",
    url: "https://youtu.be/jfKfPfyJRdk",
    kind: "live",
    genre: "Lofi",
    enabled: true,
    sort: 10,
  },
  {
    id: 8,
    name: "Hidden",
    emoji: null,
    url: "https://example.test/x",
    kind: "direct",
    genre: "",
    enabled: false,
    sort: 20,
  },
];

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
  live: false,
  stream_host: null,
  cap_s: null,
  preset_id: null,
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
    autoplay_preset_id: autoplayOn ? 7 : null,
  },
  off,
  now_playing: autoplayOn
    ? null
    : {
        ...track(1, "Playing Now"),
        ...(liveNow
          ? { live: true, duration_s: null, thumbnail_url: null, video_id: null, stream_host: "radio.example.test" }
          : {}),
        started_at: new Date(Date.now() - 30_000).toISOString(),
        votes: 0,
        votes_needed: 2,
        voters: [],
        paused: false,
        pause: stationPause
          ? {
              by: { sub: "u-9", name: stationPause, avatar_url: null },
              at: new Date().toISOString(),
              elapsed_ms: 42_000,
              expires_at: new Date(Date.now() + 30 * 60_000).toISOString(),
            }
          : null,
        lyrics: "none",
        stream_title: liveNow ? "Artist - Track" : null,
      },
  queue: [queued(2, "Mine Waiting", "u-1"), queued(3, "Theirs Waiting")],
  listeners: [person],
  autoplay: autoplayOn
    ? {
        preset: { id: 7, name: "Lofi Girl", emoji: "🎧", kind: "live", genre: "Lofi" },
        on_air: true,
        title: "beats to relax to",
      }
    : null,
  notice,
  server_time: new Date().toISOString(),
});

beforeAll(() => {
  Object.assign(globalThis, {
    window,
    document: window.document,
    HTMLElement: window.HTMLElement,
    HTMLFormElement: window.HTMLFormElement,
    Element: window.Element,
    NodeFilter: window.NodeFilter,
    Node: window.Node,
    DocumentFragment: window.DocumentFragment,
    ResizeObserver: class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
    SVGElement: window.SVGElement,
    MutationObserver: window.MutationObserver,
    getComputedStyle: window.getComputedStyle.bind(window),
    requestAnimationFrame: (callback: () => void) => setTimeout(callback, 0),
    cancelAnimationFrame: (id: number) => clearTimeout(id),
    IS_REACT_ACT_ENVIRONMENT: true,
    fetch: async (url: string, init?: { method?: string; body?: string }) => {
      calls.push({ url, method: init?.method ?? "GET", body: init?.body ? JSON.parse(init.body) : null });
      if (url.endsWith("/radio/presets")) return Response.json(presets);
      if (url.endsWith("/presets/7/queue")) return Response.json({ added: [track(9, "Lofi Girl")], refused: [] });
      if (url.endsWith("/me")) {
        return Response.json({ sub: "u-1", email: "ana@paradise.test", name: "Ana", avatar_url: null, role });
      }
      if (url.endsWith("/radio/stations")) return Response.json([snapshot().station]);
      if (url.endsWith("/radio/rooms")) return Response.json(rooms());
      if (url.endsWith("/radio/stations/main")) return Response.json(snapshot());
      if (url.endsWith("/radio/stations/main/pause") && init?.method === "POST") {
        stationPause = "Ana";
        return Response.json({ paused: true });
      }
      if (url.endsWith("/radio/stations/main/resume") && init?.method === "POST") {
        stationPause = null;
        return Response.json({ paused: false });
      }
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
        live: false,
        autoplay: false,
        emoji: null,
      },
      queue_length: 2,
      live_station: null,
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
  // Wait for the first fetches to land; a loaded machine can take longer than a fixed pause.
  for (let waited = 0; waited < 3_000; waited += 50) {
    if (
      container.querySelector("h1, h2")?.textContent &&
      path.includes("room=") === !!container.querySelector("section[aria-label]")
    )
      break;
    await act(async () => new Promise((resolve) => setTimeout(resolve, 50)));
  }
  await act(async () => new Promise((resolve) => setTimeout(resolve, 100)));
  return { container: container as unknown as Element, unmount: () => act(async () => root.unmount()) };
}

const reset = () => {
  role = "member";
  off = null;
  blocked = null;
  liveNow = false;
  autoplayOn = false;
  notice = null;
  stationPause = null;
  calls.length = 0;
};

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

  test("a live item shows LIVE and the stream title, with no progress bar or length, and skip still works", async () => {
    reset();
    liveNow = true;
    const { container, unmount } = await render();
    const card = container.querySelector('[aria-label="Now playing"]')!;
    expect(card.textContent).toContain("LIVE");
    expect(card.textContent).toContain("Artist - Track");
    expect(card.textContent).not.toContain("0:30");
    expect(card.querySelector(".h-1")).toBeNull();
    expect(labels(container).some((text) => text.includes("Vote skip 0/2"))).toBe(true);
    await unmount();
  });

  test("with an empty queue the autoplay station shows as on air", async () => {
    reset();
    autoplayOn = true;
    const { container, unmount } = await render();
    const card = container.querySelector('[aria-label="Now playing"]')!;
    expect(card.textContent).toContain("Lofi Girl");
    expect(card.textContent).toContain("Station");
    expect(card.textContent).toContain("LIVE");
    expect(card.textContent).toContain("beats to relax to");
    expect(card.textContent).not.toContain("Nothing playing");
    await unmount();
  });

  test("a notice shows for NOTICE_SHOW_MS and is gone after", async () => {
    reset();
    notice = { kind: "stream_dropped", title: null, at: new Date().toISOString() };
    const fresh = await render();
    expect(fresh.container.querySelector('[data-testid="radio-notice"]')?.textContent).toBe("Stream lost, skipped");
    await fresh.unmount();
    notice = { kind: "live_cap", title: null, at: new Date(Date.now() - NOTICE_SHOW_MS - 1_000).toISOString() };
    const stale = await render();
    expect(stale.container.querySelector('[data-testid="radio-notice"]')).toBeNull();
    await stale.unmount();
  });

  test("the Stations tab lists enabled stations and a tap queues one", async () => {
    reset();
    const { container, unmount } = await render();
    const React = await import("react");
    const tab = [...container.querySelectorAll("button")].find(
      (b) => b.textContent === "Stations",
    ) as unknown as HTMLElement;
    await React.act(async () => {
      // A Radix tab switches on mousedown, not click.
      tab.dispatchEvent(new window.MouseEvent("mousedown", { button: 0, bubbles: true }) as unknown as Event);
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
    expect(container.textContent).toContain("Lofi Girl");
    expect(container.textContent).not.toContain("Hidden");
    expect(container.querySelector('[aria-label="Play Lofi Girl now"]')).toBeNull();
    await React.act(async () => {
      (container.querySelector('[aria-label="Add Lofi Girl"]') as unknown as HTMLElement).click();
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
    const queued = calls.find((call) => call.url.endsWith("/stations/main/presets/7/queue"));
    expect(queued?.method).toBe("POST");
    expect(queued?.body).toEqual({ play_now: false, until_skipped: false });
    expect(container.textContent).toContain("Added Lofi Girl to the queue.");
    await unmount();
  });

  test("an admin also gets Play now on a station", async () => {
    reset();
    role = "admin";
    const { container, unmount } = await render();
    const React = await import("react");
    const tab = [...container.querySelectorAll("button")].find(
      (b) => b.textContent === "Stations",
    ) as unknown as HTMLElement;
    await React.act(async () => {
      // A Radix tab switches on mousedown, not click.
      tab.dispatchEvent(new window.MouseEvent("mousedown", { button: 0, bubbles: true }) as unknown as Event);
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
    await React.act(async () => {
      (container.querySelector('[aria-label="Play Lofi Girl now"]') as unknown as HTMLElement).click();
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
    expect(calls.find((call) => call.url.endsWith("/presets/7/queue"))?.body).toEqual({
      play_now: true,
      until_skipped: false,
    });
    await unmount();
  });

  test("pasting a radio stream link labels it LIVE before any lookup", async () => {
    reset();
    const { container, unmount } = await render();
    const React = await import("react");
    const input = container.querySelector('input[type="text"]') as unknown as HTMLInputElement;
    await React.act(async () => {
      // React tracks the value it last set; going through the prototype's setter makes it see a change.
      Reflect.set(window.HTMLInputElement.prototype, "value", "https://radio.example.test/lofi.mp3", input);
      input.dispatchEvent(new window.Event("input", { bubbles: true }) as unknown as Event);
    });
    expect(container.textContent).toContain("Radio stream");
    expect(container.textContent).toContain("LIVE");
    await unmount();
  });

  test("Pause keeps the room: a Paused line, Play instead of Pause, and Space or Leave from there", async () => {
    reset();
    const { radioPlayer } = await import("./radio-player");
    const React = await import("react");
    const { container, unmount } = await render();
    const click = async (label: string) => {
      const button = [...container.querySelectorAll("button")].find(
        (b) => (b.getAttribute("aria-label") ?? b.textContent) === label || b.textContent === label,
      ) as unknown as HTMLElement | undefined;
      expect(button, label).toBeDefined();
      await React.act(async () => {
        button!.click();
        await new Promise((resolve) => setTimeout(resolve, 30));
      });
    };
    const card = () => container.querySelector('[aria-label="Now playing"]')!;
    try {
      await click("Join");
      // The test server has no stream: the player is reconnecting, which counts as listening.
      expect(card().querySelector('[aria-label="Pause radio"]')).not.toBeNull();
      expect(labels(container)).toContain("Leave");

      await click("Pause radio");
      expect(card().textContent).toContain("Paused");
      expect(card().querySelector('[aria-label="Resume radio"]')).not.toBeNull();
      expect(card().querySelector('[aria-label="Pause radio"]')).toBeNull();
      expect(labels(container)).toContain("Leave");
      expect(radioPlayer.snapshot()).toMatchObject({ status: "paused", station: "main" });

      // Space toggles from anywhere on the page that is not a control.
      await React.act(async () => {
        (window.document.body as unknown as Element).dispatchEvent(
          new window.KeyboardEvent("keydown", { key: " ", code: "Space", bubbles: true }) as unknown as Event,
        );
        await new Promise((resolve) => setTimeout(resolve, 30));
      });
      expect(radioPlayer.snapshot().status).not.toBe("paused");
      expect(card().querySelector('[aria-label="Pause radio"]')).not.toBeNull();

      await click("Pause radio");
      await click("Leave");
      expect(radioPlayer.snapshot().status).toBe("idle");
      expect(labels(container)).toContain("Join");
    } finally {
      radioPlayer.stop();
      await unmount();
    }
  });

  test("Space is left alone while typing in the add box", async () => {
    reset();
    const { radioPlayer } = await import("./radio-player");
    const React = await import("react");
    const { container, unmount } = await render();
    try {
      radioPlayer.play("main");
      await React.act(async () => new Promise((resolve) => setTimeout(resolve, 30)));
      const input = container.querySelector('input[type="text"]') as unknown as HTMLElement;
      await React.act(async () => {
        input.dispatchEvent(
          new window.KeyboardEvent("keydown", { key: " ", code: "Space", bubbles: true }) as unknown as Event,
        );
      });
      expect(radioPlayer.snapshot().status).not.toBe("paused");
    } finally {
      radioPlayer.stop();
      await unmount();
    }
  });

  test("only the room's owner or an admin sees Pause for everyone; it posts, then shows who paused", async () => {
    reset();
    const member = await render();
    expect(labels(member.container).some((text) => text.includes("for everyone"))).toBe(false);
    await member.unmount();

    role = "admin";
    const admin = await render();
    const React = await import("react");
    const button = [...admin.container.querySelectorAll("button")].find((b) =>
      b.textContent?.includes("Pause for everyone"),
    ) as unknown as HTMLElement;
    expect(button).toBeDefined();
    await React.act(async () => {
      button.click();
      await new Promise((resolve) => setTimeout(resolve, 100));
    });
    expect(calls.some((call) => call.url.endsWith("/stations/main/pause") && call.method === "POST")).toBe(true);
    expect(admin.container.querySelector('[data-testid="station-paused"]')?.textContent).toBe("Paused by Ana");
    // The clock stands at the 42 s the server holds, not at the 30 s the snapshot started 30 s ago.
    expect(admin.container.querySelector('[aria-label="Now playing"]')?.textContent).toContain("0:42");
    const resume = [...admin.container.querySelectorAll("button")].find((b) =>
      b.textContent?.includes("Resume for everyone"),
    ) as unknown as HTMLElement;
    expect(resume).toBeDefined();
    await React.act(async () => {
      resume.click();
      await new Promise((resolve) => setTimeout(resolve, 100));
    });
    expect(calls.some((call) => call.url.endsWith("/stations/main/resume") && call.method === "POST")).toBe(true);
    expect(admin.container.querySelector('[data-testid="station-paused"]')).toBeNull();
    await admin.unmount();
  });
});
