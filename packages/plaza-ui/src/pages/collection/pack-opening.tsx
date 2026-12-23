import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type RefObject,
} from "react";
import { PACK_SPECS, packCategoryName, packTier, type PackCategory, type PackKind } from "@plaza/contracts";
import { CardInspector, type Inspected } from "../../components/cards/card-inspector";
import { finishLabel, RARE_GLOW, RARITY_INFO, RARITY_ORDER, type CardDef } from "../../components/cards/card-model";
import { CARD_BY_ID, SERIES_1, SERIES_TOTAL } from "../../components/cards/catalog";
import { chime, crackle, rip, riser, thump, unlockAudio, whoosh } from "../../components/cards/card-sounds";
import { ParadiseMark } from "../../components/cards/paradise-mark";
import { TcgCard } from "../../components/cards/tcg-card";
import { prefersReducedMotion, resetTilt, setTilt, useTilt } from "../../components/cards/use-tilt";
import { CircleHelp, Maximize2, Minimize2 } from "lucide-react";
import { Link } from "react-router";
import { Button } from "../../components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "../../components/ui/tooltip";
import { cn } from "../../lib/utils";
import { useFullscreen } from "./use-fullscreen";
import { CARDS_ME_KEY, openPack } from "../../lib/cards-api";
import { cardArtUrl } from "../../components/cards/card-art";
import { createParticles } from "./pack-fx";
import { PACK_FACE, PackCrest } from "./pack-face";
import {
  canAdvance,
  ENTRANCE,
  initialFlow,
  LEAVE_MS,
  DEAL_MS,
  blankTapAction,
  isTap,
  packFlowReducer,
  rareLevel,
  TAP_SLOP,
  type Pull,
} from "./pack-flow";
import "./pack-stage.css";

/** The rarity odds of a pack kind, without the rarities it never rolls. */
const rarityLines = (kind: PackKind) =>
  (Object.entries(PACK_SPECS[kind].rates) as [keyof typeof RARITY_INFO, number][]).filter(([, rate]) => rate > 0);

/**
 * The pull rates, behind a "?" in the corner: hover or focus shows them, and a tap toggles them on a touch screen.
 * Reads the same numbers the server rolls with.
 */
function PullRates({ kind, stage }: { kind: PackKind; stage: RefObject<HTMLElement | null> }) {
  const [open, setOpen] = useState(false);
  const spec = PACK_SPECS[kind];
  return (
    <Tooltip open={open} onOpenChange={setOpen}>
      <TooltipTrigger asChild>
        <button
          type="button"
          className="tcg-icon-btn"
          data-testid="pack-rates"
          aria-label="Pull rates"
          // Radix closes a tooltip on press; here a press (a tap) toggles it instead.
          onPointerDown={(event) => event.preventDefault()}
          onClick={() => setOpen((on) => !on)}
        >
          <CircleHelp aria-hidden />
        </button>
      </TooltipTrigger>
      <TooltipContent
        side="bottom"
        align="end"
        container={stage.current}
        className="z-[70] max-w-72 text-left leading-relaxed"
        data-testid="pack-rates-tip"
      >
        <div>
          <b>{spec.hint}</b>
          <br />
          <b>Rarity (every card)</b>
          <br />
          {rarityLines(kind)
            .map(([rarity, rate]) => `${RARITY_INFO[rarity].label} ${rate}%`)
            .join(" · ")}
          <br />
          <b>Finish (every card)</b>
          <br />
          Foil {spec.finish.foil}% · Holo {spec.finish.holo}%
          <br />
          Special Edition (full art) {spec.finish.special}%
          <br />
          Mythic is always Rainbow, Exotic always Heat Tint, Class 2500 always Radiograph
        </div>
      </TooltipContent>
    </Tooltip>
  );
}

export { PACK_FACE };

type Dealt = { pull: Pull; card: CardDef };

/** Pairs each pull with its catalog card; a pull whose card this build does not know is dropped, not shown broken. */
export function dealtCards(pulls: readonly Pull[]): Dealt[] {
  return pulls.flatMap((pull) => {
    const card = CARD_BY_ID.get(pull.card_id);
    return card ? [{ pull, card }] : [];
  });
}

/** The art on the pack wrapper: the rarest valve of the series. */
function packArt(): CardDef | undefined {
  return [...SERIES_1]
    .filter((card) => card.collection === "valves")
    .sort((a, b) => RARITY_ORDER.indexOf(b.rarity) - RARITY_ORDER.indexOf(a.rarity))[0];
}

