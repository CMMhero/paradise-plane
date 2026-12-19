import { EMOTE_GLYPH, initialsOf, LobbyEmote, roomById, seatOf, type LobbyRoomId } from "@plaza/contracts";
import {
  DoorOpen,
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
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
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
import { ChatBox } from "./chat-box";
import { MessageToast, useMessageToast } from "./dm/dm-toast";
import { messagesFromUrl } from "./dm/inbox";
import { MessagesPanel } from "./dm/messages-panel";
import { PersonCard } from "./dm/person-card";
import { Joystick } from "./joystick";
import { createControls, LobbyCanvas, sitOrStand, type Spot } from "./lobby-canvas";
import { EMOTE_LABEL, LobbyHud } from "./lobby-hud";
import type { SessionEvent, SessionView } from "./lobby-session";
import { ModerationPanel } from "./moderation";
import { PresenceList } from "./presence-list";
import { RoomPicker } from "./room-picker";
import { lobbySession, useHoldLobby, useLobbyEvents, useLobbyView, useReadingChat } from "./use-lobby-session";
import { useFullscreen } from "./use-fullscreen";
import { useStageLayout } from "./use-stage-layout";

const TOAST_MS = 3_500;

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

function BarButton({
  label,
  icon: Icon,
  active,
  badge,
  onClick,
  ...rest
}: {
  label: string;
  icon: LucideIcon;
  active?: boolean;
  badge?: number;
  onClick?: () => void;
  "aria-haspopup"?: "menu" | "dialog";
  disabled?: boolean;
}) {
  return (
    <Button
      variant={active ? "secondary" : "ghost"}
      className="relative size-10 shrink-0 rounded-full p-0 @3xl:w-auto @3xl:px-3"
      aria-label={badge ? `${label}, ${badge} unread` : label}
      aria-pressed={active}
      onClick={onClick}
      {...rest}
    >
      <Icon className="size-5" aria-hidden />
      <span className="hidden text-13 @3xl:inline">{label}</span>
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

type RoomViewProps = {
  view: SessionView;
  name: string;
  isAdmin: boolean;
  initialApp: LobbyAppId | null;
};

/** The live room: the stage (canvas, HUD, action bar) and the panel beside or over it. */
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
  const [tray, setTray] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [spot, setSpot] = useState<Spot>({ nearSeat: false, area: null });
  const [interactWith, setInteractWith] = useState<{ sub: string; name: string; at: { x: number; y: number } } | null>(
    null,
  );
  const toastTimer = useRef<number | undefined>(undefined);
  const focus = useFocus();
  const startFocus = useStartFocus();
  const apps = useLobbyApps();
  const chat = useHostChat();
  const openWith = panel?.kind === "messages" ? panel.with : null;
  const messageToast = useMessageToast(chat, openWith);
  const messagePerson = chat
    ? (sub: string) => {
        setInteractWith(null);
        messageToast.dismiss();
        setPanel({ kind: "messages", with: sub });
      }
    : undefined;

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
    else if (event.interaction.to === session.state.current.you)
      showToast(`${event.interaction.fromName} ${INTERACTION_TEXT[event.interaction.action]}`);
  });

  const toggle = (next: Panel) => setPanel((current) => (samePanel(current, next) ? null : next));
  const openPath = useCallback((path: string) => {
    const app = appForPath(path);
    if (app) setPanel({ kind: "app", app, path });
  }, []);
  const close = useCallback(() => setPanel(null), []);

  // Esc closes the open panel first, then leaves full screen.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (panel && !layout.side) return setPanel(null);
      if (fullscreen.on) fullscreen.exit();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [panel, layout.side, fullscreen]);

  const now = useNow(5_000);
  const online = view.status === "open";
  const joined = online && view.phase === "in";
  const muted = view.mutedUntil !== null && Date.parse(view.mutedUntil) > now.getTime();
  const statusText =
    view.phase === "full" ? "" : online ? (joined ? "" : "Joining the room…") : STATUS_TEXT[view.status];
  const me = view.people.find((person) => person.sub === view.you);
  const seat = me ? seatOf(room, me.seat) : null;
  const timerRunning = focus.data?.timer?.status === "running";
  const counts = Object.fromEntries((view.directory?.rooms ?? []).map((entry) => [entry.id, entry.count]));
  const onlineList = view.directory?.online ?? [];
  const division = onlineList.find((person) => person.sub === view.you)?.badge?.code ?? null;
  const publish = (data: unknown) => session.publish(data);
  const pickRoom = (next: LobbyRoomId) => {
    session.pickRoom(next);
    if (!layout.side) setPanel(null);
  };
  const otherRoom: LobbyRoomId = view.room === "lounge" ? "cafe" : "lounge";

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
              onMessagePerson={messagePerson}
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
      <LobbyAppPanel
        app={panel.app}
        path={panel.path}
        onClose={close}
        onAppChange={(app) => setPanel({ kind: "app", app })}
      />
    ) : (
      <div className="flex h-full min-h-0 flex-col">
        <div className="flex items-center justify-between gap-2 border-b px-4 py-2">
          <h2 className="text-16 font-semibold">{PANEL_TITLE[panel.kind]}</h2>
          <Button variant="ghost" size="icon" className="size-10" aria-label="Close" onClick={close}>
            <X aria-hidden />
          </Button>
        </div>
        <div
          className={cn(
            "min-h-0 flex-1",
            panel.kind === "messages"
              ? "flex flex-col"
              : panel.kind === "chat"
                ? "flex flex-col p-4"
                : "overflow-y-auto p-4",
          )}
        >
          {panelBody(panel)}
        </div>
      </div>
    ));

  const disabled = !joined || muted;
  const panelLabel = panel ? (panel.kind === "app" ? lobbyApp(panel.app).label : PANEL_TITLE[panel.kind]) : "";
  const appButtonActive = panel?.kind === "app";

  return (
    <div
      ref={stageRef}
      data-fullscreen={fullscreen.on || undefined}
      className={cn(
        "relative flex overflow-hidden border bg-surface-1 text-primary",
        fullscreen.on ? "fixed inset-0 z-40 h-dvh w-screen rounded-none border-0" : "rounded-xl",
      )}
      style={fullscreen.on ? undefined : { height: layout.fillHeight }}
    >
      <div className="relative flex min-w-0 flex-1 flex-col">
        <div className="relative min-h-0 flex-1 bg-[#1c1f26]">
          <LobbyCanvas
            room={room}
            stateRef={session.state}
            controls={controls}
            canMove={joined}
            onMove={(x, y) => publish({ kind: "move", x, y })}
            onSit={(seatId) => publish({ kind: "sit", seat: seatId })}
            onStand={() => publish({ kind: "stand" })}
            onSpot={setSpot}
            onPersonTap={(sub, at) => {
              const person = session.state.current.people.get(sub)?.person;
              if (person) setInteractWith({ sub, name: person.name, at });
            }}
          />
          {layout.coarse && <Joystick joy={controls.joy} />}
          <LobbyHud
            room={room}
            count={view.people.length}
            online={joined}
            muted={muted}
            seated={seat !== null}
            nearSeat={spot.nearSeat}
            area={spot.area}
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
            onSitOrStand={() => sitOrStand(session.state.current, controls, () => publish({ kind: "stand" }))}
            onOpenLink={openPath}
          />
          {interactWith && (
            <PersonCard
              sub={interactWith.sub}
              name={interactWith.name}
              person={onlineList.find((person) => person.sub === interactWith.sub) ?? null}
              at={interactWith.at}
              canInteract={joined && !muted}
              onInteract={(action) => {
                publish({ kind: "interact", to: interactWith.sub, action });
                setInteractWith(null);
              }}
              onMessagePerson={messagePerson}
              onClose={() => setInteractWith(null)}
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
          {view.phase === "full" && (
            <div className="absolute inset-0 grid place-items-center bg-surface-1/90 p-6 text-center" role="status">
              <div className="flex flex-col items-center gap-3">
                <p className="text-16 font-semibold">{room.name} is full right now.</p>
                <Button className="h-10" onClick={() => session.pickRoom(otherRoom)}>
                  Go to the {roomById(otherRoom).name}
                </Button>
              </div>
            </div>
          )}
          {panelView && !layout.side && (
            // Over the room but above the action bar, so the other panels stay one tap away.
            <div
              role="dialog"
              aria-modal="false"
              aria-label={panelLabel}
              className={cn(
                "absolute inset-x-0 bottom-0 z-10 flex flex-col rounded-t-2xl border-t bg-surface-1 shadow-overlay-200",
                panel?.kind === "app" || panel?.kind === "look" || panel?.kind === "messages"
                  ? "top-4"
                  : "max-h-[75%] min-h-[50%]",
              )}
            >
              <span aria-hidden className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-layer-2" />
              {panelView}
            </div>
          )}
          {tray && (
            <div
              role="group"
              aria-label="Emotes"
              className="absolute bottom-2 left-1/2 flex -translate-x-1/2 gap-1 rounded-full bg-surface-1/95 p-1 shadow-overlay-100"
            >
              {LobbyEmote.options.map((emote) => (
                <Button
                  key={emote}
                  variant="ghost"
                  className="size-10 rounded-full p-0 text-20"
                  disabled={disabled}
                  aria-label={EMOTE_LABEL[emote]}
                  onClick={() => {
                    publish({ kind: "emote", emote });
                    setTray(false);
                  }}
                >
                  <span aria-hidden>{EMOTE_GLYPH[emote]}</span>
                </Button>
              ))}
            </div>
          )}
        </div>

        <nav
          aria-label="Lobby actions"
          className="@container flex items-center justify-center gap-1 border-t bg-surface-1 px-2 py-1.5"
          style={{ paddingBottom: fullscreen.on ? "max(0.375rem, env(safe-area-inset-bottom))" : undefined }}
        >
          <BarButton
            label="Chat"
            icon={MessageCircle}
            active={panel?.kind === "chat"}
            badge={panel?.kind === "chat" ? 0 : view.unread}
            aria-haspopup="dialog"
            onClick={() => toggle({ kind: "chat" })}
          />
          {chat && (
            <BarButton
              label="Messages"
              icon={MessageSquare}
              active={panel?.kind === "messages"}
              badge={unreadOf(chat)}
              aria-haspopup="dialog"
              onClick={() => toggle({ kind: "messages", with: null })}
            />
          )}
          <BarButton label="Emote" icon={Smile} active={tray} disabled={disabled} onClick={() => setTray(!tray)} />
          <span className="mx-1 h-6 w-px bg-border-subtle" aria-hidden />
          <BarButton
            label="Rooms"
            icon={DoorOpen}
            active={panel?.kind === "rooms"}
            aria-haspopup="dialog"
            onClick={() => toggle({ kind: "rooms" })}
          />
          <BarButton
            label="People"
            icon={UsersRound}
            active={panel?.kind === "people"}
            aria-haspopup="dialog"
            onClick={() => toggle({ kind: "people" })}
          />
          {apps.length > 0 && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant={appButtonActive ? "secondary" : "ghost"}
                  className="size-10 shrink-0 rounded-full p-0 @3xl:w-auto @3xl:px-3"
                  aria-label="Apps"
                >
                  <LayoutGrid className="size-5" aria-hidden />
                  <span className="hidden text-13 @3xl:inline">Apps</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent side="top" align="center" className="min-w-48">
                <DropdownMenuLabel>Open in the lobby</DropdownMenuLabel>
                {apps.map((app) => (
                  <DropdownMenuItem
                    key={app.id}
                    className="min-h-10"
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
            active={panel?.kind === "look"}
            aria-haspopup="dialog"
            onClick={() => toggle({ kind: "look" })}
          />
          <span className="mx-1 h-6 w-px bg-border-subtle" aria-hidden />
          <BarButton
            label={fullscreen.on ? "Exit full screen" : "Full screen"}
            icon={fullscreen.on ? Minimize2 : Maximize2}
            active={fullscreen.on}
            onClick={fullscreen.toggle}
          />
        </nav>
      </div>

      {panelView && layout.side && (
        <aside
          aria-label={panelLabel}
          className={cn(
            "flex min-h-0 shrink-0 flex-col border-l bg-surface-1",
            panel?.kind === "app" ? "w-[min(30rem,48%)]" : "w-[min(22rem,42%)]",
          )}
        >
          {panelView}
        </aside>
      )}
    </div>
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
      <header className="flex items-center gap-3">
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
