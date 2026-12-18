import type { RadioSnapshot } from "@plaza/contracts";
import { X } from "lucide-react";
import { Button } from "../../components/ui/button";
import { apiErrorCopy, clock, queueLength } from "./radio-format";
import { Thumb } from "./thumb";
import { useRemoveTrack } from "./use-radio";

type Props = { snapshot: RadioSnapshot; me: { sub: string; isAdmin: boolean } };

/** Up next, in play order. People remove their own songs; admins remove any. */
export function QueueList({ snapshot, me }: Props) {
  const remove = useRemoveTrack(snapshot.station.id);
  const { queue } = snapshot;
  return (
    <section aria-labelledby="queue-heading" className="flex flex-col gap-3 rounded-xl border bg-layer-1 p-5">
      <div className="flex items-baseline justify-between gap-2">
        <h2 id="queue-heading" className="text-16 font-semibold">
          Up next
        </h2>
        {queue.length > 0 && (
          <span className="text-14 text-secondary">
            {queue.length} {queue.length === 1 ? "song" : "songs"} · {queueLength(queue)}
          </span>
        )}
      </div>
      {queue.length === 0 ? (
        <p className="text-14 text-secondary">The queue is empty.</p>
      ) : (
        <ol className="flex flex-col gap-3">
          {queue.map((track, index) => (
            <li key={track.id} className="flex items-center gap-3">
              <span className="w-5 text-right text-14 text-secondary tabular-nums">{index + 1}</span>
              <Thumb url={track.thumbnail_url} className="size-10" />
              <span className="min-w-0 flex-1 text-14">
                <span className="block truncate font-medium">{track.title}</span>
                <span className="block truncate text-12 text-secondary">
                  {track.requested_by.name} · {clock(track.duration_s)}
                </span>
              </span>
              {(me.isAdmin || track.requested_by.sub === me.sub) && (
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
          ))}
        </ol>
      )}
      {remove.isError && (
        <p className="text-14 text-danger-primary" role="status">
          {apiErrorCopy(remove.error)}
        </p>
      )}
    </section>
  );
}
