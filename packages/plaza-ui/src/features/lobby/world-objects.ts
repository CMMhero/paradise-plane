import {
  doorAt,
  objectKind,
  objectNear,
  SIT_RANGE,
  type LobbyRoomDef,
  type ObjectKind,
  type RoomDoor,
  type RoomObject,
  type Seat,
} from "@plaza/contracts";
import type { ComponentType } from "react";
import type { ToolSection } from "./boards/lobby-tools-panel";
import { registerAccessHandlers } from "./world-access";
import { registerAquariumHandlers } from "./aquarium";
import { registerAnnexHandlers } from "./world-handlers-annex";
import { registerGymHandlers } from "./gym-props";
import { registerTableHandlers } from "./table-stations";
import { registerSeatRules } from "./seat-stations";
import { registerPanelStations } from "./panel-stations";
import { registerBoardHandlers } from "./world-handlers-boards";
import { registerPanelHandlers } from "./world-handlers-panels";
import { registerRoomHandlers } from "./world-handlers-rooms";
import { registerWarehouseHandlers } from "./world-handlers-warehouse";
import { registerPropHandlers } from "./world-props";
import { registerOfficeKitHandlers } from "./world-office-kit";
import { registerFridge } from "./world-fridge";
import { registerMachineHandlers } from "./world-machines";
import { registerVacuum } from "./vacuum";
import { registerGarageHandlers } from "./garage-bays";
import { registerMushollaHandlers } from "./world-musholla";
import { registerRestroomHandlers } from "./world-restroom";
import { registerGuideHandlers } from "./guide-handler";

/**
 * What using a room object does in the browser, and the registry later features plug into.
 *
 * Objects with mode `server` (coffee, water, microwave, snacks) always go to the server; `lift`
 * opens the floor picker. Objects with mode `local` (screens, boards, racks, terminals) do
 * whatever a registered handler says: open a panel beside the room, run something (open a Plaza
 * page), and/or draw on the object in the room every frame (a live widget on a wall screen).
 *
 * Register by kind, or by kind and `bind` for one object (more specific wins):
 *
 *   registerObjectHandler("screen:office-wall-1", { Panel: WallBoard, draw: drawWallBoard });
 *   registerObjectHandler("shelf", { Panel: StockPanel });
 *
 * Unregistered local objects open a small placeholder panel saying nothing is set up there yet.
 */

export type ObjectPanelProps = {
  object: RoomObject;
  room: LobbyRoomDef;
  onClose: () => void;
  /** Switches room like the room picker (the reception's Go there). Missing where there is no session. */
  goToRoom?: (room: LobbyRoomDef["id"]) => void;
};

export type ObjectRunContext = {
  object: RoomObject;
  room: LobbyRoomDef;
  /** Opens a Plaza page (an app path such as `/radio`) in the lobby's side panel. */
  openPath: (path: string) => void;
  /** Opens one of the lobby's work panels (the wiki library, the work board) beside the room. */
  openTool: (tool: ToolSection) => void;
  toast: (text: string) => void;
  /** Opens one of your own panels beside the room (a display case, a pack box). Missing where there is no lobby page. */
  openPanel?: (panel: "showcase" | "collection" | "packs" | "inventory" | "guide") => void;
};

export type ObjectHandler = {
  /** The button and prompt text, instead of the kind's verb ("Open the stock board"). */
  verb?: (object: RoomObject) => string;
  /** Shown in the side panel (wide screens) or sheet (phones) when the object is used. */
  Panel?: ComponentType<ObjectPanelProps>;
  /** Runs instead of opening a panel. */
  run?: (context: ObjectRunContext) => void;
  /**
   * Draws on the object every frame, in room units, after its still art. For screens: clip to
   * the object's rectangle and paint the widget. Keep it cheap; it runs at 30 to 60 fps.
   */
  draw?: (ctx: CanvasRenderingContext2D, object: RoomObject, now: number) => void;
};

type HandlerKey = ObjectKind | `${ObjectKind}:${string}`;
const handlers = new Map<HandlerKey, ObjectHandler>();

/** Plugs a handler in. Returns the function that takes it out again (only if it is still the one there). */
export function registerObjectHandler(key: HandlerKey, handler: ObjectHandler): () => void {
  handlers.set(key, handler);
  return () => {
    if (handlers.get(key) === handler) handlers.delete(key);
  };
}

