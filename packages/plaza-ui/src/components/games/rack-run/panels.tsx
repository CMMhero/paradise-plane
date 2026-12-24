import { binCode, RACK_RUN_LEVELS, type RackRunLoad, type RackRunToday } from "@plaza/contracts";
import { useEffect, useRef } from "react";
import { cn } from "../../../lib/utils";
import { Button } from "../../ui/button";
import { lotText } from "./format";
import { rackColour } from "./scene";
import { goodsLine, type Hud, type Session } from "./session";

/** A load's tag, as it is stapled to the pallet: what it is, its steel, its weight, and any slip or hold. */
export function LoadTag({ load }: { load: RackRunLoad }) {
  return (
    <div
      className={cn(
        "flex min-w-0 flex-col gap-0.5 rounded-lg bg-layer-1 p-2.5",
        load.hold && "ring-2 ring-[#f5c518]",
        load.placed && "opacity-60",
      )}
      data-testid={`load-${load.id}`}
    >
      <p className="flex items-baseline justify-between gap-2 text-11 font-semibold text-secondary">
        <span>
          {load.id} · {load.dir === "in" ? "Delivery" : "Customer order"}
        </span>
        <span>{load.placed ? "Done" : ""}</span>
      </p>
      <p className="text-13 leading-tight font-semibold">
        {load.size} {load.name}
      </p>
      <p className="text-12 text-secondary">
        {load.rating}, {load.grade}
      </p>
      <p className="flex flex-wrap gap-x-2 text-12 font-medium">
        {load.weight !== null && <span className="tabular-nums">{load.weight.toLocaleString("en-US")} kg</span>}
        {load.dir === "out" && <span>Ship the oldest lot, then OUT lane</span>}
        {load.slip && <span className="rounded-sm bg-accent-subtle px-1">Slip says {load.slip}</span>}
      </p>
      {load.hold && (
        <p className="mt-0.5 rounded-sm bg-[#f5c518] px-1.5 py-0.5 text-12 font-semibold text-[#1b1f24]">
          HOLD: {load.hold}
        </p>
      )}
    </div>
  );
}