const restart = (element: HTMLElement | null, className: string) => {
  if (!element) return;
  element.classList.remove(className);
  void element.offsetWidth;
  element.classList.add(className);
};

/**
 * Where the tear line sits, in percent of the wrapper's height: just under the top crimp. The CSS
 * reads it as `--tear`, so the guide, the notches and the clip line up.
 */
export const PACK_TEAR = 11;

/** Sharp sawtooth crimps top and bottom, and a ragged line where the top tears off (random per pack). */
function makeClips() {
  const N = 18;
  const D = 1.6;
  const T = PACK_TEAR;
  const teeth = (y0: number, dir: number) =>
    Array.from(
      { length: N * 2 + 1 },
      (_, k) => `${((k / (N * 2)) * 100).toFixed(2)}% ${(y0 + (k % 2 ? dir * D : 0)).toFixed(2)}%`,
    );
  const rag = Array.from(
    { length: 31 },
    (_, k) => `${((k / 30) * 100).toFixed(2)}% ${(T + (Math.random() - 0.5) * 1).toFixed(2)}%`,
  );
  return {
    top: `polygon(${[...teeth(0, 1), ...[...rag].reverse()].join(",")})`,
    body: `polygon(${[...rag, ...teeth(100, -1).reverse()].join(",")})`,
  };
}

/**
 * One sealed pack: the plastic wrapper, torn open by a tap or a click anywhere on it, by Enter or
 * Space when it has focus, or by dragging along the dashed line.
 */
