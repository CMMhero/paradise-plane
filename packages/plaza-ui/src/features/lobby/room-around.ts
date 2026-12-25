import { floorOf, isNeighbour, ROOM_PLAN, roomById, roomsOnFloor, type LobbyRoomDef } from "@plaza/contracts";
import type { Camera } from "./lobby-state";
import { ROOM_TONE } from "./map-model";
import { thumbs } from "./room-thumb";

/**
 * What lies round a room (v2.48): the rooms beside it on the floor's plan, as still, dimmed pictures. The camera may
 * look a little way over a wall with a door in it, so at the cafe's gate you see a strip of the garden, and a small
 * room on a big screen stands among its neighbors. Cheap: one small picture a room, shared with the map.
 */

type Beside = { room: LobbyRoomDef; x: number; y: number };
const beside = new WeakMap<LobbyRoomDef, readonly Beside[]>();
/** The other rooms of the floor, each with its place in `room`'s own units. */
export function roomsBeside(room: LobbyRoomDef): readonly Beside[] {
  let found = beside.get(room);
  if (!found) {
    const here = ROOM_PLAN[room.id];
    found = here
      ? roomsOnFloor(floorOf(room.id)).flatMap((id) => {
          const at = ROOM_PLAN[id];
          return at && id !== room.id ? [{ room: roomById(id), x: at.x - here.x, y: at.y - here.y }] : [];
        })
      : [];
    beside.set(room, found);
  }
  return found;
}

/** Device pixels per unit their pictures are painted at: soft up close, which reads as distance. */
const PICTURE = 0.32;
const DIM = "rgba(20,22,30,0.5)";

/** Has the pictures of the rooms next door painted, one a frame, before anybody comes near the edge. */
export function prepareAround(room: LobbyRoomDef, now: number): () => void {
  const near = room.doors.filter((door) => isNeighbour(room, roomById(door.to), door)).map((door) => roomById(door.to));
  const stops = near
    .filter((next) => !thumbs.any(next.id))
    .map((next) =>
      thumbs.request({ room: next, width: next.size.width * PICTURE, height: next.size.height * PICTURE, dpr: 1, now }),
    );
  return () => {
    for (const stop of stops) stop();
  };
}

/** Lays the rooms beside `room` round it. `ctx` in device pixels; the room itself is drawn over them. */
export function drawAround(
  ctx: CanvasRenderingContext2D,
  room: LobbyRoomDef,
  camera: Camera,
  view: { width: number; height: number },
  dpr: number,
) {
  const k = camera.scale * dpr;
  const [vw, vh] = [view.width * dpr, view.height * dpr];
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.imageSmoothingEnabled = true;
  for (const next of roomsBeside(room)) {
    const [x, y] = [(next.x - camera.x) * k, (next.y - camera.y) * k];
    const [w, h] = [next.room.size.width * k, next.room.size.height * k];
    if (x >= vw || y >= vh || x + w <= 0 || y + h <= 0) continue;
    const picture = thumbs.any(next.room.id);
    if (picture) ctx.drawImage(picture, x, y, w, h);
    else {
      ctx.fillStyle = `${ROOM_TONE[next.room.id]}66`;
      ctx.fillRect(x, y, w, h);
    }
    ctx.fillStyle = DIM;
    ctx.fillRect(x, y, w, h);
  }
}
