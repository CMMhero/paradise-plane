import { memo, useEffect, useMemo, type RefObject } from "react";
import { chatBubbleProps, usePersonStyles } from "../../components/cosmetics";
import { PersonAvatar } from "../../components/person-avatar";
import { cn } from "../../lib/utils";
import { clockText } from "../common/time";
import { OpenProfile, PersonLink } from "../profiles/profile-popup";
import { ChatFiles } from "./chat-files";
import { chatParts, chatRows, type ChatRow } from "./chat-rows";
import type { ChatLine } from "./lobby-state";

/*
 * The room chat's messages, drawn like Space's Chat: bubbles in the style each person wears, yours on the right, the others' on the
 * left with their photo and name over the first of a group, the tail and the time at its last. The bubble itself is the one Space
 * uses (`chatBubbleProps`). Memoized: typing in the box below draws none of it again.
 */

/** Bubbles, borders and names that scrolled out of `view` stand still (cosmetics.css, `data-still`). */
function useStillAway(view: RefObject<HTMLElement>, content: RefObject<HTMLElement>, rows: unknown) {
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined" || !content.current) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const { target, isIntersecting } of entries) target.toggleAttribute("data-still", !isIntersecting);
      },
      { root: view.current, rootMargin: "60px" },
    );
    for (const row of content.current.children) observer.observe(row);
    return () => observer.disconnect();
  }, [view, content, rows]);
}

export const ChatLog = memo(function ChatLog({
  lines,
  you,
  firstNew,
  today,
  canModerate,
  view,
  content,
}: {
  lines: readonly ChatLine[];
  you: string | null;
  firstNew: string | null;
  /** `fullDate` of now. */
  today: string;
  /** May take anybody's files out of the chat. */
  canModerate: boolean;
  view: RefObject<HTMLDivElement>;
  content: RefObject<HTMLOListElement>;
}) {
  const rows = useMemo(() => chatRows(lines, { you, firstNew, today }), [lines, you, firstNew, today]);
  useStillAway(view, content, rows);
  return (
    <ol
      ref={content}
      role="log"
      aria-live="polite"
      aria-label="Chat"
      className="flex shrink-0 grow flex-col px-3 py-2 text-13"
    >
      {rows.length === 0 && <li className="m-auto text-secondary">No messages yet. Say hi.</li>}
      {rows.map((row) => (
        <Row key={row.key} row={row} you={you} canModerate={canModerate} />
      ))}
    </ol>
  );
});

function Row({ row, you, canModerate }: { row: ChatRow; you: string | null; canModerate: boolean }) {
  if (row.kind === "day")
    return (
      <li className="my-3 flex justify-center">
        <span className="rounded-md bg-layer-3 px-2.5 py-1 text-12 font-medium text-secondary">{row.label}</span>
      </li>
    );
  if (row.kind === "new")
    return (
      <li className="my-3 flex items-center gap-2 text-12 font-medium text-accent-primary">
        <span aria-hidden className="h-px flex-1 bg-accent-primary/40" />
        New messages
        <span aria-hidden className="h-px flex-1 bg-accent-primary/40" />
      </li>
    );
  if (row.kind === "note") return <Note line={row.line} />;
  return (
    <Message line={row.line} mine={row.mine} first={row.first} last={row.last} you={you} canModerate={canModerate} />
  );
}

/** A quiet line in the middle: what someone did (`/me`), or a command's answer. A longer answer (/help) reads as a list. */
function Note({ line }: { line: ChatLine }) {
  const list = line.text.includes("\n");
  return (
    <li
      className={cn(
        "my-1.5 text-12 [overflow-wrap:anywhere] text-secondary",
        list ? "rounded-lg bg-layer-1 px-3 py-2 whitespace-pre-line" : "mx-auto max-w-[85%] text-center",
      )}
    >
      {line.me ? (
        <span className="italic">
          * <PersonLink sub={line.sub} name={line.name} /> <Words line={line} you={null} onAccent={false} />{" "}
          <span className="text-11 text-tertiary not-italic tabular-nums">{clockText(new Date(line.at))}</span>
        </span>
      ) : (
        line.text
      )}
    </li>
  );
}

