import type { EventSummary } from "@plaza/contracts";
import { Link } from "react-router";
import { usePlazaLocation } from "../../plaza-context";
import { TYPE_INFO, timeline, windowText } from "./format";
import { StatusBadge } from "./status-badge";

export function EventCard({ event, now }: { event: EventSummary; now: Date }) {
  const { href } = usePlazaLocation();
  return (
    <li>
      <Link
        to={href(`/events/${event.id}`)}
        className="flex items-start gap-4 rounded-xl border bg-layer-1 px-4 py-3 text-14 hover:bg-layer-2 focus-visible:ring-3 focus-visible:ring-accent-strong/50 focus-visible:outline-none"
      >
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-accent-primary/10 text-24" aria-hidden>
          {event.emoji}
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="flex flex-wrap items-center gap-2">
            <span className="font-semibold break-words">{event.title}</span>
            <StatusBadge status={event.status} />
            {event.multiplier_pct > 100 && (
              <span className="rounded-full bg-warning-primary/10 px-2.5 py-0.5 text-12 font-medium text-warning-primary">
                {event.multiplier_pct / 100}x XP
              </span>
            )}
          </span>
          <span className="text-secondary">{TYPE_INFO[event.type].label}</span>
          <span className="text-12 text-secondary">
            {timeline(event, now)} · {windowText(event)}
          </span>
          {event.reward && (
            <span className="text-12 text-secondary">
              Badge: {event.reward.emoji} {event.reward.name}
            </span>
          )}
          {!event.joined && <span className="text-12 text-secondary">You are not in this event's audience.</span>}
        </div>
      </Link>
    </li>
  );
}
