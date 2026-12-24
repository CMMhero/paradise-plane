import type { LobbyOnline } from "@plaza/contracts";
import { X } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ChatBubble } from "../../../components/cosmetics/chat-bubble";
import { usePersonStyles } from "../../../components/cosmetics/people-styles";
import { Button } from "../../../components/ui/button";
import type { HostChat, HostDirectMessage } from "../../../host-chat";
import { toastsFor } from "./inbox";
import { PersonFace } from "./person-face";

const TOAST_MS = 6_000;

/**
 * The latest direct message that arrived while the lobby is open, for a few seconds. One at a time:
 * a newer message replaces the one on screen. Nothing shows for the conversation already open.
 */
export function useMessageToast(chat: HostChat | null, openWith: string | null) {
  const [toast, setToast] = useState<HostDirectMessage | null>(null);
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
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setToast(null), TOAST_MS);
    });
    return () => {
      unsubscribe();
      window.clearTimeout(timer.current);
    };
  }, [subscribe]);

  return { toast, dismiss: () => setToast(null) };
}

/** A speech bubble from the sender at the top of the room. Tapping it opens the conversation. */
export function MessageToast({
  message,
  online,
  onOpen,
  onDismiss,
  clearRight = null,
}: {
  message: HostDirectMessage;
  online: LobbyOnline | null;
  onOpen: () => void;
  onDismiss: () => void;
  /** The docked side panel's width plus its gap: the bubble centres over the room beside it. */
  clearRight?: string | null;
}) {
  const worn = usePersonStyles(message.sub);
  return (
    <div
      role="status"
      aria-live="polite"
      className="absolute top-2 left-1/2 z-30 flex w-[min(22rem,calc(100%-1rem))] -translate-x-1/2 items-start gap-1 rounded-2xl bg-surface-1/95 p-1 shadow-overlay-200"
      style={
        clearRight
          ? { left: `calc((100% - ${clearRight}) / 2)`, width: `min(22rem, calc(100% - ${clearRight} - 1rem))` }
          : undefined
      }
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
      <Button
        variant="ghost"
        size="icon"
        onClick={onDismiss}
        aria-label="Dismiss"
        className="size-11 shrink-0 rounded-full text-secondary hover:bg-layer-1 max-sm:size-11"
      >
        <X className="size-4" aria-hidden />
      </Button>
    </div>
  );
}
