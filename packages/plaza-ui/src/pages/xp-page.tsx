import { CLASS_FLOORS, FLANGE_CLASSES, type ReviewItem, type XpEvent, type XpMe } from "@plaza/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check } from "lucide-react";
import { Button } from "../components/ui/button";
import { Card, Section } from "../components/ui/card";
import { useMe } from "../hooks/use-me";
import { cn } from "../lib/utils";
import { describeGrant, factorsText, fetchReviewList, fetchXpMe, postReview, SIZE } from "../lib/xp";

const SEASON_FORMAT = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
const DAY_FORMAT = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "Asia/Jakarta" });

const seasonName = (season: string) => SEASON_FORMAT.format(new Date(`${season}-01T00:00:00Z`));

function SeasonCard({ xp }: { xp: XpMe }) {
  const toNext = xp.next ? xp.next.at - xp.season_xp : 0;
  return (
    <Card aria-labelledby="season-heading">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2
            id="season-heading"
            className="text-13 font-medium text-secondary"
            title="A season is one calendar month. The next one starts you one class below where you finished."
          >
            Season {seasonName(xp.season)}
          </h2>
          <p className="text-24 font-semibold tracking-tight tabular-nums">
            {xp.season_xp.toLocaleString("en-US")} <span className="text-14 font-medium text-secondary">XP</span>
          </p>
        </div>
        <p className="rounded-full bg-accent-primary/10 px-2.5 py-0.5 text-13 font-semibold text-accent-primary">
          Class {xp.flange_class}
        </p>
      </div>
      <div
        className="mt-4 h-2.5 overflow-hidden rounded-full bg-layer-2"
        role="progressbar"
        aria-label="Progress to the next class"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(xp.progress * 100)}
      >
        <div
          className="h-full rounded-full bg-accent-primary transition-[width]"
          style={{ width: `${xp.progress * 100}%` }}
        />
      </div>
      <p className="mt-2 text-13 text-secondary">
        {xp.next ? `${toNext.toLocaleString("en-US")} XP to class ${xp.next.flange_class}` : "Top class"}
        {xp.carried > 0 && ` · ${xp.carried.toLocaleString("en-US")} XP carried over`}
      </p>
    </Card>
  );
}

function ClassLadder({ current }: { current: XpMe["flange_class"] }) {
  return (
    <Section title="Flange classes">
      <ol className="grid grid-cols-3 gap-2 sm:grid-cols-6">
        {FLANGE_CLASSES.map((flange, index) => {
          const reached = flange <= current;
          return (
            <li
              key={flange}
              aria-current={flange === current ? "step" : undefined}
              className={cn(
                "flex flex-col items-center gap-0.5 rounded-lg border px-2 py-3 text-center",
                reached ? "border-accent-strong/40 bg-accent-primary/5" : "bg-surface-1",
                flange === current && "ring-2 ring-accent-strong",
              )}
            >
              <span className={cn("text-18 font-semibold tabular-nums", reached && "text-accent-primary")}>
                {flange}
              </span>
              <span className="text-12 text-secondary tabular-nums">
                {CLASS_FLOORS[index]!.toLocaleString("en-US")} XP
              </span>
            </li>
          );
        })}
      </ol>
    </Section>
  );
}

function GrantRow({ event }: { event: XpEvent }) {
  const counted = event.kind !== "capped";
  return (
    <li className="flex items-start justify-between gap-4 py-3">
      <div className="flex min-w-0 flex-col gap-0.5">
        <p className="truncate text-13 font-medium">
          <span className="text-secondary">{event.reason.issue_ref}</span> {event.reason.issue_name}
        </p>
        <p className="text-13 text-secondary">{describeGrant(event)}</p>
        <p className="text-12 text-secondary">
          {DAY_FORMAT.format(new Date(event.occurred_at))} · {factorsText(event.reason)}
        </p>
      </div>
      <span
        className={cn(
          "shrink-0 text-14 font-semibold tabular-nums",
          !counted ? "text-secondary line-through" : event.xp > 0 ? "text-accent-primary" : "text-secondary",
        )}
      >
        {counted ? `+${event.xp}` : event.xp}
      </span>
    </li>
  );
}

