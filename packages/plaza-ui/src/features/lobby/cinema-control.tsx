import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Circle,
  LocateFixed,
  Maximize2,
  Minus,
  Move,
  Plus,
  SlidersHorizontal,
  Square,
  UserRound,
  Video,
  X,
} from "lucide-react";
import { useEffect, useId, useRef, useState, useSyncExternalStore, type ReactNode, type RefObject } from "react";
import { Button } from "../../components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../../components/ui/dropdown-menu";
import { Label } from "../../components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "../../components/ui/popover";
import { Switch } from "../../components/ui/switch";
import { ToggleGroup, ToggleGroupItem } from "../../components/ui/toggle-group";
import { Hint } from "../../components/ui/tooltip";
import { cn } from "../../lib/utils";
import { useNow } from "../common/use-now";
import { stepZoom, ZOOM_MAX, ZOOM_MIN, type PanStore, type ZoomStore } from "./camera";
import { nextWatched, startWatch, stopWatch, subscribeWatch, watchNow, type Watched } from "./camera-watch";
import { chooseCinema, cinemaState, leaveCinema, setDrift, subscribeCinema, type CinemaChoices } from "./cinema";
import {
  captureState,
  CLIP_MS,
  clipSupport,
  startClip,
  stopClip,
  subscribeCapture,
  takePicture,
  type CaptureState,
} from "./cinema-capture";
import { FRAMES, isFrame } from "./cinema-frame";
import { shortcut, withKey, type ShortcutId } from "./shortcuts";

/** The control goes this long after the mouse stops (or after a tap). */
const IDLE_MS = 2_600;
/** On entering it stays long enough to be read. */
const WELCOME_MS = 6_000;
/** How long the line about a saved picture shows. */
const DONE_MS = 4_000;

/**
 * Hides whatever the page draws over the room, however it is laid out: every child of the stage but
 * the ones marked `data-cinema-keep`. Panels inside keep running (a call, a shared screen, a video).
 */
const HIDE = `
[data-cinema] > :not([data-cinema-keep]), [data-cinema] > [data-cinema-keep="room"] > :not(canvas, span),
body:has([data-cinema]) #plaza-toast-dock { opacity: 0 !important; visibility: hidden !important; pointer-events: none !important; }
[data-cinema] > :not([data-cinema-keep]) { transition: opacity 220ms ease, visibility 0s 220ms; }
@media (prefers-reduced-motion: reduce) { [data-cinema] > :not([data-cinema-keep]) { transition: none; } }
@keyframes cinema-flash { from { opacity: 0.85; } to { opacity: 0; } }
@keyframes cinema-dot { 50% { opacity: 0.35; } }`;
const IDLE_CURSOR = "[data-cinema] canvas { cursor: none !important; }";

const useCinema = () => useSyncExternalStore(subscribeCinema, cinemaState, cinemaState);
const useWatched = () => useSyncExternalStore(subscribeWatch, watchNow, () => null);
const useCapture = (): CaptureState => useSyncExternalStore(subscribeCapture, captureState, captureState);

type Props = {
  stage: RefObject<HTMLElement | null>;
  /** Everyone else in this room. */
  people: readonly Watched[];
  zoom: ZoomStore;
  pan: PanStore;
  /** Starts the free camera where it looks now. */
  onFree: () => void;
  fullscreen: { on: boolean; enter: () => void };
  /** A keyboard is at hand: tooltips name the keys. */
  hints: boolean;
  /** What gets through anyway: a question for you, a lost connection, a mute, an error. */
  note: ReactNode;
  /** The keys go back to the room after a press. */
  onDone: () => void;
};

const round = "size-11 shrink-0 rounded-full p-0 max-sm:size-11";
const glass = "rounded-full bg-surface-1/90 text-primary shadow-overlay-200";

/**
 * The one thing over the room in cinematic mode: a slim pill at the bottom that comes when the mouse
 * moves (or on a tap, or a Tab into it) and goes again. It is HTML over the canvas, so no picture or
 * clip ever holds it.
 */
