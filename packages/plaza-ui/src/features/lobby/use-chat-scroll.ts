import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

/** This close to the end still counts as reading the newest line. */
const NEAR_PX = 64;

/** How many of `lines` came after the one with `lastId`; all of them when it is no longer kept. */
export const linesAfter = (lines: readonly { id: string }[], lastId: string | undefined) =>
  lines.length - 1 - lines.findIndex((line) => line.id === lastId);

type Box = Pick<HTMLElement, "scrollHeight" | "scrollTop" | "clientHeight">;

/**
 * Whether the reader is still at the end after a scroll event. Only going up leaves it: a keyboard that opens or a picture that
 * loads also moves the end away and fires the event, sometimes before the size is reported.
 */
export const staysAtEnd = (box: Box, lastTop: number, was: boolean) =>
  box.scrollHeight - box.scrollTop - box.clientHeight <= NEAR_PX || (was && box.scrollTop >= lastTop);

/**
 * Keeps a chat log at its newest line: while you are at the end, and always for a line of your own. Scrolled up it stays where it is
 * and counts what came in (`waiting`). A picture that loads late, the phone's keyboard and a turned screen change the sizes, not
 * the place: at the end stays at the end.
 */
export function useChatScroll(lines: readonly { id: string; sub: string }[], you: string | null) {
  const view = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLOListElement>(null);
  const atEnd = useRef(true);
  const top = useRef(0);
  const last = useRef<string | undefined>(undefined);
  const [waiting, setWaiting] = useState(0);

  const toEnd = useCallback(() => {
    atEnd.current = true;
    setWaiting(0);
    const element = view.current;
    if (!element) return;
    element.scrollTop = element.scrollHeight;
    top.current = element.scrollTop;
  }, []);

  const newest = lines.at(-1);
  useLayoutEffect(() => {
    if (newest?.id === last.current) return;
    const fresh = linesAfter(lines, last.current);
    last.current = newest?.id;
    // Your own line, or the answer to your own command (it has no sender).
    if (atEnd.current || newest?.sub === you || newest?.sub === "") toEnd();
    else setWaiting((count) => count + fresh);
  }, [newest?.id, newest?.sub, lines, you, toEnd]);

  useEffect(() => {
    if (typeof ResizeObserver === "undefined" || !view.current || !content.current) return;
    const observer = new ResizeObserver(() => {
      if (atEnd.current) toEnd();
    });
    observer.observe(view.current);
    observer.observe(content.current);
    return () => observer.disconnect();
  }, [toEnd]);

  const onScroll = () => {
    const element = view.current!;
    atEnd.current = staysAtEnd(element, top.current, atEnd.current);
    top.current = element.scrollTop;
    if (atEnd.current) setWaiting(0);
    if (atEnd.current && element.scrollHeight - element.scrollTop - element.clientHeight > NEAR_PX) toEnd();
  };
  return { view, content, onScroll, waiting, toEnd };
}
