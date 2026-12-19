import type { IssuePriority, KanbanData, KanbanGroup, MoveStateGroup } from "@plaza/contracts";
import { useQueryClient } from "@tanstack/react-query";
import { Ellipsis } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "../components/ui/dropdown-menu";
import { usePlazaLocation } from "../plaza-context";
import { DROP_GROUPS, groupLabel, MOVE_TARGETS, moveKanbanCard, type KanbanCard } from "./kanban-move";

const PRIORITY_COLOR: Record<IssuePriority, string> = {
  urgent: "var(--s-red)",
  high: "var(--s-amber)",
  medium: "var(--s-blue)",
  low: "var(--s-green)",
  none: "var(--s-fg2)",
};

const COLUMN_NAME: Record<KanbanGroup, string> = {
  backlog: "Backlog",
  unstarted: "To do",
  started: "In progress",
  completed: "Done this week",
};

/** Pixels the pointer must travel before a mouse press becomes a drag. */
const DRAG_SLOP = 5;
/** How long a finger rests on a card before it lifts, so a swipe still scrolls the columns. */
const LONG_PRESS_MS = 350;
/** A finger that travels this far before the press completes is scrolling, not dragging. */
const SCROLL_SLOP = 8;
const NOTICE_MS = 4_000;

type Lift = {
  ref: string;
  name: string;
  x: number;
  y: number;
  /** Where inside the card the pointer took hold. */
  grabX: number;
  width: number;
  host: Element;
  over: MoveStateGroup | null;
};

type Press = {
  card: KanbanCard;
  name: string;
  from: KanbanGroup;
  pointer: number;
  touch: boolean;
  startX: number;
  startY: number;
  grabX: number;
  rect: DOMRect;
  host: Element | null;
  timer: ReturnType<typeof setTimeout> | null;
  lifted: boolean;
};

/** The drop column under a point, or null. The lifted card ignores pointers, so it never hides it. */
function dropColumnAt(x: number, y: number): MoveStateGroup | null {
  const at = typeof document.elementFromPoint === "function" ? document.elementFromPoint(x, y) : null;
  const group = at?.closest<HTMLElement>("[data-drop]")?.dataset.drop;
  return DROP_GROUPS.find((candidate) => candidate === group) ?? null;
}

type ViewProps = {
  data: KanbanData;
  /** Set on Home, where the person's cards can be moved. A display shows the same board read only. */
  onMove?: (card: KanbanCard, to: MoveStateGroup) => void;
  /** Refs with a move in flight. */
  pending?: ReadonlySet<string>;
  notice?: string | null;
  /** A line for screen readers after a move. */
  announce?: string;
};

/**
 * The columns. A card opens its item in Space. Where moving is on, a card also drags to another
 * column (mouse and pen at once, a finger after a short press) and has a "Move to" menu for the
 * keyboard and for phones. Cards of the "Done this week" column come from the XP ledger, so they
 * neither drag nor take drops.
 */
