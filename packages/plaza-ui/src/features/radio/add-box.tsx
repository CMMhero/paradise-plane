import { classifyRadioInput, PLAYLIST_IMPORT_CAP, type RadioResolution, type RadioSnapshot } from "@plaza/contracts";
import { Search } from "lucide-react";
import { useId, useState } from "react";
import { Button } from "../../components/ui/button";
import { fieldClass } from "../common/work-item-select";
import { apiErrorCopy, clock, INPUT_ERROR_COPY, problemCopy, REFUSAL_COPY, remainingAllowance } from "./radio-format";
import { Thumb } from "./thumb";
import { useQueueTracks, useResolve } from "./use-radio";

type Me = { sub: string; isAdmin: boolean };
type Report = { added: number; refused: { title: string; reason: string }[] };

const SOURCE_LABEL: Record<RadioResolution["source"], string> = {
  search: "Search result",
  youtube: "YouTube video",
  youtube_playlist: "YouTube playlist",
  spotify: "Spotify",
};

const isQueueable = (item: RadioResolution["items"][number]) => item.video_id !== null && item.problem === null;

type PreviewProps = {
  resolution: RadioResolution;
  station: RadioSnapshot["station"];
  /** Songs the person may still add; `Infinity` for admins. */
  allowance: number;
  onQueued: (report: Report) => void;
  onCancel: () => void;
};

/** What a link or search found, with a checkbox for each song that can be queued. */
function Preview({ resolution, station, allowance, onQueued, onCancel }: PreviewProps) {
  const queue = useQueueTracks(station.id);
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => {
    const eligible = resolution.items.filter(isQueueable).map((item) => item.video_id!);
    return new Set(eligible.slice(0, Math.min(resolution.source === "search" ? 1 : eligible.length, allowance)));
  });

  const toggle = (id: string, on: boolean) =>
    setSelected((previous) => {
      const next = new Set(previous);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  const submit = () =>
    queue.mutate(
      { resolutionId: resolution.id, videoIds: [...selected] },
      {
        onSuccess: (result) =>
          onQueued({
            added: result.added.length,
            refused: result.refused.map((entry) => ({
              title: resolution.items.find((item) => item.video_id === entry.video_id)?.title ?? entry.video_id,
              reason: REFUSAL_COPY[entry.reason],
            })),
          }),
      },
    );

  const atLimit = selected.size >= allowance;
  const noRoom = allowance <= 0;
  return (
    <div className="flex flex-col gap-3 rounded-lg border bg-surface-1 p-3">
      <p className="text-14 font-medium">
        {SOURCE_LABEL[resolution.source]}
        {resolution.items.length > 1 && ` · ${resolution.items.length} songs`}
      </p>
      {resolution.truncated && (
        <p className="text-12 text-secondary">Only the first {PLAYLIST_IMPORT_CAP} songs were read.</p>
      )}
      <ul className="flex max-h-80 flex-col gap-2 overflow-y-auto">
        {resolution.items.map((item, index) => {
          const queueable = isQueueable(item);
          const id = item.video_id;
          const checked = id !== null && selected.has(id);
          return (
            <li key={id ?? `missing-${index}`}>
              <label className="flex items-center gap-3 text-14">
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={!queueable || (!checked && atLimit)}
                  onChange={(event) => id && toggle(id, event.target.checked)}
                  className="size-4 shrink-0 accent-accent-primary"
                />
                <Thumb url={item.thumbnail_url} className="size-10" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{item.title}</span>
                  <span className="block truncate text-12 text-secondary">
                    {[item.channel, item.duration_s === null ? null : clock(item.duration_s), item.source_label]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                  {item.problem && (
                    <span className="block text-12 text-danger-primary">
                      {problemCopy(item.problem, station.max_track_seconds)}
                    </span>
                  )}
                </span>
              </label>
            </li>
          );
        })}
      </ul>
      {noRoom ? (
        <p className="text-14 text-secondary">
          You already have {station.max_pending_per_person} songs waiting, which is the limit. Add more after one plays.
        </p>
      ) : (
        Number.isFinite(allowance) && <p className="text-12 text-secondary">You can add {allowance} more right now.</p>
      )}
      {queue.isError && <p className="text-14 text-danger-primary">{apiErrorCopy(queue.error)}</p>}
      <div className="flex gap-2">
        <Button onClick={submit} disabled={selected.size === 0 || queue.isPending}>
          Add {selected.size} to queue
        </Button>
        <Button variant="outline" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </div>
  );
}

/** One box for a title or a link. Checks it here first, then asks the server to look it up. */
export function AddBox({ snapshot, me }: { snapshot: RadioSnapshot; me: Me }) {
  const id = useId();
  const { station } = snapshot;
  const { flow, start, reset } = useResolve(station.id);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<Report | null>(null);
  const allowance = remainingAllowance(snapshot.queue, me.sub, station.max_pending_per_person, me.isAdmin);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    setReport(null);
    const checked = classifyRadioInput(text);
    if (!checked.ok) return setError(INPUT_ERROR_COPY[checked.error]);
    setError(null);
    void start(text);
  };

  const empty = flow.phase === "ready" && flow.resolution.items.length === 0;
  const message = error ?? (flow.phase === "failed" ? flow.message : empty ? "Nothing found. Try other words." : null);
  const working = flow.phase === "working";
  return (
    <section aria-labelledby={`${id}-heading`} className="flex flex-col gap-3 rounded-xl border bg-layer-1 p-5">
      <h2 id={`${id}-heading`} className="text-16 font-semibold">
        Add a song
      </h2>
      <form onSubmit={submit} className="flex flex-col gap-1.5">
        <label htmlFor={`${id}-input`} className="text-14 font-medium">
          Search a song, or paste a YouTube or Spotify link
        </label>
        <div className="flex gap-2">
          <input
            id={`${id}-input`}
            type="text"
            value={text}
            maxLength={300}
            autoComplete="off"
            onChange={(event) => {
              setText(event.target.value);
              setError(null);
            }}
            className={fieldClass}
          />
          <Button type="submit" disabled={working || !text.trim()}>
            <Search />
            {working ? "Looking…" : "Find"}
          </Button>
        </div>
      </form>
      <div className="min-h-5 text-14" role="status">
        {working ? (
          <p className="text-secondary">Looking it up…</p>
        ) : message ? (
          <p className="text-danger-primary">{message}</p>
        ) : report ? (
          <div className="flex flex-col gap-1">
            <p>{report.added === 0 ? "Nothing was added." : `Added ${report.added} to the queue.`}</p>
            {report.refused.map((entry, index) => (
              <p key={index} className="text-secondary">
                {entry.title}: {entry.reason}
              </p>
            ))}
          </div>
        ) : null}
      </div>
      {flow.phase === "ready" && !empty && (
        <Preview
          key={flow.resolution.id}
          resolution={flow.resolution}
          station={station}
          allowance={allowance}
          onCancel={reset}
          onQueued={(next) => {
            setReport(next);
            if (next.refused.length === 0) setText("");
            reset();
          }}
        />
      )}
    </section>
  );
}
