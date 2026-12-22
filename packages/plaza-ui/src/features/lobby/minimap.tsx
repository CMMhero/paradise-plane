import { type LobbyFacing, type LobbyRoomDef } from "@plaza/contracts";
import { ChevronDown, Map as MapIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { cn } from "../../lib/utils";
import type { LobbyState } from "./lobby-state";
import { fitRoom, ROOM_TONE, toMap, toWorld, type MapFit } from "./map-model";
import { thumbs, type ThumbRequest } from "./room-thumb";
import { cloudCover, currentWeather } from "./weather";

/**
 * A small corner map of the room you are in: a small picture of the real room (the same painter the
 * game uses), the doors, you (an arrow that points the way
 * you face) and everyone else (a dot; their name shows when you point at one). The picture is
 * painted once per room and size by `room-thumb.ts` and copied each tick; only the dots move. A tap
 * on it walks you to that spot. It folds to a small button, and remembers which in localStorage.
 */

const KEY = "plaza-lobby-minimap";
export const MINIMAP_BOX = { width: 156, height: 104 } as const;
/** The dots are redrawn this often: nobody needs 60 frames of a corner map. */
const DRAW_MS = 125;
const MAX_DPR = 2;

export function readMinimapOpen(fallback: boolean, storage: Pick<Storage, "getItem"> | null = safe()): boolean {
  try {
    const value = storage?.getItem(KEY);
    return value === "open" ? true : value === "closed" ? false : fallback;
  } catch {
    return fallback;
  }
}
function safe(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}
const saveOpen = (open: boolean) => {
  try {
    safe()?.setItem(KEY, open ? "open" : "closed");
  } catch {
    // Only a convenience.
  }
};

/**
 * The room's real picture (`room-thumb.ts`, painted lazily and shared with the full map) at the
 * size it fills in the box, with the walkable floor and the doors over it, faint. Until the
 * picture is painted (or if it cannot be) the room shows as a dark plate in its tone.
 */
function drawStill(ctx: CanvasRenderingContext2D, room: LobbyRoomDef, fit: MapFit, dpr: number, doorColour: string) {
  const request: ThumbRequest = {
    room,
    width: fit.width,
    height: fit.height,
    dpr,
    now: Date.now(),
    weather: { cloud: cloudCover(currentWeather()) },
  };
  // `peek` also keeps the picture fresh in the cache; a missing one (not painted yet, evicted, or wiped by a GPU reset) is asked for again.
  const picture = thumbs.peek(request);
  if (!picture) thumbs.request(request);
  const tone = ROOM_TONE[room.id];
  ctx.save();
  ctx.scale(dpr, dpr);
  if (picture) ctx.drawImage(picture, fit.ox, fit.oy, fit.width, fit.height);
  else {
    ctx.fillStyle = "rgba(20,23,31,0.92)";
    ctx.fillRect(fit.ox, fit.oy, fit.width, fit.height);
    ctx.fillStyle = `${tone}55`;
    const a = toMap(fit, { x: room.walk.minX, y: room.walk.minY });
    const b = toMap(fit, { x: room.walk.maxX, y: room.walk.maxY });
    ctx.fillRect(a.x, a.y, b.x - a.x, b.y - a.y);
  }
  ctx.fillStyle = doorColour;
  for (const door of room.doors) {
    const p = toMap(fit, door);
    ctx.fillRect(p.x, p.y, Math.max(3, door.w * fit.scale), Math.max(3, door.h * fit.scale));
  }
  ctx.strokeStyle = tone;
  ctx.lineWidth = 1;
  ctx.strokeRect(fit.ox + 0.5, fit.oy + 0.5, fit.width - 1, fit.height - 1);
  ctx.restore();
}

const FACING_ANGLE: Record<LobbyFacing, number> = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 };

type Dot = { sub: string; name: string; x: number; y: number };

export type MinimapProps = {
  room: LobbyRoomDef;
  /** What the server told us; read here on a slow clock, never through React. */
  stateRef: { readonly current: LobbyState };
  /** Open the full map. */
  onOpenMap: () => void;
  /** A tap on the map: walk here (a point of this room). */
  onWalkTo: (point: { x: number; y: number }) => void;
  /** Starts open on a keyboard, folded on a phone (until the person picks). */
  defaultOpen: boolean;
  /** Where it sits; the page keeps it clear of the chips and the panel. */
  className?: string;
};

