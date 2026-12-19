import { initialsOf, roomById, seatOf, type LobbyEmote, type LobbyRoomId } from "@plaza/contracts";
import {
  DoorOpen,
  Keyboard,
  LayoutGrid,
  Maximize2,
  MessageCircle,
  MessageSquare,
  Minimize2,
  Shirt,
  Smile,
  UsersRound,
  X,
  type LucideIcon,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { Button } from "../../components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "../../components/ui/dropdown-menu";
import { useMe } from "../../hooks/use-me";
import { unreadOf, useHostChat } from "../../host-chat";
import { cn } from "../../lib/utils";
import { clockText } from "../common/time";
import { useNow } from "../common/use-now";
import { useFocus, useStartFocus } from "../focus/use-focus";
import { appForPath, LobbyAppPanel, lobbyApp, useLobbyApps, type LobbyAppId } from "./apps";
import { AvatarCustomiser } from "./avatar-customiser";
import { createZoomStore, readZoom, stepZoom } from "./camera";
import { ChatBox } from "./chat-box";
import { MessageToast, useMessageToast } from "./dm/dm-toast";
import { messagesFromUrl } from "./dm/inbox";
import { MessagesPanel } from "./dm/messages-panel";
import { PersonCard, type CardAnchor } from "./dm/person-card";
import { EmotePicker } from "./emote-picker";
import { readFavourites, saveFavourites } from "./emotes";
import { Joystick } from "./joystick";
import { createControls, doorNear, LobbyCanvas, sitOrStand, type Spot } from "./lobby-canvas";
import { LobbyHud } from "./lobby-hud";
import { LobbyMessagingProvider } from "./lobby-messaging";
import type { SessionEvent, SessionView } from "./lobby-session";
import { ModerationPanel } from "./moderation";
import { PresenceList } from "./presence-list";
import { RoomPicker } from "./room-picker";
import { bindShortcut, boundShortcut, meaningOf, shortcut, SHORTCUTS, withKey, type ShortcutId } from "./shortcuts";
import { lobbySession, useHoldLobby, useLobbyEvents, useLobbyView, useReadingChat } from "./use-lobby-session";
import { useFullscreen } from "./use-fullscreen";
import { joystickLayout } from "./touch-layout";
import { useStageLayout } from "./use-stage-layout";

const TOAST_MS = 3_500;
/** The action bar's height plus its gap: panels, chips and the joystick stay above it. */
const BAR_SPACE = "calc(4.25rem + env(safe-area-inset-bottom))";
/** `BAR_SPACE` without the safe area, in CSS pixels, for layout maths. */
const BAR_PX = 68;
/** Shorter stages lay the zoom buttons in a row, clear of the joystick. */
const SHORT_ZOOM_HEIGHT = 440;

/** An element's width as it changes, for laying the joystick out beside the action bar. */
function useWidth(ref: RefObject<HTMLElement | null>): number {
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver(() => setWidth(Math.round(element.getBoundingClientRect().width)));
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);
  return width;
}

const INTERACTION_TEXT = {
  wave: "waved at you 👋",
  "high-five": "high-fived you 🙌",
  pat: "gave you a pat 🫶",
} as const;

const STATUS_TEXT = {
  idle: "Connecting…",
  connecting: "Connecting…",
  reconnecting: "Reconnecting…",
  refused: "You can't join the lobby.",
  open: "",
} as const;

const DOOR_REFUSED = {
  full: (room: string) => `${room} is full right now.`,
  far: () => "Step right up to the door first.",
  timeout: () => "The door didn't open. Try again.",
} as const;

/** What the side panel (wide) or sheet (phone) shows. One at a time. */
export type Panel =
  | { kind: "chat" }
  | { kind: "people" }
  | { kind: "rooms" }
  | { kind: "look" }
  | { kind: "messages"; with: string | null }
  | { kind: "app"; app: LobbyAppId; path?: string };

