import { SAP_TRACK_INFO, type SapTrackProgress } from "@plaza/contracts";
import { Flame } from "lucide-react";
import { Link } from "react-router";
import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import { Hint } from "../../components/ui/tooltip";
import { useSapDaily, useSapProgress } from "../../hooks/use-sap-lab";
import { usePlazaLocation } from "../../plaza-context";

function Bar({ progress }: { progress: SapTrackProgress }) {
  const total = Math.max(1, progress.total);
  return (
    <div
      className="flex h-2 overflow-hidden rounded-full bg-layer-2"
      role="img"
      aria-label={`${progress.mastered} of ${progress.total} mastered, ${progress.learning} learning, ${progress.unseen} not started`}
    >
      <span className="bg-success-primary" style={{ width: `${(progress.mastered / total) * 100}%` }} />
      <span className="bg-accent-primary/60" style={{ width: `${(progress.learning / total) * 100}%` }} />
    </div>
  );
}

function TrackTile({ progress }: { progress: SapTrackProgress }) {
  const { href } = usePlazaLocation();
  const info = SAP_TRACK_INFO[progress.track];
  return (
    <li className="flex flex-col gap-3 rounded-xl bg-layer-1 p-4 sm:p-5">
      <div className="flex flex-col gap-1">
        <h3 className="text-14 font-semibold">
          {info.label}
          {progress.is_mastered && <span className="ml-2 text-12 font-semibold text-success-primary">Mastered</span>}
        </h3>
        <p className="text-13 text-secondary">{info.blurb}</p>
      </div>
      <Bar progress={progress} />
      <dl className="grid grid-cols-2 gap-2 text-center min-[360px]:grid-cols-4">
        {(
          [
            ["Items", progress.total],
            ["New", progress.unseen],
            ["Learning", progress.learning],
            ["Mastered", progress.mastered],
          ] as const
        ).map(([label, value]) => (
          <div key={label} className="flex flex-col-reverse">
            <dt className="text-12 text-secondary">{label}</dt>
            <dd className="text-14 font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-auto flex items-center justify-between gap-3">
        <span className="text-13 text-secondary">
          {progress.due > 0
            ? `${progress.due} due today`
            : progress.next_due_on
              ? `Next review ${progress.next_due_on}`
              : "Ready to start"}
        </span>
        <Button asChild variant={progress.due > 0 || progress.unseen > 0 ? "default" : "outline"}>
          <Link to={href(`/sap-lab/practice/${progress.track}`)}>Practice</Link>
        </Button>
      </div>
      {progress.learning + progress.mastered > 0 && (
        <Hint label="Leitner boxes. Boxes 4 and 5 count as mastered.">
          <p className="text-12 text-secondary tabular-nums">
            {progress.boxes.map((count, i) => `Box ${i + 1}: ${count}`).join(" · ")}
          </p>
        </Hint>
      )}
    </li>
  );
}

/** SAP Lab home: today's Daily SAP and a progress tile for every track. */
export function SapLabPage() {
  const { href } = usePlazaLocation();
  const daily = useSapDaily();
  const progress = useSapProgress();
  const card = daily.data;
  const answered = card?.items.filter((entry) => entry.result).length ?? 0;

  return (
    <section className="flex flex-col gap-4">
      <Card className="flex flex-col gap-3">
        <Hint label="Five items from five tracks. New at 00:00 WIB.">
          <h2 className="text-14 font-semibold">
            Daily SAP {card && <span className="text-secondary tabular-nums">#{card.number}</span>}
          </h2>
        </Hint>
        {daily.error ? (
          <div className="flex items-center gap-3">
            <p className="text-13">Didn't load.</p>
            <Button variant="outline" onClick={() => void daily.refetch()}>
              Try again
            </Button>
          </div>
        ) : (
          <p className="text-13 font-medium" aria-busy={daily.isPending}>
            {!card
              ? "Loading"
              : card.status === "done"
                ? `Finished: ${card.score} of ${card.items.length} right`
                : card.status === "playing"
                  ? `In progress: ${answered} of ${card.items.length} answered`
                  : "Not played"}
          </p>
        )}
        <div className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-1.5 text-13 text-secondary">
            <Flame className="size-4 text-accent-primary" aria-hidden />
            {card?.stats.current_streak ?? 0}-day streak · best {card?.stats.max_streak ?? 0}
          </span>
          <Button asChild variant={card?.status === "done" ? "outline" : "default"}>
            <Link to={href("/sap-lab/daily")}>
              {card?.status === "done" ? "See result" : card?.status === "playing" ? "Continue" : "Play"}
            </Link>
          </Button>
        </div>
      </Card>

      <div className="flex flex-col gap-3">
        <h2 className="text-14 font-semibold">Practice by track</h2>
        {progress.error ? (
          <div className="flex items-center gap-3">
            <p className="text-13">Didn't load.</p>
            <Button variant="outline" onClick={() => void progress.refetch()}>
              Try again
            </Button>
          </div>
        ) : (
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2" aria-busy={progress.isPending}>
            {progress.data?.tracks.map((track) => (
              <TrackTile key={track.track} progress={track} />
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