/** The bay ahead from the side: three levels with what they carry, and the forks beside them. Tap a level to move the forks. */
export function LiftPanel({ session, hud, today }: { session: Session; hud: Hud; today: RackRunToday }) {
  const forks = useRef<HTMLSpanElement>(null);
  const { bay } = hud;
  const flat = bay !== null && bay.levels === 1;
  const { heavy, light } = today.limits;

  useEffect(() => {
    let frame = 0;
    let shown = -1;
    const follow = () => {
      frame = requestAnimationFrame(follow);
      const mast = Math.round(session.truck.mast * 200) / 200;
      if (mast === shown || !forks.current) return;
      shown = mast;
      forks.current.style.transform = `translateY(${-mast * 100}%)`;
    };
    follow();
    return () => cancelAnimationFrame(frame);
  }, [session, flat]);

  const size = bay ? (bay.zone === "cantilever" ? today.signs.slots : today.signs.bays)[bay.index] : null;
  const title = !bay
    ? "Fork height"
    : bay.zone === "out"
      ? `OUT lane ${bay.index + 1}`
      : bay.zone === "quality"
        ? `Quality ${bay.code}`
        : `${bay.code} · ${size}`;
  const goodsAt = (level: number) => (bay ? session.bins.get(binCode(bay, level)) : undefined);

  return (
    <div className="flex h-full min-h-0 flex-col gap-1.5 rounded-lg bg-layer-1 p-2" data-testid="lift-panel">
      <p className="flex items-center gap-1.5 text-12 font-semibold">
        {bay && bay.levels > 1 && (
          <span
            className="grid size-4.5 shrink-0 place-items-center rounded-sm text-11 text-white"
            style={{ background: rackColour(bay.rack) }}
            aria-hidden
          >
            {bay.rack}
          </span>
        )}
        <span className="truncate">{title}</span>
      </p>
      {flat ? (
        <p className="grid flex-1 place-items-center rounded-md bg-layer-2 px-2 py-3 text-center text-12 text-secondary">
          {goodsAt(1)
            ? `Taken: ${goodsLine(goodsAt(1)!)}`
            : bay.zone === "out"
              ? "Free, for ordered goods"
              : "Free, for goods on hold"}
        </p>
      ) : (
        <div className="relative flex min-h-0 flex-1 flex-col-reverse pl-3" role="group" aria-label="Fork height">
          <span className="absolute inset-y-0 left-0.5 w-1 rounded-full bg-layer-3" aria-hidden />
          <span
            ref={forks}
            className="absolute bottom-0 left-0 flex h-1/3 w-3 items-end pb-1"
            style={{ transform: "translateY(0)" }}
            aria-hidden
          >
            <span className="h-1.5 w-3 rounded-r-sm bg-[#e8762d]" />
          </span>
          {Array.from({ length: RACK_RUN_LEVELS }, (_, i) => i + 1).map((level) => {
            const goods = goodsAt(level);
            const limit =
              level === 1 ? `over ${heavy} kg` : level === 3 ? `under ${light} kg` : `${light} to ${heavy} kg`;
            const lot = goods && "lot" in goods && goods.lot ? lotText(goods.lot) : null;
            return (
              <div key={level} className="flex min-h-0 flex-1 py-0.5">
                <Button
                  type="button"
                  variant="ghost"
                  aria-pressed={hud.level === level}
                  aria-label={`Level ${level}, ${limit}${bay ? (goods ? `, holds ${goodsLine(goods)}${lot ? `, received ${lot}` : ""}` : ", free") : ""}`}
                  data-testid={`level-${level}`}
                  onClick={() => session.level(level)}
                  className={cn(
                    "h-full min-h-11 w-full min-w-0 flex-col items-start justify-center gap-0 overflow-hidden rounded-md px-1.5 py-1 text-left text-11 whitespace-normal text-primary",
                    hud.level === level ? "bg-accent-subtle ring-2 ring-accent-strong ring-inset" : "bg-layer-2",
                  )}
                >
                  <span className="w-full truncate text-secondary">
                    <b className="text-primary">{level}</b> · {limit}
                  </span>
                  {bay && (
                    <span
                      className={cn(
                        "line-clamp-2 w-full leading-tight",
                        goods ? "font-medium" : "text-success-primary",
                      )}
                    >
                      {goods ? goodsLine(goods) : "Free"}
                    </span>
                  )}
                  {lot && <span className="w-full truncate text-secondary">Lot {lot}</span>}
                </Button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export type StickRef = { current: { angle: number; push: number } };

/** The thumb stick: push it where the truck should go on the floor. */
export function Stick({ stick, onWake }: { stick: StickRef; onWake: () => void }) {
  const pad = useRef<HTMLDivElement>(null);
  const knob = useRef<HTMLSpanElement>(null);
  const pointer = useRef<number | null>(null);

  const move = (event: React.PointerEvent) => {
    const box = pad.current!.getBoundingClientRect();
    const dx = event.clientX - (box.left + box.width / 2);
    const dy = event.clientY - (box.top + box.height / 2);
    const reach = box.width * 0.36;
    const length = Math.hypot(dx, dy);
    stick.current.angle = Math.atan2(dy, dx);
    stick.current.push = Math.min(1, length / reach);
    const k = Math.min(1, reach / Math.max(1, length));
    knob.current!.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
  };
  const release = (event: React.PointerEvent) => {
    if (pointer.current !== event.pointerId) return;
    pointer.current = null;
    stick.current.push = 0;
    knob.current!.style.transform = "translate(0, 0)";
  };
  return (
    <div
      ref={pad}
      role="application"
      aria-label="Steering stick. Push it where the truck should go."
      data-testid="stick"
      className="relative grid aspect-square w-full max-w-36 touch-none place-items-center rounded-full bg-layer-2 select-none"
      onPointerDown={(event) => {
        event.preventDefault();
        if (pointer.current !== null) return;
        pointer.current = event.pointerId;
        event.currentTarget.setPointerCapture(event.pointerId);
        onWake();
        move(event);
      }}
      onPointerMove={(event) => pointer.current === event.pointerId && move(event)}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
    >
      <span className="pointer-events-none absolute inset-2 rounded-full bg-layer-3" aria-hidden />
      <span ref={knob} className="pointer-events-none size-14 rounded-full bg-inverse shadow-raised-200" aria-hidden />
    </div>
  );
}
