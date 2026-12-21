import {
  INTERACTION_GLYPH,
  objectKind,
  pomodoroAt,
  roomById,
  type LobbyInteraction,
  type LobbyRoomDef,
  type LobbyRoomId,
  type RoomDoor,
  type RoomObject,
} from "@plaza/contracts";
import { Maximize2, Minimize2, Wifi, WifiOff, X } from "lucide-react";
import { Button } from "../../components/ui/button";
import { Hint } from "../../components/ui/tooltip";
import { cn } from "../../lib/utils";
import { mmss } from "../common/time";
import { useNow } from "../common/use-now";
import type { PanStore, ZoomStore } from "./camera";
import { useLobbyMessaging } from "./lobby-messaging";
import type { LinkQuality } from "./lobby-session";
import { RoomMenu } from "./room-picker";
import { withKey } from "./shortcuts";
import { objectVerb } from "./world-objects";
import { overlayButton, RecenterButton, ZoomControls } from "./zoom-controls";

const INTERACTION_LABEL: Record<LobbyInteraction, string> = { wave: "Wave", "high-five": "High-five", pat: "Pat" };

/** Glassy chips over the room, readable on any floor colour. */
const chip = "rounded-full bg-surface-1/90 px-3 py-1.5 text-12 font-medium text-primary shadow-overlay-100";

/** The shared pomodoro of the library, as a chip. The time of day is on the walls (world-clocks.ts). */
function RoomClock() {
  const now = useNow(1_000).getTime();
  const clock = pomodoroAt(now);
  return (
    <span
      className={chip}
      role="timer"
      aria-label={`Room ${clock.phase}, ${mmss(Math.ceil((clock.endsAt - now) / 1000))} left`}
    >
      {clock.phase === "focus" ? "🍅 Room focus" : "☕ Room break"}{" "}
      <span className="tabular-nums">{mmss(Math.ceil((clock.endsAt - now) / 1000))}</span>
    </span>
  );
}

export type HudProps = {
  room: LobbyRoomDef;
  count: number;
  /** Socket open and you are in the room. */
  online: boolean;
  muted: boolean;
  seated: boolean;
  nearSeat: boolean;
  /** The door you stand at, offered as "Enter". */
  door: RoomDoor | null;
  /** The object E would use where you stand (a coffee machine, the lift), offered by its verb. */
  object?: RoomObject | null;
  onUseObject?: () => void;
  /** Seated on a bed or hammock ("Wake up"), or the free seat in reach is one ("Lie down"). */
  lying?: boolean;
  restSpot?: boolean;
  area: string | null;
  link: LinkQuality;
  /** Show shortcut keys (a keyboard is at hand). */
  hints: boolean;
  /** Space kept free at the bottom for the action bar (a CSS length). */
  bottom: string;
  /** Where the buttons over the bottom of the room start, so they stay clear of the joystick (a CSS length). */
  clearLeft: string;
  /** Kept free on the right of the top row, for the side panel docked there (a CSS length). */
  clearRight: string;
  /** The room's zoom, for the small − / reset / + pill in the top right corner. */
  zoom: ZoomStore;
  /** Drag to look around: a Recenter button shows beside the zoom while the room is panned. */
  pan?: PanStore;
  /** Full screen, as a small button beside the zoom. */
  fullscreen: { on: boolean; toggle: () => void };
  /** The room picker behind the room chip (R opens it too). */
  rooms: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    counts: Partial<Record<LobbyRoomId, number>>;
    onPick: (room: LobbyRoomId) => void;
  };
  /** A line about what just happened, such as someone high-fiving you. */
  toast: string | null;
  /** Shown when you sit at a desk with no timer of your own running. */
  focusOffer: { pending: boolean; onStart: () => void } | null;
  /** Seated at a desk or the stage: its computer opens the Screen ("Use the computer"). */
  computerOffer?: { label: string; onUse: () => void } | null;
  /** Completed focus blocks today, from the focus timer. */
  todayBlocks: number | null;
  interactWith: { sub: string; name: string; at: { x: number; y: number } } | null;
  onInteract: (action: LobbyInteraction) => void;
  onCloseInteract: () => void;
  onSitOrStand: () => void;
  /** An area's link: opens that Plaza feature in the lobby's side panel. */
  onOpenLink: (path: string) => void;
};

/**
 * Everything drawn over the room in HTML: the room chip (a button that opens the room picker) top
 * left, zoom and full screen top right with the status and clock chips under them, what you can do
 * where you stand, and the interaction menu.
 */