export function CinemaControl({ stage, people, zoom, pan, onFree, fullscreen, hints, note, onDone }: Props) {
  const { choices, drift } = useCinema();
  const watched = useWatched();
  const capture = useCapture();
  const panned = useSyncExternalStore(
    pan.subscribe,
    () => pan.get() !== null,
    () => false,
  );
  const [open, setOpen] = useState<"camera" | "options" | null>(null);
  const [awake, setAwake] = useState(true);
  const barRef = useRef<HTMLDivElement>(null);
  const timer = useRef(0);
  const wake = useRef((_ms: number) => {});
  useEffect(() => {
    const sleep = () => {
      const bar = barRef.current;
      // Not from under the pointer, nor while the keyboard is in it.
      if (bar?.matches(":hover") || bar?.querySelector(":focus-visible")) return wake.current(IDLE_MS);
      setAwake(false);
    };
    wake.current = (ms) => {
      setAwake(true);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(sleep, ms);
    };
    wake.current(WELCOME_MS);
    const element = stage.current;
    const until = performance.now() + WELCOME_MS;
    const onMove = (event: PointerEvent) => {
      // A finger dragging the room, or walking by tap, wakes it once, on the press.
      if (event.type === "pointermove" && event.pointerType !== "mouse") return;
      wake.current(Math.max(IDLE_MS, until - performance.now()));
    };
    element?.addEventListener("pointermove", onMove);
    element?.addEventListener("pointerdown", onMove);
    return () => {
      window.clearTimeout(timer.current);
      element?.removeEventListener("pointermove", onMove);
      element?.removeEventListener("pointerdown", onMove);
    };
  }, [stage]);
  const shown = awake || open !== null;

  // The line about the last picture or clip, for a few seconds; not one from before this mode was on.
  const { done, recordingSince } = capture;
  const [read, setRead] = useState(done?.id ?? 0);
  const news = done && done.id > read ? done : null;
  useEffect(() => {
    if (!news) return;
    const hide = window.setTimeout(() => setRead(news.id), DONE_MS);
    return () => window.clearTimeout(hide);
  }, [news]);

  const tip = (text: string, id: ShortcutId) => (hints ? withKey(text, id) : text);
  const watch = (one: Watched | null) => {
    setDrift(false);
    pan.clear();
    if (one) startWatch(one.sub, one.name);
    else stopWatch("asked");
  };
  const press = (act: () => void) => () => {
    act();
    onDone();
  };
  const recording = recordingSince !== null;
  const target = panned ? "Free camera" : (watched?.name ?? "You");
  const TargetIcon = panned ? Move : watched ? Video : UserRound;
  /** Menus give the keys back to the room, not to the button that opened them. */
  const back = (event: Event) => {
    event.preventDefault();
    onDone();
  };

  return (
    <div data-cinema-keep className="pointer-events-none absolute inset-0 z-30 overflow-hidden">
      <style>{HIDE + (shown ? "" : IDLE_CURSOR)}</style>
      {news?.ok && (
        <div
          key={news.id}
          aria-hidden
          className="absolute inset-0 bg-white opacity-0 motion-safe:animate-[cinema-flash_260ms_ease-out]"
        />
      )}

      {/* What still gets through, small and at the top. */}
      <div
        className="absolute inset-x-0 top-0 flex flex-col items-center gap-2 px-3"
        style={{ paddingTop: "max(0.75rem, env(safe-area-inset-top))" }}
      >
        {note}
      </div>

      <div
        className="@container absolute inset-x-0 bottom-0 flex flex-col items-center gap-2 px-2"
        style={{
          paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))",
          paddingLeft: "max(0.5rem, env(safe-area-inset-left))",
          paddingRight: "max(0.5rem, env(safe-area-inset-right))",
        }}
      >
        <p
          role="status"
          className={cn(
            glass,
            "max-w-full px-3 py-1.5 text-center text-12 font-medium transition-opacity duration-200",
            !news && "sr-only",
            news && !news.ok && "text-danger-primary",
          )}
        >
          {news?.text ?? "Cinematic mode is on. Escape leaves it."}
        </p>
        <div
          ref={barRef}
          role="toolbar"
          aria-label="Cinematic mode"
          // Focus moving in with the keyboard brings it back.
          onFocus={() => wake.current(IDLE_MS)}
          className={cn(
            glass,
            "flex max-w-full items-center gap-0.5 p-1 transition-[opacity,translate] duration-200 ease-out motion-reduce:transition-none",
            shown ? "pointer-events-auto" : "translate-y-3 opacity-0",
          )}
        >
          <Hint label={tip("Leave cinematic mode", "close")}>
            <Button variant="ghost" className={round} aria-label="Leave cinematic mode" onClick={press(leaveCinema)}>
              <X className="size-5" aria-hidden />
            </Button>
          </Hint>

          <span className="hidden @xl:contents">
            <Hint label={tip("Previous person", "watchPrev")}>
              <Button
                variant="ghost"
                className={round}
                aria-label="Camera on the previous person"
                disabled={people.length === 0}
                onClick={press(() => watch(nextFor(people, watched, -1)))}
              >
                <ChevronLeft className="size-5" aria-hidden />
              </Button>
            </Hint>
          </span>
          <DropdownMenu open={open === "camera"} onOpenChange={(on) => setOpen(on ? "camera" : null)}>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                className="h-11 min-w-11 shrink gap-2 rounded-full px-3 text-13 text-primary max-sm:h-11"
                aria-label={`Camera on: ${target}`}
              >
                <TargetIcon className="size-4 shrink-0" aria-hidden />
                <span className="max-w-48 min-w-0 truncate">{target}</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              side="top"
              className="max-h-[min(24rem,60dvh)] w-64 max-w-[calc(100vw-1rem)] overflow-y-auto"
              onCloseAutoFocus={back}
            >
              <DropdownMenuLabel>Camera on</DropdownMenuLabel>
              <DropdownMenuItem className="min-h-11" onSelect={() => watch(null)}>
                <LocateFixed aria-hidden />
                You
              </DropdownMenuItem>
              <DropdownMenuItem
                className="min-h-11"
                onSelect={() => {
                  onFree();
                  stopWatch("asked");
                }}
              >
                <Move aria-hidden />
                <span className="flex min-w-0 flex-col">
                  <span>Free camera</span>
                  <span className="text-12 text-secondary">{hints ? "Drag, or the arrow keys" : "Drag the room"}</span>
                </span>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuLabel>In this room</DropdownMenuLabel>
              {people.length === 0 && <p className="px-2 py-2 text-13 text-secondary">Nobody else is here.</p>}
              {people.map((one) => (
                <DropdownMenuItem key={one.sub} className="min-h-11" onSelect={() => watch(one)}>
                  <Video aria-hidden className={cn(watched?.sub !== one.sub && "opacity-0")} />
                  <span className="min-w-0 truncate">{one.name}</span>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
          <span className="hidden @xl:contents">
            <Hint label={tip("Next person", "watchNext")}>
              <Button
                variant="ghost"
                className={round}
                aria-label="Camera on the next person"
                disabled={people.length === 0}
                onClick={press(() => watch(nextFor(people, watched, 1)))}
              >
                <ChevronRight className="size-5" aria-hidden />
              </Button>
            </Hint>
          </span>

          <Hint label={tip("Take picture", "picture")}>
            <Button
              className={round}
              aria-label="Take picture"
              disabled={capture.saving}
              onClick={press(() => takePicture(choices.double ? 2 : 1))}
            >
              <Camera className="size-5" aria-hidden />
            </Button>
          </Hint>
          <ClipButton
            since={recordingSince}
            saving={capture.saving}
            label={tip(recording ? "Stop recording" : "Record clip", "clip")}
            onDone={onDone}
          />

          <Popover open={open === "options"} onOpenChange={(on) => setOpen(on ? "options" : null)}>
            <Hint label="Choices">
              <PopoverTrigger asChild>
                <Button variant="ghost" className={round} aria-label="Choices">
                  <SlidersHorizontal className="size-5" aria-hidden />
                </Button>
              </PopoverTrigger>
            </Hint>
            <PopoverContent
              side="top"
              sideOffset={10}
              className="w-80 max-w-[calc(100vw-1rem)]"
              onCloseAutoFocus={back}
            >
              <Options
                choices={choices}
                drift={drift}
                recording={recording}
                hints={hints}
                zoom={zoom}
                onDrift={(on) => {
                  if (on && !panned) onFree();
                  if (on) stopWatch("asked");
                  setDrift(on);
                }}
              />
            </PopoverContent>
          </Popover>

          {!fullscreen.on && (
            <Hint label={tip("Full screen", "fullscreen")}>
              <Button
                variant="ghost"
                className="size-11 shrink-0 gap-2 rounded-full p-0 max-sm:size-11 @xl:w-auto @xl:px-3"
                aria-label="Full screen"
                onClick={press(fullscreen.enter)}
              >
                <Maximize2 className="size-5" aria-hidden />
                <span className="hidden text-13 @xl:inline">Full screen</span>
              </Button>
            </Hint>
          )}
        </div>
      </div>
      {/* The dot stays while the pill is away: nobody forgets a clip is running. */}
      {recording && !shown && (
        <span
          aria-hidden
          className="absolute right-3 size-2.5 rounded-full bg-danger-primary motion-safe:animate-[cinema-dot_1.6s_ease-in-out_infinite]"
          style={{ top: "max(0.75rem, env(safe-area-inset-top))" }}
        />
      )}
    </div>
  );
}

const nextFor = (people: readonly Watched[], watched: Watched | null, dir: 1 | -1) =>
  nextWatched(people, watched?.sub ?? null, dir);

/** Record and stop, with the time gone while it runs; nothing where the browser cannot record. */
function ClipButton({
  since,
  saving,
  label,
  onDone,
}: {
  since: number | null;
  saving: boolean;
  label: string;
  onDone: () => void;
}) {
  const [able] = useState(() => clipSupport() !== null);
  const now = useNow(500).getTime();
  if (!able) return null;
  const seconds = since === null ? 0 : Math.max(0, Math.min(CLIP_MS / 1000, Math.floor((now - since) / 1000)));
  return (
    <Hint label={label}>
      <Button
        variant="ghost"
        className={cn(
          "h-11 min-w-11 shrink-0 gap-1.5 rounded-full px-2 max-sm:h-11",
          since !== null && "text-danger-primary",
        )}
        aria-label={since === null ? "Record clip" : `Stop recording, ${seconds} seconds`}
        disabled={saving}
        onClick={() => {
          if (since === null) startClip();
          else stopClip();
          onDone();
        }}
      >
        {since === null ? (
          <Circle className="size-5 fill-danger-primary text-danger-primary" aria-hidden />
        ) : (
          <>
            <Square className="size-4 fill-current" aria-hidden />
            <span className="text-13 font-medium tabular-nums">0:{String(seconds).padStart(2, "0")}</span>
          </>
        )}
      </Button>
    </Hint>
  );
}

const SHOWN = [
  { key: "tags", label: "Name tags" },
  { key: "bubbles", label: "Chat bubbles and emotes" },
  { key: "status", label: "Status icons" },
  { key: "signs", label: "Room signs" },
] as const satisfies readonly { key: keyof CinemaChoices; label: string }[];

function Options({
  choices,
  drift,
  recording,
  hints,
  zoom,
  onDrift,
}: {
  choices: CinemaChoices;
  drift: boolean;
  recording: boolean;
  hints: boolean;
  zoom: ZoomStore;
  onDrift: (on: boolean) => void;
}) {
  const value = useSyncExternalStore(zoom.subscribe, zoom.get, zoom.get);
  const id = useId();
  return (
    <div className="flex flex-col gap-3">
      <section aria-labelledby={`${id}-frame`} className="flex flex-col gap-1.5">
        <h3 id={`${id}-frame`} className="text-12 font-medium text-secondary">
          Frame
        </h3>
        <ToggleGroup
          type="single"
          aria-labelledby={`${id}-frame`}
          className="w-full rounded-full bg-layer-1 p-0.5"
          value={choices.frame}
          // A clip keeps the shape it started with.
          disabled={recording}
          onValueChange={(next) => isFrame(next) && chooseCinema({ frame: next })}
        >
          {FRAMES.map((frame) => (
            <ToggleGroupItem
              key={frame.id}
              value={frame.id}
              aria-label={frame.name}
              className="h-10 rounded-full px-1 text-12 tabular-nums max-sm:h-11"
            >
              {frame.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </section>

      <section aria-labelledby={`${id}-shot`} className="flex flex-col">
        <h3 id={`${id}-shot`} className="text-12 font-medium text-secondary">
          Show in the shot
        </h3>
        {SHOWN.map(({ key, label }) => (
          <Row key={key} label={label} on={choices[key]} onChange={(on) => chooseCinema({ [key]: on })} />
        ))}
      </section>

      <section aria-labelledby={`${id}-camera`} className="flex flex-col">
        <h3 id={`${id}-camera`} className="text-12 font-medium text-secondary">
          Camera
        </h3>
        <Row label="Smooth camera" on={choices.smooth} onChange={(smooth) => chooseCinema({ smooth })} />
        <Row label="Slow drift" on={drift} onChange={onDrift} />
        <Row label="Pictures at double size" on={choices.double} onChange={(double) => chooseCinema({ double })} />
        <div className="flex min-h-11 items-center justify-between gap-3">
          <span className="text-14">Zoom</span>
          <span className="flex items-center gap-1">
            <Button
              variant="ghost"
              className={round}
              aria-label="Zoom out"
              disabled={value <= ZOOM_MIN}
              onClick={() => zoom.set(stepZoom(zoom.get(), -1))}
            >
              <Minus aria-hidden />
            </Button>
            <span className="w-12 text-center text-13 tabular-nums">{Math.round(value * 100)}%</span>
            <Button
              variant="ghost"
              className={round}
              aria-label="Zoom in"
              disabled={value >= ZOOM_MAX}
              onClick={() => zoom.set(stepZoom(zoom.get(), 1))}
            >
              <Plus aria-hidden />
            </Button>
          </span>
        </div>
      </section>
      {hints && (
        <p className="text-12 text-secondary">
          Drag for a free camera, then the arrow keys move it and W A S D still walks. {shortcut("recenter").label}{" "}
          comes back to you.
        </p>
      )}
    </div>
  );
}

function Row({ label, on, onChange }: { label: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <Label className="min-h-11 cursor-pointer justify-between gap-3 text-14 font-regular leading-normal">
      <span className="min-w-0">{label}</span>
      <Switch checked={on} onCheckedChange={onChange} />
    </Label>
  );
}