const mentionsYou = (line: ChatLine, you: string | null) =>
  you !== null && line.sub !== you && Boolean(line.mentions?.some((one) => one.sub === you));

/** Around a styled bubble, whose own edge has a shape already. */
const CALLED = { outline: "2px solid var(--border-warning-strong)", outlineOffset: 3, borderRadius: 14 };

const Message = memo(function Message({
  line,
  mine,
  first,
  last,
  you,
  canModerate,
}: {
  line: ChatLine;
  mine: boolean;
  first: boolean;
  last: boolean;
  you: string | null;
  canModerate: boolean;
}) {
  const styled = chatBubbleProps({ style: line.bubble?.style, colour: line.bubble?.colour, mine, tail: last });
  const called = mentionsYou(line, you);
  const onAccent = mine && !styled;
  const name = !mine && first && (
    <p className={cn("max-w-full truncate text-12 font-semibold text-accent-primary", styled ? "mb-1" : "mb-0.5")}>
      <PersonLink sub={line.sub} name={line.name} />
    </p>
  );
  return (
    <li className={cn("flex items-end gap-2", first ? "mt-3 first:mt-1" : "mt-0.5", mine && "justify-end")}>
      {!mine && <span className="w-7 shrink-0">{first && <Face line={line} />}</span>}
      <div className={cn("flex max-w-[85%] min-w-0 flex-col", mine ? "items-end" : "items-start")}>
        {styled && name}
        {/* The name stands over the group's first line only; read out, every line has one. */}
        {(mine || !first) && <span className="sr-only">{mine ? "You" : line.name}: </span>}
        <div className={cn("max-w-full", styled && last && "mb-2")} style={styled && called ? CALLED : undefined}>
          <div
            {...styled}
            className={
              styled
                ? cn(styled.className, "block text-left")
                : cn(
                    "rounded-2xl px-3 py-1.5 [overflow-wrap:anywhere]",
                    onAccent
                      ? "bg-accent-primary text-on-color"
                      : called
                        ? "border-2 border-warning-strong bg-layer-3 text-primary"
                        : "bg-layer-3 text-primary",
                  )
            }
          >
            {!styled && name}
            {!line.noText && (
              <p className="leading-relaxed whitespace-pre-line">
                <Words line={line} you={you} onAccent={onAccent} />
              </p>
            )}
            {line.files && <ChatFiles files={line.files} canRemove={mine || canModerate} />}
            {last && (
              <p
                className={cn(
                  "mt-0.5 text-right text-11 whitespace-nowrap tabular-nums",
                  onAccent ? "text-on-color" : "text-tertiary",
                )}
              >
                {clockText(new Date(line.at))}
              </p>
            )}
          </div>
        </div>
      </div>
    </li>
  );
});

/** Their photo in its border; without one their lobby character. Opens their profile. */
function Face({ line }: { line: ChatLine }) {
  const { look } = usePersonStyles(line.sub);
  return (
    <OpenProfile sub={line.sub} name={line.name} variant="face">
      <PersonAvatar sub={line.sub} name={line.name} url={line.picture} look={line.look ?? look} size={28} />
    </OpenProfile>
  );
}

/** The words with their links, and the names they mention as in Space: yours the strongest. */
function Words({ line, you, onAccent }: { line: ChatLine; you: string | null; onAccent: boolean }) {
  return chatParts(line.text, line.mentions).map((part, index) =>
    part.kind === "text" ? (
      part.text
    ) : part.kind === "link" ? (
      <a
        key={index}
        href={part.text}
        target="_blank"
        rel="noopener noreferrer"
        className="underline underline-offset-2 hover:opacity-80"
      >
        {part.text}
      </a>
    ) : (
      <span
        key={index}
        className={cn(
          "rounded-sm px-1 font-semibold",
          onAccent
            ? "bg-black/20 text-on-color"
            : part.sub === you
              ? "bg-warning-primary text-on-color"
              : "bg-accent-subtle text-accent-primary",
        )}
      >
        {part.text}
      </span>
    ),
  );
}
