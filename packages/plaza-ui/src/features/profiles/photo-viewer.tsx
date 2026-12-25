import { Download, ExternalLink, Maximize2, XIcon, ZoomIn, ZoomOut } from "lucide-react";
import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { Dialog as DialogPrimitive } from "radix-ui";
import { Button } from "../../components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogDescription,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
} from "../../components/ui/dialog";
import { Hint } from "../../components/ui/tooltip";
import { safeHref } from "../../lib/safe-href";
import { cn } from "../../lib/utils";
import { useBackLayer } from "../lobby/use-back-closes";
import {
  FITTED,
  fitPhoto,
  heldInside,
  MAX_ZOOM,
  onPhoto,
  photoFileName,
  TAP_ZOOM,
  zoomAt,
  type PhotoView,
  type Point,
  type Size,
} from "./photo-zoom";

/** Two taps this close in time (ms) and place (px) are a double tap; a finger that moved further than `SLOP` drags. */
const DOUBLE_MS = 320;
const DOUBLE_PX = 32;
const SLOP = 6;
const STEP = 1.5;

/** Saves the photo as a file; where its bytes can't be read (another host), it opens in a new tab instead. */
async function savePhoto(url: string, name: string): Promise<void> {
  const link = document.createElement("a");
  let blob: string | null = null;
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error(String(response.status));
    const file = await response.blob();
    blob = URL.createObjectURL(file);
    link.href = blob;
    link.download = photoFileName(name, file.type);
  } catch {
    link.href = url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
  }
  document.body.append(link);
  link.click();
  link.remove();
  if (blob) setTimeout(() => URL.revokeObjectURL(blob), 10_000);
}

/**
 * A photo in a round frame as a button that opens it large. The dialog is a whole dark screen: wheel, pinch, double
 * tap, buttons and `+` `-` `0` zoom; a drag moves it. Escape, a press beside the photo, the button and Back close it.
 */
export function PhotoButton({ url, name, children }: { url: string; name: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {/* oxlint-disable-next-line react/forbid-elements -- the round photo is the tap target; Button's chrome does not fit */}
        <button
          type="button"
          aria-label={`Enlarge photo of ${name}`}
          data-testid="profile-photo-open"
          className="group/photo relative block shrink-0 cursor-zoom-in rounded-full outline-none focus-visible:ring-3 focus-visible:ring-accent-strong"
        >
          {children}
          <span
            aria-hidden
            className="pointer-events-none absolute inset-0 grid place-items-center rounded-full bg-black/45 text-white opacity-0 transition-opacity group-hover/photo:opacity-100 group-focus-visible/photo:opacity-100 motion-reduce:transition-none"
          >
            <Maximize2 className="size-5" />
          </span>
        </button>
      </DialogTrigger>
      {open && <PhotoScreen url={url} name={name} onClose={() => setOpen(false)} />}
    </Dialog>
  );
}

function PhotoScreen({ url, name, onClose }: { url: string; name: string; onClose: () => void }) {
  useBackLayer(true, onClose);
  const content = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  // Escape closes the photo alone: the popup, the lobby or Space's own dialog under it must not hear the same key.
  useEffect(() => {
    const onEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopImmediatePropagation();
      close.current();
    };
    window.addEventListener("keydown", onEscape, { capture: true });
    return () => window.removeEventListener("keydown", onEscape, { capture: true });
  }, []);
  return (
    <DialogPortal>
      <DialogOverlay className="bg-black/85" />
      <DialogPrimitive.Content
        ref={content}
        tabIndex={-1}
        data-testid="photo-viewer"
        // Space's own dialogs and cards look for this before they take a press for one outside them.
        data-prevent-outside-click
        className="fixed inset-0 z-50 text-white outline-none select-none"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          content.current?.focus({ preventScroll: true });
        }}
        // React hands clicks in a portal to the parents of the button: a row or a card around it is not meant.
        onClick={(event) => event.stopPropagation()}
      >
        <DialogTitle className="sr-only">Photo of {name}</DialogTitle>
        <DialogDescription className="sr-only">
          Scroll, pinch or double tap to zoom. Plus, minus and zero work too.
        </DialogDescription>
        <PhotoStage url={url} name={name} onClose={onClose} />
      </DialogPrimitive.Content>
    </DialogPortal>
  );
}

const TOOL =
  "rounded-full text-white hover:bg-white/15 hover:text-white focus-visible:ring-white pointer-coarse:size-11";

