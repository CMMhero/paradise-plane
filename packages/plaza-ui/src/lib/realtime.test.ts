import { CloseCode, type RealtimeTicket } from "@plaza/contracts";
import { describe, expect, test } from "vite-plus/test";
import { createApiClient, setApiClient } from "./api-client";
import {
  backoffMs,
  createRealtimeClient,
  DIAL_MS,
  LINGER_MS,
  PING_MS,
  PROBE_MS,
  TicketRefused,
  WATCHDOG_MS,
  type RealtimeStatus,
  type SocketLike,
} from "./realtime";
import { fetchTicket } from "./realtime-context";

class FakeSocket implements SocketLike {
  readyState = 0;
  sent: unknown[] = [];
  closedWith: number | null = null;
  onopen: SocketLike["onopen"] = null;
  onmessage: SocketLike["onmessage"] = null;
  onclose: SocketLike["onclose"] = null;
  onerror: SocketLike["onerror"] = null;
  readonly url: string;
  constructor(url: string) {
    this.url = url;
  }
  send(data: string) {
    this.sent.push(JSON.parse(data));
  }
  close(code = 1000) {
    this.closedWith = code;
    this.readyState = 3;
  }
  open() {
    this.readyState = 1;
    this.onopen?.({});
  }
  receive(message: unknown) {
    this.onmessage?.({ data: JSON.stringify(message) });
  }
  drop(code = 1006) {
    this.readyState = 3;
    this.onclose?.({ code, reason: "" });
  }
}