export function Minimap({ room, stateRef, onOpenMap, onWalkTo, defaultOpen, className }: MinimapProps) {
  const [open, setOpen] = useState(() => readMinimapOpen(defaultOpen));
  const [hover, setHover] = useState<{ name: string; x: number; y: number } | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dots = useRef<Dot[]>([]);
  const fit = fitRoom(room.size, MINIMAP_BOX, 2);

  useEffect(() => {
    if (!open) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const dpr = Math.min(MAX_DPR, window.devicePixelRatio || 1);
    canvas.width = Math.round(MINIMAP_BOX.width * dpr);
    canvas.height = Math.round(MINIMAP_BOX.height * dpr);
    const accent = getComputedStyle(canvas).getPropertyValue("--minimap-accent").trim() || "#e5a23d";
    const draw = () => {
      if (document.hidden) return;
      const state = stateRef.current;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      drawStill(ctx, room, fit, dpr, accent);
      ctx.scale(dpr, dpr);
      const next: Dot[] = [];
      for (const entry of state.people.values()) {
        if (entry.person.sub === state.you) continue;
        const p = toMap(fit, { x: entry.person.x, y: entry.person.y });
        next.push({ sub: entry.person.sub, name: entry.person.name, x: p.x, y: p.y });
        ctx.fillStyle = entry.person.away ? "rgba(255,255,255,0.45)" : "#ffffff";
        ctx.beginPath();
        ctx.arc(p.x, p.y, 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
      dots.current = next;
      const self = state.self;
      if (self) {
        const p = toMap(fit, self.pos);
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(FACING_ANGLE[self.facing]);
        ctx.fillStyle = accent;
        ctx.strokeStyle = "#14171f";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(5, 0);
        ctx.lineTo(-3.5, 3.6);
        ctx.lineTo(-1.8, 0);
        ctx.lineTo(-3.5, -3.6);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    };
    draw();
    const timer = window.setInterval(draw, DRAW_MS);
    return () => window.clearInterval(timer);
    // `fit` is derived from the room alone.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [open, room, stateRef]);

  const toggle = (next: boolean) => {
    setOpen(next);
    saveOpen(next);
    setHover(null);
  };

  const at = (event: { clientX: number; clientY: number; currentTarget: HTMLCanvasElement }) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };

  if (!open)
    return (
      // oxlint-disable-next-line react/forbid-elements -- custom game chrome, styled by hand; Button/Hint/Label/Input do not fit
      <button
        type="button"
        aria-label="Open the minimap"
        aria-expanded={false}
        onClick={() => toggle(true)}
        className={cn(
          "pointer-events-auto grid size-11 place-items-center rounded-full bg-surface-1/90 text-primary shadow-overlay-100 hover:bg-surface-1",
          className,
        )}
      >
        <MapIcon className="size-5" aria-hidden />
      </button>
    );

  return (
    <div
      role="group"
      aria-label={`Minimap, ${room.name}`}
      className={cn(
        "pointer-events-auto flex flex-col gap-1 rounded-xl bg-surface-1/90 p-1.5 shadow-overlay-100",
        className,
      )}
      style={{ width: MINIMAP_BOX.width + 12 }}
    >
      <div className="flex items-center justify-between gap-1 px-0.5">
        <span className="min-w-0 truncate text-12 font-medium">{room.name}</span>
        <span className="flex shrink-0 items-center">
          {/* oxlint-disable-next-line react/forbid-elements -- custom game chrome, styled by hand; Button/Hint/Label/Input do not fit */}
          <button
            type="button"
            aria-label="Open the full map"
            aria-keyshortcuts="M"
            onClick={onOpenMap}
            className="grid size-8 place-items-center rounded-full hover:bg-layer-1"
          >
            <MapIcon className="size-4" aria-hidden />
          </button>
          {/* oxlint-disable-next-line react/forbid-elements -- custom game chrome, styled by hand; Button/Hint/Label/Input do not fit */}
          <button
            type="button"
            aria-label="Fold the minimap"
            aria-expanded
            onClick={() => toggle(false)}
            className="grid size-8 place-items-center rounded-full hover:bg-layer-1"
          >
            <ChevronDown className="size-4" aria-hidden />
          </button>
        </span>
      </div>
      <div className="relative">
        <canvas
          ref={canvasRef}
          aria-label="Tap the map to walk there"
          className="block touch-manipulation rounded-md"
          style={{ width: MINIMAP_BOX.width, height: MINIMAP_BOX.height }}
          onPointerMove={(event) => {
            const p = at(event);
            const near = dots.current.find((dot) => Math.hypot(dot.x - p.x, dot.y - p.y) <= 7);
            setHover((was) => (near ? { name: near.name, x: near.x, y: near.y } : was ? null : was));
          }}
          onPointerLeave={() => setHover(null)}
          onClick={(event) => {
            const world = toWorld(fit, at(event), room.size);
            if (world) onWalkTo(world);
          }}
        />
        {hover && (
          <span
            role="status"
            className="pointer-events-none absolute -translate-x-1/2 -translate-y-full rounded bg-surface-1 px-1.5 py-0.5 text-12 shadow-overlay-100"
            style={{ left: Math.min(Math.max(hover.x, 24), MINIMAP_BOX.width - 24), top: Math.max(hover.y - 6, 14) }}
          >
            {hover.name}
          </span>
        )}
      </div>
    </div>
  );
}