function PhotoStage({ url, name, onClose }: { url: string; name: string; onClose: () => void }) {
  const root = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const [stage, setStage] = useState<Size>({ width: 0, height: 0 });
  const [photo, setPhoto] = useState<Size | null>(null);
  const [failed, setFailed] = useState(false);
  const [raw, setRaw] = useState<PhotoView>(FITTED);
  /** A finger or the mouse is on it, or the wheel turns: it follows at once instead of easing. */
  const [direct, setDirect] = useState(false);
  const fitted = photo ? fitPhoto(photo, stage) : { width: 0, height: 0 };
  // Held inside again on every draw, so a turned phone never leaves the photo off the screen.
  const view = heldInside(raw, fitted, stage);

  useEffect(() => {
    const box = stageRef.current!;
    const measure = () => setStage({ width: box.clientWidth, height: box.clientHeight });
    measure();
    const seen = new ResizeObserver(measure);
    seen.observe(box);
    return () => seen.disconnect();
  }, []);

  const change = (next: (view: PhotoView) => PhotoView, now = false) => {
    setDirect(now);
    setRaw((was) => heldInside(next(heldInside(was, fitted, stage)), fitted, stage));
  };
  const zoomBy = (by: number, at: Point = { x: 0, y: 0 }, now = false) =>
    change((was) => zoomAt(was, was.zoom * by, at), now);
  const fromMiddle = (event: { clientX: number; clientY: number }): Point => {
    const box = stageRef.current!.getBoundingClientRect();
    return { x: event.clientX - box.left - box.width / 2, y: event.clientY - box.top - box.height / 2 };
  };

  // React's own wheel listener is passive, and the page behind must not scroll or zoom along.
  const wheel = useRef<(event: WheelEvent) => void>(() => {});
  useEffect(() => {
    wheel.current = (event) => {
      event.preventDefault();
      const lines = event.deltaMode === 1 ? 16 : 1;
      // A trackpad's pinch arrives as small wheel steps with Ctrl.
      const turn = Math.max(-240, Math.min(240, event.deltaY * lines)) * (event.ctrlKey ? 0.01 : 0.002);
      zoomBy(Math.exp(-turn), fromMiddle(event), true);
    };
  });
  useEffect(() => {
    const box = root.current!;
    const onWheel = (event: WheelEvent) => wheel.current(event);
    box.addEventListener("wheel", onWheel, { passive: false });
    return () => box.removeEventListener("wheel", onWheel);
  }, []);

  const fingers = useRef(new Map<number, Point>());
  /** This press moved the photo, so letting go is not a tap. */
  const moved = useRef(false);
  const lastTap = useRef<{ at: number; point: Point } | null>(null);
  const start = useRef<Point>({ x: 0, y: 0 });

  const down = (event: PointerEvent) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const at = fromMiddle(event);
    if (fingers.current.size === 0) start.current = at;
    else moved.current = true;
    fingers.current.set(event.pointerId, at);
    stageRef.current?.setPointerCapture?.(event.pointerId);
  };
  const move = (event: PointerEvent) => {
    const was = fingers.current.get(event.pointerId);
    if (!was) return;
    const at = fromMiddle(event);
    if (!moved.current && Math.hypot(at.x - start.current.x, at.y - start.current.y) < SLOP) return;
    moved.current = true;
    const other = [...fingers.current].find(([id]) => id !== event.pointerId)?.[1];
    fingers.current.set(event.pointerId, at);
    if (!other) return change((v) => ({ ...v, x: v.x + at.x - was.x, y: v.y + at.y - was.y }), true);
    // Two fingers: the photo keeps to both, so it zooms round their middle and moves with it.
    const before = { x: (was.x + other.x) / 2, y: (was.y + other.y) / 2 };
    const after = { x: (at.x + other.x) / 2, y: (at.y + other.y) / 2 };
    const by = Math.hypot(at.x - other.x, at.y - other.y) / Math.max(1, Math.hypot(was.x - other.x, was.y - other.y));
    change((v) => {
      const next = zoomAt(v, v.zoom * by, before);
      return { ...next, x: next.x + after.x - before.x, y: next.y + after.y - before.y };
    }, true);
  };
  const up = (event: PointerEvent) => {
    if (!fingers.current.delete(event.pointerId) || moved.current) return;
    const point = fromMiddle(event);
    if (!onPhoto(view, fitted, point)) return;
    const last = lastTap.current;
    const twice =
      last !== null &&
      event.timeStamp - last.at < DOUBLE_MS &&
      Math.hypot(point.x - last.point.x, point.y - last.point.y) < DOUBLE_PX;
    lastTap.current = twice ? null : { at: event.timeStamp, point };
    if (twice) change((v) => (v.zoom > 1.05 ? FITTED : zoomAt(v, TAP_ZOOM, point)));
  };

  const keys = (event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === "+" || event.key === "=") zoomBy(STEP);
    else if (event.key === "-") zoomBy(1 / STEP);
    else if (event.key === "0") change(() => FITTED);
    else return;
    event.preventDefault();
    event.stopPropagation();
  };
  // The dialog itself holds the focus at first, so the keys are heard there and not only inside the stage.
  const onKeys = useRef(keys);
  useEffect(() => {
    onKeys.current = keys;
  });
  useEffect(() => {
    const dialog = root.current!.closest<HTMLElement>("[data-testid=photo-viewer]")!;
    const listen = (event: KeyboardEvent) => onKeys.current(event);
    dialog.addEventListener("keydown", listen);
    return () => dialog.removeEventListener("keydown", listen);
  }, []);

  const tool = (label: string, icon: ReactNode, onClick: () => void, disabled = false) => (
    <Hint label={label}>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className={TOOL}
        aria-label={label}
        disabled={disabled}
        onClick={onClick}
      >
        {icon}
      </Button>
    </Hint>
  );

  return (
    <div
      ref={root}
      className="absolute inset-0"
      onPointerDownCapture={() => {
        if (fingers.current.size === 0) moved.current = false;
      }}
      // By place, not by target: a held pointer reports the stage even over the photo.
      onClick={(event) => !moved.current && !onPhoto(view, fitted, fromMiddle(event)) && onClose()}
    >
      <div
        ref={stageRef}
        data-testid="photo-stage"
        className={cn(
          "absolute inset-x-3 top-[calc(4rem+env(safe-area-inset-top))] bottom-[calc(1rem+env(safe-area-inset-bottom))] touch-none sm:inset-x-6",
          view.zoom > 1 && "cursor-grab active:cursor-grabbing",
        )}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={(event) => fingers.current.delete(event.pointerId)}
      >
        {failed ? (
          <p role="alert" className="absolute inset-0 m-auto h-fit text-center text-14">
            This photo could not be loaded.
          </p>
        ) : (
          <img
            src={url}
            alt={`Photo of ${name}`}
            draggable={false}
            referrerPolicy="no-referrer"
            onLoad={({ currentTarget: { naturalWidth, naturalHeight } }) =>
              setPhoto({ width: naturalWidth || 1, height: naturalHeight || 1 })
            }
            onError={() => setFailed(true)}
            data-testid="photo-large"
            data-zoom={view.zoom.toFixed(2)}
            className={cn(
              "absolute top-1/2 left-1/2 max-w-none rounded-lg",
              !photo && "opacity-0",
              !direct && "transition-transform duration-200 ease-out motion-reduce:transition-none",
            )}
            style={{
              width: fitted.width || undefined,
              height: fitted.height || undefined,
              transform: `translate(-50%, -50%) translate(${view.x}px, ${view.y}px) scale(${view.zoom})`,
            }}
          />
        )}
      </div>
      <div className="pointer-events-none absolute inset-x-0 top-0 flex justify-end p-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <div
          className="pointer-events-auto flex items-center gap-1 rounded-full bg-black/60 p-1"
          onClick={(event) => event.stopPropagation()}
        >
          {tool("Zoom out", <ZoomOut aria-hidden />, () => zoomBy(1 / STEP), view.zoom <= 1)}
          {tool("Zoom in", <ZoomIn aria-hidden />, () => zoomBy(STEP), !photo || view.zoom >= MAX_ZOOM)}
          <Hint label="Open in new tab">
            <Button asChild variant="ghost" size="icon" className={TOOL}>
              <a href={safeHref(url)} target="_blank" rel="noopener noreferrer" aria-label="Open in new tab">
                <ExternalLink aria-hidden />
              </a>
            </Button>
          </Hint>
          {tool("Download", <Download aria-hidden />, () => void savePhoto(url, name))}
          <Hint label="Close">
            <DialogClose asChild>
              <Button variant="ghost" size="icon" className={TOOL} aria-label="Close">
                <XIcon aria-hidden />
              </Button>
            </DialogClose>
          </Hint>
        </div>
      </div>
    </div>
  );
}