export function KanbanView({ data, onMove, pending, notice, announce }: ViewProps) {
  const { workspaceSlug, mode } = usePlazaLocation();
  const href = (ref: string) => (mode === "app" && workspaceSlug ? `/${workspaceSlug}/browse/${ref}/` : null);
  const [lift, setLift] = useState<Lift | null>(null);
  const press = useRef<Press | null>(null);
  const swallowClick = useRef(false);
  const lifted = lift !== null;

  useEffect(() => {
    if (!lifted) return;
    // A finger that has lifted a card must not also scroll the page under it.
    const hold = (event: TouchEvent) => event.cancelable && event.preventDefault();
    const cancel = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      press.current = null;
      setLift(null);
    };
    window.addEventListener("touchmove", hold, { passive: false });
    window.addEventListener("keydown", cancel);
    return () => {
      window.removeEventListener("touchmove", hold);
      window.removeEventListener("keydown", cancel);
    };
  }, [lifted]);

  const stop = () => {
    const current = press.current;
    if (current?.timer) clearTimeout(current.timer);
    press.current = null;
    setLift(null);
  };
  useEffect(
    () => () => {
      if (press.current?.timer) clearTimeout(press.current.timer);
    },
    [],
  );

  const raise = (current: Press, x: number, y: number) => {
    current.lifted = true;
    if (current.timer) clearTimeout(current.timer);
    current.timer = null;
    navigator.vibrate?.(8);
    setLift({
      ref: current.card.ref,
      name: current.name,
      x,
      y,
      grabX: current.grabX,
      width: current.rect.width,
      host: current.host ?? document.body,
      over: dropColumnAt(x, y),
    });
  };

  const onDown = (card: KanbanCard, name: string, from: KanbanGroup) => (event: React.PointerEvent<HTMLLIElement>) => {
    if (!onMove || (event.pointerType === "mouse" && event.button !== 0) || pending?.has(card.ref)) return;
    if ((event.target as Element).closest("[data-no-drag]")) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const current: Press = {
      card,
      name,
      from,
      pointer: event.pointerId,
      touch: event.pointerType !== "mouse",
      startX: event.clientX,
      startY: event.clientY,
      grabX: event.clientX - rect.left,
      rect,
      host: event.currentTarget.closest(".sb-root"),
      timer: null,
      lifted: false,
    };
    press.current = current;
    if (current.touch) current.timer = setTimeout(() => raise(current, current.startX, current.startY), LONG_PRESS_MS);
  };

  const onMoveEvent = (event: React.PointerEvent<HTMLLIElement>) => {
    const current = press.current;
    if (!current || event.pointerId !== current.pointer) return;
    const distance = Math.hypot(event.clientX - current.startX, event.clientY - current.startY);
    if (!current.lifted) {
      if (current.touch && distance > SCROLL_SLOP) return stop();
      if (!current.touch && distance > DRAG_SLOP) {
        try {
          event.currentTarget.setPointerCapture(event.pointerId);
        } catch {
          // A pointer the browser no longer tracks; the lift still follows window moves.
        }
        raise(current, event.clientX, event.clientY);
      }
      return;
    }
    const over = dropColumnAt(event.clientX, event.clientY);
    setLift((held) => held && { ...held, x: event.clientX, y: event.clientY, over });
  };

  const onUp = (event: React.PointerEvent<HTMLLIElement>) => {
    const current = press.current;
    if (!current || event.pointerId !== current.pointer) return;
    const target = current.lifted ? dropColumnAt(event.clientX, event.clientY) : null;
    if (current.lifted) swallowClick.current = true;
    stop();
    if (target && target !== current.from) onMove?.(current.card, target);
  };

  const columns = data.columns;
  return (
    <div className="sb-tile sb-kanban" data-lifted={lifted || undefined}>
      <div className="cols">
        {columns.map((column) => {
          const droppable = Boolean(onMove) && DROP_GROUPS.includes(column.group as MoveStateGroup);
          return (
            <section
              key={column.group}
              aria-label={COLUMN_NAME[column.group]}
              data-drop={droppable ? column.group : undefined}
              data-over={lift?.over === column.group || undefined}
            >
              <span className="sb-lbl">
                {COLUMN_NAME[column.group]} · {column.total}
              </span>
              <ul>
                {column.items.map((item) => {
                  const link = href(item.ref);
                  const movable = Boolean(onMove) && column.group !== "completed" && item.id !== null;
                  const card = movable ? { id: item.id!, ref: item.ref } : null;
                  const body = (
                    <>
                      {item.priority && <i style={{ background: PRIORITY_COLOR[item.priority] }} />}
                      <span>{item.name}</span>
                      <em>{item.ref}</em>
                    </>
                  );
                  return (
                    <li
                      key={item.ref}
                      className="card"
                      data-movable={movable || undefined}
                      data-lifted={lift?.ref === item.ref || undefined}
                      aria-busy={pending?.has(item.ref) || undefined}
                      {...(card && {
                        onPointerDown: onDown(card, item.name, column.group),
                        onPointerMove: onMoveEvent,
                        onPointerUp: onUp,
                        onPointerCancel: stop,
                        onContextMenu: (event: React.MouseEvent) => press.current?.touch && event.preventDefault(),
                        onClickCapture: (event: React.MouseEvent) => {
                          if (!swallowClick.current) return;
                          swallowClick.current = false;
                          event.preventDefault();
                          event.stopPropagation();
                        },
                      })}
                    >
                      {link ? (
                        <a href={link} target="_top" draggable={false}>
                          {body}
                        </a>
                      ) : (
                        <div>{body}</div>
                      )}
                      {card && (
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <button
                              type="button"
                              className="more"
                              data-no-drag
                              aria-label={`Move ${item.ref} to…`}
                              disabled={pending?.has(item.ref)}
                            >
                              <Ellipsis aria-hidden />
                            </button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent
                            align="end"
                            className="w-auto min-w-40"
                            onPointerDown={(event) => event.stopPropagation()}
                          >
                            <DropdownMenuLabel>Move to</DropdownMenuLabel>
                            {MOVE_TARGETS.filter((target) => target.group !== column.group).map((target) => (
                              <DropdownMenuItem key={target.group} onSelect={() => onMove?.(card, target.group)}>
                                {target.label}
                              </DropdownMenuItem>
                            ))}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      )}
                    </li>
                  );
                })}
                {column.total > column.items.length && (
                  <li className="sb-more">+{column.total - column.items.length} more in Space</li>
                )}
              </ul>
            </section>
          );
        })}
      </div>
      {notice && (
        <p className="notice" role="status">
          {notice}
        </p>
      )}
      {lift &&
        createPortal(
          <div
            className="sb-kanban-lift"
            aria-hidden
            style={{ left: lift.x - lift.grabX, top: lift.y - 18, width: lift.width }}
          >
            {lift.name}
          </div>,
          lift.host,
        )}
      {announce && (
        <span className="sr-only" role="status">
          {announce}
        </span>
      )}
    </div>
  );
}

/** The kanban on Home: the same view, wired to move cards through Plaza and Space. */
function LiveKanban({ data }: { data: KanbanData }) {
  const client = useQueryClient();
  const [pending, setPending] = useState<ReadonlySet<string>>(new Set());
  const [notice, setNotice] = useState<string | null>(null);
  const [said, setSaid] = useState("");

  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => setNotice(null), NOTICE_MS);
    return () => clearTimeout(id);
  }, [notice]);

  const move = async (card: KanbanCard, to: MoveStateGroup) => {
    if (pending.has(card.ref)) return;
    setPending((current) => new Set(current).add(card.ref));
    setNotice(null);
    const outcome = await moveKanbanCard(client, card, to);
    setPending((current) => {
      const next = new Set(current);
      next.delete(card.ref);
      return next;
    });
    if (outcome.ok) setSaid(`${card.ref} moved to ${groupLabel(to)}.`);
    else setNotice(outcome.message);
  };

  return (
    <KanbanView
      data={data}
      onMove={(card, to) => void move(card, to)}
      pending={pending}
      notice={notice}
      announce={said}
    />
  );
}

/** Read only on a display, movable on Home. */
export function Kanban({ data, movable }: { data: KanbanData; movable: boolean }) {
  return movable ? <LiveKanban data={data} /> : <KanbanView data={data} />;
}
