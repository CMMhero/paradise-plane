import { type Bay, type RackRunGoods, type RackRunLoad, type RackRunToday } from "@plaza/contracts";
import { Check, X } from "lucide-react";
import { useEffect, useRef } from "react";
import { cn } from "../../../lib/utils";
import { cardThumbUrl } from "../../cards/card-art";
import { Button } from "../../ui/button";
import { lotText } from "./format";
import { rackColour } from "./scene";
import { binsOf, goodsLine, orderFor, type Session } from "./session";

/** The product itself, as its card shows it. */
export function GoodsPicture({ goods, className }: { goods: Pick<RackRunGoods, "art">; className?: string }) {
  if (!goods.art) return null;
  return (
    <img
      src={cardThumbUrl(goods.art)}
      alt=""
      width={56}
      height={40}
      loading="lazy"
      decoding="async"
      draggable={false}
      className={cn("shrink-0 object-contain", className)}
    />
  );
}

/** A load's tag, as it is stapled to the pallet: what it is, its steel, its weight, and any slip or hold. */
export function LoadTag({ load }: { load: RackRunLoad }) {
  return (
    <>
      <span className="flex w-full min-w-0 items-center gap-2">
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-13 leading-tight font-semibold">
            {load.size} {load.name}
          </span>
          <span className="text-12 leading-tight text-secondary">
            {load.rating}, {load.grade}
          </span>
        </span>
        <GoodsPicture goods={load} className="-my-1 h-11 w-15" />
      </span>
      <span className="flex flex-wrap gap-x-2 text-12 leading-tight font-medium">
        {load.weight !== null && <span className="tabular-nums">{load.weight.toLocaleString("en-US")} kg</span>}
        {load.dir === "out" && <span>Ship the oldest lot</span>}
        {load.slip && <span className="rounded-sm bg-accent-subtle px-1">Slip says {load.slip}</span>}
      </span>
      {load.hold && (
        <span className="mt-0.5 rounded-sm bg-[#f5c518] px-1.5 py-0.5 text-12 leading-tight font-semibold text-[#1b1f24]">
          HOLD: {load.hold}
        </span>
      )}
    </>
  );
}

export type CardState = "open" | "picked" | "next" | "now" | "done";

/** One load of the shift: its tag, and where it is in the plan. Picks the load, like a tap on its pallet. */
export function LoadCard({
  load,
  state,
  turn,
  bin,
  onPick,
  onUndo,
}: {
  load: RackRunLoad;
  state: CardState;
  /** Its place in the queue, from 1. */
  turn: number;
  bin: string | null;
  onPick: () => void;
  onUndo: () => void;
}) {
  const word =
    state === "done"
      ? "Done"
      : state === "now"
        ? "On its way"
        : state === "next"
          ? `Move ${turn}`
          : load.dir === "in"
            ? "Delivery"
            : "Order";
  return (
    <li className="relative flex min-w-0" data-testid={`load-${load.id}`} data-state={state}>
      <Button
        type="button"
        variant="ghost"
        aria-pressed={state === "picked"}
        aria-disabled={state !== "open" && state !== "picked" ? true : undefined}
        onClick={onPick}
        className={cn(
          "h-auto w-full min-w-0 flex-col items-start justify-start gap-0.5 rounded-lg bg-layer-1 p-2.5 text-left whitespace-normal text-primary",
          state === "picked" && "bg-accent-subtle ring-2 ring-accent-strong ring-inset",
          state === "done" && "opacity-55",
        )}
      >
        <span className="flex w-full items-center gap-1 text-11 font-semibold text-secondary">
          {state === "done" && <Check aria-hidden className="size-3.5 text-success-primary" />}
          {load.id} · {word}
          {bin && state !== "open" && state !== "picked" && ` · ${bin}`}
        </span>
        <LoadTag load={load} />
      </Button>
      {state === "next" && (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="absolute top-0.5 right-0.5 size-8 pointer-coarse:size-11"
          aria-label={`Take back move ${turn}: ${load.id} to ${bin}`}
          onClick={onUndo}
        >
          <X aria-hidden />
        </Button>
      )}
    </li>
  );
}

/**
 * The bay from the side: its levels with what they hold. For a delivery each level is a place to put it;
 * otherwise the ordered pallets in it can be picked.
 */
