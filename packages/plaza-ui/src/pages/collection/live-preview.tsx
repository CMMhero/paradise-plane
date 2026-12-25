import { Play } from "lucide-react";
import { lazy, Suspense, useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { Button } from "../../components/ui/button";
import { isAnimated } from "../../features/lobby/live-moves";
import { useFigure } from "./persona";

/*
 * Collectibles that move, playing for real. The stage is the lobby's own (item-stage.tsx) and comes only when the
 * first one is asked to play, so the Collection opens as fast as without it.
 */
const Stage = lazy(async () => ({ default: (await import("../../features/lobby/item-stage")).ItemStage }));

/** Look parts that move by themselves: on a tile these play under the mouse. The rest only wear it in the detail. */
const MOVES = new Set(["arrival", "aura", "chat_bubble", "pet", "gadget"]);
export const movesOnTile = (field: string, value = ""): boolean => MOVES.has(field) || isAnimated(field, value);

/** The mouse rests on a tile this long before it plays. */
export const PLAY_AFTER_MS = 150;

const wantsStill = () =>
  typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;

/** Stops whatever tile plays now. One plays at a time, on the whole page. */
let stopOther: (() => void) | null = null;
function takeTurn(stop: () => void): () => void {
  stopOther?.();
  stopOther = stop;
  return () => {
    if (stopOther === stop) stopOther = null;
  };
}

/**
 * Whether the picture in `ref` should play: while the mouse or the keyboard is on the tile it stands in, never for a
 * finger, never two at once, and not off screen, in a hidden tab or under reduced motion.
 */
export function usePlayOnTile(ref: RefObject<HTMLElement | null>, on: boolean): boolean {
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    const picture = ref.current;
    const tile = picture?.closest<HTMLElement>("button, a, [role='button']") ?? picture;
    if (!on || !picture || !tile) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let release = () => {};
    const stop = () => {
      clearTimeout(timer);
      release();
      release = () => {};
      setPlaying(false);
    };
    const soon = () => {
      clearTimeout(timer);
      if (wantsStill()) return;
      timer = setTimeout(() => {
        release = takeTurn(stop);
        setPlaying(true);
      }, PLAY_AFTER_MS);
    };
    const enter = (event: PointerEvent) => event.pointerType !== "touch" && soon();
    const focus = () => tile.matches(":focus-visible") && soon();
    const hidden = () => document.hidden && stop();
    const seen =
      typeof IntersectionObserver === "function"
        ? new IntersectionObserver((entries) => entries.at(-1)?.isIntersecting === false && stop())
        : null;
    seen?.observe(picture);
    tile.addEventListener("pointerenter", enter);
    tile.addEventListener("pointerleave", stop);
    tile.addEventListener("focus", focus);
    tile.addEventListener("blur", stop);
    document.addEventListener("visibilitychange", hidden);
    return () => {
      stop();
      seen?.disconnect();
      tile.removeEventListener("pointerenter", enter);
      tile.removeEventListener("pointerleave", stop);
      tile.removeEventListener("focus", focus);
      tile.removeEventListener("blur", stop);
      document.removeEventListener("visibilitychange", hidden);
    };
  }, [ref, on]);
  return playing;
}

/**
 * A look part or gadget playing on your own figure, or on that of whoever the previews are about (persona.tsx). `still` is its picture: it holds the place while the stage comes,
 * and under reduced motion it stays, with a Play button.
 */
export function LivePart({
  field,
  value,
  still,
  controls = false,
}: {
  field: string;
  value: string;
  still: ReactNode;
  /** In a detail: buttons to play it again, and it takes the turn from any tile. */
  controls?: boolean;
}) {
  const figure = useFigure();
  const [calm] = useState(wantsStill);
  const [asked, setAsked] = useState(false);
  const none = useRef(() => {});
  useEffect(() => (controls ? takeTurn(none.current) : undefined), [controls]);
  if (calm && !asked)
    return (
      <>
        {still}
        {controls && (
          <Button variant="secondary" className="absolute bottom-1.5 left-1.5" onClick={() => setAsked(true)}>
            <Play aria-hidden />
            Play
          </Button>
        )}
      </>
    );
  return (
    <Suspense fallback={still}>
      <Stage key={`${field}:${value}`} field={field} value={value} avatar={figure} controls={controls} asked={asked} />
    </Suspense>
  );
}
