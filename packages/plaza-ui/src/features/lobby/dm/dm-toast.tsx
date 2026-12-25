import type { LobbyOnline } from "@plaza/contracts";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ChatBubble } from "../../../components/cosmetics/chat-bubble";
import { usePersonStyles } from "../../../components/cosmetics/people-styles";
import { Button } from "../../../components/ui/button";
import { DismissButton } from "../../../components/ui/dismiss-button";
import type { HostChat, HostDirectMessage } from "../../../host-chat";
import { useSwipeAway } from "../../../lib/use-swipe-away";
import { toastsFor } from "./inbox";
import { PersonFace } from "./person-face";

const TOAST_MS = 6_000;

/**
 * The latest direct message that arrived while the lobby is open, for a few seconds. One at a time:
 * a newer message replaces the one on screen. Nothing shows for the conversation already open.
 */
export function useMessageToast(chat: HostChat | null, openWith: string | null) {
  const [toast, setToast] = useState<HostDirectMessage | null>(null);
  /** How many have come: a new one is a new bubble, also while the last is on its way out. */
  const [count, setCount] = useState(0);
  const timer = useRef<number | undefined>(undefined);
  const openRef = useRef(openWith);
  const chatRef = useRef(chat);
  useLayoutEffect(() => {
    openRef.current = openWith;
    chatRef.current = chat;
  });
  // The host may hand a new chat object every render; only a new `subscribe` means a new feed.
  const subscribe = chat?.subscribe;

  useEffect(() => {
    const current = chatRef.current;
    if (!subscribe || !current) return;
    const unsubscribe = current.subscribe((message) => {
      if (!toastsFor(message, openRef.current)) return;
      setToast(message);
      setCount((now) => now + 1);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setToast(null), TOAST_MS);
    });
    return () => {
      unsubscribe();
      window.clearTimeout(timer.current);
    };
  }, [subscribe]);

  /** It waits while a finger or the mouse has it. */
  const hold = (held: boolean) => {
    window.clearTimeout(timer.current);
    if (!held) timer.current = window.setTimeout(() => setToast(null), TOAST_MS);
  };

  return { toast, count, dismiss: () => setToast(null), hold };
}

const WAYS = ["up", "left", "right"] as const;

/**
 * A speech bubble from the sender at the top of the room. Tapping it opens the conversation; a swipe or its
 * cross only puts it away, and the message stays unread.
 */
export function MessageToast({
  message,
  online,
  onOpen,
  onDismiss,
  onHold,
  clearRight = null,
}: {
  message: HostDirectMessage;
  online: LobbyOnline | null;
  onOpen: () => void;
  onDismiss: () => void;
  onHold?: (held: boolean) => void;
  /** The docked side panel's width plus its gap: the bubble centres over the room beside it. */
  clearRight?: string | null;
}) {
  const worn = usePersonStyles(message.sub);
  const { ref, away } = useSwipeAway<HTMLDivElement>({
    ways: WAYS,
    onAway: onDismiss,
    onHold: (held) => onHold?.(held),
  });
  return (
    // Centered by the wrapper: the bubble's own `translate` belongs to the swipe.
    <div
      className="pointer-events-none absolute top-2 left-1/2 z-30 w-[min(22rem,calc(100%-1rem))] -translate-x-1/2"
      style={
        clearRight
          ? { left: `calc((100% - ${clearRight}) / 2)`, width: `min(22rem, calc(100% - ${clearRight} - 1rem))` }
          : undefined
      }
    >
      <div
        ref={ref}
        role="status"
        aria-live="polite"
        data-testid="message-toast"
        className="pointer-events-auto flex items-start gap-1 rounded-2xl bg-surface-1/95 p-1 shadow-overlay-200 select-none"
      >
        <Button
          variant="ghost"
          onClick={onOpen}
          className="h-auto min-h-11 min-w-0 flex-1 items-start justify-start gap-2 rounded-xl p-1.5 text-left font-regular whitespace-normal hover:bg-layer-1 max-sm:h-auto"
        >
          <PersonFace sub={message.sub} name={message.name} avatarUrl={message.avatarUrl} online={online} size={32} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-13 font-semibold">{message.name}</span>
            <ChatBubble
              style={worn.chat_bubble}
              colour={worn.chat_color}
              tail={false}
              className="my-1 w-fit text-13"
              plainClassName="text-secondary"
            >
              <span className="line-clamp-2">{message.text}</span>
            </ChatBubble>
          </span>
        </Button>
        <DismissButton onClick={away} />
      </div>
    </div>
  );
}
