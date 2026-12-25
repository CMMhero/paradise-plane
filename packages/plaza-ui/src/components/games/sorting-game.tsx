import type { FittingFitToday, PipeSortToday } from "@plaza/contracts";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useGameMove, type CardFor } from "../../hooks/use-games";
import { refusalText } from "../../lib/games-api";
import { Button } from "../ui/button";
import { MistakeDots } from "./group-up";
import { Recap } from "./recap";
import { ResultDialog } from "./result-dialog";
import { SortBin, type BinState } from "./sort-bin";
import { useDragToBin } from "./use-drag-to-bin";
import "./kata-pipa.css";
import "./minigames.css";

type SortingToday = FittingFitToday | PipeSortToday;
type Item<T extends SortingToday> = T["items"][number];

export const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

/** Seconds since `startedAt`, ticking once a second while the play runs. */
function useElapsed(startedAt: string | null, running: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!running) return;
    const tick = () => setNow(Date.now());
    const timer = setInterval(tick, 1000);
    tick();
    return () => clearInterval(timer);
  }, [running]);
  return startedAt ? Math.max(0, Math.floor((now - Date.parse(startedAt)) / 1000)) : 0;
}

type Said = { tone: "ok" | "wrong" | "error"; title: string; text: string };

export type TrayProps<T extends SortingToday> = {
  items: readonly Item<T>[];
  /** Props for the button that shows an item: lifting, tapping and its state. */
  part: (item: Item<T>) => React.ComponentProps<"button"> & { "data-away"?: true; "data-shake"?: true };
  /** Something is selected or held, so the tray should keep still. */
  busy: boolean;
};

/**
 * The board of Fitting Fit and Pipe Sort: a tray of things, the bins, the clock and the lesson line.
 * Drag a thing to its bin, or tap it and then the bin. The page says how things look (`face` in the
 * tray and in the air, `small` in a bin) and lays out the tray.
 */
