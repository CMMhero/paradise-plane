import type { LobbyOnline } from "@plaza/contracts";
import type { HostConversation, HostDirectMessage } from "../../../host-chat";

/** One person in the Messages list: a conversation with them, someone online, or both. */
export type InboxRow = {
  sub: string;
  name: string;
  avatarUrl: string | null;
  /** `null` for someone online you have never messaged. */
  preview: string | null;
  unread: number;
  /** Where they are in the lobby right now, or `null` when they are not in it. */
  online: LobbyOnline | null;
};

export type Inbox = {
  /** Conversations in the host's order (newest first). */
  recent: InboxRow[];
  /** People in the lobby you have no conversation with yet, by name. */
  onlineNow: InboxRow[];
};

/** The Messages list: the host's conversations, then everyone else online. Your own notes stay in Chat. */
export function inboxOf(
  conversations: readonly HostConversation[],
  online: readonly LobbyOnline[],
  you: string | null,
): Inbox {
  const here = new Map(online.map((person) => [person.sub, person]));
  const recent = conversations
    .filter((conversation) => conversation.sub !== you)
    .map((conversation) => ({
      sub: conversation.sub,
      name: conversation.name,
      avatarUrl: conversation.avatarUrl,
      preview: conversation.preview,
      unread: conversation.unread,
      online: here.get(conversation.sub) ?? null,
    }));
  const known = new Set(recent.map((row) => row.sub));
  const onlineNow = [...here.values()]
    .filter((person) => person.sub !== you && !known.has(person.sub))
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((person) => ({
      sub: person.sub,
      name: person.name,
      avatarUrl: person.picture ?? person.photo,
      preview: null,
      unread: 0,
      online: person,
    }));
  return { recent, onlineNow };
}

/** A new message needs a toast unless its conversation is already on screen. */
export const toastsFor = (message: HostDirectMessage, openWith: string | null): boolean => message.sub !== openWith;

/** The name to show for someone: their conversation, else the lobby, else nothing better than "Someone". */
export function nameOf(
  sub: string,
  conversations: readonly HostConversation[],
  online: readonly LobbyOnline[],
): string {
  return (
    conversations.find((conversation) => conversation.sub === sub)?.name ??
    online.find((person) => person.sub === sub)?.name ??
    "Someone"
  );
}

/** `?messages` on the lobby URL opens the Messages panel on arrival, for the header's unread link. */
export const MESSAGES_PARAM = "messages";

export function messagesFromUrl(): boolean {
  if (typeof window === "undefined") return false;
  return new URLSearchParams(window.location.search).has(MESSAGES_PARAM);
}
