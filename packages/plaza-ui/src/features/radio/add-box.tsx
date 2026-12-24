import {
  classifyRadioInput,
  PLAYLIST_IMPORT_CAP,
  type RadioPreset,
  type RadioResolution,
  type RadioSnapshot,
} from "@plaza/contracts";
import { Play, Plus, Search } from "lucide-react";
import { useId, useState } from "react";
import { Button } from "../../components/ui/button";
import { Checkbox } from "../../components/ui/checkbox";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../components/ui/tabs";
import { apiErrorCopy, clock, INPUT_ERROR_COPY, problemCopy, REFUSAL_COPY, remainingAllowance } from "./radio-format";
import { LiveBadge } from "./live-badge";
import { Thumb } from "./thumb";
import { usePresets, useQueuePreset, useQueueTracks, useResolve } from "./use-radio";

type Me = { sub: string; isAdmin: boolean };
type Report = { added: number; refused: { title: string; reason: string }[] };

const SOURCE_LABEL: Record<RadioResolution["source"], string> = {
  search: "Search result",
  youtube: "YouTube video",
  youtube_playlist: "YouTube playlist",
  spotify: "Spotify",
  stream: "Radio stream",
  preset: "Station",
};

type Item = RadioResolution["items"][number];
/** The stream link of a pasted radio stream has no video id; it is queued with `stream: true`. */
const STREAM_KEY = "stream";
const itemKey = (item: Item) => item.video_id ?? (item.stream_url !== null ? STREAM_KEY : null);
const isQueueable = (item: Item) => itemKey(item) !== null && item.problem === null;

/** Owners of a room and admins may queue live items without a cap and play a station at once. */
const canModerate = (station: RadioSnapshot["station"], me: Me) => me.isAdmin || station.owner?.sub === me.sub;

type PreviewProps = {
  resolution: RadioResolution;
  station: RadioSnapshot["station"];
  moderator: boolean;
  /** Songs the person may still add; `Infinity` for admins. */
  allowance: number;
  onQueued: (report: Report) => void;
  onCancel: () => void;
};

