import {
  INTERACTION_GLYPH,
  pomodoroAt,
  type LobbyInteraction,
  type LobbyRoomDef,
  type LobbyRoomId,
} from "@plaza/contracts";
import { Maximize2, Minimize2, Wifi, WifiOff, X } from "lucide-react";
import type { ReactNode } from "react";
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
import { overlayButton, RecenterButton, ZoomControls } from "./zoom-controls";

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
  /** The status pill (command-chips.tsx), docked under the room chip: "Following Ana", a question. */
  chips?: ReactNode;
  /** Under the room chip and the pill: the minimap, which makes room for the pill. */
  corner?: ReactNode;
  /** The toast goes under the top row instead of over the bar: a phone's thumbs and figure are down there. */
  toastOnTop?: boolean;
  /** Over the mini golf layer, so zoom and the room chip keep working during a round. */
  lifted?: boolean;
  /** Completed focus blocks today, from the focus timer. */
  todayBlocks: number | null;
  interactWith: { sub: string; name: string; at: { x: number; y: number } } | null;
  onInteract: (action: LobbyInteraction) => void;
  onCloseInteract: () => void;
};

/**
 * Everything drawn over the room in HTML: the room chip (a button that opens the room picker) top
 * left with the status pill and the minimap under it, zoom and full screen top right with the clock
 * chips under them, a line about what just happened, and the interaction menu. What you can do where you stand is not here: the
 * one prompt over the room (interact-prompt.tsx) offers it.
 */
export function LobbyHud(props: HudProps) {
  const { room, interactWith } = props;
  const disabled = !props.online || props.muted;
  const { onMessagePerson } = useLobbyMessaging();
  const toast = props.toast && (
    <p role="status" className={cn(chip, "max-w-full text-center text-balance")}>
      {props.toast}
    </p>
  );

  return (
    <>
      <div
        className={cn(
          "pointer-events-none absolute top-3 left-3 flex flex-col items-start gap-2",
          props.lifted ? "z-[21]" : "z-10",
        )}
        style={{ right: props.clearRight }}
      >
        <div className="relative flex w-full items-start justify-between gap-2">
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
          <div className="flex shrink-0 flex-col items-end gap-2">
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
            {/* On a wide stage these hang beside the corner's column; on a phone they push it down. */}
            <div className="flex flex-wrap items-center justify-end gap-2 empty:hidden sm:absolute sm:top-full sm:right-0 sm:mt-2">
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
        {props.chips}
        {props.toastOnTop && toast && <div className="flex w-full justify-center">{toast}</div>}
        {props.corner}
      </div>

      {!props.toastOnTop && (
        <div
          className="pointer-events-none absolute z-10 flex flex-col items-center gap-2"
          // Clear of the joystick on the left and of the side panel on the right.
          style={{ bottom: props.bottom, left: props.clearLeft, right: props.clearRight }}
        >
          {toast}
        </div>
      )}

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
                {action === "high-five" ? "High-five" : action === "wave" ? "Wave" : "Pat"}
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
