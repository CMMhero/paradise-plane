import {
  canControlWatch,
  parseWatchLink,
  skipVotesNeeded,
  WATCH_PER_PERSON,
  WATCH_QUEUE_MAX,
  youtubeThumbnail,
  type WatchItem,
  type WatchRefusal,
} from "@plaza/contracts";
import { Pause, PictureInPicture2, Play, Plus, SkipForward, ThumbsDown } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Hint } from "../../components/ui/tooltip";
import { useMe } from "../../hooks/use-me";
import { useNow } from "../common/use-now";
import { useLobbyView } from "./use-lobby-session";
import { WatchScreen } from "./watch-screen";
import { setWatchDock, useWatch, useWatchDock, useWatchRefusal } from "./watch-store";
import type { ObjectPanelProps } from "./world-objects";
import { sendPlay } from "./world-play";
import { PersonLink } from "../profiles/profile-popup";

/**
 * The Watch panel of a TV (watch together, lobby-watch.ts): what is on and who added it, the
 * video (`WatchScreen`), the queue, a box to paste a YouTube link, and who is watching. Anyone in
 * the room may add (unless muted) and vote to skip; whoever added what is on, or a moderator,
 * plays, pauses, seeks and skips. "Mini player" docks the video in a corner so you can walk around;
 * it closes when you leave the room.
 */

export const REFUSAL_TEXT: Record<WatchRefusal, string> = {
  bad_link: "That is not a YouTube video link.",
  queue_full: `The queue is full (${WATCH_QUEUE_MAX} videos).`,
  too_many: `You already have ${WATCH_PER_PERSON} videos waiting.`,
  duplicate: "That video is on or waiting already.",
  not_allowed: "Only whoever added this video, or a moderator, can do that.",
  stale: "That video is no longer on.",
};

const titleOf = (item: WatchItem) => item.title ?? `YouTube video ${item.id}`;

function Thumb({ id, className }: { id: string; className?: string }) {
  // A plain image from YouTube's thumbnail host; no pixels are read back.
  return (
    <img
      src={youtubeThumbnail(id)}
      alt=""
      loading="lazy"
      referrerPolicy="no-referrer"
      className={className ?? "aspect-video w-20 shrink-0 rounded bg-layer-2 object-cover"}
    />
  );
}

export function WatchPanel({ object, room, onClose }: ObjectPanelProps) {
  const heard = useWatch(object.id);
  const view = useLobbyView();
  const me = useMe();
  const moderator = me.data?.role === "admin";
  const refusal = useWatchRefusal();
  const dock = useWatchDock();
  const [link, setLink] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sentAt, setSentAt] = useState(0);
  const now = useNow(15_000).getTime();

  // The panel takes over from the mini player of the same TV.
  useEffect(() => {
    if (dock?.object === object.id) setWatchDock(null);
  }, [dock, object.id]);

  const state = heard?.state ?? null;
  const current = state?.current ?? null;
  const you = view.you;
  const muted = view.mutedUntil !== null && Date.parse(view.mutedUntil) > now;
  // A refusal for a request sent from here shows under the box until the next request or edit.
  const refused = refusal && refusal.object === object.id && refusal.at >= sentAt ? REFUSAL_TEXT[refusal.reason] : null;
  const shown = error ?? refused;
  const control = state !== null && you !== null && canControlWatch(state, you, moderator);
  const names = new Map(view.people.map((person) => [person.sub, person.name]));
  const watchers = state?.watchers ?? [];
  const voted = you !== null && (state?.votes.includes(you) ?? false);

  const send = (action: "play" | "pause" | "skip" | "vote") => {
    if (!current) return;
    setSentAt(Date.now());
    sendPlay({ kind: "watch_control", object: object.id, uid: current.uid, action });
  };
  const add = (event: FormEvent) => {
    event.preventDefault();
    if (!parseWatchLink(link)) return setError(REFUSAL_TEXT.bad_link);
    setError(null);
    setSentAt(Date.now());
    sendPlay({ kind: "watch_add", object: object.id, link: link.trim() });
    setLink("");
  };

  return (
    <div data-lobby-app className="flex flex-col gap-4 p-4">
      {current && (
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-12 text-secondary">Now playing{state?.playing ? "" : " (paused)"}</p>
            <p className="line-clamp-2 text-14 font-medium">{titleOf(current)}</p>
            <p className="text-12 text-secondary">
              Added by <PersonLink sub={current.by} name={current.by_name} />
            </p>
          </div>
          {dock?.object !== object.id && (
            <Hint label="Keep watching in a corner while you walk">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setWatchDock({ room: room.id, object: object.id });
                  onClose();
                }}
              >
                <PictureInPicture2 aria-hidden /> Mini player
              </Button>
            </Hint>
          )}
        </div>
      )}

      <WatchScreen object={object.id} canControl={control} />

      {current && (
        <div className="flex flex-wrap items-center gap-2">
          {control && (
            <>
              <Button size="sm" variant="secondary" onClick={() => send(state?.playing ? "pause" : "play")}>
                {state?.playing ? <Pause aria-hidden /> : <Play aria-hidden />}
                {state?.playing ? "Pause" : "Play"}
              </Button>
              <Button size="sm" variant="secondary" onClick={() => send("skip")}>
                <SkipForward aria-hidden /> Skip
              </Button>
            </>
          )}
          <Hint label="Skips when half of the people watching vote">
            <span className="inline-flex">
              <Button size="sm" variant="outline" disabled={voted} aria-pressed={voted} onClick={() => send("vote")}>
                <ThumbsDown aria-hidden /> Vote skip {state?.votes.length ?? 0}/{skipVotesNeeded(watchers.length)}
              </Button>
            </span>
          </Hint>
        </div>
      )}

      <form className="flex flex-col gap-1" onSubmit={add}>
        <div className="flex gap-2">
          <Input
            value={link}
            onChange={(event) => {
              setLink(event.target.value);
              setError(null);
              setSentAt(Date.now());
            }}
            placeholder="Paste a YouTube link"
            aria-label="YouTube link"
            aria-invalid={shown !== null}
            maxLength={400}
            disabled={muted}
          />
          <Button type="submit" disabled={muted || link.trim() === ""}>
            <Plus aria-hidden /> {current ? "Queue" : "Play"}
          </Button>
        </div>
        {muted && <p className="text-12 text-secondary">You are muted, so you cannot add videos right now.</p>}
        {shown && (
          <p role="alert" className="text-12 text-danger-primary">
            {shown}
          </p>
        )}
      </form>

      {state && state.queue.length > 0 && (
        <section className="flex flex-col gap-2" aria-label="Up next">
          <h3 className="text-13 font-semibold">
            Up next ({state.queue.length}/{WATCH_QUEUE_MAX})
          </h3>
          <ol className="flex flex-col gap-2">
            {state.queue.map((item) => (
              <li key={item.uid} className="flex items-center gap-2">
                <Thumb id={item.id} />
                <div className="min-w-0">
                  <p className="truncate text-13">{titleOf(item)}</p>
                  <p className="text-12 text-secondary">
                    <PersonLink sub={item.by} name={item.by_name} />
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </section>
      )}

      {current && (
        <p className="text-12 text-secondary">
          <span aria-hidden>📺 </span>
          Watching: {watchers.length} {watchers.length === 1 ? "person" : "people"}
          {watchers.length > 0 && ` · ${watchers.map((sub) => names.get(sub) ?? "Someone").join(", ")}`}
        </p>
      )}
      <p className="text-11 text-tertiary">
        Videos play from YouTube in your browser. Only YouTube links work; nothing else loads here.
      </p>
    </div>
  );
}