const PANEL_TITLE: Record<Exclude<Panel["kind"], "app">, string> = {
  chat: "Chat",
  people: "People",
  rooms: "Rooms",
  look: "Look and settings",
  messages: "Messages",
};

const samePanel = (a: Panel | null, b: Panel) =>
  a !== null && a.kind === b.kind && (a.kind !== "app" || (b.kind === "app" && a.app === b.app));

/** The key of a shortcut as a small badge on a button, for keyboards only. */
function KeyHint({ id, show }: { id: ShortcutId; show: boolean }) {
  if (!show) return null;
  return (
    <kbd
      aria-hidden
      className="pointer-events-none absolute -bottom-1 left-1/2 -translate-x-1/2 rounded bg-surface-1 px-1 text-[10px] leading-3.5 font-medium text-tertiary shadow-overlay-100"
    >
      {shortcut(id).label}
    </kbd>
  );
}

function BarButton({
  label,
  icon: Icon,
  active,
  badge,
  keyId,
  hints,
  onClick,
  ...rest
}: {
  label: string;
  icon: LucideIcon;
  active?: boolean;
  badge?: number;
  keyId?: ShortcutId;
  /** Show the shortcut key (a keyboard is at hand). */
  hints: boolean;
  onClick?: () => void;
  "aria-haspopup"?: "menu" | "dialog";
  disabled?: boolean;
}) {
  return (
    <Button
      variant={active ? "secondary" : "ghost"}
      className="relative size-11 shrink-0 rounded-full p-0 max-sm:size-11 @3xl:w-auto @3xl:px-3"
      aria-label={badge ? `${label}, ${badge} unread` : label}
      aria-keyshortcuts={keyId ? shortcut(keyId).label.replace("⇧", "Shift+") : undefined}
      title={hints && keyId ? withKey(label, keyId) : label}
      aria-pressed={active}
      onClick={onClick}
      {...rest}
    >
      <Icon className="size-5" aria-hidden />
      <span className="hidden text-13 @3xl:inline">{label}</span>
      {keyId && <KeyHint id={keyId} show={hints} />}
      {badge !== undefined && badge > 0 && (
        <span
          aria-hidden
          className="absolute -top-0.5 -right-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-accent-primary px-1 text-12 font-semibold text-on-color tabular-nums"
        >
          {badge > 9 ? "9+" : badge}
        </span>
      )}
    </Button>
  );
}

function SettingsSwitch({ view }: { view: SessionView }) {
  const [failed, setFailed] = useState(false);
  const on = view.me?.stay_online ?? true;
  return (
    <label className="flex min-h-10 cursor-pointer items-start gap-3 rounded-lg bg-layer-1 p-3">
      <input
        type="checkbox"
        role="switch"
        className="mt-0.5 size-5 shrink-0 accent-[var(--background-color-accent-primary)]"
        checked={on}
        disabled={!view.me}
        onChange={(event) => {
          setFailed(false);
          lobbySession()
            .saveSettings({ stay_online: event.target.checked })
            .catch(() => setFailed(true));
        }}
      />
      <span className="flex flex-col gap-0.5">
        <span className="text-14 font-medium">Stay in the lobby while I'm online</span>
        <span className="text-12 text-secondary">
          {failed
            ? "That did not save. Try again."
            : "You stay in your room on every Space page, and chat keeps coming in. Off: you leave when you close the lobby."}
        </span>
      </span>
    </label>
  );
}

