import { isAway, roomById, PRIVATE_LINE, theRoom } from "@plaza/contracts";
import { UsersRound } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { PersonAvatar } from "../../components/person-avatar";
import { Button } from "../../components/ui/button";
import {
  HeaderWidgetCard,
  HeaderWidgetHeader,
  HeaderWidgetPanel,
  HeaderWidgetSection,
  HeaderWidgetTrigger,
} from "../../components/header-widget";
import { Popover, PopoverTrigger } from "../../components/ui/popover";
import { Hint } from "../../components/ui/tooltip";
import { useFeatures } from "../../hooks/use-features";
import { unreadOf, useHostChat } from "../../host-chat";
import { cn } from "../../lib/utils";
import { usePlazaLocation } from "../../plaza-context";
import { OpenProfile } from "../profiles/profile-popup";
import { MESSAGES_PARAM } from "./dm/inbox";
import { PeopleStyles } from "../../components/cosmetics/people-styles";
import { ChatBox } from "./chat-box";
import { chatEvent } from "./chat-files";
import { dedupeOnline } from "./presence-order";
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
  const here = (view.directory?.online ?? []).filter((person) => person.room === view.room && !person.moment);
  const mentionable = dedupeOnline(view.directory?.online ?? [], view.you, view.room)
    .filter((person) => person.sub !== view.you)
    .map((person) => ({
      sub: person.sub,
      name: person.name,
      roomName: person.moment ? PRIVATE_LINE : roomById(person.room).name,
      here: person.room === view.room && !person.moment,
      away: isAway(person),
      picture: person.picture ?? person.photo,
    }));
  const stayOnline = view.me?.stay_online ?? true;
  const joined = view.phase === "in" && view.status === "open";
  const messages = unreadOf(useHostChat());
  const unread = view.unread + messages;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Hint label={messages > 0 ? `${messages} unread direct messages` : undefined}>
        <PopoverTrigger asChild>
          <HeaderWidgetTrigger
            label={unread > 0 ? `Lobby, ${unread} unread messages` : "Lobby"}
            count={unread}
            dot={joined ? "online" : null}
          >
            <UsersRound />
          </HeaderWidgetTrigger>
        </PopoverTrigger>
      </Hint>
      <HeaderWidgetPanel label="Lobby">
        {open && (
          <>
            <HeaderWidgetHeader
              heading="Lobby"
              subtitle={`${whereText(view.phase, room.name, stayOnline)}${joined ? ` · ${here.length} here` : ""}`}
              link={{ to: href("/lobby"), label: "Open lobby" }}
              onNavigate={() => setOpen(false)}
            />

            {messages > 0 && (
              <Link
                to={`${href("/lobby")}?${MESSAGES_PARAM}`}
                onClick={() => setOpen(false)}
                className="flex min-h-11 items-center justify-between gap-2 rounded-lg bg-layer-1 px-3 text-13 outline-none hover:bg-layer-1-hover focus-visible:ring-2 focus-visible:ring-accent-strong"
              >
                <span>
                  {messages} unread direct {messages === 1 ? "message" : "messages"}
                </span>
                <span className="text-12 text-accent-primary">Open</span>
              </Link>
            )}

            {joined && here.length > 0 && (
              <HeaderWidgetSection heading="Here now">
                <ul className="flex flex-wrap items-center gap-1 px-1" aria-label={`People in ${theRoom(room)}`}>
                  {here.slice(0, FACES).map((person) => (
                    <Hint key={person.sub} label={person.name}>
                      <li className={cn("flex", isAway(person) && "opacity-50")}>
                        <OpenProfile sub={person.sub} name={person.name} variant="face">
                          <PersonAvatar
                            name={person.name}
                            url={person.picture ?? person.photo}
                            look={person.avatar}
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
              </HeaderWidgetSection>
            )}

            {view.phase === "off" && !stayOnline ? (
              <HeaderWidgetCard className="text-12 text-secondary">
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
              </HeaderWidgetCard>
            ) : (
              <PeopleStyles subs={view.lines.slice(-RECENT_LINES).map((line) => line.sub)}>
                <ChatBox
                  lines={view.lines}
                  you={view.you}
                  mutedUntil={view.mutedUntil}
                  notice={view.notice}
                  online={joined}
                  limit={RECENT_LINES}
                  autoFocus
                  people={mentionable}
                  onSend={(text, mentions, files) => lobbySession().publish(chatEvent(text, mentions, files))}
                  onClose={() => setOpen(false)}
                  className="max-h-80"
                />
              </PeopleStyles>
            )}
          </>
        )}
      </HeaderWidgetPanel>
    </Popover>
  );
}
