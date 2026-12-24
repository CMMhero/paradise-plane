import type { RadioSnapshot } from "@plaza/contracts";
import { ChevronUp, X } from "lucide-react";
import { Button } from "../../components/ui/button";
import { Hint } from "../../components/ui/tooltip";
import { cn } from "../../lib/utils";
import type { Me } from "./now-playing";
import { LiveBadge } from "./live-badge";
import { apiErrorCopy, lengthLabel, queueLength } from "./radio-format";
import { Thumb } from "./thumb";
import { usePresetEmoji, useRemoveTrack, useUpvote } from "./use-radio";
import { PersonLink } from "../profiles/profile-popup";

/**
 * Up next, in play order. People in the room upvote songs to play them sooner. People remove
 * their own songs; the room's owner and admins remove any.
 */
export function QueueList({ snapshot, me }: { snapshot: RadioSnapshot; me: Me }) {
  const remove = useRemoveTrack(snapshot.station.id);
  const upvote = useUpvote(snapshot.station.id);
  const emojiOf = usePresetEmoji();
  const { queue } = snapshot;
  const listening = snapshot.listeners.some((person) => person.sub === me.sub);
  const moderator = me.isAdmin || snapshot.station.owner?.sub === me.sub;
  const error = remove.error ?? upvote.error;
  return (
    <section aria-labelledby="queue-heading" className="flex flex-col gap-3 rounded-xl bg-layer-1 p-4 @xl/page:p-5">
      <div className="flex items-baseline justify-between gap-2">
        <h2 id="queue-heading" className="text-16 font-semibold">
          Up next
        </h2>
        {queue.length > 0 && (
          <span className="text-14 text-secondary">
            {queue.length} · {queueLength(queue)}
          </span>
        )}
      </div>
      {queue.length === 0 ? (
        <p className="text-14 text-secondary">Empty. Add a song.</p>
      ) : (
        <ol className="-mx-2 flex flex-col gap-0.5">
          {queue.map((track) => {
            const mine = track.requested_by.sub === me.sub;
            const voted = track.upvoters.includes(me.sub);
            return (
              <li
                key={track.id}
                data-mine={mine || undefined}
                className={cn(
                  "flex items-center gap-2 rounded-lg px-2 py-1.5 transition-colors hover:bg-layer-2/60",
                  mine && "bg-layer-2/40",
                )}
              >
                <Hint label={mine ? "Your song" : !listening && !voted ? "Join the room to vote" : undefined}>
                  {/* A disabled button gets no pointer events, so the hint sits on a wrapper. */}
                  <span className="inline-flex">
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={mine || (!listening && !voted) || upvote.isPending}
                      onClick={() => upvote.mutate({ trackId: track.id, on: !voted })}
                      aria-pressed={voted}
                      aria-label={`Upvote ${track.title}, ${track.upvotes} ${track.upvotes === 1 ? "vote" : "votes"}`}
                      className={cn(
                        "flex h-auto w-9 flex-col gap-0 px-0 py-0.5 tabular-nums",
                        voted && "text-accent-primary",
                      )}
                    >
                      <ChevronUp />
                      <span className="text-12">{track.upvotes}</span>
                    </Button>
                  </span>
                </Hint>
                <Thumb
                  url={track.thumbnail_url}
                  emoji={emojiOf(track.preset_id)}
                  live={track.live}
                  className="size-10"
                />
                <span className="min-w-0 flex-1 text-14">
                  <span className="block truncate font-medium">{track.title}</span>
                  <span className="flex items-center gap-1.5 truncate text-12 text-secondary">
                    <PersonLink sub={track.requested_by.sub} name={track.requested_by.name} />
                    {track.live ? <LiveBadge /> : <span>· {lengthLabel(track)}</span>}
                  </span>
                </span>
                {(moderator || mine) && (
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    disabled={remove.isPending}
                    onClick={() => remove.mutate(track.id)}
                    aria-label={`Remove ${track.title}`}
                  >
                    <X />
                  </Button>
                )}
              </li>
            );
          })}
        </ol>
      )}
      {error && (
        <p className="text-14 text-danger-primary" role="status">
          {apiErrorCopy(error)}
        </p>
      )}
    </section>
  );
}
