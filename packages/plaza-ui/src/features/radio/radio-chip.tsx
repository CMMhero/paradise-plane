import { Pause, Play, X } from "lucide-react";
import { Link } from "react-router";
import { Button } from "../../components/ui/button";
import { cn } from "../../lib/utils";
import { usePlazaLocation } from "../../plaza-context";
import { LiveBadge } from "./live-badge";
import { playerPhase, radioPlayer, useRadioPlayer, type PlayerPhase } from "./radio-player";
import { useRadioSnapshot } from "./use-radio";

const BAR_DELAYS = ["0ms", "200ms", "400ms"] as const;

/** Three bars that bounce while sound plays. They hold still for people who asked for less motion. */
function Equalizer({ live }: { live: boolean }) {
  return (
    <span aria-hidden className="flex h-3.5 items-end gap-0.5">
      {BAR_DELAYS.map((delay, index) => (
        <span
          key={delay}
          style={{ animationDelay: delay }}
          className={cn(
            "w-0.5 rounded-full bg-accent-primary",
            index === 1 ? "h-3.5" : index === 0 ? "h-2" : "h-2.5",
            live && "motion-safe:animate-pulse",
          )}
        />
      ))}
    </span>
  );
}

/** Subscribes to the station only while the chip is on screen. */
function ChipBody({ station, connected, phase }: { station: string; connected: boolean; phase: PlayerPhase }) {
  const { href } = usePlazaLocation();
  const data = useRadioSnapshot(station).data;
  const track = data?.now_playing ?? null;
  const onAir = !track && data?.autoplay?.on_air ? data.autoplay : null;
  const title = track?.title ?? onAir?.preset.name ?? null;
  const live = track?.live === true || onAir !== null;
  return (
    <div className="flex h-8 max-w-64 items-center rounded-full border border-accent-strong/40 pr-1 pl-3 text-14 text-accent-primary">
      <Link
        to={`${href("/radio")}?room=${encodeURIComponent(station)}`}
        aria-label={`Radio${phase === "paused" ? " (paused)" : ""}${title ? `: ${title}` : ""}. Open the radio page`}
        className="flex min-w-0 items-center gap-2 rounded-full outline-none focus-visible:ring-3 focus-visible:ring-accent-strong/50"
      >
        <Equalizer live={connected} />
        <span className="truncate" aria-hidden>
          {title ?? "Radio"}
        </span>
        {phase === "paused" ? (
          <span className="text-12 text-secondary" aria-hidden>
            Paused
          </span>
        ) : (
          live && <LiveBadge aria-hidden />
        )}
      </Link>
      <Button
        variant="ghost"
        size="icon-xs"
        onClick={() => radioPlayer.toggle()}
        aria-label={phase === "paused" ? "Resume radio" : "Pause radio"}
        className="ml-1"
      >
        {phase === "paused" ? <Play /> : <Pause />}
      </Button>
      {phase === "paused" && (
        <Button variant="ghost" size="icon-xs" onClick={() => radioPlayer.stop()} aria-label="Leave radio">
          <X />
        </Button>
      )}
    </div>
  );
}

/**
 * Shows while the radio is connecting, playing, reconnecting or paused (with a Play button and a
 * way to leave). The sound itself comes from the player singleton.
 */
export function RadioChip() {
  const player = useRadioPlayer();
  const phase = playerPhase(player);
  if (phase === "off" || player.station === null) return null;
  return <ChipBody station={player.station} connected={player.status === "playing"} phase={phase} />;
}
