import { createContext, useContext, type ReactNode } from "react";

/**
 * One direct-message conversation as the host keeps it, newest first. `sub` is the other person.
 * `preview` is plain text in the host's language, already marked when the last message was yours.
 */
export type HostConversation = {
  sub: string;
  name: string;
  avatarUrl: string | null;
  unread: number;
  preview: string;
  lastAt: string | null;
};

/** A direct message the host noticed arriving, for the lobby's toast. */
export type HostDirectMessage = {
  sub: string;
  name: string;
  avatarUrl: string | null;
  text: string;
};

/** What the lobby asks of the host's conversation view. `blocked` turns the composer off and says why. */
export type HostThreadOptions = { blocked: string | null };

/**
 * The host's own direct messages (Space's Chat). Plaza never stores a message: the list, the
 * unread counts and the conversation itself are the host's, so a message sent from the lobby is
 * the same message in the host's Chat. A host whose chat is off leaves this out, and the lobby then
 * offers no way to message anyone.
 */
export type HostChat = {
  /** `null` while the host is still loading them. */
  conversations: readonly HostConversation[] | null;
  /** Renders the host's conversation with that person: messages, composer, read marks, live updates. */
  thread: (sub: string, options: HostThreadOptions) => ReactNode;
  /**
   * Calls `listener` for every direct message that arrives while it is attached. While any listener
   * is attached the host leaves its own pop-up for direct messages out, so a message shows once.
   */
  subscribe: (listener: (message: HostDirectMessage) => void) => () => void;
};

const HostChatContext = createContext<HostChat | null>(null);
export const HostChatProvider = HostChatContext.Provider;

/** The host's direct messages, or `null` when the host has none to offer. */
export const useHostChat = () => useContext(HostChatContext);

/** Unread direct messages over every conversation, by the host's own counts. */
export const unreadOf = (chat: HostChat | null): number =>
  (chat?.conversations ?? []).reduce((sum, conversation) => sum + conversation.unread, 0);