/** A manual clock and timer queue. */
function fakeTime() {
  let now = 0;
  let id = 0;
  const timers = new Map<number, { at: number; fn: () => void }>();
  return {
    now: () => now,
    setTimer: (fn: () => void, ms: number) => {
      timers.set(++id, { at: now + ms, fn });
      return id;
    },
    clearTimer: (handle: unknown) => void timers.delete(handle as number),
    pending: () => [...timers.values()].map((timer) => timer.at - now),
    async advance(ms: number) {
      const end = now + ms;
      for (;;) {
        const next = [...timers.entries()].sort((a, b) => a[1].at - b[1].at)[0];
        if (!next || next[1].at > end) break;
        timers.delete(next[0]);
        now = next[1].at;
        next[1].fn();
        await flush();
      }
      now = end;
      await flush();
    },
  };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

function setup({ tickets }: { tickets?: () => Promise<RealtimeTicket> } = {}) {
  const time = fakeTime();
  const sockets: FakeSocket[] = [];
  const statuses: RealtimeStatus[] = [];
  let issued = 0;
  const client = createRealtimeClient({
    getTicket:
      tickets ?? (async () => ({ ticket: `t${++issued}`, expires_at: new Date().toISOString(), path: "/plaza/ws" })),
    socketUrl: (ticket) => `wss://space.test${ticket.path}?ticket=${ticket.ticket}`,
    createSocket: (url) => {
      const socket = new FakeSocket(url);
      sockets.push(socket);
      return socket;
    },
    setTimer: time.setTimer,
    clearTimer: time.clearTimer,
    random: () => 1,
    now: time.now,
    onStatus: (status) => statuses.push(status),
  });
  return { client, time, sockets, statuses, last: () => sockets[sockets.length - 1]! };
}

describe("backoffMs", () => {
  test("doubles from half a second to a 30 second ceiling, with jitter in the upper half", () => {
    expect([0, 1, 2, 3].map((attempt) => backoffMs(attempt, () => 1))).toEqual([500, 1000, 2000, 4000]);
    expect(backoffMs(20, () => 1)).toBe(30_000);
    expect(backoffMs(3, () => 0)).toBe(2000);
  });
});

describe("realtime client", () => {
  test("connects on the first subscription, with a fresh ticket, and subscribes once open", async () => {
    const { client, sockets, last } = setup();
    expect(sockets).toHaveLength(0);
    const events: unknown[] = [];
    client.subscribe("lobby", (message) => events.push(message));
    await flush();
    expect(last().url).toBe("wss://space.test/plaza/ws?ticket=t1");
    last().open();
    expect(last().sent).toEqual([{ type: "sub", channel: "lobby" }]);
    last().receive({ type: "event", channel: "lobby", data: { kind: "leave", sub: "x" } });
    last().receive({ type: "event", channel: "radio", data: {} });
    last().receive({ type: "nonsense" });
    expect(events).toEqual([{ type: "event", data: { kind: "leave", sub: "x" } }]);
    expect(client.publish("lobby", { kind: "emote", emote: "wave" })).toBe(true);
    expect(client.publish("radio", {})).toBe(false);
  });

  test("reconnects after a drop with growing delays, a new ticket each time, and resubscribes", async () => {
    const { client, time, sockets, last, statuses } = setup();
    client.subscribe("lobby", () => {});
    client.subscribe("radio:main", () => {});
    await flush();
    last().open();
    last().drop();
    expect(client.status()).toBe("reconnecting");
    expect(time.pending()).toEqual([500]);
    await time.advance(500);
    expect(sockets).toHaveLength(2);
    expect(last().url).toContain("ticket=t2");
    last().drop(); // failed before opening
    expect(time.pending()).toEqual([1000]);
    await time.advance(1000);
    last().open();
    expect(last().sent).toEqual([
      { type: "sub", channel: "lobby" },
      { type: "sub", channel: "radio:main" },
    ]);
    expect(statuses).toEqual(["connecting", "open", "reconnecting", "open"]);
  });

  test("wake skips the backoff wait once, and does nothing while connected", async () => {
    const { client, time, sockets, last } = setup();
    client.subscribe("lobby", () => {});
    await flush();
    last().open();
    client.wake();
    await flush();
    expect(sockets).toHaveLength(1);
    last().drop();
    await time.advance(500);
    last().drop();
    expect(time.pending()).toEqual([1000]);
    client.wake();
    await flush();
    // Only the limit on how long this attempt may take is left.
    expect(time.pending()).toEqual([DIAL_MS]);
    expect(sockets).toHaveLength(3);
    // The backoff is kept: the next failure waits longer still.
    last().drop();
    expect(time.pending()).toEqual([2000]);
  });

  test("wake finds a socket that died in the phone's sleep, and replaces it at once", async () => {
    const { client, time, sockets, last, statuses } = setup();
    client.subscribe("lobby", () => {});
    await flush();
    last().open();
    // Alive: the pong comes back and nothing happens, however often the page is shown.
    client.wake();
    client.wake();
    expect(last().sent.filter((m) => (m as { type: string }).type === "ping")).toHaveLength(1);
    await time.advance(100);
    last().receive({ type: "pong" });
    await time.advance(PROBE_MS);
    expect(sockets).toHaveLength(1);
    // Dead without a close event.
    client.wake();
    await time.advance(PROBE_MS);
    expect(sockets).toHaveLength(2);
    last().open();
    expect(last().sent).toEqual([{ type: "sub", channel: "lobby" }]);
    expect(statuses).toEqual(["connecting", "open", "reconnecting", "open"]);
  });

  test("a connection that never opens is given up and tried again", async () => {
    const { client, time, sockets, last } = setup();
    client.subscribe("lobby", () => {});
    await flush();
    await time.advance(DIAL_MS + 500);
    expect(sockets).toHaveLength(2);
    last().open();
    expect(client.status()).toBe("open");
    await time.advance(DIAL_MS);
    expect(sockets).toHaveLength(2);
  });

  test("backs off when the ticket request fails, and resets after a stable connection", async () => {
    let fail = 2;
    let issued = 0;
    const { client, time, sockets, last } = setup({
      tickets: async () => {
        if (fail-- > 0) throw new Error("503");
        return { ticket: `t${++issued}`, expires_at: "", path: "/plaza/ws" };
      },
    });
    client.subscribe("lobby", () => {});
    await flush();
    expect(sockets).toHaveLength(0);
    expect(time.pending()).toEqual([500]);
    await time.advance(500);
    expect(time.pending()).toEqual([1000]);
    await time.advance(1000);
    last().open();
    await time.advance(30_000);
    last().drop();
    // The socket was up long enough: back to the first delay.
    expect(time.pending()).toEqual([500]);
  });

  test("stops for good when the ticket is refused or the server says the account is inactive", async () => {
    const refused = setup({
      tickets: async () => {
        throw new TicketRefused("403");
      },
    });
    refused.client.subscribe("lobby", () => {});
    await flush();
    expect(refused.client.status()).toBe("refused");
    expect(refused.time.pending()).toEqual([]);

    const inactive = setup();
    inactive.client.subscribe("lobby", () => {});
    await flush();
    inactive.last().open();
    inactive.last().drop(CloseCode.inactive);
    expect(inactive.client.status()).toBe("refused");
    expect(inactive.time.pending()).toEqual([]);
  });

  test("pings, and drops a socket that has gone silent", async () => {
    const { client, time, sockets, last } = setup();
    client.subscribe("lobby", () => {});
    await flush();
    last().open();
    await time.advance(PING_MS);
    expect(last().sent).toContainEqual({ type: "ping" });
    await time.advance(WATCHDOG_MS);
    expect(sockets[0]!.closedWith).toBe(1000);
    expect(client.status()).toBe("reconnecting");
  });

  test("closes the socket a while after the last subscription goes, and keeps it for a quick return", async () => {
    const { client, time, sockets, last } = setup();
    const stop = client.subscribe("lobby", () => {});
    await flush();
    last().open();
    stop();
    expect(last().sent).toContainEqual({ type: "unsub", channel: "lobby" });
    await time.advance(LINGER_MS / 2);
    client.subscribe("lobby", () => {});
    expect(sockets).toHaveLength(1);
    expect(last().sent.at(-1)).toEqual({ type: "sub", channel: "lobby" });

    const again = setup();
    const off = again.client.subscribe("lobby", () => {});
    await flush();
    again.last().open();
    off();
    await again.time.advance(LINGER_MS);
    expect(again.last().closedWith).toBe(1000);
    expect(again.client.status()).toBe("idle");
  });
});

describe("fetchTicket", () => {
  test("refreshes an expired Space token once through getToken, and treats 403 as final", async () => {
    const calls: { forceRefresh?: boolean }[] = [];
    const seen: (string | null)[] = [];
    let status = 401;
    setApiClient(
      createApiClient({
        apiBase: "/plaza/api",
        getToken: async (options) => {
          calls.push(options ?? {});
          return options?.forceRefresh ? "fresh" : "stale";
        },
        fetch: async (_url, init) => {
          const token = new Headers(init.headers).get("Authorization");
          seen.push(token);
          if (token === "Bearer stale" && status === 401) return new Response(null, { status: 401 });
          if (status === 403) return Response.json({ error: "inactive" }, { status: 403 });
          return Response.json({ ticket: "a.b.c", expires_at: new Date().toISOString(), path: "/plaza/ws" });
        },
      }),
    );
    expect((await fetchTicket()).ticket).toBe("a.b.c");
    expect(calls).toEqual([{}, { forceRefresh: true }]);
    expect(seen).toEqual(["Bearer stale", "Bearer fresh"]);

    status = 403;
    await expect(fetchTicket()).rejects.toBeInstanceOf(TicketRefused);
  });
});