function SealedPack({
  onTear,
  ripped,
  kind,
  category,
  note,
}: {
  onTear: () => void;
  ripped: boolean;
  kind: PackKind;
  category: PackCategory;
  note: string | null;
}) {
  const face_ = PACK_FACE[kind];
  const ref = useRef<HTMLDivElement>(null);
  const tearRef = useRef<HTMLDivElement>(null);
  useTilt(ref, 0.6, !ripped);
  const art = useMemo(() => packArt(), []);

  const [clips] = useState(makeClips);

  const face = (
    <>
      <PackCrest kind={kind} />
      <div className="tcg-pk-mark">
        <ParadiseMark fill="#fff" />
      </div>
      <div className="tcg-pk-count" aria-hidden>
        {PACK_SPECS[kind].size}
        <small>{PACK_SPECS[kind].sizeLabel === "God" ? "CARDS" : `CARDS · ${PACK_SPECS[kind].sizeLabel}`}</small>
      </div>
      <div className="tcg-pk-logo">
        <b>PARADISE TCG</b>
        <small>SERIES 1 · STOCKYARD</small>
        <em className="tcg-pk-kind" data-testid="pack-tier">
          {category ? `${face_.badge} · ${packCategoryName(category).toUpperCase()}` : face_.badge}
        </em>
      </div>
      <div className="tcg-pk-art">{art && <img src={cardArtUrl(art.art)} alt="" draggable={false} />}</div>
      <div className="tcg-pk-foot">
        {category ? `${packCategoryName(category).toUpperCase()} ONLY · ` : ""}
        {PACK_SPECS[kind].size} CARDS PER PACK
        <span>{note ?? face_.foot}</span>
      </div>
      <div className="tcg-plastic" />
      <div className="tcg-crimp tcg-t" />
      <div className="tcg-crimp tcg-b" />
    </>
  );

  // A press anywhere on the pack: a tap (it barely moves) opens it; a sideways drag that starts
  // near the dashed line tears along it. A drag on the lower body only shakes the pack.
  const drag = useRef({ pressed: false, canTear: false, tearing: false, startX: 0, startY: 0, last: 0 });
  const snapBack = () => {
    const tear = tearRef.current;
    if (!tear) return;
    tear.style.transition = "width .3s";
    tear.style.width = "0";
    setTimeout(() => (tear.style.transition = ""), 300);
  };
  const down = (event: React.PointerEvent<HTMLDivElement>) => {
    const pack = ref.current;
    if (!pack || ripped || event.button > 0) return;
    const rect = pack.getBoundingClientRect();
    const canTear = (event.clientY - rect.top) / rect.height <= PACK_TEAR / 100 + 0.16;
    drag.current = {
      pressed: true,
      canTear,
      tearing: false,
      startX: event.clientX,
      startY: event.clientY,
      last: 0,
    };
    pack.setPointerCapture?.(event.pointerId);
    unlockAudio();
  };
  const move = (event: React.PointerEvent<HTMLDivElement>) => {
    const pack = ref.current;
    const tear = tearRef.current;
    const state = drag.current;
    if (!pack || !tear || !state.pressed) return;
    if (!state.tearing) {
      if (!state.canTear || Math.abs(event.clientX - state.startX) < TAP_SLOP) return;
      state.tearing = true;
      pack.dataset.drag = "1";
    }
    const rect = pack.getBoundingClientRect();
    const progress = Math.min(1, Math.max(0, Math.abs(event.clientX - state.startX) / (rect.width * 0.8)));
    tear.style.width = `${progress * 100}%`;
    if (event.clientX < state.startX) {
      tear.style.left = "auto";
      tear.style.right = "0";
    } else {
      tear.style.left = "0";
      tear.style.right = "auto";
    }
    if (progress - state.last > 0.06) {
      state.last = progress;
      crackle();
      rip(0.6, 0.12);
    }
    if (progress >= 1) {
      state.pressed = false;
      state.tearing = false;
      onTear();
    }
  };
  const up = (event: React.PointerEvent<HTMLDivElement>) => {
    const state = drag.current;
    if (!state.pressed) return;
    state.pressed = false;
    if (ref.current) ref.current.dataset.drag = "";
    if (isTap(event.clientX - state.startX, event.clientY - state.startY)) {
      state.tearing = false;
      onTear();
      return;
    }
    if (state.tearing) {
      state.tearing = false;
      snapBack();
      return;
    }
    if (!state.canTear) {
      restart(ref.current, "tcg-shake");
      thump();
    }
  };
  const cancel = () => {
    const state = drag.current;
    if (!state.pressed) return;
    state.pressed = false;
    if (state.tearing) snapBack();
    state.tearing = false;
    if (ref.current) ref.current.dataset.drag = "";
  };
  const key = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (ripped || (event.key !== "Enter" && event.key !== " ")) return;
    event.preventDefault();
    unlockAudio();
    onTear();
  };

  return (
    <div
      ref={ref}
      className={`tcg-pack${ripped ? " tcg-ripped" : ""}`}
      style={{ "--px": 0.5, "--py": 0.5, "--tear": `${PACK_TEAR}%` } as CSSProperties}
      data-testid="sealed-pack"
      data-kind={kind}
      data-tier={packTier(kind)}
      role="button"
      tabIndex={ripped ? -1 : 0}
      aria-label="Open pack"
      aria-disabled={ripped || undefined}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={cancel}
      onKeyDown={key}
    >
      <div className="tcg-tilt">
        <div className="tcg-pk tcg-pk-body" style={{ clipPath: clips.body }}>
          {face}
        </div>
        <div className="tcg-pk tcg-pk-top" style={{ clipPath: clips.top }}>
          {face}
        </div>
        <div className="tcg-tear-guide" />
        <div className="tcg-tear" ref={tearRef} />
        <span className="tcg-tear-notch tcg-l" />
        <span className="tcg-tear-notch tcg-r" />
      </div>
    </div>
  );
}

