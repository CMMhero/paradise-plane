import {
  initialsOf,
  LOBBY_CHANNEL,
  LobbyServerEvent,
  ZONES,
  type LobbyEmote,
  type LobbyPerson,
} from "@plaza/contracts";
import { useQueryClient } from "@tanstack/react-query";
import { UsersRound } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { useMe } from "../../hooks/use-me";
import { useChannel } from "../../lib/realtime-context";
import { usePlazaLocation } from "../../plaza-context";
import { clockText } from "../common/time";
import { useNow } from "../common/use-now";
import { AvatarCustomiser } from "./avatar-customiser";
import { CHAT_LOG_LINES, ChatBox, type ChatNotice } from "./chat-box";
import { LobbyCanvas } from "./lobby-canvas";
import { applyEvent, createLobbyState, rosterOf, type ChatLine } from "./lobby-state";
import { ModerationPanel } from "./moderation";
import { PresenceList } from "./presence-list";
import { LOBBY_ME_KEY, useLobbyMe } from "./use-lobby";

const FLUSH_MS = 120;
const NOTICE_MS = 4_000;

function ZoneHint({ people, you }: { people: LobbyPerson[]; you: string | null }) {
  const { href } = usePlazaLocation();
  const me = people.find((person) => person.sub === you);
  const zone = ZONES.find((candidate) => candidate.id === me?.zone);
  if (!me || !zone) return null;
  const focusing = people.filter((person) => person.zone === "focus" && person.focus?.status === "fokus");
  return (
    <section aria-labelledby="zone-heading" className="flex flex-col gap-1 rounded-xl border bg-layer-1 p-5">
      <h2 id="zone-heading" className="text-16 font-semibold">
        <span aria-hidden>{zone.emoji}</span> {zone.name}
      </h2>
      {zone.link ? (
        <Link to={href(zone.link)} className="w-fit text-14 text-accent-primary underline-offset-4 hover:underline">
          Open {zone.name.toLowerCase()} page
        </Link>
      ) : (
        <p className="text-14 text-secondary">Good spot for a quick chat.</p>
      )}
      {zone.id === "focus" && (
        <p className="text-14 text-secondary">
          {me.focus
            ? me.focus.status === "fokus"
              ? "Your timer is running. 🍅"
              : "You are on a break. ☕"
            : "Your timer is not running."}
          {focusing.length > 0 &&
            ` ${focusing.length} ${focusing.length === 1 ? "person is" : "people are"} focusing here.`}
        </p>
      )}
    </section>
  );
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

type RoomProps = {
  name: string;
  isAdmin: boolean;
  avatar: Parameters<typeof AvatarCustomiser>[0]["avatar"];
  onKicked: (until: string | null) => void;
};

/** The live room. It subscribes while mounted, so unmounting it is how a kicked person stays out. */
function LobbyRoom({ name, isAdmin, avatar, onKicked }: RoomProps) {
  const stateRef = useRef(createLobbyState());
  const [people, setPeople] = useState<LobbyPerson[]>([]);
  const [you, setYou] = useState<string | null>(null);
  const [mutedUntil, setMutedUntil] = useState<string | null>(null);
  const [lines, setLines] = useState<ChatLine[]>([]);
  const [notice, setNotice] = useState<ChatNotice>(null);
  const flushTimer = useRef<number | undefined>(undefined);
  const noticeTimer = useRef<number | undefined>(undefined);

  useEffect(
    () => () => {
      window.clearTimeout(flushTimer.current);
      window.clearTimeout(noticeTimer.current);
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

  const { status, publish } = useChannel(LOBBY_CHANNEL, (message) => {
    switch (message.type) {
      case "event": {
        const parsed = LobbyServerEvent.safeParse(message.data);
        if (!parsed.success) return;
        const change = applyEvent(stateRef.current, parsed.data, Date.now());
        if (change === "roster" || change === "muted") flush();
        else if (typeof change === "object") setLines((previous) => [...previous, change.chat].slice(-CHAT_LOG_LINES));
        return;
      }
      case "unsubscribed":
        if (message.reason === "kicked") onKicked(message.until);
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
        return;
    }
  });

  const online = status === "open";
  const joined = online && you !== null;
  const statusText = online ? (joined ? "" : "Joining the room…") : STATUS_TEXT[status];

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="flex flex-col gap-4">
        <p className="min-h-5 text-14 text-secondary" role="status">
          {statusText}
        </p>
        <LobbyCanvas stateRef={stateRef} canMove={joined} onMove={(x, y) => publish({ kind: "move", x, y })} />
        <ZoneHint people={people} you={you} />
      </div>
      <div className="flex flex-col gap-6">
        <PresenceList people={people} you={you} canModerate={isAdmin} />
        <ChatBox
          lines={lines}
          mutedUntil={mutedUntil}
          notice={notice}
          online={joined}
          onSend={(text) => publish({ kind: "chat", text })}
          onEmote={(emote: LobbyEmote) => publish({ kind: "emote", emote })}
        />
        <AvatarCustomiser avatar={avatar} initials={initialsOf(name)} />
        {isAdmin && <ModerationPanel />}
      </div>
    </div>
  );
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
    <section className="flex flex-col gap-6">
      <header className="flex items-start gap-4">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-accent-primary/10 text-accent-primary">
          <UsersRound className="size-5" aria-hidden />
        </span>
        <div className="flex flex-col gap-1">
          <h1 className="text-24 font-semibold tracking-tight">Lobby</h1>
          <p className="text-secondary">Walk around the office floor, chat, and see who is in.</p>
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
        <LobbyRoom
          name={me.data.name}
          isAdmin={me.data.role === "admin"}
          avatar={lobbyMe.data.avatar}
          onKicked={onKicked}
        />
      )}
    </section>
  );
}
