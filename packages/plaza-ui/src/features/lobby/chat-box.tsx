import { CHAT_MAX } from "@plaza/contracts";
import { SendHorizontal } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { cn } from "../../lib/utils";
import { clockText } from "../common/time";
import { useNow } from "../common/use-now";
import { suggest, type CommandContext, type Suggestion } from "./chat-commands";
import { CommandPalette, optionId } from "./command-palette";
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
  /**
   * Slash commands: who you are and who and what can be named, for the palette. With it, a line
   * starting with "/" goes to `onCommand` and is never sent as chat; without it the box has no palette.
   */
  commands?: CommandContext;
  onCommand?: (line: string) => void;
  /** You started typing (`true`, repeated while keys are pressed: the session throttles it) or stopped. */
  onTyping?: (on: boolean) => void;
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
  commands,
  onCommand,
  onTyping,
  onClose,
  autoFocus,
  limit,
  className,
}: Props) {
  const [text, setText] = useState("");
  const now = useNow(5_000);
  const muted = mutedUntil !== null && Date.parse(mutedUntil) > now.getTime();
  const blocked = muted || !online;
  // A command typed while muted (/help, /where, the panels) still works; only chat waits.
  const isCommand = Boolean(commands && onCommand) && text.startsWith("/");
  const [dismissed, setDismissed] = useState(false);
  const [active, setActive] = useState(0);
  const suggestions = useMemo(
    () => (commands && isCommand && !dismissed ? suggest(text, commands) : []),
    [commands, isCommand, dismissed, text],
  );
  const open = suggestions.length > 0;
  const shownActive = Math.min(active, Math.max(0, suggestions.length - 1));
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

  // Closing the box (or going offline) while a "typing" is out ends it.
  const typingRef = useRef(onTyping);
  typingRef.current = onTyping;
  useEffect(() => () => typingRef.current?.(false), []);
  useEffect(() => {
    if (blocked) typingRef.current?.(false);
  }, [blocked]);

  const change = (value: string) => {
    setText(value);
    setDismissed(false);
    setActive(0);
    // Typing a command is not "typing" in the room.
    if (!value.startsWith("/") || !commands) onTyping?.(value.trim() !== "");
    else onTyping?.(false);
  };
  const pick = (suggestion: Suggestion) => {
    setText(suggestion.value);
    setActive(0);
    input.current?.focus({ preventScroll: true });
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) return;
    if (isCommand && onCommand) {
      if (!online) return;
      onTyping?.(false);
      onCommand(trimmed);
      setText("");
      setDismissed(false);
      input.current?.focus({ preventScroll: true });
      return;
    }
    if (blocked) return;
    onTyping?.(false);
    onSend(trimmed);
    setText("");
    input.current?.focus({ preventScroll: true });
  };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (open) {
      const step = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
      if (step !== 0) {
        event.preventDefault();
        setActive((shownActive + step + suggestions.length) % suggestions.length);
        return;
      }
      const chosen = suggestions[shownActive];
      // Tab always completes; Enter completes unless the line already is that completion (then it runs).
      if (chosen && (event.key === "Tab" || (event.key === "Enter" && chosen.value.trim() !== text.trim()))) {
        event.preventDefault();
        event.stopPropagation();
        pick(chosen);
        return;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        setDismissed(true);
        return;
      }
    }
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
        {shown.map((line) =>
          line.system ? (
            <li key={line.id} className="break-words whitespace-pre-line text-13 text-secondary">
              {line.text}
            </li>
          ) : line.me ? (
            <li key={line.id} className="break-words italic">
              <span className={cn("font-medium", line.sub === you && "text-accent-primary")}>* {line.name}</span>{" "}
              {line.text}{" "}
              <span className="text-12 text-tertiary not-italic tabular-nums">{clockText(new Date(line.at))}</span>
            </li>
          ) : (
            <li key={line.id} className="break-words">
              <span className={cn("font-medium", line.sub === you && "text-accent-primary")}>
                {line.sub === you ? "You" : line.name}
              </span>{" "}
              <span className="text-12 text-tertiary tabular-nums">{clockText(new Date(line.at))}</span>
              <br />
              {line.text}
            </li>
          ),
        )}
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
      <form onSubmit={submit} className="relative flex items-center gap-2">
        {open && (
          <CommandPalette
            id="lobby-chat-commands"
            suggestions={suggestions}
            active={shownActive}
            onPick={pick}
            onHover={setActive}
          />
        )}
        <Label htmlFor="lobby-chat" className="sr-only">
          Message
        </Label>
        <Input
          ref={input}
          id="lobby-chat"
          value={text}
          maxLength={CHAT_MAX}
          // Muted, the box stays open for commands; a chat line is refused at send.
          disabled={commands && onCommand ? !online : blocked}
          autoComplete="off"
          enterKeyHint="send"
          placeholder={
            online ? (commands ? "Say something, or / for commands" : "Say something") : "Join a room to chat"
          }
          role={commands ? "combobox" : undefined}
          aria-autocomplete={commands ? "list" : undefined}
          aria-expanded={commands ? open : undefined}
          aria-controls={open ? "lobby-chat-commands" : undefined}
          aria-activedescendant={open ? optionId("lobby-chat-commands", shownActive) : undefined}
          onChange={(event) => change(event.target.value)}
          onBlur={() => onTyping?.(false)}
          onKeyDown={onKeyDown}
          className="flex-1 text-16 sm:h-10 lg:text-14"
        />
        <Button
          type="submit"
          size="icon"
          className="size-10"
          aria-label="Send"
          disabled={text.trim() === "" || (isCommand ? !online : blocked)}
          // Keep the box focused: the button must not take focus on tap.
          onMouseDown={(event) => event.preventDefault()}
        >
          <SendHorizontal aria-hidden />
        </Button>
      </form>
    </div>
  );
}
