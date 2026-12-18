import type { EventDetail, EventStandings } from "@plaza/contracts";
import { ArrowLeft, Pencil } from "lucide-react";
import { useState } from "react";
import { Link, useParams } from "react-router";
import { Button } from "../../components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../components/ui/tabs";
import { useMe } from "../../hooks/use-me";
import { usePlazaLocation } from "../../plaza-context";
import { ApiError } from "../common/http";
import { eventErrorText } from "./api";
import { EventEditor } from "./event-editor";
import { audienceText, describeScoring, groupName, timeline, TYPE_INFO, windowText } from "./format";
import { StandingsTable } from "./standings-table";
import { StatusBadge } from "./status-badge";
import { useCancelEvent, useEvent, useStandings } from "./use-events";
import { useNow } from "./use-now";

function Header({ event, now, admin }: { event: EventDetail; now: Date; admin: boolean }) {
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cancel = useCancelEvent(event.id);
  const open = event.status === "scheduled" || event.status === "live" || event.status === "finalizing";
  const canEdit = event.status === "scheduled" || event.status === "live";
  return (
    <header className="flex flex-col gap-3">
      <div className="flex flex-wrap items-start gap-4">
        <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-accent-primary/10 text-24" aria-hidden>
          {event.emoji}
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h1 className="flex flex-wrap items-center gap-2 text-24 font-semibold tracking-tight">
            {event.title}
            <StatusBadge status={event.status} />
          </h1>
          <p className="text-secondary">
            {TYPE_INFO[event.type].label} · {timeline(event, now)}
          </p>
          <p className="text-12 text-secondary">{windowText(event)}</p>
        </div>
        {admin && open && (
          <div className="flex gap-2">
            {canEdit && (
              <Button variant="outline" onClick={() => setEditing(true)}>
                <Pencil aria-hidden />
                Edit
              </Button>
            )}
            <Button
              variant="outline"
              disabled={cancel.isPending}
              onClick={() => {
                if (!window.confirm("Cancel this event? Nobody will receive its badge.")) return;
                setError(null);
                cancel.mutate(undefined, {
                  onError: (failure) => setError(eventErrorText(failure instanceof ApiError ? failure.code : null)),
                });
              }}
            >
              Cancel event
            </Button>
          </div>
        )}
      </div>
      {error && (
        <p role="alert" className="text-14 text-danger-primary">
          {error}
        </p>
      )}
      {event.description && <p className="max-w-prose text-14 whitespace-pre-line">{event.description}</p>}
      <dl className="grid gap-x-6 gap-y-1 text-14 sm:grid-cols-[auto_1fr]">
        <dt className="text-secondary">Who</dt>
        <dd>{audienceText(event.audience)}</dd>
        <dt className="text-secondary">Scoring</dt>
        <dd>{describeScoring(event)}</dd>
        {event.goals.length > 0 && (
          <>
            <dt className="text-secondary">Goals</dt>
            <dd>
              <ul className="list-disc pl-5">
                {event.goals.map((goal) => (
                  <li key={goal.key}>{goal.label}</li>
                ))}
              </ul>
            </dd>
          </>
        )}
        <dt className="text-secondary">Prize</dt>
        <dd>
          {event.reward
            ? `${event.reward.emoji} ${event.reward.name}: ${event.type === "theme_week" ? "for everyone who reaches every goal" : "gold, silver and bronze for first, second and third"}`
            : "No badge"}
        </dd>
      </dl>
      {editing && <EventEditor event={event} onClose={() => setEditing(false)} />}
    </header>
  );
}

function Standings({ event, standings }: { event: EventDetail; standings: EventStandings }) {
  return (
    <div className="flex flex-col gap-3">
      <p className="text-12 text-secondary">
        {standings.frozen ? "Final result. " : "Updates every 30 seconds. "}
        {standings.metric}. {standings.participants} {standings.participants === 1 ? "person" : "people"} in the
        audience. Equal scores go to whoever got there first; people still level share a place and its medal.
      </p>
      <Tabs defaultValue="people">
        <TabsList aria-label="Standings">
          <TabsTrigger value="people">People</TabsTrigger>
          <TabsTrigger value="groups">{groupName(event.group_by)}</TabsTrigger>
        </TabsList>
        <TabsContent value="people">
          <StandingsTable
            entries={standings.people}
            me={standings.me}
            caption="People standings"
            empty="Nobody has a result yet."
            goals={event.goals}
          />
        </TabsContent>
        <TabsContent value="groups">
          <StandingsTable
            entries={standings.groups}
            me={null}
            caption={`${groupName(event.group_by)} standings`}
            empty="No results yet."
            goals={[]}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}

export function EventPage() {
  const { id = "" } = useParams();
  const { href } = usePlazaLocation();
  const event = useEvent(id);
  const standings = useStandings(id);
  const me = useMe();
  const now = useNow();
  return (
    <section className="flex flex-col gap-6">
      <Link to={href("/events")} className="inline-flex items-center gap-1 text-14 text-secondary hover:text-primary">
        <ArrowLeft className="size-4" aria-hidden />
        All events
      </Link>
      {event.isError ? (
        <p className="text-14 text-secondary">
          {event.error instanceof ApiError && event.error.status === 404
            ? "This event does not exist, or it is not for you."
            : "The event did not load."}
        </p>
      ) : !event.data ? (
        <p className="text-14 text-secondary" role="status">
          Loading…
        </p>
      ) : (
        <>
          <Header event={event.data} now={now} admin={me.data?.role === "admin"} />
          {event.data.status === "scheduled" ? (
            <p className="rounded-xl border bg-layer-1 p-5 text-14 text-secondary">
              Standings appear once the event starts.
            </p>
          ) : standings.data ? (
            <Standings event={event.data} standings={standings.data} />
          ) : (
            <p className="text-14 text-secondary" role="status">
              {standings.isError ? "Standings did not load." : "Loading standings…"}
            </p>
          )}
        </>
      )}
    </section>
  );
}