/** Every shortcut, from the one table that also drives the keys and the badges. */
function ShortcutSheet({ onClose }: { onClose: () => void }) {
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => close.current?.focus({ preventScroll: true }), []);
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Keyboard shortcuts"
      className="absolute inset-0 z-30 grid place-items-center bg-black/40 p-4"
      onClick={(event) => event.target === event.currentTarget && onClose()}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }}
    >
      <div className="flex max-h-full w-[min(26rem,100%)] flex-col gap-3 overflow-y-auto rounded-2xl bg-surface-1 p-4 shadow-overlay-200">
        <div className="flex items-center justify-between">
          <h2 className="text-16 font-semibold">Keyboard shortcuts</h2>
          <Button ref={close} variant="ghost" size="icon" className="size-10" aria-label="Close" onClick={onClose}>
            <X aria-hidden />
          </Button>
        </div>
        <dl className="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-2 text-14">
          <dt>
            <kbd className="rounded border px-1.5 text-12">W A S D</kbd>{" "}
            <kbd className="rounded border px-1.5 text-12">↑ ↓ ← →</kbd>
          </dt>
          <dd>Walk</dd>
          <dt>
            <kbd className="rounded border px-1.5 text-12">1 – 9</kbd>
          </dt>
          <dd>Your favourite emotes</dd>
          {SHORTCUTS.map((entry) => (
            <div key={entry.id} className="contents">
              <dt>
                <kbd className="rounded border px-1.5 text-12">{entry.label}</kbd>
              </dt>
              <dd>{entry.action}</dd>
            </div>
          ))}
        </dl>
        <p className="text-12 text-secondary">Shortcuts pause while you type.</p>
      </div>
    </div>
  );
}

type RoomViewProps = {
  view: SessionView;
  name: string;
  isAdmin: boolean;
  initialApp: LobbyAppId | null;
};

/**
 * The live room: one stage that holds everything. The canvas fills it; the chips, the action bar,
 * the joystick and the panels float over it, so full screen takes all of them along.
 */
