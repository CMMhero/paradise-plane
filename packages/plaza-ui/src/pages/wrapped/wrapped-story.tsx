import type { WrappedStats } from "@plaza/contracts";
import { Download, Pause, Play, RotateCcw, Save, Share2, Volume2, VolumeX, X } from "lucide-react";
import {
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
} from "react";
import { chime, crackle, riser, thump, unlockAudio, whoosh } from "../../components/cards/card-sounds";
import { prefersReducedMotion } from "../../components/cards/use-tilt";
import { Button } from "../../components/ui/button";
import { createParticles } from "../collection/pack-fx";
import { buildSlides, PALETTES } from "./slides";
import { initialStory, pressIntent, SLIDE_MS, storyReducer } from "./story-state";
import { downloadSummary, shareSummary } from "./summary-image";
import { SlideBody, type SlideFx } from "./wrapped-slides";
import "./wrapped.css";

const SOUND_KEY = "plaza.wrapped.sound";

function readSound(): boolean {
  try {
    return localStorage.getItem(SOUND_KEY) === "on";
  } catch {
    return false;
  }
}
function writeSound(on: boolean) {
  try {
    localStorage.setItem(SOUND_KEY, on ? "on" : "off");
  } catch {
    /* storage blocked: the toggle still works for this visit */
  }
}

export type WrappedStoryProps = {
  stats: WrappedStats;
  /** Shown on the stage when an admin previews (read-only). */
  previewLabel?: string | null;
  /** Shows "Save my Wrapped" on the last slide. */
  canSave?: boolean;
  saving?: boolean;
  onSave?: () => void;
  /** Why the last save failed, flashed once on the stage. */
  saveError?: string | null;
  /** The last slide was reached (once per mount). */
  onFinished?: () => void;
  onClose: () => void;
};

/**
 * The story: full-screen slides with progress segments, tap right or left, hold to pause, swipe,
 * arrow keys, space and Esc, ~5.6 s per slide. Sound is off until the mute toggle turns it on.
 * Under `prefers-reduced-motion` slides only fade and never advance on their own.
 */
