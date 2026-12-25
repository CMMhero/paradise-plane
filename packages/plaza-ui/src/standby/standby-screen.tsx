import { AUTO_OFF, type PairingStarted, type StandbyBoard, type StandbyFeed } from "@plaza/contracts";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Maximize, Minimize, Pencil, Play, X, Zap } from "lucide-react";
import { useEffect, useReducer, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { encode } from "uqr";
import { Button } from "../components/ui/button";
import { fetchMe } from "../lib/api";
import {
  autoStore,
  claimPairing,
  credentialsStore,
  DeviceGoneError,
  feedStore,
  fetchFeed,
  fetchMyFeed,
  saveDeviceBoard,
  saveMyBoard,
  startPairing,
  unpairDevice,
  type DeviceCredentials,
} from "./api";
import { Board } from "./board";
import { BoardEditor } from "./board-editor";
import {
  useAppearance,
  useBattery,
  useFullscreen,
  useNow,
  useOrientation,
  useReducedMotion,
  useWakeLock,
} from "./hooks";
import {
  asOfText,
  burnInOffset,
  isControlTarget,
  isNight,
  isTypingTarget,
  modeReducer,
  type EnterReason,
  type ModeState,
} from "./lib";
import { StandbyShell } from "./standby-shell";
import "./standby.css";
import { usePlazaLocation } from "../plaza-context";

const FEED_POLL_MS = 60_000;
const CLAIM_POLL_MS = 2_000;
const LONG_PRESS_MS = 700;

/**
 * Make the paired-screen page installable on its own, landing on the board. Only on that page:
 * inside Space the manifest would replace Space's own.
 */
function useStandbyManifest() {
  const { mode, serverBase } = usePlazaLocation();
  useEffect(() => {
    if (mode !== "device") return;
    const tags = [
      Object.assign(document.createElement("link"), { rel: "manifest", href: `${serverBase}/standby.webmanifest` }),
      Object.assign(document.createElement("meta"), { name: "apple-mobile-web-app-capable", content: "yes" }),
      Object.assign(document.createElement("meta"), {
        name: "apple-mobile-web-app-status-bar-style",
        content: "black-translucent",
      }),
    ];
    document.head.append(...tags);
    const title = document.title;
    document.title = "Plaza Standby";
    return () => {
      tags.forEach((tag) => tag.remove());
      document.title = title;
    };
  }, [mode, serverBase]);
}

function Qr({ text }: { text: string }) {
  const { data, size } = encode(text, { border: 2 });
  return (
    <svg viewBox={`0 0 ${size} ${size}`} className="size-full" role="img" aria-label="Pairing QR code">
      <rect width={size} height={size} fill="#fff" />
      <path fill="#000" d={data.flatMap((row, y) => row.map((on, x) => (on ? `M${x} ${y}h1v1h-1z` : ""))).join("")} />
    </svg>
  );
}

function PairingView({ onPaired }: { onPaired: (credentials: DeviceCredentials) => void }) {
  const [pairing, setPairing] = useState<PairingStarted | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const now = useNow(1000);

  useEffect(() => {
    if (pairing) return;
    let cancelled = false;
    startPairing()
      .then((started) => !cancelled && (setPairing(started), setFailed(false)))
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [pairing, failed]);

  useEffect(() => {
    if (!failed) return;
    const id = setTimeout(() => setFailed(false), 10_000);
    return () => clearTimeout(id);
  }, [failed]);

  useEffect(() => {
    if (!pairing) return;
    const id = setInterval(async () => {
      try {
        const claim = await claimPairing(pairing.secret);
        if (!claim || claim.status === "expired") {
          setNotice(null);
          setPairing(null);
        } else if (claim.status === "rejected") {
          setNotice("The number picked on the phone didn't match. Here's a new code.");
          setPairing(null);
        } else if (claim.status === "paired") {
          credentialsStore.write({ deviceId: claim.device.id, token: claim.token });
          onPaired({ deviceId: claim.device.id, token: claim.token });
        }
      } catch {
        // Offline for a moment: keep polling.
      }
    }, CLAIM_POLL_MS);
    return () => clearInterval(id);
  }, [pairing, onPaired]);

  const link = pairing?.approve_url ?? "";
  const approvePage = pairing ? new URL(pairing.approve_url) : null;
  const code = pairing ? `${pairing.code.slice(0, 4)}-${pairing.code.slice(4)}` : "";
  const secondsLeft = pairing ? Math.max(0, Math.round((Date.parse(pairing.expires_at) - now.getTime()) / 1000)) : 0;

  return (
    <div className="sb-root grid min-h-full place-items-center p-6">
      <div className="flex w-full max-w-4xl flex-col items-center gap-8 md:flex-row md:items-center">
        <div className="size-64 shrink-0 overflow-hidden rounded-2xl bg-white p-2">
          {pairing ? <Qr text={link} /> : <div className="grid size-full place-items-center text-black">…</div>}
        </div>
        <div className="flex flex-col gap-4">
          <h1 className="text-[1.875rem] font-semibold tracking-tight">Pair this tablet with Plaza</h1>
          <ol className="flex list-decimal flex-col gap-2 pl-5 text-18" style={{ color: "var(--s-fg2)" }}>
            <li>Scan the code with your phone, signed in to Plaza.</li>
            <li>
              Or open{" "}
              <b style={{ color: "var(--s-fg)" }}>{approvePage ? `${approvePage.host}${approvePage.pathname}` : "…"}</b>{" "}
              and type <b style={{ color: "var(--s-fg)" }}>{code || "…"}</b>
            </li>
            <li>On the phone, tap the number shown here.</li>
          </ol>
          <div className="flex items-baseline gap-4">
            <span className="text-[4.5rem] font-bold tabular-nums" style={{ color: "var(--s-red)" }}>
              {pairing?.match_number ?? "··"}
            </span>
            {pairing && (
              <span style={{ color: "var(--s-fg2)" }}>
                New code in {Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, "0")}
              </span>
            )}
          </div>
          {notice && <p style={{ color: "var(--s-amber)" }}>{notice}</p>}
          {failed && (
            <p style={{ color: "var(--s-amber)" }}>
              Can't reach Plaza. Check the Wi-Fi.{" "}
              {/* oxlint-disable-next-line react/forbid-elements -- Display tile: bespoke full-screen markup */}
              <button type="button" className="underline" onClick={() => setFailed(false)}>
                Try again
              </button>
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

/** Fullscreen needs a user gesture; browsers that refuse it (or iOS Safari) just keep the page as is. */
export function enterFullscreen() {
  if (!document.fullscreenElement) void document.documentElement.requestFullscreen?.().catch(() => {});
}

function leaveFullscreen() {
  if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
}

/** Where the board comes from: a paired screen's device token, or your own session. */
type Source = { kind: "device"; credentials: DeviceCredentials } | { kind: "session"; userSub: string };

type DisplayProps = {
  source: Source;
  /** Set when Standby was opened from a Plaza page: any key or click goes back there. */
  from: string | null;
  start: EnterReason | null;
  onSignedOut: () => void;
};

function Display({ source, from, start, onSignedOut }: DisplayProps) {
  const { devicePage } = usePlazaLocation();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const credentials = useRef(source.kind === "device" ? source.credentials : null);
  const cacheKey = source.kind === "device" ? source.credentials.deviceId : `me:${source.userSub}`;
  const now = useNow(1000);
  const orientation = useOrientation();
  const battery = useBattery();
  const reduceMotion = useReducedMotion();
  const fullscreen = useFullscreen();
  const [state, dispatch] = useReducer(modeReducer, start, (reason): ModeState => ({
    mode: reason ? { kind: "active", reason } : { kind: "watching" },
    charging: null,
    lastInput: Date.now(),
  }));
  const [editing, setEditing] = useState(false);
  const [toolbar, setToolbar] = useState(false);
  const pressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [cached] = useState(() => feedStore.read(cacheKey));
  const feed = useQuery({
    queryKey: ["standby-feed", cacheKey],
    queryFn: async () => {
      let next: StandbyFeed;
      if (credentials.current) {
        // Start from storage: another tab of this screen may hold a newer token.
        const latest = credentialsStore.read();
        const current = latest?.deviceId === credentials.current.deviceId ? latest : credentials.current;
        const result = await fetchFeed(current);
        next = result.feed;
        if (result.credentials.token !== current.token || current !== credentials.current) {
          credentials.current = result.credentials;
          credentialsStore.write(result.credentials);
        }
      } else {
        next = await fetchMyFeed();
      }
      feedStore.write(cacheKey, next);
      return next;
    },
    initialData: cached ?? undefined,
    initialDataUpdatedAt: 0,
    refetchInterval: FEED_POLL_MS,
    refetchIntervalInBackground: true,
    retry: (count, error) => !(error instanceof DeviceGoneError) && count < 2,
    // The default pauses fetches while the browser says it's offline, which would hide the outage.
    networkMode: "always",
  });

  useEffect(() => {
    if (!(feed.error instanceof DeviceGoneError)) return;
    if (source.kind === "device") credentialsStore.write(null);
    feedStore.write(cacheKey, null);
    onSignedOut();
  }, [feed.error, onSignedOut, source.kind, cacheKey]);

  const auto = autoStore.read() ?? feed.data?.board.auto ?? AUTO_OFF;
  useEffect(() => dispatch({ type: "tick", now: now.getTime(), auto }), [now]); // oxlint-disable-line react-hooks/exhaustive-deps -- a tick is per second, not per settings change
  useEffect(() => {
    if (battery) dispatch({ type: "charging", charging: battery.charging, now: Date.now() });
  }, [battery?.charging]); // oxlint-disable-line react-hooks/exhaustive-deps -- only a change of charging is an event

  const active = state.mode.kind === "active" && !editing;
  useWakeLock(active);

  const exit = () => {
    leaveFullscreen();
    if (from) void navigate(from, { replace: true });
    else dispatch({ type: "stop", now: Date.now() });
  };
  const wasActive = useRef(active);
  useEffect(() => {
    if (wasActive.current && state.mode.kind === "watching" && from) exit();
    wasActive.current = state.mode.kind === "active";
  }); // oxlint-disable-line react-hooks/exhaustive-deps -- runs after every render to catch an unplug

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (editing || event.repeat || isTypingTarget(event.target)) return;
      if (state.mode.kind === "watching") return dispatch({ type: "input", now: Date.now() });
      if (event.key === "Escape" || from) exit();
    };
    const onPointer = () => {
      if (state.mode.kind === "watching") dispatch({ type: "input", now: Date.now() });
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onPointer);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onPointer);
    };
  });

  useEffect(() => {
    if (!toolbar) return;
    const id = setTimeout(() => setToolbar(false), 5000);
    return () => clearTimeout(id);
  }, [toolbar]);

  const data = feed.data;
  // A paired screen has no Space session to take a look from; its owner's snapshot rides the board.
  // Your own screen already wears your live Space look, so it applies nothing.
  useAppearance(source.kind === "device" ? data?.board.appearance : null);
  if (!data) {
    return (
      <div className="sb-root grid min-h-full place-items-center">
        <p style={{ color: "var(--s-fg2)" }}>{feed.isError ? "Can't reach Plaza. Retrying…" : "Connecting…"}</p>
      </div>
    );
  }

  if (editing) {
    return (
      <div className="min-h-full bg-surface-1 p-4 text-primary">
        <BoardEditor
          initial={data.board}
          kind={data.screen.kind}
          now={now}
          orientation={orientation}
          feed={data.tiles}
          onSave={async (board: StandbyBoard) => {
            const result = credentials.current
              ? await saveDeviceBoard(credentials.current, board)
              : await saveMyBoard(board);
            if (result.ok) {
              autoStore.write(board.auto);
              await queryClient.invalidateQueries({ queryKey: ["standby-feed", cacheKey] });
            }
            return result;
          }}
          onDone={() => setEditing(false)}
        />
      </div>
    );
  }

  if (state.mode.kind === "watching") {
    const autoText = [
      auto.when_charging && (battery ? "when it's charging and left alone for a minute" : null),
      auto.idle_minutes !== null && `after ${auto.idle_minutes} idle minutes`,
    ].filter(Boolean);
    return (
      <div className="sb-root grid min-h-full place-items-center p-6">
        <div className="flex max-w-md flex-col items-center gap-5 text-center">
          <p className="sb-lbl" style={{ fontSize: 12 }}>
            {data.screen.name}
          </p>
          <h1 className="text-[1.875rem] font-semibold">Standby</h1>
          <p style={{ color: "var(--s-fg2)" }}>
            {autoText.length > 0
              ? `Starts by itself ${autoText.join(", or ")}.`
              : "Tap Start, or turn on starting by itself in the layout settings."}
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            <Button
              size="lg"
              onClick={() => {
                enterFullscreen();
                dispatch({ type: "start", reason: "manual" });
              }}
            >
              <Play /> Start Standby
            </Button>
            {data.can_edit && (
              <Button size="lg" variant="outline" onClick={() => setEditing(true)}>
                <Pencil /> Edit layout
              </Button>
            )}
          </div>
          {source.kind === "session" && (
            <a href={`${devicePage}?pair=1`} className="text-14 underline" style={{ color: "var(--s-fg2)" }}>
              Pair this screen as a shared board instead
            </a>
          )}
        </div>
      </div>
    );
  }

  const offline = feed.isError || now.getTime() - feed.dataUpdatedAt > 3 * FEED_POLL_MS;
  const chrome = (
    <div className="sb-chrome">
      {offline && <span className="offline">Offline · as of {asOfText(data.generated_at, now)}</span>}
      {battery?.charging && (
        <span className="charging">
          <Zap aria-label="Charging" /> {Math.round(battery.level * 100)}%
        </span>
      )}
      {fullscreen.supported && (
        // oxlint-disable-next-line react/forbid-elements -- Display tile: bespoke full-screen markup
        <button type="button" className="sb-exit" onClick={fullscreen.toggle}>
          {fullscreen.active ? "Leave full screen" : "Full screen"}
        </button>
      )}
      {/* oxlint-disable-next-line react/forbid-elements -- Display tile: bespoke full-screen markup */}
      <button type="button" className="sb-exit" onClick={exit}>
        Exit{from ? "" : " · Esc"}
      </button>
    </div>
  );

  const cancelPress = () => {
    if (pressTimer.current) clearTimeout(pressTimer.current);
    pressTimer.current = null;
  };

  return (
    <div
      className="size-full select-none"
      onPointerDown={(event) => {
        if (isControlTarget(event.target)) return;
        cancelPress();
        pressTimer.current = setTimeout(() => {
          pressTimer.current = null;
          if (data.can_edit) setEditing(true);
        }, LONG_PRESS_MS);
      }}
      onPointerUp={() => {
        if (pressTimer.current) setToolbar(true);
        cancelPress();
      }}
      onPointerLeave={cancelPress}
      onContextMenu={(e) => e.preventDefault()}
    >
      <Board
        layout={data.board.layouts[orientation]}
        feed={data.tiles[orientation]}
        now={now}
        night={isNight(now, data.board.night)}
        offset={burnInOffset(now, reduceMotion)}
        chrome={chrome}
      />
      {toolbar && (
        <div className="sb-toolbar fixed bottom-4 left-1/2 flex -translate-x-1/2 flex-col items-center gap-2">
          <div className="flex gap-2 rounded-full bg-black/80 p-2">
            {fullscreen.supported && (
              <Button variant="secondary" size="sm" onClick={fullscreen.toggle}>
                {fullscreen.active ? <Minimize /> : <Maximize />}{" "}
                {fullscreen.active ? "Leave full screen" : "Full screen"}
              </Button>
            )}
            {data.can_edit && (
              <Button variant="secondary" size="sm" onClick={() => setEditing(true)}>
                <Pencil /> Edit
              </Button>
            )}
            <Button variant="secondary" size="sm" onClick={exit}>
              <X /> Exit
            </Button>
          </div>
          {!fullscreen.supported && (
            <p className="rounded-full bg-black/80 px-3 py-1 text-12" style={{ color: "var(--s-fg2)" }}>
              This browser can't go full screen. On iPhone, use Share, then Add to Home Screen.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

const START_REASONS = new Set<EnterReason>(["manual", "idle", "charging"]);

/** Only same-origin paths, so `?from=` can't send anyone off-site. */
function safeFrom(value: string | null): string | null {
  return value && value.startsWith("/") && !value.startsWith("//") && !value.startsWith("/\\") ? value : null;
}

/**
 * `/standby` on any screen. A paired screen (a docked tablet, a room board, a TV) shows its
 * device's board. Otherwise a signed-in person sees their own board over the session, with no
 * pairing. Anyone else, or `?pair=1`, gets the pairing code.
 */
function StandbyContent() {
  useStandbyManifest();
  const [params, setParams] = useSearchParams();
  const from = safeFrom(params.get("from"));
  const startParam = params.get("start") as EnterReason | null;
  const start = startParam && START_REASONS.has(startParam) ? startParam : null;
  const pairing = params.get("pair") === "1";
  // `?pair=1` replaces the device stored when the page opened. Only that one is unpaired; a
  // device paired on this page afterwards is the replacement and must survive.
  const [replacing, setReplacing] = useState(() => (pairing ? credentialsStore.read() : null));
  const [credentials, setCredentials] = useState(() => (pairing ? null : credentialsStore.read()));
  const me = useQuery({ queryKey: ["me"], queryFn: fetchMe, retry: false, enabled: !credentials && !pairing });
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!replacing) return;
    let cancelled = false;
    void unpairDevice(replacing).then(() => {
      if (credentialsStore.read()?.deviceId === replacing.deviceId) credentialsStore.write(null);
      feedStore.write(replacing.deviceId, null);
      if (!cancelled) setReplacing(null);
    });
    return () => {
      cancelled = true;
    };
  }, [replacing]);

  if (replacing) {
    return (
      <div className="sb-root grid min-h-full place-items-center">
        <p style={{ color: "var(--s-fg2)" }}>Unpairing the previous board…</p>
      </div>
    );
  }

  if (credentials) {
    return (
      <Display
        key={credentials.deviceId}
        source={{ kind: "device", credentials }}
        from={from}
        start={start}
        onSignedOut={() => setCredentials(null)}
      />
    );
  }
  if (!pairing && me.data) {
    return (
      <Display
        key={me.data.sub}
        source={{ kind: "session", userSub: me.data.sub }}
        from={from}
        start={start}
        onSignedOut={() => void queryClient.invalidateQueries({ queryKey: ["me"] })}
      />
    );
  }
  if (!pairing && me.isLoading) {
    return (
      <div className="sb-root grid min-h-full place-items-center">
        <p style={{ color: "var(--s-fg2)" }}>Connecting…</p>
      </div>
    );
  }
  return (
    <PairingView
      onPaired={(paired) => {
        setCredentials(paired);
        setParams({}, { replace: true });
      }}
    />
  );
}

/** The Standby page: the screen inside a shell that fills the viewport. */
export function StandbyScreen() {
  return (
    <StandbyShell>
      <StandbyContent />
    </StandbyShell>
  );
}
