import { CHAT_MAX } from "@plaza/contracts";
import { SendHorizontal } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { cn } from "../../lib/utils";
import { clockText } from "../common/time";
import { useNow } from "../common/use-now";
import type { ChatNotice } from "./lobby-session";
import type { ChatLine } from "./lobby-state";

type Props = {
  lines: ChatLine[];
  you: string | null;
  /** ISO time the mute ends, or null. */
  mutedUntil: string | null;
  notice: ChatNotice;
  /** False while not in the room. */
  online: boolean;
  onSend: (text: string) => void;
  /** Esc in the box closes the chat. */
  onClose?: () => void;
  /** Focus the box when the chat opens. */
  autoFocus?: boolean;
  /** How many lines to show: the header popover shows a few, the panel all it keeps. */
  limit?: number;
  className?: string;
};

/**
 * The room's chat: the latest lines and a box that stays focused after sending, so a conversation
 * is Enter, type, Enter. Lines also show as bubbles over heads. Chat is never stored on the server.
 */
export function ChatBox({
  lines,
  you,
  mutedUntil,
  notice,
  online,
  onSend,
  onClose,
  autoFocus,
  limit,
  className,
}: Props) {
  const [text, setText] = useState("");
  const now = useNow(5_000);
  const muted = mutedUntil !== null && Date.parse(mutedUntil) > now.getTime();
  const blocked = muted || !online;
  const log = useRef<HTMLOListElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const shown = limit ? lines.slice(-limit) : lines;
  const lastId = shown.at(-1)?.id;

  // Scroll to the newest line when one arrives (the count alone misses a full, sliding window).
  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight });
  }, [shown.length, lastId]);
  useEffect(() => {
    if (autoFocus) input.current?.focus({ preventScroll: true });
  }, [autoFocus]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || blocked) return;
    onSend(trimmed);
    setText("");
    input.current?.focus({ preventScroll: true });
  };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== "Escape" || !onClose) return;
    event.preventDefault();
    event.stopPropagation();
    onClose();
  };

  return (
    <div className={cn("flex min-h-0 flex-col gap-2", className)}>
      <ol
        ref={log}
        role="log"
        aria-live="polite"
        aria-label="Chat"
        className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto rounded-lg bg-layer-1 p-3 text-14"
      >
        {shown.length === 0 && <li className="m-auto text-secondary">No messages yet. Say hi.</li>}
        {shown.map((line) => (
          <li key={line.id} className="break-words">
            <span className={cn("font-medium", line.sub === you && "text-accent-primary")}>
              {line.sub === you ? "You" : line.name}
            </span>{" "}
            <span className="text-12 text-tertiary tabular-nums">{clockText(new Date(line.at))}</span>
            <br />
            {line.text}
          </li>
        ))}
      </ol>
      {muted && (
        <p className="text-12 text-danger-primary" role="status">
          You are muted until {clockText(new Date(mutedUntil))}. You can still walk around.
        </p>
      )}
      {!muted && notice === "rate_limited" && (
        <p className="text-12 text-danger-primary" role="status">
          Slow down a little. Try again in a moment.
        </p>
      )}
      {!muted && notice === "read_only" && (
        <p className="text-12 text-secondary" role="status">
          The lobby is read-only right now.
        </p>
      )}
      <form onSubmit={submit} className="flex items-center gap-2">
        <Label htmlFor="lobby-chat" className="sr-only">
          Message
        </Label>
        <Input
          ref={input}
          id="lobby-chat"
          value={text}
          maxLength={CHAT_MAX}
          disabled={blocked}
          autoComplete="off"
          enterKeyHint="send"
          placeholder={online ? "Say something" : "Join a room to chat"}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={onKeyDown}
          className="flex-1 text-16 sm:h-10 lg:text-14"
        />
        <Button
          type="submit"
          size="icon"
          className="size-10"
          aria-label="Send"
          disabled={blocked || text.trim() === ""}
          // Keep the box focused: the button must not take focus on tap.
          onMouseDown={(event) => event.preventDefault()}
        >
          <SendHorizontal aria-hidden />
        </Button>
      </form>
    </div>
  );
}