export function SortingGame<T extends SortingToday>({
  card,
  quickSeconds,
  itemName,
  holder,
  face,
  small,
  tray,
  wonTitle,
  aside,
}: {
  card: Omit<CardFor<T["game"]>, "today"> & { today: T };
  quickSeconds: number;
  /** "part" or "pipe". */
  itemName: string;
  /** What the bins look like: crates with lids for parts, open cradles for pipe. */
  holder: "crate" | "cradle";
  face: (item: Item<T>) => ReactNode;
  small: (item: Item<T>) => ReactNode;
  tray: (props: TrayProps<T>) => ReactNode;
  wonTitle: string;
  aside?: ReactNode;
}) {
  const move = useGameMove<SortingToday["game"]>(card.today.game);
  const today = card.today;
  const items = today.items as readonly Item<T>[];
  const [selected, setSelected] = useState<string | null>(null);
  const [said, setSaid] = useState<Said | null>(null);
  const [shake, setShake] = useState<string | null>(null);
  const [mark, setMark] = useState<{ bin: string; kind: "ok" | "wrong" } | null>(null);
  const [resultOpen, setResultOpen] = useState(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const later = (run: () => void, ms: number) => timers.current.push(setTimeout(run, ms));

  const over = today.status === "won" || today.status === "lost";
  const elapsed = useElapsed(today.started_at, Boolean(today.started_at) && !over);
  const seconds = over ? (today.seconds ?? 0) : elapsed;
  const itemOf = (id: string) => items.find((item) => item.id === id);
  const binLabel = (key: string) => today.bins.find((bin) => bin.key === key)?.label ?? key;
  const tried = (item: string, bin: string) => today.mistakes.some((m) => m.item === item && m.bin === bin);

  async function place(id: string, bin: string): Promise<boolean> {
    const label = itemOf(id)?.label ?? id;
    try {
      const next = (await move.mutateAsync({ date: today.date, move: { item: id, bin } })) as { today: SortingToday };
      const placed = next.today.items.find((entry) => entry.id === id);
      const ok = placed?.placed === bin;
      setMark({ bin, kind: ok ? "ok" : "wrong" });
      later(() => setMark(null), 450);
      setSaid(
        ok
          ? { tone: "ok", title: label, text: placed.note ?? "" }
          : { tone: "wrong", title: `Not ${binLabel(bin)}`, text: `${label} goes somewhere else.` },
      );
      if (next.today.status === "won" || next.today.status === "lost") later(() => setResultOpen(true), 700);
      return ok;
    } catch (failure) {
      setSaid({ tone: "error", title: "Not placed", text: refusalText(failure, "Could not reach Plaza. Try again.") });
      return false;
    }
  }

  const drag = useDragToBin({
    disabled: over,
    canDrop: (item, bin) => !tried(item, bin),
    onDrop: place,
    onLift: () => setSelected(null),
    onReturned: (item) => {
      setShake(item);
      later(() => setShake(null), 400);
    },
    render: (id) => {
      const item = itemOf(id);
      return item && <span className="pz-part">{face(item)}</span>;
    },
  });

  // A selection is only good while its item waits in the tray.
  const chosen = drag.held ?? (selected && !itemOf(selected)?.placed && !drag.flying.has(selected) ? selected : null);
  const part: TrayProps<T>["part"] = (item) => ({
    ...drag.itemProps(item.id),
    type: "button",
    className: "pz-part",
    "aria-pressed": chosen === item.id,
    "aria-label": `${item.label}${item.again ? ", you missed this one before" : ""}`,
    "data-away": drag.flying.has(item.id) || undefined,
    "data-shake": shake === item.id || undefined,
    onClick: () => setSelected(selected === item.id ? null : item.id),
  });

  const stateOf = (bin: string): BinState => {
    if (over || !chosen) return drag.landing.has(bin) ? "open" : "idle";
    if (tried(chosen, bin)) return "blocked";
    return drag.over === bin || drag.landing.has(bin) ? "open" : "ready";
  };
  const missed = items.filter((item) => today.mistakes.some((m) => m.item === item.id) || !item.placed);
  // Two pipes of the same size read the same, so the list at the end names each once.
  const different = items.filter((item, i) => items.findIndex((other) => other.label === item.label) === i);
  const mistakes = today.mistakes.length;
  const mistakeText = mistakes === 0 ? "no mistakes" : `${mistakes} ${mistakes === 1 ? "mistake" : "mistakes"}`;

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-2.5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-16 font-semibold">{today.scheme.title}</h2>
          <p className="text-13 text-secondary">{today.scheme.prompt}</p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <p className="text-14 font-semibold tabular-nums" aria-label={`Time ${clock(seconds)}`}>
            {clock(seconds)}
          </p>
          {!over && <MistakeDots left={today.max_mistakes - mistakes} max={today.max_mistakes} label="" />}
        </div>
      </div>
      {!over && (
        <div
          className="pz-time"
          role="img"
          aria-label={
            seconds <= quickSeconds ? `${quickSeconds - seconds} seconds left for full XP` : "Past the quick time"
          }
        >
          <span style={{ transform: `scaleX(${Math.max(0, 1 - seconds / quickSeconds)})` }} />
        </div>
      )}

      {!over && tray({ items, part, busy: chosen !== null })}

      {!over && (
        <p role="status" className="pz-said" data-tone={said?.tone}>
          {said ? (
            <>
              <strong>{said.title}</strong> {said.text}
            </>
          ) : (
            `Drag each ${itemName} to where it belongs, or tap it and then the bin.`
          )}
        </p>
      )}

      <ul className="pz-bins" data-holder={holder} aria-label="Bins">
        {today.bins.map((bin) => {
          const inside = items.filter((item) => (over ? item.answer : item.placed) === bin.key);
          return (
            <li key={bin.key} className="min-w-0">
              <SortBin
                binRef={drag.binRef(bin.key)}
                label={bin.label}
                count={inside.length}
                capacity={Math.ceil(items.length / today.bins.length)}
                state={stateOf(bin.key)}
                mark={mark?.bin === bin.key ? mark.kind : null}
                onPick={() => {
                  if (!chosen || tried(chosen, bin.key)) return;
                  setSelected(null);
                  drag.send(chosen, bin.key);
                }}
              >
                {inside
                  .filter((item) => !drag.flying.has(item.id))
                  .map((item) => (
                    <span key={item.id} className="pz-in">
                      {small(item)}
                    </span>
                  ))}
              </SortBin>
            </li>
          );
        })}
      </ul>
      {aside}
      {drag.layer}

      {over && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-13">
              {today.status === "won"
                ? `Sorted in ${clock(seconds)} with ${mistakeText}.`
                : "Out of mistakes. The bins show where everything goes."}{" "}
              New set tomorrow.
            </p>
            <Button onClick={() => setResultOpen(true)}>See result and share</Button>
          </div>
          <Recap
            remember={today.remember ?? []}
            missed={missed
              .filter((item) => today.mistakes.some((m) => m.item === item.id))
              .map((item) => ({
                title: item.label,
                was: `Goes in ${binLabel(item.answer ?? "")}, not ${today.mistakes
                  .filter((m) => m.item === item.id)
                  .map((m) => binLabel(m.bin))
                  .join(" or ")}.`,
                lines: [item.note, item.tell, item.mixup].filter((line): line is string => Boolean(line)),
              }))}
          />
          <section className="flex flex-col gap-2" aria-label={`About each ${itemName}`}>
            <h3 className="text-12 font-semibold tracking-wide text-secondary uppercase">About each {itemName}</h3>
            <ul className="flex flex-col gap-1 rounded-xl bg-layer-1 p-1">
              {different.map((item) => (
                <li key={item.id} className="flex items-center gap-3 p-2">
                  <span className="pz-in shrink-0">{small(item)}</span>
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span className="flex flex-wrap items-baseline gap-x-2 text-13 font-semibold">
                      {item.label}
                      <span className="text-12 font-medium text-secondary">{binLabel(item.answer ?? "")}</span>
                    </span>
                    <span className="text-13 text-secondary">{item.note}</span>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}

      {today.share && (
        <ResultDialog
          open={resultOpen}
          won={today.status === "won"}
          onOpenChange={setResultOpen}
          title={today.status === "won" ? wonTitle : "Out of mistakes"}
          summary={
            today.status === "won"
              ? `${clock(seconds)}, ${mistakeText}.`
              : `${items.filter((item) => item.placed).length} of ${items.length} sorted.`
          }
          remember={
            missed.length > 0
              ? missed.map((item) => `${item.label}: ${binLabel(item.answer ?? "")}. ${item.note ?? ""}`).slice(0, 3)
              : (today.remember ?? [])
          }
          share={today.share}
          stats={card.stats}
          game={today.game}
          card={card}
          highlight={today.won_label ?? undefined}
        />
      )}
    </div>
  );
}
