import type { EventSummary } from "@plaza/contracts";
import { PartyPopper, Plus } from "lucide-react";
import { useState } from "react";
import { Button } from "../../components/ui/button";
import { useMe } from "../../hooks/use-me";
import { EventCard } from "./event-card";
import { EventEditor } from "./event-editor";
import { useEvents } from "./use-events";
import { useNow } from "./use-now";

function Section({ title, empty, events, now }: { title: string; empty: string; events: EventSummary[]; now: Date }) {
  return (
    <section className="flex flex-col gap-3" aria-label={title}>
      <h2 className="text-14 font-semibold">{title}</h2>
      {events.length === 0 ? (
        <p className="text-14 text-secondary">{empty}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {events.map((event) => (
            <EventCard key={event.id} event={event} now={now} />
          ))}
        </ul>
      )}
    </section>
  );
}

export function EventsPage() {
  const events = useEvents();
  const me = useMe();
  const now = useNow();
  const [creating, setCreating] = useState(false);
  const all = events.data ?? [];
  const live = all.filter((e) => e.status === "live" || e.status === "finalizing");
  const upcoming = all.filter((e) => e.status === "scheduled").sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  const past = all.filter((e) => e.status === "final" || e.status === "cancelled");

  return (
    <section className="flex flex-col gap-6">
      <header className="flex flex-wrap items-start gap-4">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-accent-primary/10 text-accent-primary">
          <PartyPopper className="size-5" aria-hidden />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h1 className="text-24 font-semibold tracking-tight">Events</h1>
          <p className="text-secondary">
            Short competitions and challenges. Prizes are badges, never money. Times are Jakarta time.
          </p>
        </div>
        {me.data?.role === "admin" && (
          <Button onClick={() => setCreating(true)}>
            <Plus aria-hidden />
            New event
          </Button>
        )}
      </header>

      {events.isError ? (
        <div className="flex items-center gap-3">
          <p className="text-14 text-secondary">Events did not load.</p>
          <Button variant="outline" onClick={() => void events.refetch()}>
            Try again
          </Button>
        </div>
      ) : !events.data ? (
        <p className="text-14 text-secondary" role="status">
          Loading events…
        </p>
      ) : (
        <>
          <Section title="Live now" empty="Nothing is running right now." events={live} now={now} />
          <Section title="Coming up" empty="No events are scheduled." events={upcoming} now={now} />
          <Section title="Past" empty="No past events yet." events={past} now={now} />
        </>
      )}

      {creating && <EventEditor onClose={() => setCreating(false)} />}
    </section>
  );
}