function LobbyRoom({ view, name, isAdmin, initialApp }: RoomViewProps) {
  const session = lobbySession();
  const room = roomById(view.room);
  const stageRef = useRef<HTMLDivElement>(null);
  const layout = useStageLayout(stageRef);
  const fullscreen = useFullscreen(view.you);
  const [controls] = useState(createControls);
  const [panel, setPanel] = useState<Panel | null>(() =>
    initialApp ? { kind: "app", app: initialApp } : messagesFromUrl() ? { kind: "messages", with: null } : null,
  );
  const [docked, setDocked] = useState(false);
  const [picker, setPicker] = useState(false);
  const [appsOpen, setAppsOpen] = useState(false);
  const [help, setHelp] = useState(false);
  const [favourites, setFavourites] = useState<LobbyEmote[]>(readFavourites);
  const [toast, setToast] = useState<string | null>(null);
  const [spot, setSpot] = useState<Spot>({ nearSeat: false, area: null, door: null });
  const [interactWith, setInteractWith] = useState<{ sub: string; name: string; at: CardAnchor } | null>(null);
  const [zoom] = useState(() => createZoomStore(readZoom()));
  const barRef = useRef<HTMLElement>(null);
  const barWidth = useWidth(barRef);
  const joystick = joystickLayout({ width: layout.width, height: layout.height }, barWidth, fullscreen.on);
  const toastTimer = useRef<number | undefined>(undefined);
  const focus = useFocus();
  const startFocus = useStartFocus();
  const apps = useLobbyApps();
  const hints = !layout.coarse;
  // Direct messages are the host's (Space's Chat); without a host chat none of this shows.
  const chat = useHostChat();
  const openWith = panel?.kind === "messages" ? panel.with : null;
  const messageToast = useMessageToast(chat, openWith);
  const messagePerson = chat
    ? (sub: string) => {
        setInteractWith(null);
        messageToast.dismiss();
        setPanel({ kind: "messages", with: sub });
      }
    : null;
  useEffect(() => {
    if (!chat) return;
    return bindShortcut("messages", () =>
      setPanel((current) => (current?.kind === "messages" ? null : { kind: "messages", with: null })),
    );
  }, [chat !== null]);

  // Wide screens open with the chat docked beside the room.
  useEffect(() => {
    if (layout.side && !docked) {
      setDocked(true);
      setPanel((current) => current ?? { kind: "chat" });
    }
  }, [layout.side, docked]);
  useEffect(() => () => window.clearTimeout(toastTimer.current), []);
  useReadingChat(panel?.kind === "chat");

  const showToast = (text: string) => {
    setToast(text);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), TOAST_MS);
  };
  useLobbyEvents((event: SessionEvent) => {
    if (event.kind === "seat_taken") showToast("Someone just took that seat.");
    else if (event.kind === "door_refused") showToast(DOOR_REFUSED[event.reason](roomById(event.room).name));
    else if (event.interaction.to === session.state.current.you)
      showToast(`${event.interaction.fromName} ${INTERACTION_TEXT[event.interaction.action]}`);
  });

  const now = useNow(5_000);
  const online = view.status === "open";
  const joined = online && view.phase === "in";
  const muted = view.mutedUntil !== null && Date.parse(view.mutedUntil) > now.getTime();
  const disabled = !joined || muted;
  const statusText =
    view.phase === "full" ? "" : online ? (joined ? "" : "Joining the room…") : STATUS_TEXT[view.status];
  const me = view.people.find((person) => person.sub === view.you);
  const seat = me ? seatOf(room, me.seat) : null;
  const timerRunning = focus.data?.timer?.status === "running";
  const counts: Partial<Record<LobbyRoomId, number>> = Object.fromEntries(
    (view.directory?.rooms ?? []).map((entry) => [entry.id, entry.count]),
  );
  const onlineList = view.directory?.online ?? [];
  const division = onlineList.find((person) => person.sub === view.you)?.badge?.code ?? null;
  const publish = (data: unknown) => session.publish(data);
  const otherRoom: LobbyRoomId = view.room === "hallway" ? "lounge" : "hallway";

  const focusRoom = useCallback(() => {
    stageRef.current?.querySelector("canvas")?.focus({ preventScroll: true });
  }, []);
  /** Closes the person card and puts focus back on the room, where it was before the tap. */
  const closeCard = () => {
    setInteractWith(null);
    focusRoom();
  };
  const close = useCallback(() => {
    setPanel(null);
    focusRoom();
  }, [focusRoom]);
  const toggle = (next: Panel) => setPanel((current) => (samePanel(current, next) ? null : next));
  const openPath = useCallback((path: string) => {
    const app = appForPath(path);
    if (app) setPanel({ kind: "app", app, path });
  }, []);
  const pickRoom = (next: LobbyRoomId) => {
    session.pickRoom(next);
    if (!layout.side) setPanel(null);
  };
  const playEmote = (emote: LobbyEmote) => {
    if (disabled) return;
    publish({ kind: "emote", emote });
  };
  const openChat = () => {
    controls.keys.clear();
    setPanel({ kind: "chat" });
    // After the panel renders: the chat box is in the stage.
    requestAnimationFrame(() =>
      stageRef.current?.querySelector<HTMLInputElement>("#lobby-chat")?.focus({ preventScroll: true }),
    );
  };
  const interact = () => {
    const door = doorNear(session.state.current);
    if (door) return session.enterDoor(door.id);
    sitOrStand(session.state.current, controls, () => publish({ kind: "stand" }));
  };

  // Every shortcut runs through here; `SHORTCUTS` says which key is which.
  const actions: Record<ShortcutId, () => void> = {
    chat: openChat,
    interact,
    rooms: () => toggle({ kind: "rooms" }),
    people: () => toggle({ kind: "people" }),
    messages: () => boundShortcut("messages")?.(),
    apps: () => apps.length > 0 && setAppsOpen((open) => !open),
    look: () => toggle({ kind: "look" }),
    emotes: () => setPicker((open) => !open),
    fullscreen: () => fullscreen.toggle(),
    hallway: () => view.room !== "hallway" && pickRoom("hallway"),
    help: () => setHelp((open) => !open),
    zoomIn: () => zoom.set(stepZoom(zoom.get(), 1)),
    zoomOut: () => zoom.set(stepZoom(zoom.get(), -1)),
    zoomReset: () => zoom.set(1),
    close: () => {
      if (help) return setHelp(false);
      if (picker) return setPicker(false);
      if (interactWith) return closeCard();
      if (panel) return close();
      if (fullscreen.on) fullscreen.exit();
    },
  };
  const live = useRef({ actions, favourites, playEmote });
  live.current = { actions, favourites, playEmote };

  useEffect(() => {
    const stage = stageRef.current;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || !stage) return;
      const target = event.target as Node | null;
      // The room's keys work with focus in the stage, or nowhere in particular; a Plaza app open
      // in the panel keeps its own keys.
      const where = target instanceof Element ? target : null;
      const inStage = !where || where === document.body || stage.contains(where);
      if (!inStage || where?.closest("[data-lobby-app]")) return;
      const meaning = meaningOf(event);
      if (!meaning) return;
      if (meaning.kind === "walk") {
        event.preventDefault();
        controls.keys.add(meaning.key);
        return;
      }
      if (event.repeat) return;
      event.preventDefault();
      if (meaning.kind === "emote") {
        const emote = live.current.favourites[meaning.slot];
        if (emote) live.current.playEmote(emote);
        return;
      }
      live.current.actions[meaning.id]();
    };
    const onKeyUp = (event: KeyboardEvent) => {
      controls.keys.delete(event.key.toLowerCase());
    };
    const release = () => controls.keys.clear();
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", release);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", release);
    };
  }, [controls]);

  const panelBody = (current: Panel): ReactNode => {
    switch (current.kind) {
      case "chat":
        return (
          <ChatBox
            lines={view.lines}
            you={view.you}
            mutedUntil={view.mutedUntil}
            notice={view.notice}
            online={joined}
            autoFocus={!layout.coarse}
            onSend={(text) => publish({ kind: "chat", text })}
            onClose={close}
            className="h-full"
          />
        );
      case "people":
        return (
          <div className="flex flex-col gap-4">
            <PresenceList
              online={onlineList}
              you={view.you}
              room={view.room}
              division={division}
              canModerate={isAdmin}
              onGo={pickRoom}
            />
            {isAdmin && <ModerationPanel />}
          </div>
        );
      case "rooms":
        return <RoomPicker current={view.room} counts={counts} onPick={pickRoom} />;
      case "look":
        return view.me ? (
          <div className="flex flex-col gap-5">
            <AvatarCustomiser avatar={view.me.avatar} initials={initialsOf(name)} photoUrl={view.me.photo_url} />
            <SettingsSwitch view={view} />
          </div>
        ) : null;
      case "messages":
        return chat ? (
          <MessagesPanel
            chat={chat}
            online={onlineList}
            you={view.you}
            openWith={current.with}
            onOpen={(sub) => setPanel({ kind: "messages", with: sub })}
            blocked={muted ? `You're muted in the lobby until ${clockText(new Date(view.mutedUntil!))}.` : null}
          />
        ) : null;
      case "app":
        return null;
    }
  };

  const panelView =
    panel &&
    (panel.kind === "app" ? (
      <div data-lobby-app className="flex h-full min-h-0 flex-col">
        <LobbyAppPanel
          app={panel.app}
          path={panel.path}
          onClose={close}
          onAppChange={(app) => setPanel({ kind: "app", app })}
        />
      </div>
    ) : (
      <div className="flex h-full min-h-0 flex-col">
        {/* On a short stage the room keeps the height; the panel's button in the bar closes it. */}
        <div className={cn("flex items-center justify-between gap-2 border-b px-4 py-2", layout.short && "hidden")}>
          <h2 className="text-16 font-semibold">{PANEL_TITLE[panel.kind]}</h2>
          <Button
            variant="ghost"
            size="icon"
            className="size-10"
            aria-label="Close"
            title={hints ? withKey("Close", "close") : "Close"}
            onClick={close}
          >
            <X aria-hidden />
          </Button>
        </div>
        <div
          className={cn(
            "min-h-0 flex-1",
            panel.kind === "messages" ? "flex flex-col" : layout.short ? "p-2" : "p-4",
            panel.kind === "chat" || panel.kind === "messages" ? "flex flex-col" : "overflow-y-auto",
          )}
        >
          {panelBody(panel)}
        </div>
      </div>
    ));
  const panelLabel = panel ? (panel.kind === "app" ? lobbyApp(panel.app).label : PANEL_TITLE[panel.kind]) : "";
  const wide = panel?.kind === "app";

  return (
    <LobbyMessagingProvider value={{ onMessagePerson: messagePerson }}>
      <div
        ref={stageRef}
        data-fullscreen={fullscreen.on || undefined}
        className={cn(
          "relative isolate overflow-hidden bg-[#1c1f26] text-primary",
          fullscreen.on ? "fixed inset-0 z-40 h-dvh w-screen" : "rounded-xl",
        )}
        style={fullscreen.on ? undefined : { height: layout.fillHeight }}
      >
        <LobbyCanvas
          room={room}
          stateRef={session.state}
          controls={controls}
          counts={counts}
          onWalk={(intent, dt) => session.walk(intent, dt)}
          onSit={(seatId) => publish({ kind: "sit", seat: seatId })}
          onDoor={(door) => session.enterDoor(door.id)}
          onSpot={setSpot}
          zoom={zoom}
          onPersonTap={(sub, at) => {
            const person = session.state.current.people.get(sub)?.person;
            if (person) setInteractWith({ sub, name: person.name, at });
          }}
        />

        <LobbyHud
          room={room}
          count={view.people.length}
          online={joined}
          muted={muted}
          seated={seat !== null}
          nearSeat={spot.nearSeat}
          door={spot.door}
          area={spot.area}
          link={view.link}
          hints={hints}
          bottom={BAR_SPACE}
          clearLeft={layout.coarse ? joystick.clearLeft : "0.75rem"}
          zoom={zoom}
          zoomDirection={layout.height > 0 && layout.height < SHORT_ZOOM_HEIGHT ? "row" : "column"}
          toast={toast ?? (statusText || null)}
          focusOffer={
            seat?.kind === "desk" && focus.data && !timerRunning
              ? { pending: startFocus.isPending, onStart: () => startFocus.mutate(null) }
              : null
          }
          todayBlocks={focus.data?.today.blocks ?? null}
          interactWith={null}
          onCloseInteract={() => setInteractWith(null)}
          onInteract={(action) => {
            if (interactWith) publish({ kind: "interact", to: interactWith.sub, action });
            setInteractWith(null);
          }}
          onSitOrStand={interact}
          onOpenLink={openPath}
        />

        {interactWith && (
          <PersonCard
            sub={interactWith.sub}
            name={interactWith.name}
            person={onlineList.find((person) => person.sub === interactWith.sub) ?? null}
            at={interactWith.at}
            bottomInset={BAR_PX}
            canInteract={!disabled}
            onInteract={(action) => {
              publish({ kind: "interact", to: interactWith.sub, action });
              closeCard();
            }}
            onClose={closeCard}
          />
        )}
        {/* On a phone the Messages sheet already lists it, and the toast would cover the sheet's header. */}
        {messageToast.toast && !(panel?.kind === "messages" && !layout.side) && (
          <MessageToast
            message={messageToast.toast}
            online={onlineList.find((person) => person.sub === messageToast.toast?.sub) ?? null}
            onOpen={() => messagePerson?.(messageToast.toast!.sub)}
            onDismiss={messageToast.dismiss}
          />
        )}

        {layout.coarse && <Joystick joy={controls.joy} layout={joystick} />}

        {view.phase === "full" && (
          <div className="absolute inset-0 z-10 grid place-items-center bg-surface-1/90 p-6 text-center" role="status">
            <div className="flex flex-col items-center gap-3">
              <p className="text-16 font-semibold">{room.name} is full right now.</p>
              <Button className="h-11" onClick={() => session.pickRoom(otherRoom)}>
                Go to the {roomById(otherRoom).name}
              </Button>
            </div>
          </div>
        )}

        {/* Walking through a door: the room fades out until the next one arrives. */}
        <div
          aria-hidden
          className={cn(
            "pointer-events-none absolute inset-0 z-10 bg-[#1c1f26] transition-opacity duration-200 motion-reduce:transition-none",
            view.travelling ? "opacity-100" : "opacity-0",
          )}
        />

        {panelView &&
          (layout.side ? (
            <aside
              aria-label={panelLabel}
              className={cn(
                "absolute top-2 right-2 z-20 flex flex-col overflow-hidden rounded-2xl bg-surface-1 shadow-overlay-200",
                wide ? "w-[min(30rem,48%)]" : "w-[min(22rem,42%)]",
              )}
              style={{ bottom: BAR_SPACE }}
            >
              {panelView}
            </aside>
          ) : (
            // A sheet over the room, above the action bar, so the other panels stay one tap away.
            <div
              role="dialog"
              aria-modal="false"
              aria-label={panelLabel}
              className={cn(
                "absolute inset-x-2 z-20 flex flex-col overflow-hidden rounded-2xl bg-surface-1 shadow-overlay-200",
                wide || layout.short || panel?.kind === "look" || panel?.kind === "messages"
                  ? "top-2"
                  : "max-h-[70%] min-h-[45%]",
              )}
              style={{ bottom: BAR_SPACE }}
            >
              {panelView}
            </div>
          ))}

        {picker && (
          <div className="absolute left-1/2 z-20 -translate-x-1/2" style={{ bottom: BAR_SPACE }}>
            <EmotePicker
              favourites={favourites}
              disabled={disabled}
              keyboard={!layout.coarse}
              onPlay={(emote) => {
                playEmote(emote);
                setPicker(false);
                focusRoom();
              }}
              onFavourites={(next) => {
                setFavourites(next);
                saveFavourites(next);
              }}
              onClose={() => {
                setPicker(false);
                focusRoom();
              }}
            />
          </div>
        )}

        {help && <ShortcutSheet onClose={() => setHelp(false)} />}

        <div
          className={cn(
            "@container pointer-events-none absolute inset-x-0 bottom-0 z-20 flex px-2",
            layout.coarse && joystick.barAlign === "end" ? "justify-end" : "justify-center",
          )}
          style={{ paddingBottom: "max(0.5rem, env(safe-area-inset-bottom))" }}
        >
          <nav
            ref={barRef}
            aria-label="Lobby actions"
            className="pointer-events-auto flex max-w-full items-center gap-1 overflow-x-auto rounded-full bg-surface-1/90 px-1.5 py-1 shadow-overlay-200"
          >
            <BarButton
              label="Chat"
              icon={MessageCircle}
              keyId="chat"
              hints={hints}
              active={panel?.kind === "chat"}
              badge={panel?.kind === "chat" ? 0 : view.unread}
              aria-haspopup="dialog"
              onClick={() => (panel?.kind === "chat" ? close() : openChat())}
            />
            {chat && (
              <BarButton
                label="Messages"
                icon={MessageSquare}
                keyId="messages"
                hints={hints}
                active={panel?.kind === "messages"}
                badge={unreadOf(chat)}
                aria-haspopup="dialog"
                onClick={() => toggle({ kind: "messages", with: null })}
              />
            )}
            <BarButton
              label="Emote"
              icon={Smile}
              keyId="emotes"
              hints={hints}
              active={picker}
              aria-haspopup="dialog"
              onClick={() => setPicker(!picker)}
            />
            <BarButton
              label="Rooms"
              icon={DoorOpen}
              keyId="rooms"
              hints={hints}
              active={panel?.kind === "rooms"}
              aria-haspopup="dialog"
              onClick={() => toggle({ kind: "rooms" })}
            />
            <BarButton
              label="People"
              icon={UsersRound}
              keyId="people"
              hints={hints}
              active={panel?.kind === "people"}
              aria-haspopup="dialog"
              onClick={() => toggle({ kind: "people" })}
            />
            {apps.length > 0 && (
              <DropdownMenu open={appsOpen} onOpenChange={setAppsOpen}>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant={panel?.kind === "app" ? "secondary" : "ghost"}
                    className="relative size-11 shrink-0 rounded-full p-0 max-sm:size-11 @3xl:w-auto @3xl:px-3"
                    aria-label="Apps"
                    aria-keyshortcuts="Shift+A"
                    title={hints ? withKey("Apps", "apps") : "Apps"}
                  >
                    <LayoutGrid className="size-5" aria-hidden />
                    <span className="hidden text-13 @3xl:inline">Apps</span>
                    <KeyHint id="apps" show={hints} />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent side="top" align="center" className="min-w-48">
                  <DropdownMenuLabel>Open in the lobby</DropdownMenuLabel>
                  {apps.map((app) => (
                    <DropdownMenuItem
                      key={app.id}
                      className="min-h-11"
                      onSelect={() => setPanel({ kind: "app", app: app.id })}
                    >
                      <app.icon aria-hidden />
                      {app.label}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            )}
            <BarButton
              label="Look"
              icon={Shirt}
              keyId="look"
              hints={hints}
              active={panel?.kind === "look"}
              aria-haspopup="dialog"
              onClick={() => toggle({ kind: "look" })}
            />
            <span className="mx-0.5 h-6 w-px shrink-0 bg-border-subtle" aria-hidden />
            {hints && (
              <BarButton
                label="Keyboard shortcuts"
                icon={Keyboard}
                keyId="help"
                hints={hints}
                active={help}
                aria-haspopup="dialog"
                onClick={() => setHelp(!help)}
              />
            )}
            <BarButton
              label={fullscreen.on ? "Exit full screen" : "Full screen"}
              icon={fullscreen.on ? Minimize2 : Maximize2}
              keyId="fullscreen"
              hints={hints}
              active={fullscreen.on}
              onClick={fullscreen.toggle}
            />
          </nav>
        </div>
      </div>
    </LobbyMessagingProvider>
  );
}

function KickedNotice({ until }: { until: string }) {
  return (
    <p className="rounded-xl bg-layer-1 p-5 text-14" role="status">
      You were removed from the lobby until {clockText(new Date(until))}.
    </p>
  );
}

/** `?app=radio` opens that app's panel on arrival, for links into the lobby. */
function initialAppFromUrl(): LobbyAppId | null {
  if (typeof window === "undefined") return null;
  const value = new URLSearchParams(window.location.search).get("app");
  return value ? appForPath(`/${value}`) : null;
}

export function LobbyPage() {
  const me = useMe();
  useHoldLobby("page");
  const view = useLobbyView();
  const [initialApp] = useState(initialAppFromUrl);

  const kicked = view.phase === "kicked" && view.kickedUntil;

  return (
    <section className="flex flex-col gap-3">
      {/* A phone on its side has no height to spare: the room takes it all. */}
      <header className="flex items-center gap-3 [@media(max-height:500px)]:hidden">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-accent-primary/10 text-accent-primary">
          <UsersRound className="size-5" aria-hidden />
        </span>
        <div className="min-w-0">
          <h1 className="text-20 font-semibold tracking-tight">Lobby</h1>
          <p className="truncate text-13 text-secondary">Hang out, sit down and focus together, or grab a coffee.</p>
        </div>
      </header>
      {!me.data || !view.me ? (
        me.isError || view.meError ? (
          <p className="text-14 text-danger-primary" role="status">
            The lobby did not load.
          </p>
        ) : (
          <p className="text-14 text-secondary" role="status">
            Connecting…
          </p>
        )
      ) : kicked ? (
        <KickedNotice until={view.kickedUntil!} />
      ) : (
        <LobbyRoom view={view} name={me.data.name} isAdmin={me.data.role === "admin"} initialApp={initialApp} />
      )}
    </section>
  );
}
