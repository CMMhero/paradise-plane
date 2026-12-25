import { ExternalLink, LogIn, LogOut, Pause, Play } from "lucide-react";
import { useEffect } from "react";
import { Button } from "../../components/ui/button";
import { LoadError, LoadingBlocks } from "../../components/ui/load-state";
import { PageHeader } from "../../components/ui/page-header";
import { safeHref } from "../../lib/safe-href";
import { ListenersList } from "./listeners-list";
import { LiveBadge } from "./live-badge";
import { useJoined, VolumeControl, type Me } from "./now-playing";
import { OFF_COPY, playerStatusCopy } from "./radio-format";
import { radioPlayer } from "./radio-player";
import { ROOMS_BACK, StationArt } from "./rooms-grid";
import { useRadioSnapshot, useRooms } from "./use-radio";

/**
 * A 24/7 station's page: what it is, Play or Leave, volume, and who is listening. No queue, no
 * votes: the station plays what it plays. The sound comes straight from the station.
 */
export function LiveStationView({ station, me }: { station: string; me: Me }) {
  const snapshot = useRadioSnapshot(station);
  // The room list carries the card details (description, source, colour); it is usually cached already.
  const info = useRooms().data?.rooms.find((room) => room.station.id === station)?.live_station ?? null;
  const { player, joined, phase } = useJoined(station);
  const data = snapshot.data;
  const off = data?.off ?? null;

  // Keep a listen grant ready so Play starts the audio inside the click (Safari needs that).
  useEffect(() => {
    if (off !== null) return;
    radioPlayer.prime(station);
    const timer = setInterval(() => radioPlayer.prime(station), 40_000);
    return () => clearInterval(timer);
  }, [station, off]);

  if (!data)
    return (
      <div className="flex flex-col gap-4">
        <PageHeader title="Station" back={ROOMS_BACK} />
        {snapshot.isError ? (
          <LoadError>This station is gone or does not exist.</LoadError>
        ) : (
          <LoadingBlocks count={1} className="h-44" />
        )}
      </div>
    );
  const status = player.station === station ? playerStatusCopy(player.status, player.error, player.note) : null;
  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        back={ROOMS_BACK}
        title={
          <span className="flex min-w-0 items-center gap-2">
            <span className="min-w-0 truncate">{data.station.name}</span>
            <LiveBadge />
          </span>
        }
      />
      <div className="grid gap-4 @4xl/page:grid-cols-[minmax(0,1fr)_18rem]">
        <section aria-label="Now playing" className="flex min-w-0 flex-col gap-4 rounded-xl bg-layer-1 p-4 sm:p-5">
          <div className="flex items-center gap-4">
            <StationArt
              emoji={data.station.emoji}
              artwork={info?.artwork_url ?? null}
              color={info?.color ?? null}
              className="size-20 text-24 @xl/page:size-24"
            />
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <p className="text-12 font-medium text-secondary">
                {[info?.genre ?? data.autoplay?.preset.genre, "24/7"].filter(Boolean).join(" · ")}
              </p>
              {info?.description && <p className="text-16">{info.description}</p>}
              {info?.source && (
                <p className="text-12 text-secondary">
                  From{" "}
                  {safeHref(info.homepage_url) ? (
                    <a
                      href={safeHref(info.homepage_url)}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="inline-flex items-center gap-1 text-accent-primary underline-offset-4 hover:underline"
                    >
                      {info.source}
                      <ExternalLink className="size-3" aria-hidden />
                    </a>
                  ) : (
                    info.source
                  )}
                  . Played straight from the station.
                </p>
              )}
            </div>
          </div>
          {data.off ? (
            <p className="text-14 text-secondary" role="status">{`${OFF_COPY[data.off]}.`}</p>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              {joined ? (
                <>
                  <Button
                    variant="outline"
                    onClick={() => radioPlayer.toggle()}
                    aria-label={phase === "paused" ? "Resume radio" : "Pause radio"}
                  >
                    {phase === "paused" ? <Play /> : <Pause />}
                    {phase === "paused" ? "Play" : "Pause"}
                  </Button>
                  <Button variant="secondary" onClick={() => radioPlayer.stop()}>
                    <LogOut />
                    Leave
                  </Button>
                </>
              ) : (
                <Button onClick={() => radioPlayer.play(station)}>
                  <LogIn />
                  Play
                </Button>
              )}
              <VolumeControl />
            </div>
          )}
          {status && (
            <p className="text-14 text-secondary" role="status">
              {status}
            </p>
          )}
        </section>
        <ListenersList listeners={data.listeners} you={me.sub} />
      </div>
    </div>
  );
}