/** The card on top of the stack: it enters, takes a tap, a click, a swipe or a key, and flies off. */
function StackCard({
  dealt,
  entering,
  rise,
  held,
  depth,
  top,
  onNext,
}: {
  dealt: Dealt;
  entering: boolean;
  rise: boolean;
  held: boolean;
  depth: number;
  top: boolean;
  onNext: (card: HTMLElement, direction: number) => boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const { pull, card } = dealt;
  const glow = RARE_GLOW[pull.rarity];
  const color = typeof glow === "string" ? glow : "#ff9ad5";

  useEffect(() => {
    const element = ref.current;
    if (!element || !top) return;
    element.focus({ preventScroll: true });
    let sx = 0;
    let sy = 0;
    let dx = 0;
    let t0 = 0;
    let down = false;
    const onDown = (e: PointerEvent) => {
      down = true;
      sx = e.clientX;
      sy = e.clientY;
      dx = 0;
      t0 = performance.now();
      element.setPointerCapture?.(e.pointerId);
      element.style.transition = "none";
    };
    const onMove = (e: PointerEvent) => {
      if (!down) return;
      dx = e.clientX - sx;
      if (Math.abs(dx) < 6) return;
      element.dataset.drag = "1";
      element.style.transform = `translate(${dx}px,${(e.clientY - sy) * 0.2}px) rotate(${dx / 18}deg)`;
      setTilt(element, 0.5 + Math.max(-0.5, Math.min(0.5, dx / 400)), 0.5, Math.min(1, Math.abs(dx) / 120), 0.6);
    };
    const onUp = () => {
      if (!down) return;
      down = false;
      element.dataset.drag = "";
      const velocity = dx / Math.max(1, performance.now() - t0);
      if (Math.abs(dx) < 8) {
        onNext(element, 1);
        return;
      }
      if ((Math.abs(dx) > 90 || Math.abs(velocity) > 0.55) && onNext(element, Math.sign(dx))) return;
      element.style.transition = "transform .45s cubic-bezier(.2,1.4,.4,1)";
      element.style.transform = "";
      resetTilt(element);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Enter" || e.key === " " || e.key === "ArrowRight") {
        e.preventDefault();
        onNext(element, 1);
      }
    };
    element.addEventListener("pointerdown", onDown);
    element.addEventListener("pointermove", onMove);
    element.addEventListener("pointerup", onUp);
    element.addEventListener("keydown", onKey);
    return () => {
      element.removeEventListener("pointerdown", onDown);
      element.removeEventListener("pointermove", onMove);
      element.removeEventListener("pointerup", onUp);
      element.removeEventListener("keydown", onKey);
    };
  }, [top, onNext]);

  return (
    <TcgCard
      ref={ref}
      card={card}
      rarity={pull.rarity}
      finish={pull.finish}
      serial={pull.serial}
      editions={pull.editions}
      total={SERIES_TOTAL}
      tilt={0.9}
      interactive={top}
      focusable={top}
      className={[entering && `tcg-enter-${pull.rarity}`, rise && "tcg-rise", held && "tcg-held"]
        .filter(Boolean)
        .join(" ")}
      style={{
        ["--rc" as string]: color,
        animationDelay: rise ? `${depth * 70}ms` : undefined,
        transform: top ? undefined : `translateY(${-depth * 2}px)`,
      }}
    />
  );
}

type PackStageProps = {
  packId: string;
  kind?: PackKind;
  category?: PackCategory;
  note?: string | null;
  onFinished?: (pulls: readonly Pull[]) => void;
  /** The next waiting pack, offered on the summary (button, or a tap on the empty stage). */
  nextPack?: { left: number; open: () => void } | null;
  /** Where the summary's "Collection" link goes. */
  collectionHref?: string;
};

/**
 * The stage with its full screen. Full screen belongs to the frame, which stays put, while the
 * stage inside starts fresh for each pack: "Open another pack" stays full screen.
 */
export function PackStage(props: PackStageProps) {
  const frameRef = useRef<HTMLDivElement>(null);
  const full = useFullscreen(frameRef);
  return (
    <div ref={frameRef} className={cn("tcg-frame", full.fake && "tcg-frame-fake")}>
      <Stage key={props.packId} {...props} full={full} />
    </div>
  );
}

/**
 * The opening of one pack: tear it, then tap through five cards common-first. The pulls come from
 * `POST /cards/packs/:id/open`, which the pack tear starts; the stack is dealt once both the wrapper
 * is off and the answer is in. Rare pulls get an entrance that grows with rarity and locks taps until it ends.
 */
