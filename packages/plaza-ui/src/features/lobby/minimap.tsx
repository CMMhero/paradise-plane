import { floorOf, ROOM_PLAN, roomById, roomsOnFloor, type LobbyFacing, type LobbyRoomDef } from "@plaza/contracts";
import { useEffect, useRef, useState } from "react";
import type { LobbyState } from "./lobby-state";
import { fitRoom, ROOM_TONE, toMap, toWorld, type MapFit } from "./map-model";
import { thumbs, type ThumbRequest } from "./room-thumb";
import { cloudCover, currentWeather } from "./weather";

/**
 * The small map of the room you are in, part of the room control (room-control.tsx): a small picture
 * of the real room (the same painter the game uses), the doors, you (an arrow that points the way
 * you face) and everyone else (a dot; their name shows when you point at one). The picture is
 * painted once per room and size by `room-thumb.ts` and copied each tick; only the dots move. A tap
 * on it walks you to that spot.
 */

export const MINIMAP_BOX = { width: 156, height: 104 } as const;
/** The dots are redrawn this often: nobody needs 60 frames of a corner map. */
const DRAW_MS = 125;
/** A strip round the room, where the rooms beside it lie as on the floor's plan. */
const MARGIN = 9;
const MAX_DPR = 2;

/** The rooms beside this one, dimmed: what of them reaches into the strip round it. */
function drawNextDoor(ctx: CanvasRenderingContext2D, room: LobbyRoomDef, fit: MapFit, dpr: number) {
  const here = ROOM_PLAN[room.id];
  if (!here) return;
  const [bw, bh] = [ctx.canvas.width / dpr, ctx.canvas.height / dpr];
  for (const id of roomsOnFloor(floorOf(room.id))) {
    const at = ROOM_PLAN[id];
    if (!at || id === room.id) continue;
    const { size } = roomById(id);
    const p = toMap(fit, { x: at.x - here.x, y: at.y - here.y });
    const [w, h] = [size.width * fit.scale, size.height * fit.scale];
    if (p.x >= bw || p.y >= bh || p.x + w <= 0 || p.y + h <= 0) continue;
    ctx.fillStyle = `${ROOM_TONE[id]}66`;
    ctx.fillRect(p.x, p.y, w, h);
    // A picture the big map has painted already; the small one asks for none of its own.
    const picture = thumbs.any(id);
    if (picture) {
      ctx.globalAlpha = 0.4;
      ctx.drawImage(picture, p.x, p.y, w, h);
      ctx.globalAlpha = 1;
    }
  }
}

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
  drawNextDoor(ctx, room, fit, dpr);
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
  /** A tap on the map: walk here (a point of this room). */
  onWalkTo: (point: { x: number; y: number }) => void;
};

export function Minimap({ room, stateRef, onWalkTo }: MinimapProps) {
  const [hover, setHover] = useState<{ name: string; x: number; y: number } | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dots = useRef<Dot[]>([]);
  // As tall as the room's picture: a wide room leaves no blank band.
  const box = { ...MINIMAP_BOX, height: Math.round(fitRoom(room.size, MINIMAP_BOX, MARGIN).height) + MARGIN * 2 };
  const fit = fitRoom(room.size, box, MARGIN);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const dpr = Math.min(MAX_DPR, window.devicePixelRatio || 1);
    canvas.width = Math.round(MINIMAP_BOX.width * dpr);
    canvas.height = Math.round(box.height * dpr);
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
    // `fit` and `box` are derived from the room alone.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [room, stateRef]);

  const at = (event: { clientX: number; clientY: number; currentTarget: HTMLCanvasElement }) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };

  return (
    <div role="group" aria-label={`Minimap, ${room.name}`} className="relative">
      <canvas
        ref={canvasRef}
        aria-label="Tap the map to walk there"
        className="block touch-manipulation rounded-md"
        style={{ width: MINIMAP_BOX.width, height: box.height }}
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
  );
}
