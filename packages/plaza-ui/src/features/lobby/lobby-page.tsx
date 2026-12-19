import {
  initialsOf,
  LOBBY_CHANNEL,
  LobbyDirectoryEvent,
  LobbyRoomId,
  LobbyServerEvent,
  roomById,
  roomChannel,
  seatOf,
  type LobbyAvatar,
  type LobbyInteraction,
  type LobbyOnline,
  type LobbyPerson,
  type LobbyRoomDef,
} from "@plaza/contracts";
import { useQueryClient } from "@tanstack/react-query";
import { MessageCircle, Shirt, UsersRound, DoorOpen } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Button } from "../../components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "../../components/ui/sheet";
import { useMe } from "../../hooks/use-me";
import { useChannel } from "../../lib/realtime-context";
import { clockText } from "../common/time";
import { useNow } from "../common/use-now";
import { useFocus, useStartFocus } from "../focus/use-focus";
import { AvatarCustomiser } from "./avatar-customiser";
import { CHAT_LOG_LINES, ChatBox, type ChatNotice } from "./chat-box";
import { Joystick } from "./joystick";
import { createControls, LobbyCanvas, sitOrStand, type Spot } from "./lobby-canvas";
import { LobbyHud } from "./lobby-hud";
import { applyEvent, createLobbyState, rosterOf, type ChatLine, type Interaction } from "./lobby-state";
import { ModerationPanel } from "./moderation";
import { PresenceList } from "./presence-list";
import { RoomPicker } from "./room-picker";
import { LOBBY_ME_KEY, useLobbyMe } from "./use-lobby";

const FLUSH_MS = 120;
const NOTICE_MS = 4_000;
const TOAST_MS = 3_500;
const ROOM_KEY = "plaza-lobby-room";

const INTERACTION_TEXT: Record<LobbyInteraction, string> = {
  wave: "waved at you 👋",
  "high-five": "high-fived you 🙌",
  pat: "gave you a pat 🫶",
};

