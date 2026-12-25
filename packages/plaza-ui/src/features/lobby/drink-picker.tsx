import { inUseRange, objectLabel, type LobbyDrink, type RoomObject } from "@plaza/contracts";
import { useEffect, useRef, useState } from "react";
import { cn } from "../../lib/utils";
import { drawCup } from "./drink-art";
import type { InteractStore } from "./interact-store";
import { LineIcon } from "./line-icon";
import { keepVacuum, picksOf } from "./vacuum";
import { readPlay, writePlay } from "./world-play";

type Point = { x: number; y: number };

const EDGE = 8;
/** Kept clear over it for the room chip and the status pill. */
const TOP = 52;
const GAP = 12;

/**
 * Where the row of drinks goes on the stage: over the machine; with no room there, beside it; else at the
 * bottom. `box` is the machine on the stage, `size` the row. The result is its top-left corner.
 */
export function placeDrinks(args: {
  box: { x: number; y: number; w: number; h: number };
  size: { w: number; h: number };
  stage: { width: number; height: number };
}): Point {
  const { box, size, stage } = args;
  const clampX = (x: number) => Math.min(Math.max(EDGE, x), Math.max(EDGE, stage.width - size.w - EDGE));
  const above = box.y - GAP - size.h;
  if (above >= TOP) return { x: clampX(box.x + box.w / 2 - size.w / 2), y: above };
  const y = Math.min(Math.max(TOP, box.y + box.h * 0.4 - size.h / 2), stage.height - size.h - EDGE);
  const right = box.x + box.w + GAP * 1.6;
  if (right + size.w + EDGE <= stage.width) return { x: right, y };
  const left = box.x - GAP * 1.6 - size.w;
  if (left >= EDGE) return { x: left, y };
  return { x: clampX((stage.width - size.w) / 2), y: Math.max(TOP, stage.height - size.h - 200) };
}

const CUP_PX = 28;
/** The full cup as the machine pours it. */
function Cup({ drink }: { drink: LobbyDrink }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx) return;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    el.width = el.height = Math.round(CUP_PX * dpr);
    const k = dpr * 2;
    ctx.setTransform(k, 0, 0, k, (CUP_PX / 2) * dpr - (drink === "cappuccino" ? k : 0), (CUP_PX - 1.5) * dpr);
    drawCup(ctx, drink, 1);
  }, [drink]);
  return <canvas ref={canvas} aria-hidden className="shrink-0" style={{ width: CUP_PX, height: CUP_PX }} />;
}

type Props = {
  object: RoomObject;
  store: InteractStore;
  onPick: (choice: string) => void;
  /** `focus`: give the room its keys back. */
  onClose: () => void;
};

/**
 * What to pour: the machine's drinks in a row beside it. 1 to 4, the arrows and E, or a tap; the last
 * one you had is picked already. Walking off, Escape or a press elsewhere puts it away.
 */
export function DrinkPicker({ object, store, onPick, onClose }: Props) {
  const choices = picksOf(object) ?? [];
  const drinks = object.kind !== "vacuum";
  const row = useRef<HTMLDivElement>(null);
  const memory = `drink.${object.kind}`;
  const [at, setAt] = useState(() =>
    Math.max(
      0,
      choices.findIndex((one) => one.id === readPlay<string>(memory, "")),
    ),
  );
  const pick = (index: number) => {
    const choice = choices[index];
    if (!choice) return;
    writePlay(memory, choice.id);
    onPick(choice.id);
  };
  useEffect(() => {
    row.current?.querySelectorAll<HTMLElement>("[role=menuitem]")[at]?.focus({ preventScroll: true });
  }, [at]);
  const close = useRef(onClose);
  // Its keys, wherever the focus is: it opens after a walk, and the room would take a digit for a wave.
  const keys = useRef<(event: KeyboardEvent) => void>(() => {});
  useEffect(() => {
    close.current = onClose;
    keys.current = (event) => {
      const key = event.key.toLowerCase();
      const digit = Number.parseInt(key, 10);
      if (event.ctrlKey || event.metaKey || event.altKey || key === "shift") return;
      if (digit >= 1 && digit <= choices.length) pick(digit - 1);
      else if (key === "arrowright") setAt((at + 1) % choices.length);
      else if (key === "arrowleft") setAt((at + choices.length - 1) % choices.length);
      else if (key === "e" || key === "enter" || key === " ") {
        if (!event.repeat) pick(at);
      } else onClose();
      event.preventDefault();
      event.stopPropagation();
    };
  });
  useEffect(() => {
    const down = (event: KeyboardEvent) => {
      const { target } = event;
      if (target instanceof HTMLElement && target.closest("input, textarea, [contenteditable=true]")) return;
      keys.current(event);
    };
    window.addEventListener("keydown", down, true);
    // The robot vacuum stands still for whoever is choosing.
    const free = object.kind === "vacuum" ? keepVacuum() : null;
    return () => {
      window.removeEventListener("keydown", down, true);
      free?.();
    };
  }, [object]);
  useEffect(() => {
    let raf = 0;
    const place = () => {
      raf = requestAnimationFrame(place);
      const el = row.current;
      const view = store.view();
      if (!el || !view) return;
      if (view.self && !inUseRange(object, view.self)) return close.current();
      const a = view.project({ x: object.x, y: object.y });
      const spot = placeDrinks({
        box: { x: a.x, y: a.y, w: object.w * view.scale, h: object.h * view.scale },
        size: { w: el.offsetWidth, h: el.offsetHeight },
        stage: view.stage,
      });
      el.style.transform = `translate3d(${Math.round(spot.x)}px, ${Math.round(spot.y)}px, 0)`;
      el.style.visibility = "visible";
    };
    place();
    const away = (event: PointerEvent) => {
      if (!row.current?.contains(event.target as Node)) close.current();
    };
    window.addEventListener("pointerdown", away, true);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("pointerdown", away, true);
    };
  }, [object, store]);
  return (
    <div
      ref={row}
      role="menu"
      aria-label={`${objectLabel(object)}: ${drinks ? "pick a drink" : "what should it do?"}`}
      data-drink-picker
      style={{ visibility: "hidden" }}
      className="absolute top-0 left-0 z-20 flex gap-1 rounded-2xl bg-surface-1/95 p-1.5 shadow-overlay-200 select-none"
    >
      {choices.map((choice, i) => (
        // oxlint-disable-next-line react/forbid-elements -- custom game chrome, styled by hand; Button/Hint/Label/Input do not fit
        <button
          key={choice.id}
          type="button"
          role="menuitem"
          tabIndex={-1}
          aria-keyshortcuts={String(i + 1)}
          // Only a mouse that moves picks: the row may open under one lying still.
          onPointerMove={(event) => {
            if (i !== at && (event.movementX !== 0 || event.movementY !== 0)) setAt(i);
          }}
          onClick={() => pick(i)}
          className={cn(
            "flex h-15 w-[4.6rem] flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-11 font-medium outline-none",
            "transition-colors duration-100 motion-reduce:transition-none",
            i === at ? "bg-accent-primary text-on-color" : "text-primary",
          )}
        >
          {drinks ? (
            <Cup drink={choice.id as LobbyDrink} />
          ) : (
            <span className="grid h-7 place-items-center">
              <LineIcon emoji={choice.emoji} className="size-5" />
            </span>
          )}
          <span className="max-w-full truncate">{choice.label.replace(" water", "")}</span>
        </button>
      ))}
    </div>
  );
}
