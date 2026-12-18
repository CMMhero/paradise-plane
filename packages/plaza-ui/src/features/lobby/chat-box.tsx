import { CHAT_MAX, EMOTE_GLYPH, type LobbyEmote } from "@plaza/contracts";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "../../components/ui/button";
import { clockText } from "../common/time";
import { useNow } from "../common/use-now";
import type { ChatLine } from "./lobby-state";

export const CHAT_LOG_LINES = 20;
const EMOTES: LobbyEmote[] = ["wave", "clap", "coffee", "fire"];
const EMOTE_LABEL: Record<LobbyEmote, string> = { wave: "Wave", clap: "Clap", coffee: "Coffee", fire: "Fire" };

export type ChatNotice = "rate_limited" | "read_only" | null;

type Props = {
  lines: ChatLine[];
  /** ISO time the mute ends, or null. */
  mutedUntil: string | null;
  notice: ChatNotice;
  /** False while the socket is not open. */
  online: boolean;
  onSend: (text: string) => void;
  onEmote: (emote: LobbyEmote) => void;
};

export function ChatBox({ lines, mutedUntil, notice, online, onSend, onEmote }: Props) {
  const [text, setText] = useState("");
  const now = useNow(5_000);
  const muted = mutedUntil !== null && Date.parse(mutedUntil) > now.getTime();
  const blocked = muted || !online;
  const log = useRef<HTMLOListElement>(null);
  const shown = lines.slice(-CHAT_LOG_LINES);

  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight });
  }, [shown.length]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || blocked) return;
    onSend(trimmed);
    setText("");
  };

  return (
    <section aria-labelledby="chat-heading" className="flex flex-col gap-3 rounded-xl border bg-layer-1 p-5">
      <h2 id="chat-heading" className="text-16 font-semibold">
        Chat
      </h2>
      <ol
        ref={log}
        role="log"
        aria-live="polite"
        aria-label="Chat transcript"
        className="flex h-40 flex-col gap-1 overflow-y-auto rounded-lg bg-surface-1 p-3 text-14"
      >
        {shown.length === 0 && <li className="text-secondary">No messages yet.</li>}
        {shown.map((line) => (
          <li key={line.id} className="break-words">
            <span className="font-medium">{line.name}</span>: {line.text}
            <span className="sr-only"> at {clockText(new Date(line.at))}</span>
          </li>
        ))}
      </ol>
      {muted && (
        <p className="text-14 text-danger-primary" role="status">
          You are muted until {clockText(new Date(mutedUntil))}. You can still walk around.
        </p>
      )}
      {!muted && notice === "rate_limited" && (
        <p className="text-14 text-danger-primary" role="status">
          Slow down a little. Try again in a moment.
        </p>
      )}
      {!muted && notice === "read_only" && (
        <p className="text-14 text-secondary" role="status">
          The lobby is read-only right now.
        </p>
      )}
      <form onSubmit={submit} className="flex gap-2">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <label htmlFor="lobby-chat" className="sr-only">
            Message
          </label>
          <input
            id="lobby-chat"
            value={text}
            maxLength={CHAT_MAX}
            disabled={blocked}
            autoComplete="off"
            placeholder="Say something"
            onChange={(event) => setText(event.target.value)}
            className="h-8 w-full rounded-lg border bg-surface-1 px-2 text-14 text-primary focus-visible:ring-3 focus-visible:ring-accent-strong/50 focus-visible:outline-none disabled:opacity-50"
          />
          <span className="text-12 text-secondary" aria-hidden>
            {text.length}/{CHAT_MAX}
          </span>
        </div>
        <Button type="submit" disabled={blocked || text.trim() === ""}>
          Send
        </Button>
      </form>
      <div role="group" aria-label="Emotes" className="flex gap-2">
        {EMOTES.map((emote) => (
          <Button
            key={emote}
            type="button"
            variant="outline"
            size="icon"
            disabled={blocked}
            aria-label={EMOTE_LABEL[emote]}
            title={EMOTE_LABEL[emote]}
            onClick={() => onEmote(emote)}
          >
            <span aria-hidden>{EMOTE_GLYPH[emote]}</span>
          </Button>
        ))}
      </div>
    </section>
  );
}
