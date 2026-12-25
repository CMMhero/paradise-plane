import {
  AVATAR_RADIUS,
  doorFrom,
  isNeighbour,
  ROOM_PLAN,
  roomById,
  doorSide,
  type LobbyRoomDef,
  type LobbyRoomId,
} from "@plaza/contracts";
import type { Camera } from "./lobby-state";
import type { LayerFrame } from "./room-layer";

/**
 * Through a door into the room beside it (v2.48): the floor is one plan (contracts lobby-plan.ts), so the camera
 * pans over it from where it was to you in the next room. The room you leave is its last picture, laid where it
 * lies on the plan; the next one is drawn live. You come out of the doorway at the height you went in.
 */

export const SLIDE_MS = 560;

type Point = { x: number; y: number };
type View = { width: number; height: number };

/** The room being left, as the canvas last showed it. */
export type Leaving = { room: LobbyRoomDef; picture: HTMLCanvasElement; camera: Camera; view: View };

/** Whether a door leads from one room into the other, on the same floor's plan. */
export function areNeighbours(from: string, to: string): boolean {
  const [a, b] = [roomById(from as LobbyRoomId), roomById(to as LobbyRoomId)];
  const door = a && b ? doorFrom(a, b.id) : null;
  return door !== null && isNeighbour(a, b, door);
}

const GRID = 12;
/** A box of `from` as `GRID` by `GRID` pixels, or null when it cannot be read. */
function sampled(from: HTMLCanvasElement, x: number, y: number, w: number, h: number): Uint8ClampedArray | null {
  const small = document.createElement("canvas");
  small.width = small.height = GRID;
  const ctx = small.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(from, x, y, w, h, 0, 0, GRID, GRID);
  try {
    return ctx.getImageData(0, 0, GRID, GRID).data;
  } catch {
    return null; // Someone's picture from elsewhere is on the canvas.
  }
}

/**
 * What to multiply bare floor (`plain`) by to get it as it was `lit`, from the same pixels of both: the light most
 * of it has. You, your name and a door's sign cover part of `lit` and are darker, so it is taken from the upper end.
 */
export function lightOn(lit: ArrayLike<number>, plain: ArrayLike<number>): string {
  const part = (c: number) => {
    const shares: number[] = [];
    for (let i = 0; i < plain.length; i += 4)
      if (plain[i + 3]! > 250 && plain[i + c]! > 16) shares.push(Math.min(1, lit[i + c]! / plain[i + c]!));
    shares.sort((p, q) => p - q);
    return Math.round(255 * (shares[Math.floor(shares.length * 0.75)] ?? 1));
  };
  return `rgb(${part(0)},${part(1)},${part(2)})`;
}

/** Keeps the canvas's last frame, with you taken out of it: you are drawn walking into the next room. */
export function takeLeaving(
  canvas: HTMLCanvasElement,
  room: LobbyRoomDef,
  camera: Camera,
  view: View,
  you: Point | null,
  layer: LayerFrame,
): Leaving | null {
  if (canvas.width === 0 || view.width === 0) return null;
  const picture = document.createElement("canvas");
  picture.width = canvas.width;
  picture.height = canvas.height;
  const ctx = picture.getContext("2d");
  if (!ctx) return null;
  ctx.drawImage(canvas, 0, 0);
  if (you && layer.image) {
    const px = canvas.width / view.width;
    // Your figure and your name tag, which keeps its size on the screen.
    const half = Math.max(26, 60 / camera.scale);
    const up = AVATAR_RADIUS * 2.3 + 24 / camera.scale;
    const x = Math.max(0, you.x - half);
    const y = Math.max(0, you.y - up);
    const w = Math.min(room.size.width, you.x + half) - x;
    const h = Math.min(room.size.height, you.y + 30) - y;
    const s = layer.scale;
    const k = camera.scale * px;
    if (w > 0 && h > 0) {
      const at = [(x - camera.x) * k, (y - camera.y) * k, w * k, h * k] as const;
      ctx.drawImage(layer.image, x * s, y * s, w * s, h * s, ...at);
      // The layer has no light on it: the evening goes over the patch as it lay on the floor there.
      const lit = sampled(canvas, ...at);
      const plain = sampled(picture, ...at);
      if (lit && plain) {
        ctx.globalCompositeOperation = "multiply";
        ctx.fillStyle = lightOn(lit, plain);
        ctx.fillRect(...at);
      }
    }
  }
  return { room, picture, camera, view };
}

export const slideEase = (t: number): number => 0.5 - Math.cos(Math.PI * Math.min(1, Math.max(0, t))) / 2;

/** The camera `k` (0 to 1) of the way from the last room's to `to`, in the next room's own units. */
export function slideCamera(
  leaving: Pick<Leaving, "room" | "camera" | "view">,
  room: LobbyRoomDef,
  to: Camera,
  view: View,
  k: number,
): Camera {
  const [a, b] = [ROOM_PLAN[leaving.room.id]!, ROOM_PLAN[room.id]!];
  const { camera: from } = leaving;
  const scale = from.scale + (to.scale - from.scale) * k;
  // Middle to middle, so a change of zoom on the way does not throw it off.
  const mid = (at: Point, cam: Camera, size: View) => ({
    x: at.x + cam.x + size.width / cam.scale / 2,
    y: at.y + cam.y + size.height / cam.scale / 2,
  });
  const p = mid(a, from, leaving.view);
  const q = mid(b, to, view);
  return {
    scale,
    x: p.x + (q.x - p.x) * k - b.x - view.width / scale / 2,
    y: p.y + (q.y - p.y) * k - b.y - view.height / scale / 2,
  };
}

/** Where you step out of the doorway of `room`: in its wall, level with where you come in. */
export function doorwayAt(room: LobbyRoomDef, from: LobbyRoomId, arrived: Point): Point | null {
  const door = doorFrom(room, from);
  if (!door) return null;
  const side = doorSide(room, door);
  if (side === "left") return { x: door.x - 14, y: arrived.y };
  if (side === "right") return { x: door.x + door.w + 14, y: arrived.y };
  return { x: arrived.x, y: side === "top" ? door.y - 12 : door.y + door.h + 16 };
}

/** Lays the last room's picture where it lies, seen by `camera` of `room`. `ctx` is in device pixels, `dpr` to a unit. */
export function drawLeaving(
  ctx: CanvasRenderingContext2D,
  leaving: Leaving,
  room: LobbyRoomDef,
  camera: Camera,
  dpr: number,
) {
  const { room: last, picture, camera: from, view } = leaving;
  const [a, b] = [ROOM_PLAN[last.id]!, ROOM_PLAN[room.id]!];
  const k = camera.scale * dpr;
  const at = (x: number, y: number) => [(a.x - b.x + x - camera.x) * k, (a.y - b.y + y - camera.y) * k] as const;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  const [rx, ry] = at(0, 0);
  ctx.beginPath();
  ctx.rect(rx, ry, last.size.width * k, last.size.height * k);
  ctx.clip();
  const [x, y] = at(from.x, from.y);
  ctx.drawImage(picture, x, y, (view.width / from.scale) * k, (view.height / from.scale) * k);
  ctx.restore();
}
