import {
  EMOTE_GLYPH,
  INTERACTION_GLYPH,
  LobbyEmote,
  pomodoroAt,
  type LobbyInteraction,
  type LobbyRoomDef,
} from "@plaza/contracts";
import { Smile, Volume2, VolumeX, X } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { Button } from "../../components/ui/button";
import { usePlazaLocation } from "../../plaza-context";
import { mmss } from "../common/time";
import { useNow } from "../common/use-now";
import { ambient, useAmbient } from "../focus/ambient";

const EMOTE_LABEL: Record<LobbyEmote, string> = {
  wave: "Wave",
  clap: "Clap",
  coffee: "Coffee",
  fire: "Fire",
  heart: "Heart",
  laugh: "Laugh",
};
const INTERACTION_LABEL: Record<LobbyInteraction, string> = { wave: "Wave", "high-five": "High-five", pat: "Pat" };

/** Glassy chips over the room, readable on any floor colour. */
const chip =
  "rounded-full bg-surface-1/85 px-3 py-1.5 text-12 font-medium text-primary shadow-overlay-100 backdrop-blur-xs";

/** The shared pomodoro of the library, as a chip. */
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

/** Ambient sound from the focus feature, for quiet rooms. */
function SoundToggle({ sub }: { sub: string }) {
  const sound = useAmbient();
  if (sound.unsupported) return null;
  return (
    <Button
      variant="secondary"
      size="icon"
      className="rounded-full shadow-overlay-100"
      aria-pressed={sound.playing}
      aria-label={sound.playing ? "Stop room sound" : "Play room sound"}
      onClick={() => {
        ambient.use(sub);
        ambient.toggle();
      }}
    >
      {sound.playing ? <Volume2 aria-hidden /> : <VolumeX aria-hidden />}
    </Button>
  );
}

export type HudProps = {
  room: LobbyRoomDef;
  count: number;
  sub: string;
  /** Socket open and you are in the room. */
  online: boolean;
  muted: boolean;
  seated: boolean;
  nearSeat: boolean;
  area: string | null;
  /** A line about what just happened, such as someone high-fiving you. */
  toast: string | null;
  /** Shown when you sit at a desk with no timer of your own running. */
  focusOffer: { pending: boolean; onStart: () => void } | null;
  /** Completed focus blocks today, from the focus timer. */
  todayBlocks: number | null;
  interactWith: { sub: string; name: string; at: { x: number; y: number } } | null;
  onInteract: (action: LobbyInteraction) => void;
  onCloseInteract: () => void;
  onSitOrStand: () => void;
  onEmote: (emote: LobbyEmote) => void;
};

/** Everything drawn over the room in HTML: room and clock chips, the action buttons, the emote tray and the interaction menu. */
export function LobbyHud(props: HudProps) {
  const { room, area: areaId, interactWith } = props;
  const { href } = usePlazaLocation();
  const [tray, setTray] = useState(false);
  const area = room.areas.find((candidate) => candidate.id === areaId) ?? null;
  const disabled = !props.online || props.muted;

  return (
    <>
      <div className="pointer-events-none absolute inset-x-3 top-3 flex flex-wrap items-start justify-between gap-2">
        <span className={chip}>
          {room.emoji} {room.name} · {props.count}/{room.capacity}
        </span>
        <div className="flex items-center gap-2">
          {props.todayBlocks !== null && props.todayBlocks > 0 && (
            <span className={chip} title="Focus blocks finished today">
              🍅 × {props.todayBlocks}
            </span>
          )}
          {room.pomodoro && <RoomClock />}
          {room.pomodoro && (
            <span className="pointer-events-auto">
              <SoundToggle sub={props.sub} />
            </span>
          )}
        </div>
      </div>

      <div className="pointer-events-none absolute inset-x-3 bottom-3 flex flex-col items-end gap-2">
        {props.toast && (
          <p role="status" className={`${chip} self-center`}>
            {props.toast}
          </p>
        )}
        {props.focusOffer && (
          <Button
            className="pointer-events-auto rounded-full shadow-overlay-100"
            disabled={props.focusOffer.pending}
            onClick={props.focusOffer.onStart}
          >
            🍅 Start a focus block
          </Button>
        )}
        {area?.link && (
          <Link
            to={href(area.link.path)}
            className={`${chip} pointer-events-auto text-accent-primary underline-offset-4 hover:underline`}
          >
            {area.emoji} {area.link.label} ↗
          </Link>
        )}
        {tray && (
          <div
            role="group"
            aria-label="Emotes"
            className="pointer-events-auto flex gap-1 rounded-full bg-surface-1/90 p-1 shadow-overlay-100"
          >
            {LobbyEmote.options.map((emote) => (
              <Button
                key={emote}
                variant="ghost"
                size="icon-lg"
                className="rounded-full text-20"
                disabled={disabled}
                aria-label={EMOTE_LABEL[emote]}
                onClick={() => {
                  props.onEmote(emote);
                  setTray(false);
                }}
              >
                <span aria-hidden>{EMOTE_GLYPH[emote]}</span>
              </Button>
            ))}
          </div>
        )}
        <div className="pointer-events-auto flex gap-2">
          <Button
            variant="secondary"
            size="icon-lg"
            className="size-12 rounded-full shadow-overlay-100"
            aria-expanded={tray}
            aria-label="Emotes"
            disabled={disabled}
            onClick={() => setTray(!tray)}
          >
            <Smile aria-hidden />
          </Button>
          {(props.seated || props.nearSeat) && (
            <Button
              size="lg"
              className="h-12 rounded-full px-5 shadow-overlay-100"
              disabled={!props.online}
              onClick={props.onSitOrStand}
            >
              {props.seated ? "Stand up" : "Sit"}
            </Button>
          )}
        </div>
      </div>

      {interactWith && (
        <div
          role="dialog"
          aria-label={`Say hi to ${interactWith.name}`}
          className="absolute z-10 flex flex-col gap-2 rounded-xl border bg-surface-1 p-2 shadow-overlay-100"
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
        </div>
      )}
    </>
  );
}
