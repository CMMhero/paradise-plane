import { CLASS_FLOORS, FLANGE_CLASSES, type ReviewItem, type XpEvent, type XpMe } from "@plaza/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Sparkles } from "lucide-react";
import { Button } from "../components/ui/button";
import { useMe } from "../hooks/use-me";
import { cn } from "../lib/utils";
import { describeGrant, factorsText, fetchReviewList, fetchXpMe, postReview, SIZE } from "../lib/xp";

const SEASON_FORMAT = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
const DAY_FORMAT = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "Asia/Jakarta" });

const seasonName = (season: string) => SEASON_FORMAT.format(new Date(`${season}-01T00:00:00Z`));

function SeasonCard({ xp }: { xp: XpMe }) {
  const toNext = xp.next ? xp.next.at - xp.season_xp : 0;
  return (
    <section className="rounded-xl border bg-layer-1 p-5" aria-labelledby="season-heading">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 id="season-heading" className="text-14 font-medium text-secondary">
            Season {seasonName(xp.season)}
          </h2>
          <p className="text-[1.875rem] font-semibold tracking-tight tabular-nums">
            {xp.season_xp.toLocaleString("en-US")} <span className="text-16 font-medium text-secondary">XP</span>
          </p>
        </div>
        <p className="rounded-full bg-accent-primary/10 px-3 py-1 text-14 font-semibold text-accent-primary">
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
      <p className="mt-2 text-14 text-secondary">
        {xp.next
          ? `${toNext.toLocaleString("en-US")} XP to class ${xp.next.flange_class}`
          : "Top class. Keep it until the season ends."}
        {xp.carried > 0 && ` · ${xp.carried.toLocaleString("en-US")} XP carried from last season`}
      </p>
    </section>
  );
}

function ClassLadder({ current }: { current: XpMe["flange_class"] }) {
  return (
    <section className="rounded-xl border bg-layer-1 p-5" aria-labelledby="ladder-heading">
      <h2 id="ladder-heading" className="text-14 font-semibold">
        Flange classes
      </h2>
      <ol className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-6">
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
      <p className="mt-3 text-12 text-secondary">
        A season is one calendar month. A new season starts you at the floor of one class below where you finished.
      </p>
    </section>
  );
}

function GrantRow({ event }: { event: XpEvent }) {
  const counted = event.kind !== "capped";
  return (
    <li className="flex items-start justify-between gap-4 py-3">
      <div className="flex min-w-0 flex-col gap-0.5">
        <p className="truncate text-14 font-medium">
          <span className="text-secondary">{event.reason.issue_ref}</span> {event.reason.issue_name}
        </p>
        <p className="text-14 text-secondary">{describeGrant(event)}</p>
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
    <section className="rounded-xl border bg-layer-1 p-5" aria-labelledby="recent-heading">
      <h2 id="recent-heading" className="text-14 font-semibold">
        Recent XP
      </h2>
      {events.length === 0 ? (
        <p className="mt-3 text-14 text-secondary">
          Finish a work item in Space and its XP shows up here within a minute.
        </p>
      ) : (
        <ul className="mt-1 divide-y">
          {events.map((event, index) => (
            <GrantRow key={`${event.kind}-${event.reason.issue_ref}-${index}`} event={event} />
          ))}
        </ul>
      )}
    </section>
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
        <p className="text-14 font-medium">
          <span className="text-secondary">{item.issue_ref}</span> {item.issue_name}
          {!item.has_lead && (
            <span className="ml-2 inline-flex rounded-full border border-warning-strong/40 bg-warning-subtle/10 px-2 py-0.5 align-middle text-12 font-medium text-warning-primary dark:text-warning-primary">
              No lead in Plaza
            </span>
          )}
        </p>
        <p className="text-14">
          {item.estimate ? `Estimate ${item.estimate.label} (${SIZE[item.estimate.weight]})` : "No estimate"}, AI says{" "}
          {SIZE[item.ai.weight]}. Counted as {SIZE[item.paid_weight]} for now.
        </p>
        <p className="text-14 text-secondary">AI: "{item.ai.reason}"</p>
        <p className="text-12 text-secondary">
          {item.recipients.map((person) => person.name).join(", ") || "Nobody earned"} ·{" "}
          {DAY_FORMAT.format(new Date(item.earned_at))}
        </p>
        {decide.isError && <p className="text-14 text-danger-primary">That did not save. Try again.</p>}
      </div>
      <div className="flex shrink-0 gap-2">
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
    <section className="rounded-xl border bg-layer-1 p-5" aria-labelledby="review-heading">
      <h2 id="review-heading" className="text-14 font-semibold">
        Weights to review
      </h2>
      <p className="mt-1 text-14 text-secondary">
        The estimate and the AI are two or more sizes apart, or the AI alone sized the work above M. Raising pays the
        difference to everyone who earned; lowering takes it back. Items that pay you are decided by someone else.
      </p>
      {list.isPending && <p className="mt-3 text-14 text-secondary">Loading…</p>}
      {list.isError && <p className="mt-3 text-14 text-danger-primary">Could not load the review list.</p>}
      {list.data?.length === 0 && <p className="mt-3 text-14 text-secondary">Nothing to review.</p>}
      {list.data && list.data.length > 0 && (
        <ul className="mt-1 divide-y">
          {list.data.map((item) => (
            <ReviewRow key={item.issue_id} item={item} />
          ))}
        </ul>
      )}
    </section>
  );
}

export function XpPage() {
  const me = useMe();
  const xp = useQuery({ queryKey: ["xp", "me"], queryFn: fetchXpMe });

  return (
    <section className="flex flex-col gap-6">
      <header className="flex items-start gap-4">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-accent-primary/10 text-accent-primary">
          <Sparkles className="size-5" aria-hidden />
        </span>
        <div className="flex flex-col gap-1">
          <h1 className="text-24 font-semibold tracking-tight">XP</h1>
          <p className="text-secondary">
            Finished work earns XP by its size, priority and timeliness. Sizes are checked by AI.
          </p>
        </div>
      </header>

      {xp.isPending && <div className="h-40 animate-pulse rounded-xl border bg-layer-1" aria-label="Loading" />}
      {xp.isError && (
        <div className="rounded-xl border bg-layer-1 p-5">
          <p className="text-14 text-danger-primary">Could not load your XP.</p>
          <Button className="mt-3" variant="outline" size="sm" onClick={() => void xp.refetch()}>
            Try again
          </Button>
        </div>
      )}
      {xp.data && (
        <>
          <SeasonCard xp={xp.data} />
          <ClassLadder current={xp.data.flange_class} />
          <RecentGrants events={xp.data.recent} />
        </>
      )}
      {me.data && <ReviewSection admin={me.data.role === "admin"} />}
    </section>
  );
}