export function LevelPicker({
  bay,
  session,
  today,
  placing,
  hint,
  style,
  onLevel,
  onClose,
}: {
  bay: Bay;
  session: Session;
  today: RackRunToday;
  /** The delivery to put here, or null to pick an ordered lot. */
  placing: RackRunLoad | null;
  /** The level the hint points at. */
  hint: number | null;
  style: React.CSSProperties;
  onLevel: (bin: string) => void;
  onClose: () => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    root.current?.querySelector<HTMLElement>("[data-level]")?.focus({ preventScroll: true });
  }, [bay.code]);
  const { heavy, light } = today.limits;
  const size = (bay.zone === "cantilever" ? today.signs.slots : today.signs.bays)[bay.index];
  const planned = session.planned();
  const bins = binsOf(bay);

  const step = (event: React.KeyboardEvent) => {
    if (event.key === "Escape") {
      event.stopPropagation();
      onClose();
      return;
    }
    const by = event.key === "ArrowUp" ? -1 : event.key === "ArrowDown" ? 1 : 0;
    if (!by) return;
    event.preventDefault();
    event.stopPropagation();
    const rows = [...root.current!.querySelectorAll<HTMLElement>("[data-level]")];
    rows[Math.max(0, Math.min(rows.length - 1, rows.indexOf(document.activeElement as HTMLElement) + by))]?.focus();
  };

  return (
    <div
      ref={root}
      role="dialog"
      aria-label={`Bay ${bay.code}, ${size}: ${placing ? `level for ${placing.id}` : "pick an ordered pallet"}`}
      className="rr-levels rounded-xl bg-surface-1 p-1.5 text-primary shadow-raised-200"
      style={style}
      onKeyDown={step}
      data-testid="levels"
    >
      <p className="flex h-8 items-center gap-1.5 pl-1 text-13 font-semibold">
        <span
          className="grid size-5 shrink-0 place-items-center rounded-sm text-11 text-white"
          style={{ background: rackColour(bay.rack) }}
          aria-hidden
        >
          {bay.rack}
        </span>
        <span className="truncate">
          {bay.code} · {size}
        </span>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="ml-auto size-8"
          aria-label="Close"
          onClick={onClose}
        >
          <X aria-hidden />
        </Button>
      </p>
      <div className="flex flex-col gap-1">
        {bins
          .map((bin, i) => ({ bin, level: i + 1 }))
          .reverse()
          .map(({ bin, level }) => {
            const goods = planned.get(bin);
            const limit =
              level === 1 ? `over ${heavy} kg` : level === 3 ? `under ${light} kg` : `${light} to ${heavy} kg`;
            const order = goods && !goods.id ? orderFor(goods, today) : null;
            const useful = placing ? !goods : order !== null;
            const lot = goods?.lot ? lotText(goods.lot) : null;
            return (
              <Button
                key={bin}
                type="button"
                variant="ghost"
                data-level={level}
                data-testid={`level-${level}`}
                aria-disabled={!useful || undefined}
                aria-label={`Level ${level}, ${limit}, ${goods ? `${goodsLine(goods)}${lot ? `, received ${lot}` : ""}${order ? `, on order ${order.id}` : ""}` : "free"}`}
                onClick={() => onLevel(bin)}
                className={cn(
                  "h-auto min-h-11 w-full justify-between gap-1.5 rounded-md bg-layer-1 px-2 py-1 text-left text-12 leading-tight whitespace-normal text-primary",
                  !useful && "opacity-60",
                  hint === level && "ring-2 ring-[#f5a623] ring-inset",
                )}
              >
                <span className="flex min-w-0 flex-col">
                  <span className="text-secondary">
                    <b className="text-primary">{level}</b> · {limit}
                  </span>
                  <span className={cn("font-medium", !goods && "text-success-primary")}>
                    {goods ? goodsLine(goods) : "Free"}
                  </span>
                  {lot && (order || !placing) && (
                    <span className={order ? "font-semibold" : "text-secondary"}>Received {lot}</span>
                  )}
                </span>
                {goods && <GoodsPicture goods={goods} className="h-9 w-12" />}
              </Button>
            );
          })}
      </div>
    </div>
  );
}