function Stage({
  full,
  packId,
  kind = "standard",
  category = null,
  note = null,
  onFinished,
  nextPack = null,
  collectionHref,
}: PackStageProps & {
  /** Full screen is held by `PackStage`, so it outlives this pack. */
  full: ReturnType<typeof useFullscreen>;
}) {
  const queries = useQueryClient();
  const [flow, dispatch] = useReducer(packFlowReducer, initialFlow);
  const flowRef = useRef(flow);
  useEffect(() => {
    flowRef.current = flow;
  }, [flow]);
  const [packGone, setPackGone] = useState(false);
  const [wrapperOff, setWrapperOff] = useState(false);
  const [risen, setRisen] = useState(false);
  // The card index whose entrance has finished, and the one whose peak (chime, burst) has passed.
  const [doneIndex, setDoneIndex] = useState(-1);
  const [peakIndex, setPeakIndex] = useState(-1);
  const [inspected, setInspected] = useState<Inspected | null>(null);
  // "Open instantly": the pack is torn and dealt without the show, and lands on the summary.
  const [instant, setInstant] = useState(false);
  const reduced = useMemo(() => prefersReducedMotion(), []);

  const stageRef = useRef<HTMLDivElement>(null);
  const raysRef = useRef<HTMLDivElement>(null);
  const dimRef = useRef<HTMLDivElement>(null);
  const flashRef = useRef<HTMLDivElement>(null);
  const fxRef = useRef<HTMLCanvasElement>(null);
  const particles = useRef<ReturnType<typeof createParticles> | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const later = useCallback((fn: () => void, ms: number) => {
    timers.current.push(setTimeout(fn, ms));
  }, []);

  const opening = useMutation({
    mutationFn: () => openPack(packId),
  });

  useEffect(() => {
    if (fxRef.current) particles.current = createParticles(fxRef.current, reduced);
    const pending = timers.current;
    return () => {
      for (const timer of pending) clearTimeout(timer);
      particles.current?.stop();
    };
  }, [reduced]);

  const tear = useCallback(
    (skip = false) => {
      if (flowRef.current.phase !== "sealed") return;
      if (skip) {
        setInstant(true);
        setWrapperOff(true);
        setPackGone(true);
      }
      unlockAudio();
      rip(1, 0.45);
      dispatch({ type: "rip" });
      opening.mutate();
      // The tear scales with the tier: a few sparks for bronze, a flash and a shower from gold up.
      const { burst } = PACK_FACE[kind];
      later(() => particles.current?.burst(burst.colors, burst.count, burst.power), 360);
      if (!reduced && packTier(kind) >= 3) {
        const flash = flashRef.current;
        flash?.style.setProperty("--fc", burst.colors[0] ?? "#fff");
        restart(flash, "tcg-go");
      }
      later(() => whoosh(true), 380);
      later(() => setWrapperOff(true), 420);
      later(() => setPackGone(true), 1300);
    },
    [later, opening, kind, reduced],
  );
  const tearWithShow = useCallback(() => tear(false), [tear]);

  const dealt = useMemo(
    () => (opening.data ? dealtCards([...opening.data.cards].sort((a, b) => a.slot - b.slot)) : []),
    [opening.data],
  );

  // The stack is dealt once the wrapper is off and the server has answered.
  useEffect(() => {
    if (flow.phase !== "ripping" || !opening.data || (!wrapperOff && !instant)) return;
    dispatch({ type: "dealt", cards: dealt.map((d) => d.pull), now: performance.now() });
    if (instant) dispatch({ type: "skip" });
    else later(() => setRisen(true), DEAL_MS);
  }, [flow.phase, wrapperOff, instant, opening.data, dealt, later]);

  // A new top card: play its side effects (rays, dim, riser, chime, flash, burst). The entrance itself is
  // a class on the card, derived from `doneIndex`, so it starts with the card's first paint.
  const index = flow.phase === "reveal" ? flow.index : -1;
  useEffect(() => {
    if (index < 0) return;
    const current = dealt[index];
    const spec = current && ENTRANCE[current.pull.rarity];
    if (!current || !spec) return;
    const { rarity } = current.pull;
    const level = rareLevel(rarity);
    const color = RARE_GLOW[rarity];
    const rays = raysRef.current;
    const dim = dimRef.current;
    if (!reduced && level >= 1 && rays) {
      rays.style.setProperty("--ray", typeof color === "string" ? color : "hsla(320,100%,80%,.9)");
      rays.style.setProperty("--rd", `${spec[0]}ms`);
      restart(rays, "tcg-go");
    }
    if (level >= 2) {
      dim?.classList.add("tcg-on");
      riser(spec[1] / 1000);
    }
    const peak = setTimeout(() => {
      chime(level);
      const flash = flashRef.current;
      if (flash && !reduced) {
        flash.style.setProperty("--fc", typeof color === "string" ? color : "#fff");
        restart(flash, "tcg-go");
      }
      particles.current?.burst(color ?? "#fff", 60 + level * 50, 1 + level * 0.25);
      setPeakIndex(index);
    }, spec[1]);
    const done = setTimeout(() => {
      setDoneIndex(index);
      dim?.classList.remove("tcg-on");
    }, spec[0]);
    return () => {
      clearTimeout(peak);
      clearTimeout(done);
      dim?.classList.remove("tcg-on");
      rays?.classList.remove("tcg-go");
    };
  }, [index, dealt, reduced]);

  const next = useCallback(
    (element: HTMLElement, direction: number) => {
      const now = performance.now();
      if (!canAdvance(flowRef.current, now)) return false;
      // Record the tap now, not on the next render: a click that bubbles from the same press must
      // not send a second card away.
      flowRef.current = packFlowReducer(flowRef.current, { type: "tap", now });
      dispatch({ type: "tap", now });
      element.style.transition = "transform .42s cubic-bezier(.5,0,.75,0), opacity .42s ease-in";
      element.style.transform = `translate(${direction * 520}px,-30px) rotate(${direction * 24}deg)`;
      element.style.opacity = "0";
      whoosh(true);
      later(() => dispatch({ type: "advance", now: performance.now() }), LEAVE_MS);
      return true;
    },
    [later],
  );

  // The summary: tell the page, and refresh the viewer's collection.
  const finished = flow.phase === "summary";
  useEffect(() => {
    if (!finished) return;
    onFinished?.(dealt.map((d) => d.pull));
    void queries.invalidateQueries({ queryKey: CARDS_ME_KEY });
  }, [finished, dealt, onFinished, queries]);

  const revealIndex = flow.phase === "reveal" ? flow.index : dealt.length;
  const stack = flow.phase === "reveal" ? dealt.slice(flow.index) : [];
  const passed = dealt.slice(0, revealIndex);
  const sealedHint = (
    <>
      <b>Tap the pack</b> to open it, or drag across the dashed line
    </>
  );
  const hasNextPack = Boolean(nextPack && nextPack.left > 0);
  const topPull = flow.phase === "reveal" ? dealt[flow.index]?.pull : undefined;
  const topLevel = topPull ? rareLevel(topPull.rarity) : -2;
  let shownHint: ReactNode = null;
  if (flow.phase === "sealed") shownHint = sealedHint;
  else if (flow.phase === "summary")
    shownHint = (
      <>
        <b>Added to your collection book.</b>{" "}
        {hasNextPack ? "Tap a card to look at it, or anywhere else for the next pack." : "Tap a card to look at it."}
      </>
    );
  else if (topPull && flow.phase === "reveal") {
    const label = finishLabel(topPull.finish, topPull.serial);
    if (topLevel >= 0 && peakIndex === flow.index)
      shownHint = (
        <>
          <b>
            {RARITY_INFO[topPull.rarity].label}
            {label ? ` · ${label}` : ""}!
          </b>{" "}
          Tap anywhere to keep it
        </>
      );
    else if (topLevel >= 2 && doneIndex !== flow.index) shownHint = <b>Something special…</b>;
    else
      shownHint = (
        <>
          <b>Tap anywhere</b> to continue
        </>
      );
  }

  // A tap on the empty stage: the next card during the reveal, the next pack on the summary. Taps
  // on the cards, the pack, the buttons and the inspector are theirs alone.
  const inspectorClosedAt = useRef(0);
  const closeInspector = useCallback(() => {
    inspectorClosedAt.current = performance.now();
    setInspected(null);
  }, []);
  const blankTap = (event: React.MouseEvent<HTMLDivElement>) => {
    const target = event.target as Element | null;
    if (!target || !stageRef.current?.contains(target)) return;
    if (target.closest("button, a, input, [role=dialog], [role=tooltip], .tcg-card, .tcg-pack, .tcg-stage-ui")) return;
    const action = blankTapAction(flowRef.current.phase, {
      hasNextPack: Boolean(nextPack && nextPack.left > 0),
      inspecting: inspected !== null || performance.now() - inspectorClosedAt.current < 400,
    });
    if (action === "advance") {
      const top = stageRef.current.querySelector<HTMLElement>(".tcg-stack > .tcg-card:last-child");
      if (top) next(top, 1);
    } else if (action === "next-pack") nextPack?.open();
  };

  const preventStageDefaults = {
    onSelectStart: (event: React.SyntheticEvent) => event.preventDefault(),
    onDragStart: (event: React.DragEvent) => event.preventDefault(),
    onMouseDown: (event: React.MouseEvent) => event.detail > 1 && event.preventDefault(),
  };

  return (
    <div
      ref={stageRef}
      className="tcg-stage tcg-nosel"
      data-testid="pack-stage"
      data-phase={flow.phase}
      data-kind={kind}
      data-category={category ?? "mixed"}
      onClick={blankTap}
      {...preventStageDefaults}
    >
      <div className="tcg-hint" aria-live="polite">
        {shownHint}
      </div>
      <div className="tcg-corner tcg-corner-l">
        <button
          type="button"
          className="tcg-icon-btn"
          data-testid="pack-fullscreen"
          aria-pressed={full.active}
          aria-label={full.active ? "Exit full screen" : "Full screen"}
          onClick={full.toggle}
        >
          {full.active ? <Minimize2 aria-hidden /> : <Maximize2 aria-hidden />}
        </button>
      </div>
      <div className="tcg-corner tcg-corner-r">
        <PullRates kind={kind} stage={stageRef} />
      </div>
      <div className="tcg-dim" ref={dimRef} />
      <div className="tcg-rays" ref={raysRef} />
      <div className="tcg-flash" ref={flashRef} />
      <canvas className="tcg-fx" ref={fxRef} />

      {(flow.phase === "sealed" || flow.phase === "ripping") && !packGone && (
        <SealedPack
          onTear={tearWithShow}
          ripped={flow.phase === "ripping"}
          kind={kind}
          category={category}
          note={note}
        />
      )}

      {flow.phase === "reveal" && (
        <div className="tcg-stack" data-testid="card-stack">
          {[...stack].reverse().map((item, order) => {
            const depth = stack.length - 1 - order;
            const top = depth === 0;
            const level = rareLevel(item.pull.rarity);
            return (
              <StackCard
                key={item.pull.slot}
                dealt={item}
                top={top}
                depth={depth}
                entering={top && level >= 0 && doneIndex !== flow.index}
                rise={!risen && level < 0}
                held={level >= 0 && !top}
                onNext={next}
              />
            );
          })}
        </div>
      )}

      {flow.phase === "reveal" && (
        <div className="tcg-pulled" aria-hidden>
          {passed.map((item) => (
            <TcgCard
              key={item.pull.slot}
              card={item.card}
              rarity={item.pull.rarity}
              finish={item.pull.finish}
              serial={item.pull.serial}
              editions={item.pull.editions}
              interactive={false}
              className="tcg-pop"
            />
          ))}
        </div>
      )}

      {flow.phase === "summary" && (
        <div className="tcg-summary" data-testid="pack-summary">
          {dealt.map((item) => (
            <div className="tcg-summary-item" key={item.pull.slot}>
              <TcgCard
                card={item.card}
                rarity={item.pull.rarity}
                finish={item.pull.finish}
                serial={item.pull.serial}
                editions={item.pull.editions}
                total={SERIES_TOTAL}
                tilt={0.7}
                onClick={() =>
                  setInspected({
                    card: item.card,
                    rarity: item.pull.rarity,
                    finish: item.pull.finish,
                    serial: item.pull.serial,
                    editions: item.pull.editions,
                    total: SERIES_TOTAL,
                  })
                }
              />
              {item.pull.is_new && <span className="tcg-summary-new">NEW</span>}
            </div>
          ))}
        </div>
      )}

      <div className="tcg-stage-ui">
        {flow.phase === "sealed" && (
          <Button variant="outline" className="max-sm:h-11" data-testid="pack-open-instant" onClick={() => tear(true)}>
            Open instantly
          </Button>
        )}
        {flow.phase === "reveal" && (
          <Button
            variant="outline"
            className="max-sm:h-11"
            data-testid="pack-skip"
            onClick={() => dispatch({ type: "skip" })}
          >
            Skip animation
          </Button>
        )}
        {flow.phase === "summary" && nextPack && nextPack.left > 0 && (
          <Button className="max-sm:h-11" data-testid="pack-next" onClick={nextPack.open}>
            <span className="max-sm:hidden">Open another pack</span>
            <span className="sm:hidden">Next pack</span> ({nextPack.left} left)
          </Button>
        )}
        {flow.phase === "summary" && collectionHref && (
          <Button asChild variant="outline" className="max-sm:h-11">
            <Link to={collectionHref} data-testid="pack-collection">
              Collection
            </Link>
          </Button>
        )}
        {opening.isError && (
          <Button variant="default" className="max-sm:h-11" onClick={() => opening.mutate()}>
            Could not open the pack. Try again
          </Button>
        )}
      </div>
      <CardInspector inspected={inspected} onClose={closeInspector} container={stageRef.current} />
    </div>
  );
}