export function WrappedStory({
  stats,
  previewLabel,
  canSave,
  saving,
  onSave,
  saveError,
  onFinished,
  onClose,
}: WrappedStoryProps) {
  const slides = useMemo(() => buildSlides(stats), [stats]);
  const [state, dispatch] = useReducer(storyReducer, slides.length, initialStory);
  const [reduced] = useState(prefersReducedMotion);
  const [sound, setSound] = useState(readSound);
  const [paused, setPaused] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const particles = useRef<ReturnType<typeof createParticles> | null>(null);
  const press = useRef<{ x: number; y: number; at: number; id: number } | null>(null);
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const soundRef = useRef(sound);
  useEffect(() => {
    soundRef.current = sound;
  }, [sound]);

  const kind = slides[state.index]!;
  const last = state.index === slides.length - 1;
  const palette = PALETTES[kind];

  useEffect(() => {
    if (!canvasRef.current) return;
    particles.current = createParticles(canvasRef.current, reduced);
    return () => particles.current?.stop();
  }, [reduced]);

  const fx = useMemo<SlideFx>(
    () => ({
      sound: (name) => {
        if (!soundRef.current) return;
        if (name === "tick") crackle();
        else if (name === "chime") chime(3);
        else if (name === "rise") riser(0.9);
        else thump();
      },
      confetti: (colors, count = 120) => particles.current?.burst(colors, count, 1.15),
    }),
    [],
  );

  // A whoosh on every slide change (sound on only).
  const firstSlide = useRef(true);
  useEffect(() => {
    if (firstSlide.current) {
      firstSlide.current = false;
      return;
    }
    if (soundRef.current) whoosh(true);
  }, [state.index, state.replays]);

  // Reaching the end counts as watched.
  const finishedOnce = useRef(false);
  useEffect(() => {
    if (state.finished && !finishedOnce.current) {
      finishedOnce.current = true;
      onFinished?.();
    }
  }, [state.finished, onFinished]);

  // Progress and auto-advance: one rAF loop writes the active segment's fill straight to the DOM.
  const stopped = state.held || paused || reduced || last;
  const elapsed = useRef(0);
  useEffect(() => {
    elapsed.current = 0;
  }, [state.index, state.replays]);
  useEffect(() => {
    let frame = 0;
    let before = performance.now();
    const bar = barRef.current?.querySelector<HTMLElement>(`[data-i="${state.index}"]`);
    const tick = (t: number) => {
      const dt = Math.min(100, t - before);
      before = t;
      if (!stopped && document.visibilityState !== "hidden") elapsed.current += dt;
      bar?.style.setProperty("--p", String(Math.min(1, elapsed.current / SLIDE_MS)));
      if (elapsed.current >= SLIDE_MS) {
        dispatch({ type: "next" });
        return;
      }
      frame = requestAnimationFrame(tick);
    };
    if (!reduced && !last) frame = requestAnimationFrame(tick);
    else bar?.style.setProperty("--p", last ? "1" : "0");
    return () => cancelAnimationFrame(frame);
    // A pause restarts the loop; `elapsed` keeps the slide's time, so it resumes where it stopped.
  }, [state.index, state.replays, stopped, reduced, last]);

  const close = useCallback(() => onClose(), [onClose]);

  useEffect(() => {
    stageRef.current?.focus({ preventScroll: true });
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
      const target = event.target as HTMLElement | null;
      const onControl = target?.closest?.("button, a, input, textarea, select");
      if (event.key === "Escape") {
        event.preventDefault();
        close();
      } else if (event.key === "ArrowRight" || event.key === "PageDown" || (event.key === " " && !onControl)) {
        event.preventDefault();
        dispatch({ type: "next" });
      } else if (event.key === "ArrowLeft" || event.key === "PageUp") {
        event.preventDefault();
        dispatch({ type: "prev" });
      } else if (event.key === "p" || event.key === "k") {
        setPaused((p) => !p);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [close]);

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || (event.target as HTMLElement).closest("button, a")) return;
    press.current = { x: event.clientX, y: event.clientY, at: performance.now(), id: event.pointerId };
    holdTimer.current = setTimeout(() => dispatch({ type: "hold", held: true }), 200);
  };
  const endPress = (event: PointerEvent<HTMLDivElement>, cancelled: boolean) => {
    if (holdTimer.current) clearTimeout(holdTimer.current);
    const start = press.current;
    press.current = null;
    dispatch({ type: "hold", held: false });
    if (!start || cancelled || start.id !== event.pointerId) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const intent = pressIntent({
      dx: event.clientX - start.x,
      dy: event.clientY - start.y,
      ms: performance.now() - start.at,
      x: event.clientX - rect.left,
      width: rect.width,
    });
    if (intent === "next") dispatch({ type: "next" });
    else if (intent === "prev") dispatch({ type: "prev" });
    else if (intent === "close") close();
  };

  const toggleSound = () => {
    const next = !sound;
    if (next) unlockAudio();
    setSound(next);
    writeSound(next);
  };

  const flash = (text: string) => {
    setNotice(text);
    setTimeout(() => setNotice((n) => (n === text ? null : n)), 3000);
  };

  useEffect(() => {
    if (saveError) flash(saveError);
    // flash only sets state; it is not a dependency of the message.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [saveError]);

  const actions = (
    <>
      {canSave && onSave && (
        <Button size="lg" className="wr-btn wr-btn-primary" disabled={saving} onClick={onSave}>
          <Save /> {saving ? "Saving…" : "Save my Wrapped"}
        </Button>
      )}
      <Button
        size="lg"
        variant="secondary"
        className="wr-btn"
        onClick={() => void downloadSummary(stats).then((ok) => flash(ok ? "Image saved" : "Couldn't make the image"))}
      >
        <Download /> Download image
      </Button>
      <Button
        size="lg"
        variant="secondary"
        className="wr-btn"
        onClick={() =>
          void shareSummary(stats).then((result) =>
            flash(result === "copied" ? "Copied to the clipboard" : result === "failed" ? "Couldn't share" : "Shared"),
          )
        }
      >
        <Share2 /> Share
      </Button>
      <Button size="lg" variant="secondary" className="wr-btn" onClick={() => dispatch({ type: "replay" })}>
        <RotateCcw /> Replay
      </Button>
    </>
  );

  const style = {
    ["--wr-bg" as string]: palette.bg,
    ["--wr-a" as string]: palette.a,
    ["--wr-b" as string]: palette.b,
    ["--wr-c" as string]: palette.c,
  } as CSSProperties;

  return (
    <div className="wr-root" data-reduced={reduced || undefined}>
      <div
        ref={stageRef}
        className="wr-stage"
        style={style}
        tabIndex={-1}
        role="region"
        aria-roledescription="story"
        aria-label={`Plaza Wrapped ${stats.year}`}
        data-held={state.held || paused || undefined}
      >
        <div className="wr-bg" aria-hidden>
          <span className="wr-blob wr-blob-a" />
          <span className="wr-blob wr-blob-b" />
          <span className="wr-blob wr-blob-c" />
          <span className="wr-grain" />
        </div>
        <div className="wr-top">
          <div ref={barRef} className="wr-progress" aria-hidden>
            {slides.map((s, i) => (
              <span key={s} data-i={i} data-state={i < state.index ? "done" : i === state.index ? "now" : "next"}>
                <i />
              </span>
            ))}
          </div>
          <div className="wr-controls">
            {previewLabel && <span className="wr-preview">{previewLabel}</span>}
            <Button
              variant="ghost"
              size="icon"
              className="wr-icon"
              aria-label={paused ? "Play" : "Pause"}
              aria-pressed={paused}
              onClick={() => setPaused((p) => !p)}
            >
              {paused ? <Play /> : <Pause />}
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="wr-icon"
              aria-label={sound ? "Mute sound" : "Turn sound on"}
              aria-pressed={sound}
              onClick={toggleSound}
            >
              {sound ? <Volume2 /> : <VolumeX />}
            </Button>
            <Button variant="ghost" size="icon" className="wr-icon" aria-label="Close" onClick={close}>
              <X />
            </Button>
          </div>
        </div>
        <div
          className="wr-tap"
          onPointerDown={onPointerDown}
          onPointerUp={(e) => endPress(e, false)}
          onPointerCancel={(e) => endPress(e, true)}
          onPointerLeave={(e) => press.current && endPress(e, true)}
          onContextMenu={(e) => e.preventDefault()}
        >
          <section key={`${kind}:${state.replays}`} className="wr-slide" data-kind={kind} aria-live="polite">
            <SlideBody kind={kind} stats={stats} reduced={reduced} fx={fx} actions={last ? actions : undefined} />
          </section>
        </div>
        <canvas ref={canvasRef} className="wr-confetti" aria-hidden />
        <p className="wr-sr" aria-live="polite">
          Slide {state.index + 1} of {slides.length}
        </p>
        {notice && (
          <p className="wr-notice" role="status">
            {notice}
          </p>
        )}
        {reduced && !last && (
          <div className="wr-steps">
            <Button
              variant="secondary"
              className="wr-btn"
              disabled={state.index === 0}
              onClick={() => dispatch({ type: "prev" })}
            >
              Back
            </Button>
            <Button className="wr-btn wr-btn-primary" onClick={() => dispatch({ type: "next" })}>
              Next
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
