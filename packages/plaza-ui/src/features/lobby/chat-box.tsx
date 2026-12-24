import { CHAT_MAX, CHAT_MENTIONS_MAX, findMentions } from "@plaza/contracts";
import { SendHorizontal } from "lucide-react";
import {
  Fragment,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { ChatBubble } from "../../components/cosmetics/chat-bubble";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { cn } from "../../lib/utils";
import { clockText } from "../common/time";
import { useNow } from "../common/use-now";
import {
  commandHint,
  commandProblem,
  ghostText,
  parseCommand,
  suggest,
  suggestMentions,
  type CommandContext,
  type CommandPerson,
  type Suggestion,
} from "./chat-commands";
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
  /** `mentions`: who the "@Name"s in the text mean; left out when there are none. */
  onSend: (text: string, mentions?: string[]) => void;
  /** Who can be mentioned with "@": everyone in the lobby but you. */
  people?: readonly CommandPerson[];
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
  /**
   * Esc on a lone, unsent "/" (from the room's / key): the "/" is cleared and this runs, to give
   * the keys back to the room. Without it, `onClose`.
   */
  onLeave?: () => void;
  /** Text to put in the box (and focus it), again each time `nonce` changes: the room's / key. */
  prefill?: { text: string; nonce: number } | null;
  /** The prefill is in the box: the parent may forget it, so a remount does not put it back. */
  onPrefilled?: () => void;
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
  people,
  commands,
  onCommand,
  onTyping,
  onClose,
  onLeave,
  prefill,
  onPrefilled,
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
    () =>
      dismissed
        ? []
        : isCommand
          ? commands
            ? suggest(text, commands)
            : []
          : people
            ? suggestMentions(text, { people, recent: commands?.recent })
            : [],
    [commands, people, isCommand, dismissed, text],
  );
  const open = suggestions.length > 0;
  const shownActive = Math.min(active, Math.max(0, suggestions.length - 1));
  const highlighted = open ? suggestions[shownActive] : undefined;
  const ghost = ghostText(text, highlighted);
  /** Subs picked from the "@" list, so two people with one name are told apart. */
  const picked = useRef<string[]>([]);
  const hint = commands && isCommand ? commandHint(text, commands) : null;
  /** The error from the last Enter, shown until the line changes. */
  const [sendError, setSendError] = useState<string | null>(null);
  const problem = commands && isCommand ? (sendError ?? commandProblem(text, commands)) : null;
  const completes = Boolean(commands || people);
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
  // The room's / key: the box opens with "/" in it and the palette up. Adjusted while rendering
  // (React's "adjust state on a prop change"); the focus and the parent's word follow in an effect.
  const [prefilled, setPrefilled] = useState<number | null>(null);
  if (prefill && prefill.nonce !== prefilled) {
    setPrefilled(prefill.nonce);
    setText(prefill.text);
    setDismissed(false);
    setActive(0);
    setSendError(null);
  }
  const onPrefilledRef = useRef(onPrefilled);
  useLayoutEffect(() => {
    onPrefilledRef.current = onPrefilled;
  });
  useEffect(() => {
    if (prefilled === null) return;
    const element = input.current;
    element?.focus({ preventScroll: true });
    const end = element?.value.length ?? 0;
    element?.setSelectionRange?.(end, end);
    onPrefilledRef.current?.();
  }, [prefilled]);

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
    setSendError(null);
    // Typing a command is not "typing" in the room.
    if (!value.startsWith("/") || !commands) onTyping?.(value.trim() !== "");
    else onTyping?.(false);
  };
  const pick = (suggestion: Suggestion) => {
    // A locked room says why instead of filling in.
    if (suggestion.disabled) return setSendError(`${suggestion.label}: ${suggestion.disabled}.`);
    if (suggestion.person && !isCommand) picked.current = [suggestion.person.sub, ...picked.current];
    setText(suggestion.value);
    setActive(0);
    setDismissed(false);
    setSendError(null);
    input.current?.focus({ preventScroll: true });
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) return;
    if (isCommand && onCommand && commands) {
      if (!online) return;
      // Checked before it goes: a bad line stays in the box with the reason under it, never sent.
      const parsed = parseCommand(trimmed, commands);
      if (!parsed.ok) return setSendError(parsed.error);
      onTyping?.(false);
      onCommand(trimmed);
      setText("");
      setDismissed(false);
      setSendError(null);
      input.current?.focus({ preventScroll: true });
      return;
    }
    if (blocked) return;
    onTyping?.(false);
    const byPick = (one: CommandPerson) => (picked.current.includes(one.sub) ? 0 : 1);
    const named = findMentions(
      trimmed,
      [...(people ?? [])].sort((a, b) => byPick(a) - byPick(b)),
    );
    const mentions = [...new Set(named.map((found) => found.person.sub))].slice(0, CHAT_MENTIONS_MAX);
    picked.current = [];
    if (mentions.length > 0) onSend(trimmed, mentions);
    else onSend(trimmed);
    setText("");
    input.current?.focus({ preventScroll: true });
  };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    // Esc on a lone "/" (nothing typed after it): clear it and give the keys back to the room.
    if (event.key === "Escape" && isCommand && text.trim() === "/") {
      event.preventDefault();
      event.stopPropagation();
      setText("");
      setDismissed(false);
      setSendError(null);
      (onLeave ?? onClose)?.();
      return;
    }
    if (open) {
      const step =
        event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" || (event.key === "Tab" && event.shiftKey) ? -1 : 0;
      if (step !== 0) {
        event.preventDefault();
        setActive((shownActive + step + suggestions.length) % suggestions.length);
        return;
      }
      const chosen = suggestions[shownActive];
      // Tab always completes (Shift+Tab steps back); Enter completes unless the line already is
      // that completion (then it runs). Completing adds a space when an argument follows.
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
            <li
              key={line.id}
              className={cn(
                "break-words",
                mentionsYou(line, you) && "-mx-1.5 rounded-md bg-accent-primary/10 px-1.5 py-1",
              )}
            >
              <span className={cn("font-medium", line.sub === you && "text-accent-primary")}>
                {line.sub === you ? "You" : line.name}
              </span>{" "}
              <span className="text-12 text-tertiary tabular-nums">{clockText(new Date(line.at))}</span>
              {line.bubble ? (
                <ChatBubble {...line.bubble} className="my-1.5 w-fit">
                  <LineText line={line} you={you} />
                </ChatBubble>
              ) : (
                <>
                  <br />
                  <LineText line={line} you={you} />
                </>
              )}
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
            {...(isCommand ? {} : { label: "People to mention", enter: "mention" })}
          />
        )}
        <Label htmlFor="lobby-chat" className="sr-only">
          Message
        </Label>
        <div className="relative min-w-0 flex-1">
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
            role={completes ? "combobox" : undefined}
            aria-autocomplete={completes ? "list" : undefined}
            aria-expanded={completes ? open : undefined}
            aria-controls={open ? "lobby-chat-commands" : undefined}
            aria-activedescendant={open ? optionId("lobby-chat-commands", shownActive) : undefined}
            aria-invalid={problem ? true : undefined}
            aria-describedby={problem ? "lobby-chat-problem" : hint ? "lobby-chat-hint" : undefined}
            onChange={(event) => change(event.target.value)}
            onBlur={() => onTyping?.(false)}
            onKeyDown={onKeyDown}
            className="w-full text-16 sm:h-10 lg:text-14 pointer-coarse:h-11"
          />
          {ghost && text.length + ghost.length <= GHOST_MAX && (
            // The rest of the highlighted completion, greyed in place; Tab takes it.
            <span
              aria-hidden
              className="pointer-events-none absolute inset-0 flex items-center overflow-hidden px-3 text-16 whitespace-pre lg:text-14"
            >
              <span className="invisible">{text}</span>
              <span className="text-placeholder">{ghost}</span>
            </span>
          )}
        </div>
        <Button
          type="submit"
          size="icon"
          className="size-10 pointer-coarse:size-11"
          aria-label="Send"
          disabled={text.trim() === "" || (isCommand ? !online : blocked)}
          // Keep the box focused: the button must not take focus on tap.
          onMouseDown={(event) => event.preventDefault()}
        >
          <SendHorizontal aria-hidden />
        </Button>
      </form>
      {problem ? (
        <p id="lobby-chat-problem" role="alert" className="-mt-1 px-1 text-12 text-danger-primary">
          {problem}
        </p>
      ) : (
        hint && (
          <p id="lobby-chat-hint" className="-mt-1 truncate px-1 text-12 text-tertiary">
            {hint.parts.map((part, index) => (
              <span key={index} className={cn("font-mono", part.active && "font-semibold text-primary")}>
                {index > 0 ? " " : ""}
                {part.text}
              </span>
            ))}
            <span> · {hint.spec.description}</span>
          </p>
        )
      )}
    </div>
  );
}

const mentionsYou = (line: ChatLine, you: string | null) =>
  you !== null && line.sub !== you && Boolean(line.mentions?.some((one) => one.sub === you));

/** A line's text with the names it mentions marked, yours the strongest. */
function LineText({ line, you }: { line: ChatLine; you: string | null }) {
  const found = line.mentions ? findMentions(line.text, line.mentions) : [];
  if (found.length === 0) return <>{line.text}</>;
  return (
    <>
      {found.map(({ person, start, end }, index) => (
        <Fragment key={start}>
          {line.text.slice(found[index - 1]?.end ?? 0, start)}
          <span className={cn("text-accent-primary", person.sub === you ? "font-semibold" : "font-medium")}>
            {line.text.slice(start, end)}
          </span>
        </Fragment>
      ))}
      {line.text.slice(found.at(-1)!.end)}
    </>
  );
}

/** Longer than this, the line scrolls inside the box and the ghost text could not line up: none. */
const GHOST_MAX = 44;