/** What a link or search found, with a checkbox for each song that can be queued. */
function Preview({ resolution, station, moderator, allowance, onQueued, onCancel }: PreviewProps) {
  const queue = useQueueTracks(station.id);
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => {
    const eligible = resolution.items.filter(isQueueable).map((item) => itemKey(item)!);
    return new Set(eligible.slice(0, Math.min(resolution.source === "search" ? 1 : eligible.length, allowance)));
  });

  const toggle = (id: string, on: boolean) =>
    setSelected((previous) => {
      const next = new Set(previous);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  const [untilSkipped, setUntilSkipped] = useState(false);
  const anyLive = resolution.items.some((item) => item.live && selected.has(itemKey(item) ?? ""));

  const submit = () => {
    const stream = selected.has(STREAM_KEY);
    queue.mutate(
      {
        resolutionId: resolution.id,
        videoIds: [...selected].filter((key) => key !== STREAM_KEY),
        stream,
        untilSkipped: moderator && anyLive && untilSkipped,
      },
      {
        onSuccess: (result) =>
          onQueued({
            added: result.added.length,
            refused: result.refused.map((entry) => ({
              title:
                resolution.items.find((item) => item.video_id === entry.video_id)?.title ??
                resolution.items.find((item) => item.live)?.title ??
                entry.video_id,
              reason: REFUSAL_COPY[entry.reason],
            })),
          }),
      },
    );
  };

  const atLimit = selected.size >= allowance;
  const noRoom = allowance <= 0;
  return (
    <div className="flex flex-col gap-3 rounded-lg bg-layer-2 p-3">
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
          const id = itemKey(item);
          const checked = id !== null && selected.has(id);
          return (
            <li key={id ?? `missing-${index}`}>
              <Label className="gap-3 text-14 leading-normal font-regular">
                <Checkbox
                  checked={checked}
                  disabled={!queueable || (!checked && atLimit)}
                  onCheckedChange={(value) => id && toggle(id, value === true)}
                  className="shrink-0"
                />
                <Thumb url={item.thumbnail_url} live={item.live} className="size-10" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{item.title}</span>
                  <span className="block truncate text-12 text-secondary">
                    {item.live && <LiveBadge className="mr-1.5 align-middle" />}
                    {[
                      item.channel,
                      item.live || item.duration_s === null ? null : clock(item.duration_s),
                      item.source_label,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                  {item.problem && (
                    <span className="block text-12 text-danger-primary">
                      {problemCopy(item.problem, station.max_track_seconds)}
                    </span>
                  )}
                </span>
              </Label>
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
      {moderator && anyLive && (
        <Label className="text-14 leading-normal font-regular">
          <Checkbox checked={untilSkipped} onCheckedChange={(value) => setUntilSkipped(value === true)} />
          Until skipped
        </Label>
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

/** Tap a station to queue it; owners and admins can also play it right now or let it run until skipped. */
function StationsPicker({
  snapshot,
  moderator,
  onQueued,
}: {
  snapshot: RadioSnapshot;
  moderator: boolean;
  onQueued: (message: string) => void;
}) {
  const presets = usePresets();
  const queue = useQueuePreset(snapshot.station.id);
  const [untilSkipped, setUntilSkipped] = useState(false);
  const enabled: RadioPreset[] = (presets.data ?? []).filter((preset) => preset.enabled);
  const add = (preset: RadioPreset, playNow: boolean) =>
    queue.mutate(
      { presetId: preset.id, playNow, untilSkipped: moderator && untilSkipped },
      {
        onSuccess: (result) =>
          onQueued(
            result.added.length > 0
              ? playNow
                ? `${preset.name} is on.`
                : `Added ${preset.name} to the queue.`
              : result.refused[0]
                ? REFUSAL_COPY[result.refused[0].reason]
                : "Nothing was added.",
          ),
      },
    );
  if (presets.isLoading) return <p className="text-14 text-secondary">Loading…</p>;
  if (enabled.length === 0) return <p className="text-14 text-secondary">No stations yet.</p>;
  return (
    <div className="flex flex-col gap-2">
      <ul className="flex flex-col gap-1.5">
        {enabled.map((preset) => (
          <li key={preset.id} className="flex items-center gap-2 rounded-lg bg-layer-2 p-2">
            <span aria-hidden className="grid size-9 shrink-0 place-items-center text-20">
              {preset.emoji ?? "📻"}
            </span>
            <span className="min-w-0 flex-1 text-14">
              <span className="block truncate font-medium">{preset.name}</span>
              {preset.genre && <span className="block truncate text-12 text-secondary">{preset.genre}</span>}
            </span>
            <LiveBadge />
            <Button
              size="sm"
              variant="outline"
              disabled={queue.isPending}
              onClick={() => add(preset, false)}
              aria-label={`Add ${preset.name}`}
            >
              <Plus />
              Add
            </Button>
            {moderator && (
              <Button
                size="sm"
                disabled={queue.isPending}
                onClick={() => add(preset, true)}
                aria-label={`Play ${preset.name} now`}
              >
                <Play />
                Play now
              </Button>
            )}
          </li>
        ))}
      </ul>
      {moderator && (
        <Label className="text-14 leading-normal font-regular">
          <Checkbox checked={untilSkipped} onCheckedChange={(value) => setUntilSkipped(value === true)} />
          Until skipped
        </Label>
      )}
      {queue.isError && <p className="text-14 text-danger-primary">{apiErrorCopy(queue.error)}</p>}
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
  const moderator = canModerate(station, me);
  const [tab, setTab] = useState<"find" | "stations">("find");
  const [stationNote, setStationNote] = useState<string | null>(null);
  const typed = text.trim() ? classifyRadioInput(text) : null;
  const isStreamLink = typed?.ok === true && typed.input.kind === "stream";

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
    <section aria-labelledby={`${id}-heading`} className="flex flex-col gap-3 rounded-xl bg-layer-1 p-5">
      <Tabs
        value={tab}
        onValueChange={(value) => {
          setTab(value as "find" | "stations");
          setStationNote(null);
        }}
        className="gap-3"
      >
        <div className="flex items-center gap-2">
          <h2 id={`${id}-heading`} className="mr-auto text-16 font-semibold">
            Add music
          </h2>
          <TabsList aria-label="Add music from" className="w-auto gap-2 bg-transparent p-0 @xl/page:w-auto">
            {(["find", "stations"] as const).map((value) => (
              <TabsTrigger
                key={value}
                value={value}
                className="h-auto flex-none rounded-full bg-layer-transparent-hover px-3 py-1 font-regular text-primary transition-colors hover:bg-layer-transparent-active data-[state=active]:bg-accent-subtle data-[state=active]:font-medium data-[state=active]:text-accent-primary data-[state=active]:shadow-none sm:h-auto"
              >
                {value === "find" ? "Search" : "Stations"}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>
        {tab === "stations" ? (
          <TabsContent value="stations" className="gap-3">
            <StationsPicker snapshot={snapshot} moderator={moderator} onQueued={setStationNote} />
            <div className="min-h-5 text-14" role="status">
              {stationNote && <p>{stationNote}</p>}
            </div>
          </TabsContent>
        ) : (
          <TabsContent value="find" className="gap-3">
            <form onSubmit={submit} className="flex flex-col gap-1.5">
              <Label htmlFor={`${id}-input`} className="block text-14">
                Search a song, or paste a link
              </Label>
              <div className="flex gap-2">
                <Input
                  id={`${id}-input`}
                  type="text"
                  value={text}
                  maxLength={300}
                  autoComplete="off"
                  onChange={(event) => {
                    setText(event.target.value);
                    setError(null);
                  }}
                />
                <Button type="submit" disabled={working || !text.trim()}>
                  <Search />
                  {working ? "Looking…" : "Find"}
                </Button>
              </div>
              {isStreamLink && (
                <p className="flex items-center gap-1.5 text-12 text-secondary">
                  <LiveBadge /> Radio stream
                </p>
              )}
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
                moderator={moderator}
                allowance={allowance}
                onCancel={reset}
                onQueued={(next) => {
                  setReport(next);
                  if (next.refused.length === 0) setText("");
                  reset();
                }}
              />
            )}
          </TabsContent>
        )}
      </Tabs>
    </section>
  );
}
