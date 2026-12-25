import { CHAT_MAX, CHAT_MENTIONS_MAX, findMentions, type RoomFile } from "@plaza/contracts";
import { ArrowDown, SendHorizontal } from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Button } from "../../components/ui/button";
import { Label } from "../../components/ui/label";
import { Textarea } from "../../components/ui/textarea";
import { cn } from "../../lib/utils";
import { clockText, fullDate } from "../common/time";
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
import { ChatAttachButtons, ChatTray, useRoomUploads } from "./chat-files";
import { ChatLog } from "./chat-log";
import { EmojiButton } from "./emoji-button";
import type { ChatNotice } from "./lobby-session";
import type { ChatLine } from "./lobby-state";
import { useChatScroll } from "./use-chat-scroll";

type Props = {
  lines: ChatLine[];
  you: string | null;
  /** ISO time the mute ends, or null. */
  mutedUntil: string | null;
  notice: ChatNotice;
  /** False while not in the room. */
  online: boolean;
  /** `mentions`: who the "@Name"s in the text mean; left out when there are none. */
  onSend: (text: string, mentions?: string[], files?: readonly RoomFile[]) => boolean | void;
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
  /** Lines of others that came in while the chat was closed: "New messages" stands above them. */
  unread?: number;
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
  unread = 0,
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
  const input = useRef<HTMLTextAreaElement>(null);
  const shown = useMemo(() => (limit ? lines.slice(-limit) : lines), [lines, limit]);
  // As it was on opening: reading takes the count away at once, the separator stays where it was.
  const [firstNew] = useState(() =>
    unread > 0 ? (lines.filter((line) => !line.system && line.sub !== you).at(-unread)?.id ?? null) : null,
  );
  const { view: log, content, onScroll, waiting, toEnd } = useChatScroll(shown, you);
  const uploads = useRoomUploads();
  const [over, setOver] = useState(false);
  /** Files that a drag or the clipboard brings, when chatting is possible. */
  const take = (event: { preventDefault: () => void }, data: DataTransfer | null) => {
    const found = [...(data?.files ?? [])];
    if (found.length === 0) return;
    event.preventDefault();
    if (!blocked) uploads.add(found);
  };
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

  // One row that grows with its text.
  useLayoutEffect(() => {
    const element = input.current;
    if (!element) return;
    element.style.height = "auto";
    // Empty it is one row, however long the placeholder is.
    if (text && element.scrollHeight > 0) element.style.height = `${Math.min(element.scrollHeight + 2, GROW_MAX_PX)}px`;
  }, [text]);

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

  /** Where the cursor is. */
  const insert = (emoji: string) => {
    const element = input.current;
    const from = element?.selectionStart ?? text.length;
    const next = `${text.slice(0, from)}${emoji}${text.slice(element?.selectionEnd ?? from)}`;
    if (next.length > CHAT_MAX) return;
    change(next);
    requestAnimationFrame(() => {
      element?.focus({ preventScroll: true });
      element?.setSelectionRange(from + emoji.length, from + emoji.length);
    });
  };

  const submit = (event: { preventDefault: () => void }) => {
    event.preventDefault();
    const trimmed = text.trim();
    if (!trimmed && !(uploads.items.length > 0 && uploads.ready)) return;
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
    if (blocked || !uploads.ready) return;
    onTyping?.(false);
    const byPick = (one: CommandPerson) => (picked.current.includes(one.sub) ? 0 : 1);
    const named = findMentions(
      trimmed,
      [...(people ?? [])].sort((a, b) => byPick(a) - byPick(b)),
    );
    const mentions = [...new Set(named.map((found) => found.person.sub))].slice(0, CHAT_MENTIONS_MAX);
    picked.current = [];
    const files = uploads.items.flatMap((item) => item.file ?? []);
    // Not connected this moment: the files stay for another try.
    if (files.length > 0 && onSend(trimmed, mentions.length > 0 ? mentions : undefined, files) === false) return;
    if (files.length > 0) uploads.clear();
    else if (mentions.length > 0) onSend(trimmed, mentions);
    else onSend(trimmed);
    setText("");
    input.current?.focus({ preventScroll: true });
  };
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    // The Enter that picks a word from an input method's list.
    if (event.nativeEvent.isComposing || event.keyCode === 229) return;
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
      if (
        chosen &&
        (event.key === "Tab" || (event.key === "Enter" && !event.shiftKey && chosen.value.trim() !== text.trim()))
      ) {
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
    // Enter sends and Shift+Enter is a new line, as in Space's Chat; on a touch keyboard Enter is a new line and the button sends.
    if (event.key === "Enter" && !event.shiftKey && (isCommand || !touchKeyboard())) return submit(event);
    if (event.key !== "Escape" || !onClose) return;
    event.preventDefault();
    event.stopPropagation();
    onClose();
  };

  return (
    <div
      className={cn("relative flex min-h-0 flex-col", className)}
      onDragOver={(event) => {
        if (!event.dataTransfer.types.includes("Files")) return;
        event.preventDefault();
        setOver(!blocked);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(false);
      }}
      onDrop={(event) => {
        setOver(false);
        take(event, event.dataTransfer);
      }}
    >
      {over && (
        <p className="pointer-events-none absolute inset-0 z-10 grid place-items-center rounded-lg border-2 border-dashed border-accent-strong bg-surface-1/90 text-14 font-medium">
          Drop to add to the chat
        </p>
      )}
      <div className="relative flex min-h-0 flex-1 flex-col">
        <div
          ref={log}
          onScroll={onScroll}
          className="flex min-h-0 flex-1 flex-col overflow-x-hidden overflow-y-auto overscroll-contain"
        >
          <ChatLog
            lines={shown}
            you={you}
            firstNew={firstNew}
            today={fullDate(now)}
            canModerate={Boolean(commands?.isAdmin)}
            view={log}
            content={content}
          />
        </div>
        {waiting > 0 && (
          <Button
            size="sm"
            variant="outline"
            className="absolute right-3 bottom-3 border-subtle bg-surface-1 text-accent-primary shadow-raised-200 hover:bg-layer-1 pointer-coarse:h-11"
            onClick={toEnd}
          >
            <ArrowDown aria-hidden />
            {waiting} new {waiting === 1 ? "message" : "messages"}
          </Button>
        )}
      </div>
      <div className="flex shrink-0 flex-col gap-2 border-t border-subtle p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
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
        <ChatTray uploads={uploads} />
        <form onSubmit={submit} className="relative flex items-end gap-1 sm:gap-1.5">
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
          <ChatAttachButtons disabled={blocked} onFiles={uploads.add} />
          <EmojiButton disabled={blocked} onPick={insert} />
          <div className="relative min-w-0 flex-1">
            <Textarea
              ref={input}
              rows={1}
              id="lobby-chat"
              value={text}
              maxLength={CHAT_MAX}
              // Muted, the box stays open for commands; a chat line is refused at send.
              disabled={commands && onCommand ? !online : blocked}
              autoComplete="off"
              placeholder={online ? (commands ? "Message or /help" : "Message") : "Join a room to chat"}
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
              onPaste={(event) => take(event, event.clipboardData)}
              className={cn(
                "block max-h-[35dvh] min-h-9 resize-none overflow-y-auto rounded-2xl border border-subtle bg-layer-1 px-3.5 py-2 hover:bg-layer-1 focus-visible:border-accent-strong focus-visible:ring-0 pointer-coarse:min-h-11 pointer-coarse:py-2.5",
                WRITTEN,
              )}
            />
            {ghost && text.length + ghost.length <= GHOST_MAX && (
              // The rest of the highlighted completion, greyed in place; Tab takes it.
              <span
                aria-hidden
                className={cn(
                  "pointer-events-none absolute inset-0 flex items-start overflow-hidden border border-transparent px-3.5 py-2 whitespace-pre pointer-coarse:py-2.5",
                  WRITTEN,
                )}
              >
                <span className="invisible">{text}</span>
                <span className="text-placeholder">{ghost}</span>
              </span>
            )}
          </div>
          <Button
            type="submit"
            size="icon"
            className="size-9 pointer-coarse:size-11"
            aria-label="Send"
            disabled={
              isCommand ? !online : blocked || !uploads.ready || (text.trim() === "" && uploads.items.length === 0)
            }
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
    </div>
  );
}

/** Five or so lines, then the box scrolls. */
const GROW_MAX_PX = 160;
/** Size and line height of the text and of the ghost behind it. Under 16 px an iPhone zooms in on focus. */
const WRITTEN = "text-13 leading-normal max-sm:text-16 pointer-coarse:text-16";
const touchKeyboard = () => typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;

/** Longer than this, the line scrolls inside the box and the ghost text could not line up: none. */
const GHOST_MAX = 44;
