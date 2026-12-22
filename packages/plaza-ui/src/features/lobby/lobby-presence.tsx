import { isAway, roomById } from "@plaza/contracts";
import { UsersRound } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { PersonAvatar } from "../../components/person-avatar";
import { Button } from "../../components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "../../components/ui/popover";
import { Hint } from "../../components/ui/tooltip";
import { useFeatures } from "../../hooks/use-features";
import { unreadOf, useHostChat } from "../../host-chat";
import { cn } from "../../lib/utils";
import { usePlazaLocation } from "../../plaza-context";
import { OpenProfile } from "../profiles/profile-popup";
import { MESSAGES_PARAM } from "./dm/inbox";
import { ChatBox } from "./chat-box";
import { lobbySession, useHoldLobby, useLobbyView, useReadingChat } from "./use-lobby-session";

const RECENT_LINES = 5;
const FACES = 6;

/** What the header says about where you are. */
function whereText(phase: string, room: string, stayOnline: boolean): string {
  switch (phase) {
    case "in":
      return `You're in the ${room}`;
    case "joining":
      return `Joining the ${room}…`;
    case "full":
      return "Every room is full right now";
    case "kicked":
      return "You were removed from the lobby for now";
    default:
      return stayOnline ? "Connecting…" : "You're not in the lobby";
  }
}

/**
 * The lobby in the app header: an icon with the unread chat count, and a popover with who is in
 * your room, the last few lines and a box to answer. It holds the tab's lobby session, so while
 * the person keeps "stay in the lobby while I'm online" on, they stay in their room on every page
 * and chat keeps arriving. The lobby page uses the same session, so there is one socket per tab.
 */
export function LobbyPresenceMenu() {
  return useFeatures().isOn("lobby") ? <PresenceButton /> : null;
}

function PresenceButton() {
  const { href } = usePlazaLocation();
  const [open, setOpen] = useState(false);
  useHoldLobby("presence");
  const view = useLobbyView();
  useReadingChat(open);

  const room = roomById(view.room);
  const here = (view.directory?.online ?? []).filter((person) => person.room === view.room);
  const stayOnline = view.me?.stay_online ?? true;
  const joined = view.phase === "in" && view.status === "open";
  const messages = unreadOf(useHostChat());
  const unread = view.unread + messages;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Hint label={messages > 0 ? `${messages} unread direct messages` : undefined}>
        <PopoverTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className="relative"
            aria-label={unread > 0 ? `Lobby, ${unread} unread messages` : "Lobby"}
          >
            <UsersRound />
            {unread > 0 ? (
              <span
                aria-hidden
                className="absolute -top-0.5 -right-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-accent-primary px-1 text-[10px] leading-none font-semibold text-on-color tabular-nums ring-2 ring-surface-1"
              >
                {unread > 9 ? "9+" : unread}
              </span>
            ) : (
              joined && (
                <span
                  aria-hidden
                  className="absolute top-1 right-1 size-2 rounded-full bg-success-primary ring-2 ring-surface-1"
                />
              )
            )}
          </Button>
        </PopoverTrigger>
      </Hint>
      <PopoverContent align="end" className="flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-3">
        {open && (
          <>
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-14 font-semibold">{room.emoji} Lobby</p>
                <p className="truncate text-12 text-secondary" role="status">
                  {whereText(view.phase, room.name, stayOnline)}
                  {joined && ` · ${here.length} here`}
                </p>
              </div>
              <Link
                to={href("/lobby")}
                onClick={() => setOpen(false)}
                className="shrink-0 text-12 text-accent-primary underline-offset-4 hover:underline"
              >
                Open lobby
              </Link>
            </div>

            {messages > 0 && (
              <Link
                to={`${href("/lobby")}?${MESSAGES_PARAM}`}
                onClick={() => setOpen(false)}
                className="flex min-h-10 items-center justify-between gap-2 rounded-lg bg-layer-1 px-3 text-13 hover:bg-layer-2"
              >
                <span>
                  {messages} unread direct {messages === 1 ? "message" : "messages"}
                </span>
                <span className="text-12 text-accent-primary">Open</span>
              </Link>
            )}

            {joined && here.length > 0 && (
              <ul className="flex items-center gap-1" aria-label={`People in the ${room.name}`}>
                {here.slice(0, FACES).map((person) => (
                  <Hint key={person.sub} label={person.name}>
                    <li className={cn("flex", isAway(person) && "opacity-50")}>
                      <OpenProfile sub={person.sub} name={person.name} variant="face">
                        <PersonAvatar
                          name={person.name}
                          url={person.picture ?? person.photo}
                          sub={person.sub}
                          size={28}
                        />
                        <span className="sr-only">
                          {person.name}
                          {isAway(person) ? ", away" : ""}
                        </span>
                      </OpenProfile>
                    </li>
                  </Hint>
                ))}
                {here.length > FACES && <li className="text-12 text-secondary">+{here.length - FACES}</li>}
              </ul>
            )}

            {view.phase === "off" && !stayOnline ? (
              <div className="flex flex-col gap-2 rounded-lg bg-layer-1 p-3 text-12 text-secondary">
                <p>Staying in the lobby while you're online is off.</p>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-10 self-start"
                  onClick={() =>
                    void lobbySession()
                      .saveSettings({ stay_online: true })
                      .catch(() => {})
                  }
                >
                  Turn it on
                </Button>
              </div>
            ) : (
              <ChatBox
                lines={view.lines}
                you={view.you}
                mutedUntil={view.mutedUntil}
                notice={view.notice}
                online={joined}
                limit={RECENT_LINES}
                autoFocus
                onSend={(text) => lobbySession().publish({ kind: "chat", text })}
                onClose={() => setOpen(false)}
                className="max-h-72"
              />
            )}
          </>
        )}
      </PopoverContent>
    </Popover>
  );
}