export function LobbyHud(props: HudProps) {
  const { room, area: areaId, interactWith } = props;
  const area = room.areas.find((candidate) => candidate.id === areaId) ?? null;
  const disabled = !props.online || props.muted;
  const { onMessagePerson } = useLobbyMessaging();
  const doorTo = props.door ? roomById(props.door.to) : null;

  return (
    <>
      <div
        className="pointer-events-none absolute top-3 left-3 flex items-start justify-between gap-2"
        style={{ right: props.clearRight }}
      >
        <RoomMenu
          room={room}
          count={props.count}
          current={room.id}
          counts={props.rooms.counts}
          open={props.rooms.open}
          onOpenChange={props.rooms.onOpenChange}
          onPick={props.rooms.onPick}
          hints={props.hints}
        />
        <div className="flex flex-col items-end gap-2">
          <div className="flex items-center gap-1.5">
            {props.pan && <RecenterButton pan={props.pan} hints={props.hints} />}
            <ZoomControls zoom={props.zoom} hints={props.hints} />
            <div className="pointer-events-auto overflow-hidden rounded-full bg-surface-1/90 shadow-overlay-100">
              <Hint
                label={
                  props.hints
                    ? withKey(props.fullscreen.on ? "Exit full screen" : "Full screen", "fullscreen")
                    : props.fullscreen.on
                      ? "Exit full screen"
                      : "Full screen"
                }
              >
                <Button
                  variant="ghost"
                  size="icon"
                  className={overlayButton}
                  aria-label={props.fullscreen.on ? "Exit full screen" : "Full screen"}
                  aria-keyshortcuts="F"
                  onClick={props.fullscreen.toggle}
                >
                  {props.fullscreen.on ? <Minimize2 aria-hidden /> : <Maximize2 aria-hidden />}
                </Button>
              </Hint>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2">
            {props.link !== "good" && (
              <span role="status" className={cn(chip, "flex items-center gap-1.5 text-danger-primary")}>
                {props.link === "offline" ? (
                  <WifiOff className="size-3.5" aria-hidden />
                ) : (
                  <Wifi className="size-3.5" aria-hidden />
                )}
                {props.link === "offline" ? "Reconnecting…" : "Connection weak"}
              </span>
            )}
            {props.todayBlocks !== null && props.todayBlocks > 0 && (
              <Hint label="Focus blocks finished today">
                <span className={chip}>🍅 × {props.todayBlocks}</span>
              </Hint>
            )}
            {room.pomodoro && <RoomClock />}
          </div>
        </div>
      </div>

      <div
        className="pointer-events-none absolute right-3 z-10 flex flex-col items-center gap-2"
        style={{ bottom: props.bottom, left: props.clearLeft }}
      >
        {props.toast && (
          <p role="status" className={chip}>
            {props.toast}
          </p>
        )}
        <div className="flex flex-wrap items-center justify-center gap-2">
          {area?.link && (
            <Button
              variant="secondary"
              className="pointer-events-auto h-11 max-sm:h-11 rounded-full px-4 shadow-overlay-100"
              onClick={() => props.onOpenLink(area.link!.path)}
            >
              {area.emoji} {area.link.label}
            </Button>
          )}
          {props.computerOffer && (
            <Button
              variant="secondary"
              className="pointer-events-auto h-11 max-sm:h-11 rounded-full px-4 shadow-overlay-100"
              onClick={props.computerOffer.onUse}
            >
              🖥️ {props.computerOffer.label}
            </Button>
          )}
          {props.focusOffer && (
            <Button
              className="pointer-events-auto h-11 max-sm:h-11 rounded-full px-4 shadow-overlay-100"
              disabled={props.focusOffer.pending}
              onClick={props.focusOffer.onStart}
            >
              🍅 Start a focus block
            </Button>
          )}
          {doorTo && !props.seated && (
            <Button
              variant="secondary"
              className="pointer-events-auto h-11 max-sm:h-11 rounded-full px-4 shadow-overlay-100"
              disabled={!props.online}
              onClick={props.onSitOrStand}
            >
              {doorTo.emoji} Enter {doorTo.name}
              {props.hints && <kbd className="ml-1 rounded border border-subtle px-1 text-12 opacity-70">E</kbd>}
            </Button>
          )}
          {!doorTo && !props.seated && props.object && (
            <Button
              className="pointer-events-auto h-11 max-sm:h-11 rounded-full px-5 shadow-overlay-100"
              disabled={!props.online}
              onClick={props.onUseObject}
            >
              {objectKind(props.object.kind).emoji} {objectVerb(props.object)}
              {props.hints && <kbd className="ml-1 rounded border border-subtle px-1 text-12 opacity-70">E</kbd>}
            </Button>
          )}
          {!doorTo && (props.seated || (props.nearSeat && !props.object)) && (
            <Button
              className="pointer-events-auto h-11 max-sm:h-11 rounded-full px-5 shadow-overlay-100"
              disabled={!props.online}
              onClick={props.onSitOrStand}
            >
              {props.seated ? (props.lying ? "Wake up" : "Stand up") : props.restSpot ? "Lie down" : "Sit"}
              {props.hints && <kbd className="ml-1 rounded border border-subtle px-1 text-12 opacity-70">E</kbd>}
            </Button>
          )}
        </div>
      </div>

      {interactWith && (
        <div
          role="dialog"
          aria-label={`Say hi to ${interactWith.name}`}
          className="absolute z-20 flex flex-col gap-2 rounded-xl bg-surface-1 p-2 shadow-overlay-100"
          style={{
            left: `clamp(8px, ${interactWith.at.x - 96}px, calc(100% - 200px))`,
            top: `clamp(8px, ${interactWith.at.y - 120}px, calc(100% - 120px))`,
            width: 192,
          }}
        >
          <div className="flex items-center justify-between gap-2 pl-1">
            <span className="truncate text-14 font-medium">{interactWith.name}</span>
            <Button variant="ghost" size="icon-sm" aria-label="Close" onClick={props.onCloseInteract}>
              <X aria-hidden />
            </Button>
          </div>
          <div className="grid grid-cols-3 gap-1">
            {(["wave", "high-five", "pat"] as const).map((action) => (
              <Button
                key={action}
                variant="outline"
                className="h-14 flex-col gap-0.5 text-12"
                disabled={disabled}
                onClick={() => props.onInteract(action)}
              >
                <span aria-hidden className="text-20">
                  {INTERACTION_GLYPH[action]}
                </span>
                {INTERACTION_LABEL[action]}
              </Button>
            ))}
          </div>
          {onMessagePerson && (
            <Button
              variant="secondary"
              className="h-11"
              onClick={() => {
                onMessagePerson(interactWith.sub);
                props.onCloseInteract();
              }}
            >
              Message
            </Button>
          )}
        </div>
      )}
    </>
  );
}