function RecentGrants({ events }: { events: XpEvent[] }) {
  return (
    <Section title="Recent XP">
      {events.length === 0 ? (
        <p className="text-13 text-secondary">Nothing yet.</p>
      ) : (
        <ul className="-my-1 divide-y">
          {events.map((event, index) => (
            <GrantRow key={`${event.kind}-${event.reason.issue_ref}-${index}`} event={event} />
          ))}
        </ul>
      )}
    </Section>
  );
}

function ReviewRow({ item }: { item: ReviewItem }) {
  const queryClient = useQueryClient();
  const decide = useMutation({
    mutationFn: (decision: "confirm" | "keep") => postReview(item.issue_id, decision),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["xp"] }),
  });
  return (
    <li className="flex flex-col gap-3 py-4 sm:flex-row sm:items-start sm:justify-between">
      <div className="flex min-w-0 flex-col gap-1">
        <p className="text-13 font-medium">
          <span className="text-secondary">{item.issue_ref}</span> {item.issue_name}
          {!item.has_lead && (
            <span className="ml-2 inline-flex rounded-full border border-warning-strong/40 bg-warning-subtle/10 px-2 py-0.5 align-middle text-12 font-medium text-warning-primary dark:text-warning-primary">
              No lead in Plaza
            </span>
          )}
        </p>
        <p className="text-13">
          {item.estimate ? `Estimate ${item.estimate.label} (${SIZE[item.estimate.weight]})` : "No estimate"}, AI says{" "}
          {SIZE[item.ai.weight]}. Counted as {SIZE[item.paid_weight]} for now.
        </p>
        <p className="text-13 text-secondary">AI: "{item.ai.reason}"</p>
        <p className="text-12 text-secondary">
          {item.recipients.map((person) => person.name).join(", ") || "Nobody earned"} ·{" "}
          {DAY_FORMAT.format(new Date(item.earned_at))}
        </p>
        {decide.isError && <p className="text-13 text-danger-primary">That did not save. Try again.</p>}
      </div>
      <div className="flex shrink-0 flex-wrap gap-2">
        <Button size="sm" disabled={decide.isPending} onClick={() => decide.mutate("confirm")}>
          <Check aria-hidden /> {item.proposed_weight > item.paid_weight ? "Raise" : "Lower"} to{" "}
          {SIZE[item.proposed_weight]}
        </Button>
        <Button size="sm" variant="outline" disabled={decide.isPending} onClick={() => decide.mutate("keep")}>
          Keep {SIZE[item.paid_weight]}
        </Button>
      </div>
    </li>
  );
}

/** Shown to admins, and to leads while an item from their department waits. */
function ReviewSection({ admin }: { admin: boolean }) {
  const list = useQuery({ queryKey: ["xp", "review"], queryFn: fetchReviewList });
  if (!admin && !list.data?.length) return null;
  return (
    <Section title="Weights to review">
      <p className="-mt-1 text-12 text-secondary">
        Raising pays the difference to everyone who earned. Lowering takes it back.
      </p>
      {list.isPending && <p className="text-13 text-secondary">Loading…</p>}
      {list.isError && <p className="text-13 text-danger-primary">Could not load the review list.</p>}
      {list.data?.length === 0 && <p className="text-13 text-secondary">Nothing to review.</p>}
      {list.data && list.data.length > 0 && (
        <ul className="-my-1 divide-y">
          {list.data.map((item) => (
            <ReviewRow key={item.issue_id} item={item} />
          ))}
        </ul>
      )}
    </Section>
  );
}

export function XpPage() {
  const me = useMe();
  const xp = useQuery({ queryKey: ["xp", "me"], queryFn: fetchXpMe });

  return (
    <div className="flex flex-col gap-4">
      {xp.isPending && <div className="h-40 animate-pulse rounded-xl border bg-layer-1" aria-label="Loading" />}
      {xp.isError && (
        <Card>
          <p className="text-13 text-danger-primary">Could not load your XP.</p>
          <Button className="mt-3" variant="outline" size="sm" onClick={() => void xp.refetch()}>
            Try again
          </Button>
        </Card>
      )}
      {xp.data && (
        <>
          <SeasonCard xp={xp.data} />
          <ClassLadder current={xp.data.flange_class} />
          <RecentGrants events={xp.data.recent} />
        </>
      )}
      {me.data && <ReviewSection admin={me.data.role === "admin"} />}
    </div>
  );
}