function useMedia(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const list = window.matchMedia(query);
      list.addEventListener("change", onChange);
      return () => list.removeEventListener("change", onChange);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

/** The last room picked on this browser. A convenience only: storage may be blocked. */
function savedRoom(): LobbyRoomId {
  try {
    const parsed = LobbyRoomId.safeParse(window.localStorage.getItem(ROOM_KEY));
    return parsed.success ? parsed.data : "lounge";
  } catch {
    return "lounge";
  }
}
function saveRoom(room: LobbyRoomId) {
  try {
    window.localStorage.setItem(ROOM_KEY, room);
  } catch {
    // Only a convenience.
  }
}

function KickedNotice({ until }: { until: string }) {
  return (
    <p className="rounded-xl border bg-layer-1 p-5 text-14" role="status">
      You were removed from the lobby until {clockText(new Date(until))}.
    </p>
  );
}

const STATUS_TEXT = {
  idle: "Connecting…",
  connecting: "Connecting…",
  reconnecting: "Reconnecting…",
  refused: "You can't join the lobby.",
  open: "",
} as const;

type Panel = "chat" | "people" | "rooms" | "look";
const PANELS: { id: Panel; label: string; icon: ReactNode }[] = [
  { id: "chat", label: "Chat", icon: <MessageCircle aria-hidden /> },
  { id: "people", label: "Online", icon: <UsersRound aria-hidden /> },
  { id: "rooms", label: "Rooms", icon: <DoorOpen aria-hidden /> },
  { id: "look", label: "Look", icon: <Shirt aria-hidden /> },
];

type RoomProps = {
  room: LobbyRoomDef;
  name: string;
  isAdmin: boolean;
  avatar: LobbyAvatar;
  directory: LobbyDirectoryEvent | null;
  onKicked: (until: string | null) => void;
  onPickRoom: (room: LobbyRoomId) => void;
};

/** One live room. It subscribes while mounted; the page remounts it to switch rooms. */
function LobbyRoom({ room, name, isAdmin, avatar, directory, onKicked, onPickRoom }: RoomProps) {
  const wide = useMedia("(min-width: 1024px)");
  const coarse = useMedia("(pointer: coarse)");
  const stateRef = useRef(createLobbyState(room));
  const [controls] = useState(createControls);
  const [people, setPeople] = useState<LobbyPerson[]>([]);
  const [you, setYou] = useState<string | null>(null);
  const [mutedUntil, setMutedUntil] = useState<string | null>(null);
  const [lines, setLines] = useState<ChatLine[]>([]);
  const [unread, setUnread] = useState(0);
  const [notice, setNotice] = useState<ChatNotice>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [full, setFull] = useState(false);
  const [spot, setSpot] = useState<Spot>({ nearSeat: false, area: null });
  const [panel, setPanel] = useState<Panel | null>(null);
  const [interactWith, setInteractWith] = useState<{ sub: string; name: string; at: { x: number; y: number } } | null>(
    null,
  );
  const flushTimer = useRef<number | undefined>(undefined);
  const noticeTimer = useRef<number | undefined>(undefined);
  const toastTimer = useRef<number | undefined>(undefined);
  const focus = useFocus();
  const startFocus = useStartFocus();

  useEffect(
    () => () => {
      window.clearTimeout(flushTimer.current);
      window.clearTimeout(noticeTimer.current);
      window.clearTimeout(toastTimer.current);
    },
    [],
  );

  const flush = () => {
    if (flushTimer.current !== undefined) return;
    flushTimer.current = window.setTimeout(() => {
      flushTimer.current = undefined;
      const state = stateRef.current;
      setPeople(rosterOf(state));
      setYou(state.you);
      setMutedUntil(state.mutedUntil);
    }, FLUSH_MS);
  };
  const showNotice = (next: ChatNotice) => {
    setNotice(next);
    window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => setNotice(null), NOTICE_MS);
  };
  const showToast = (text: string) => {
    setToast(text);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), TOAST_MS);
  };
  const onInteraction = (interaction: Interaction) => {
    if (interaction.to === stateRef.current.you)
      showToast(`${interaction.fromName} ${INTERACTION_TEXT[interaction.action]}`);
  };

  const { status, publish } = useChannel(roomChannel(room.id), (message) => {
    switch (message.type) {
      case "event": {
        const parsed = LobbyServerEvent.safeParse(message.data);
        if (!parsed.success) return;
        const change = applyEvent(stateRef.current, parsed.data, Date.now());
        if (change === "roster" || change === "muted") flush();
        else if (typeof change === "object" && "chat" in change) {
          setLines((previous) => [...previous, change.chat].slice(-CHAT_LOG_LINES));
          setUnread((count) => count + 1);
        } else if (typeof change === "object" && "seatTaken" in change) showToast("Someone just took that seat.");
        else if (typeof change === "object" && "interaction" in change) onInteraction(change.interaction);
        return;
      }
      case "unsubscribed":
        if (message.reason === "kicked") onKicked(message.until);
        if (message.reason === "too_many") setFull(true);
        return;
      case "error":
        if (message.code === "rate_limited") showNotice("rate_limited");
        else if (message.code === "read_only") showNotice("read_only");
        else if (message.code === "muted") {
          stateRef.current.mutedUntil = message.until;
          flush();
        }
        return;
      case "subscribed":
        setFull(false);
        return;
    }
  });

  const now = useNow(5_000);
  const online = status === "open";
  const joined = online && you !== null;
  const muted = mutedUntil !== null && Date.parse(mutedUntil) > now.getTime();
  const statusText = full ? "" : online ? (joined ? "" : "Joining the room…") : STATUS_TEXT[status];
  const me = people.find((person) => person.sub === you);
  const seat = me ? seatOf(room, me.seat) : null;
  const timerRunning = focus.data?.timer?.status === "running";
  const counts = Object.fromEntries((directory?.rooms ?? []).map((entry) => [entry.id, entry.count]));
  const onlineList: LobbyOnline[] = directory?.online ?? [];
  const division = onlineList.find((person) => person.sub === you)?.badge?.code ?? null;
  const showPanel = (id: Panel) => {
    if (id === "chat") setUnread(0);
    setPanel(id);
  };

  const panels: Record<Panel, ReactNode> = {
    chat: (
      <ChatBox
        lines={lines}
        mutedUntil={mutedUntil}
        notice={notice}
        online={joined}
        onSend={(text) => publish({ kind: "chat", text })}
      />
    ),
    people: (
      <PresenceList
        online={onlineList}
        you={you}
        room={room.id}
        division={division}
        canModerate={isAdmin}
        onGo={onPickRoom}
      />
    ),
    rooms: <RoomPicker current={room.id} counts={counts} onPick={onPickRoom} />,
    look: <AvatarCustomiser avatar={avatar} initials={initialsOf(name)} />,
  };

  const stage = (
    <div className="relative overflow-hidden rounded-xl border bg-layer-1">
      <LobbyCanvas
        room={room}
        stateRef={stateRef}
        controls={controls}
        canMove={joined}
        onMove={(x, y) => publish({ kind: "move", x, y })}
        onSit={(seatId) => publish({ kind: "sit", seat: seatId })}
        onStand={() => publish({ kind: "stand" })}
        onSpot={setSpot}
        onPersonTap={(sub, at) => {
          const person = stateRef.current.people.get(sub)?.person;
          if (person) setInteractWith({ sub, name: person.name, at });
        }}
      />
      {coarse && <Joystick joy={controls.joy} />}
      <LobbyHud
        room={room}
        count={people.length}
        sub={you ?? ""}
        online={joined}
        muted={muted}
        seated={seat !== null}
        nearSeat={spot.nearSeat}
        area={spot.area}
        toast={toast}
        focusOffer={
          seat?.kind === "desk" && focus.data && !timerRunning
            ? { pending: startFocus.isPending, onStart: () => startFocus.mutate(null) }
            : null
        }
        todayBlocks={focus.data?.today.blocks ?? null}
        interactWith={interactWith}
        onCloseInteract={() => setInteractWith(null)}
        onInteract={(action) => {
          if (interactWith) publish({ kind: "interact", to: interactWith.sub, action });
          setInteractWith(null);
        }}
        onSitOrStand={() => sitOrStand(stateRef.current, controls, () => publish({ kind: "stand" }))}
        onEmote={(emote) => publish({ kind: "emote", emote })}
      />
      {full && (
        <div className="absolute inset-0 grid place-items-center bg-surface-1/90 p-6 text-center" role="status">
          <div className="flex flex-col items-center gap-3">
            <p className="text-16 font-semibold">{room.name} is full right now.</p>
            <Button onClick={() => onPickRoom(room.id === "lounge" ? "cafe" : "lounge")}>
              Go to the {room.id === "lounge" ? "Cafe" : "Lounge"}
            </Button>
          </div>
        </div>
      )}
    </div>
  );

  if (wide) {
    return (
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex flex-col gap-3">
          <p className="min-h-5 text-14 text-secondary" role="status">
            {statusText}
          </p>
          {stage}
          {panels.rooms}
        </div>
        <div className="flex flex-col gap-6">
          {panels.chat}
          {panels.people}
          {panels.look}
          {isAdmin && <ModerationPanel />}
        </div>
      </div>
    );
  }

  const open = PANELS.find((candidate) => candidate.id === panel);
  return (
    <div className="flex flex-col gap-3">
      {statusText && (
        <p className="text-14 text-secondary" role="status">
          {statusText}
        </p>
      )}
      {stage}
      <nav aria-label="Lobby panels" className="grid grid-cols-4 gap-2">
        {PANELS.map((item) => (
          <Button
            key={item.id}
            variant="outline"
            className="relative h-14 flex-col gap-1 text-12"
            aria-haspopup="dialog"
            onClick={() => showPanel(item.id)}
          >
            {item.icon}
            {item.label}
            {item.id === "chat" && unread > 0 && (
              <span className="absolute top-1.5 right-1.5 grid size-5 place-items-center rounded-full bg-accent-primary text-12 text-on-color">
                {unread > 9 ? "9+" : unread}
                <span className="sr-only"> unread</span>
              </span>
            )}
          </Button>
        ))}
      </nav>
      {isAdmin && <ModerationPanel />}
      <Sheet
        open={panel !== null}
        onOpenChange={(next) => {
          if (!next) setPanel(null);
          if (!next && panel === "chat") setUnread(0);
        }}
      >
        <SheetContent side="bottom" className="max-h-[85svh] overflow-y-auto rounded-t-2xl p-3 pt-10">
          <SheetHeader className="sr-only">
            <SheetTitle>{open?.label ?? "Lobby"}</SheetTitle>
            <SheetDescription>{room.name}</SheetDescription>
          </SheetHeader>
          {panel && panels[panel]}
        </SheetContent>
      </Sheet>
    </div>
  );
}

