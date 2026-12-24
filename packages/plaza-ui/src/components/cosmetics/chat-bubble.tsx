import { LobbyChatBubble } from "@plaza/contracts";
import type { CSSProperties, ReactNode } from "react";
import { cn } from "../../lib/utils";
import { bubbleColours } from "./bubble-palette";
import "./cosmetics-bubbles.css";

/*
 * A chat message in the bubble its sender picked in the lobby (`LobbyAvatar.chat_bubble`), for chats
 * written in HTML: Plaza's room chat and Space's Chat. The canvas draws the same styles over heads.
 *
 * Inside a styled bubble Space's text, surface, border and accent variables are the bubble's own, so
 * quotes, file rows, code, links and small print written with the usual classes stay readable on it in
 * light and dark mode without knowing the style.
 */

export type ChatBubbleLook = {
  style: string | null | undefined;
  /** The sender's body colour, for the `tint` style. */
  colour?: string | null;
};
export type ChatBubbleOptions = ChatBubbleLook & {
  /** On the right: the tail sits there. */
  mine?: boolean;
  /** The last of a run of messages: it has the tail, and moves when the style does. */
  tail?: boolean;
};

/**
 * What to put on the element that is the bubble, for a host that has its own element for it (a menu
 * trigger). Null for `classic` or an id this build does not know: draw the bubble you always did.
 */
export function chatBubbleProps({
  style,
  colour,
  mine = false,
  tail = true,
}: ChatBubbleOptions): { className: string; style: CSSProperties; "data-bubble": string } | null {
  const id = LobbyChatBubble.safeParse(style).data;
  if (!id || id === "classic") return null;
  const { ink, paper, edge, trim } = bubbleColours(id, colour ?? "");
  const vars: Record<string, string> = { "--pzb-ink": ink, "--pzb-edge": edge };
  paper.forEach((value, i) => (vars[`--pzb-p${i + 1}`] = value));
  trim.forEach((value, i) => (vars[`--pzb-t${i + 1}`] = value));
  return {
    className: cn("pz-bubble", `pz-bubble--${id}`, mine && "pz-bubble--mine", tail && "pz-bubble--tail"),
    style: vars as CSSProperties,
    "data-bubble": id,
  };
}

/** The bubble as an element of its own. `plainClassName` is the look for the classic style. */
export function ChatBubble({
  children,
  className,
  plainClassName,
  ...options
}: ChatBubbleOptions & { children: ReactNode; className?: string; plainClassName?: string }) {
  const styled = chatBubbleProps(options);
  if (!styled) return <div className={cn(plainClassName, className)}>{children}</div>;
  return (
    <div {...styled} className={cn(styled.className, className)}>
      {children}
    </div>
  );
}
