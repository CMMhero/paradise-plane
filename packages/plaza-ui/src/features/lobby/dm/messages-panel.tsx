import { roomById, type LobbyOnline } from "@plaza/contracts";
import { ArrowLeft } from "lucide-react";
import { Button } from "../../../components/ui/button";
import type { HostChat } from "../../../host-chat";
import { cn } from "../../../lib/utils";
import { inboxOf, nameOf, type InboxRow } from "./inbox";
import { PersonFace } from "./person-face";

type Props = {
  chat: HostChat;
  online: readonly LobbyOnline[];
  you: string | null;
  /** The person whose conversation is open, or `null` for the list. */
  openWith: string | null;
  onOpen: (sub: string | null) => void;
  /** Why you can't send from the lobby right now (muted), or `null`. */
  blocked: string | null;
};

function Row({ row, onOpen }: { row: InboxRow; onOpen: (sub: string) => void }) {
  const where = row.online ? roomById(row.online.room) : null;
  return (
    <li>
      <button
        type="button"
        onClick={() => onOpen(row.sub)}
        aria-label={row.unread > 0 ? `${row.name}, ${row.unread} unread` : row.name}
        className="flex min-h-12 w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left outline-none hover:bg-layer-1 focus-visible:ring-3 focus-visible:ring-accent-strong/50"
      >
        <PersonFace name={row.name} avatarUrl={row.avatarUrl} online={row.online} />
        <span className="min-w-0 flex-1">
          <span className={cn("block truncate text-14", row.unread > 0 ? "font-semibold" : "font-medium")}>
            {row.name}
          </span>
          <span className="block truncate text-12 text-secondary">
            {row.preview ?? (where ? `${where.emoji} In the ${where.name}` : "")}
          </span>
        </span>
        {row.unread > 0 && (
          <span
            aria-hidden
            className="grid h-5 min-w-5 shrink-0 place-items-center rounded-full bg-accent-primary px-1.5 text-12 font-semibold text-on-color tabular-nums"
          >
            {row.unread > 99 ? "99+" : row.unread}
          </span>
        )}
      </button>
    </li>
  );
}

/**
 * Direct messages inside the lobby: the host's conversations with an online dot from the lobby,
 * then everyone online you have not messaged yet. Opening one shows the host's own conversation
 * view, so what is sent here lands in the host's Chat, read marks and unread counts included.
 */
export function MessagesPanel({ chat, online, you, openWith, onOpen, blocked }: Props) {
  const conversations = chat.conversations ?? [];

  if (openWith) {
    const person = online.find((candidate) => candidate.sub === openWith) ?? null;
    const name = nameOf(openWith, conversations, online);
    const avatarUrl = conversations.find((conversation) => conversation.sub === openWith)?.avatarUrl ?? null;
    return (
      <div className="flex h-full min-h-0 flex-col">
        <div className="flex items-center gap-2 border-b px-2 py-1.5">
          <Button
            variant="ghost"
            size="icon"
            className="size-11"
            aria-label="All messages"
            onClick={() => onOpen(null)}
          >
            <ArrowLeft aria-hidden />
          </Button>
          <PersonFace name={name} avatarUrl={avatarUrl} online={person} size={28} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-14 font-medium">{name}</span>
            <span className="block truncate text-12 text-secondary">
              {person ? `In the ${roomById(person.room).name}` : "Not in the lobby"}
            </span>
          </span>
        </div>
        <div className="flex min-h-0 flex-1 flex-col">{chat.thread(openWith, { blocked })}</div>
      </div>
    );
  }

  if (chat.conversations === null)
    return (
      <p className="p-4 text-14 text-secondary" role="status">
        Loading messages…
      </p>
    );

  const inbox = inboxOf(conversations, online, you);
  return (
    <div className="flex h-full min-h-0 flex-col gap-4 overflow-y-auto p-2">
      {inbox.recent.length === 0 && inbox.onlineNow.length === 0 && (
        <p className="p-2 text-14 text-secondary">No messages yet. Tap someone in the room to say hello.</p>
      )}
      {inbox.recent.length > 0 && (
        <section aria-labelledby="dm-recent" className="flex flex-col gap-1">
          <h3 id="dm-recent" className="px-2 text-12 font-medium text-secondary">
            Recent
          </h3>
          <ul className="flex flex-col">
            {inbox.recent.map((row) => (
              <Row key={row.sub} row={row} onOpen={onOpen} />
            ))}
          </ul>
        </section>
      )}
      {inbox.onlineNow.length > 0 && (
        <section aria-labelledby="dm-online" className="flex flex-col gap-1">
          <h3 id="dm-online" className="px-2 text-12 font-medium text-secondary">
            In the lobby
          </h3>
          <ul className="flex flex-col">
            {inbox.onlineNow.map((row) => (
              <Row key={row.sub} row={row} onOpen={onOpen} />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