/** Subscribes to the directory (room counts and who is online) while the lobby is open. */
function useDirectory(): LobbyDirectoryEvent | null {
  const [directory, setDirectory] = useState<LobbyDirectoryEvent | null>(null);
  useChannel(LOBBY_CHANNEL, (message) => {
    if (message.type !== "event") return;
    const parsed = LobbyDirectoryEvent.safeParse(message.data);
    if (parsed.success) setDirectory(parsed.data);
  });
  return directory;
}

function Lobby(props: Omit<RoomProps, "room" | "directory" | "onPickRoom">) {
  const [roomId, setRoomId] = useState<LobbyRoomId>(savedRoom);
  const directory = useDirectory();
  const pick = (next: LobbyRoomId) => {
    saveRoom(next);
    setRoomId(next);
  };
  return <LobbyRoom key={roomId} room={roomById(roomId)} directory={directory} onPickRoom={pick} {...props} />;
}

export function LobbyPage() {
  const me = useMe();
  const lobbyMe = useLobbyMe();
  const client = useQueryClient();
  const now = useNow(5_000);
  const [kickedUntil, setKickedUntil] = useState<string | null>(null);

  const until = [kickedUntil, lobbyMe.data?.kicked_until ?? null]
    .filter((value): value is string => value !== null)
    .sort()
    .at(-1);
  const kicked = until !== undefined && Date.parse(until) > now.getTime();

  const onKicked = (end: string | null) => {
    setKickedUntil(end ?? new Date(Date.now() + 60_000).toISOString());
    void client.invalidateQueries({ queryKey: LOBBY_ME_KEY });
  };

  return (
    <section className="flex flex-col gap-4">
      <header className="flex items-start gap-4">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-accent-primary/10 text-accent-primary">
          <UsersRound className="size-5" aria-hidden />
        </span>
        <div className="flex flex-col gap-1">
          <h1 className="text-24 font-semibold tracking-tight">Lobby</h1>
          <p className="text-secondary">
            Hang out, sit down and focus together, or grab a coffee with whoever is around.
          </p>
        </div>
      </header>
      {!me.data || !lobbyMe.data ? (
        me.isError || lobbyMe.isError ? (
          <p className="text-14 text-danger-primary" role="status">
            The lobby did not load.
          </p>
        ) : (
          <p className="text-14 text-secondary" role="status">
            Connecting…
          </p>
        )
      ) : kicked && until ? (
        <KickedNotice until={until} />
      ) : (
        <Lobby
          name={me.data.name}
          isAdmin={me.data.role === "admin"}
          avatar={lobbyMe.data.avatar}
          onKicked={onKicked}
        />
      )}
    </section>
  );
}
