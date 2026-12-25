import {
  SAP_AREA_INFO,
  SAP_AREAS,
  SAP_TRACK_INFO,
  SapArea,
  type SapDailyCard,
  type SapTrackProgress,
} from "@plaza/contracts";
import { Link } from "react-router";
import { Button } from "../../components/ui/button";
import { Label } from "../../components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../components/ui/select";
import { Hint } from "../../components/ui/tooltip";
import { useSapArea, useSapProgress } from "../../hooks/use-sap-lab";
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
    <li className="flex flex-col gap-3 rounded-xl bg-layer-1 p-4 @xl/page:p-5">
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

/** Which work the warm-up is about. A change applies today while the Daily is not started. */
function AreaPicker({ card }: { card: SapDailyCard }) {
  const save = useSapArea();
  const value = save.isPending ? save.variables : card.area.value;
  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor="sap-area" className="text-12 text-secondary">
        Your area, for the warm-up
      </Label>
      <Select value={value} disabled={save.isPending} onValueChange={(next) => save.mutate(SapArea.parse(next))}>
        <SelectTrigger id="sap-area" size="sm" className="w-full px-2 sm:w-64">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {SAP_AREAS.map((area) => (
            <SelectItem key={area} value={area}>
              {SAP_AREA_INFO[area].label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <p className="text-12 text-secondary">
        {save.isError
          ? "That wasn't saved. Try again."
          : card.area.source === "department"
            ? "Taken from your department. Change it if your work is different."
            : card.status === "new"
              ? "Most warm-ups come from here."
              : "A change counts from tomorrow."}
      </p>
    </div>
  );
}

/** Under the Daily SAP: practice at your own pace, one tile per track, and the area the warm-up comes from. */
export function SapPractice({ card }: { card: SapDailyCard | undefined }) {
  const progress = useSapProgress();
  return (
    <section className="flex flex-col gap-3" aria-labelledby="sap-practice">
      <div className="flex flex-col gap-1">
        <h2 id="sap-practice" className="text-14 font-semibold">
          Practice by track
        </h2>
        <p className="text-13 text-secondary">As many as you like. What you miss comes back a few days later.</p>
      </div>
      {progress.error ? (
        <div className="flex items-center gap-3">
          <p className="text-13">Didn't load.</p>
          <Button variant="outline" onClick={() => void progress.refetch()}>
            Try again
          </Button>
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-3 @xl/page:grid-cols-2" aria-busy={progress.isPending}>
          {progress.data?.tracks.map((track) => (
            <TrackTile key={track.track} progress={track} />
          ))}
        </ul>
      )}
      {card && <AreaPicker card={card} />}
    </section>
  );
}