/** The handler for `object`: the one for its kind and `bind`, else the one for its kind, else null. */
export function objectHandler(object: RoomObject): ObjectHandler | null {
  return (object.bind ? handlers.get(`${object.kind}:${object.bind}`) : undefined) ?? handlers.get(object.kind) ?? null;
}

/** "Make coffee", or the handler's own words. */
export const objectVerb = (object: RoomObject): string =>
  objectHandler(object)?.verb?.(object) ?? objectKind(object.kind).verb;

/** What using `object` should do here: ask the server, open the lift, open a panel or run a handler. */
export function objectAction(object: RoomObject): "use" | "lift" | "panel" | "run" {
  const { mode } = objectKind(object.kind);
  if (mode === "server") return "use";
  if (mode === "lift") return "lift";
  const handler = objectHandler(object);
  return handler?.run && !handler.Panel ? "run" : "panel";
}

/** What E (or the action button) does where you stand, in order: stand up, a door, the nearer of an object and a seat. */
export type Interaction =
  | { kind: "stand" }
  | { kind: "door"; door: RoomDoor }
  | { kind: "object"; object: RoomObject }
  | { kind: "seat"; seat: Seat }
  | null;

/**
 * Picks what E does for someone at `pos`. `seated` people stand up. A door within `doorRange`
 * comes first, then whichever is nearer of the usable object (`objectNear`) and `freeSeat`.
 */
export function pickInteraction(
  room: LobbyRoomDef,
  pos: { x: number; y: number } | null,
  seated: boolean,
  freeSeat: Seat | null,
  doorRange: number,
): Interaction {
  if (!pos) return null;
  if (seated) return { kind: "stand" };
  const door = doorAt(room, pos, doorRange);
  if (door) return { kind: "door", door };
  const object = objectNear(room, pos);
  const seatD = freeSeat ? Math.hypot(freeSeat.x - pos.x, freeSeat.y - pos.y) : Infinity;
  const objectD = object ? Math.hypot(object.stand.x - pos.x, object.stand.y - pos.y) : Infinity;
  if (object && objectD <= seatD) return { kind: "object", object };
  if (freeSeat && seatD <= SIT_RANGE) return { kind: "seat", seat: freeSeat };
  return null;
}

/** How far Z looks for a free bed or hammock. */
export const REST_RANGE = 240;

/** The nearest free bed or hammock within `range` of `pos`, for Z. */
export function nearestRestSeat(
  room: Pick<LobbyRoomDef, "seats">,
  taken: ReadonlySet<string>,
  pos: { x: number; y: number },
  range = REST_RANGE,
): Seat | null {
  let best: Seat | null = null;
  let bestD = range;
  for (const seat of room.seats) {
    if ((seat.kind !== "bed" && seat.kind !== "hammock") || taken.has(seat.id)) continue;
    const d = Math.hypot(seat.x - pos.x, seat.y - pos.y);
    if (d <= bestD) {
      best = seat;
      bestD = d;
    }
  }
  return best;
}

// Feature handlers plug in here, once the registry above exists (see each file).
registerBoardHandlers(registerObjectHandler);
registerWarehouseHandlers();
registerPropHandlers();
registerAquariumHandlers(registerObjectHandler);
registerPanelHandlers(registerObjectHandler);
registerRoomHandlers(registerObjectHandler);
registerGymHandlers(registerObjectHandler);
registerTableHandlers(registerObjectHandler);
registerPanelStations();
registerSeatRules();
// The server room and the archive (world-handlers-annex.tsx).
registerAnnexHandlers(registerObjectHandler);
registerOfficeKitHandlers(registerObjectHandler);
// The musholla (world-musholla.ts).
registerMushollaHandlers(registerObjectHandler);
// The restrooms (world-restroom.ts).
registerRestroomHandlers(registerObjectHandler);
// Pipo and his guide (guide-panel.tsx).
registerGuideHandlers(registerObjectHandler);
// The readers, the water filter and the espresso machine (world-machines.ts).
registerMachineHandlers(registerObjectHandler);
registerFridge(registerObjectHandler);
// The garage's charger, wash bay and car lift (garage-bays.ts).
registerGarageHandlers(registerObjectHandler);
// The cashier, the "Go to" screens and the wall pieces that open Plaza's pages (world-access.ts).
registerAccessHandlers(registerObjectHandler);
registerVacuum(registerObjectHandler);
