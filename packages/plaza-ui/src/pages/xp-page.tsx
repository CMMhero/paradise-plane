import { Fragment, useState } from "react";
import {
  CLASS_FLOORS,
  FLANGE_CLASSES,
  type LevelXp,
  type WeekItemXp,
  type PackXp,
  type ReviewItem,
  type XpEvent,
  type XpHeldItem,
  type XpMe,
} from "@plaza/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Ban,
  CalendarCheck,
  Check,
  CircleCheck,
  Hourglass,
  Package,
  Scale,
  Sparkles,
  type LucideIcon,
} from "lucide-react";
import { OpenPacksCta } from "../components/cards/open-packs-cta";
import { Button } from "../components/ui/button";
import { Badge } from "../components/ui/badge";
import { Card, Section } from "../components/ui/card";
import { Progress } from "../components/ui/progress";
import { Hint } from "../components/ui/tooltip";
import { useMe } from "../hooks/use-me";
import { EffortCard } from "./xp-effort-card";
import { NextRewards } from "./xp-next-rewards";
import { XpRulesGuide } from "./xp-rules-guide";
import { cn } from "../lib/utils";
import {
  describeItem,
  factorsText,
  fetchReviewList,
  fetchXpMe,
  groupRecentGrants,
  HOLD_TEXT,
  levelParts,
  postReview,
  SIZE,
  toNextLevel,
  ZERO_TEXT,
} from "../lib/xp";
import { LoadingBlocks } from "../components/ui/load-state";
import { PersonLink } from "../features/profiles/profile-popup";

const SEASON_FORMAT = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
const DAY_FORMAT = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "Asia/Jakarta" });

/** `2026-Q4` reads "Q4 2026"; a legacy `2026-12` reads "December 2026". */
const seasonName = (season: string) => {
  const quarter = /^(\d{4})-Q([1-4])$/.exec(season);
  return quarter ? `Q${quarter[2]} ${quarter[1]}` : SEASON_FORMAT.format(new Date(`${season}-01T00:00:00Z`));
};

/** The Plaza level of one year: work, achievement, game and pack XP together. XP restarts on 1 January; cosmetics keep the peak level. */
export function LevelCard({ level, peakLevel, sub }: { level: LevelXp; peakLevel?: number; sub?: string }) {
  const parts = levelParts(level);
  return (
    <Card aria-labelledby="level-heading">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <Hint label="Level XP is work XP plus what achievements and daily games paid this year. It starts again on 1 January.">
            <h2 id="level-heading" className="text-13 font-medium text-secondary">
              {level.year} level
            </h2>
          </Hint>
          <p className="text-24 font-semibold tracking-tight tabular-nums">
            {level.total.toLocaleString("en-US")} <span className="text-14 font-medium text-secondary">level XP</span>
          </p>
        </div>
        <p className="rounded-full bg-accent-primary/10 px-2.5 py-0.5 text-13 font-semibold text-accent-primary">
          Level {level.level}
        </p>
      </div>
      <Progress
        className="ui-fill mt-4 h-2.5"
        aria-label="Progress to the next level"
        value={Math.round(level.progress * 100)}
        max={100}
      />
      <p className="mt-2 text-13 text-secondary">{toNextLevel(level)}</p>
      {sub && level.games_paid !== undefined && <NextRewards level={level} sub={sub} />}
      <dl
        className={cn(
          "mt-3 grid grid-cols-1 gap-2",
          {
            3: "min-[360px]:grid-cols-3",
            4: "min-[360px]:grid-cols-2 @xl/page:grid-cols-4",
            5: "min-[360px]:grid-cols-2 @xl/page:grid-cols-5",
          }[parts.length],
        )}
        aria-label={`Where your ${level.year} level XP came from`}
      >
        {parts.map((part) => (
          <div key={part.key} className="flex flex-col-reverse rounded-lg bg-layer-2/50 px-3 py-2">
            <dt className="text-12 text-secondary">{part.label}</dt>
            <dd className="text-14 font-semibold tabular-nums">{part.xp.toLocaleString("en-US")}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-12 text-secondary">
        {level.games_paid === undefined ? "" : "Half of your game XP counts toward your level. "}
        Level XP starts again on 1 January. Your look and unlocks stay: they follow your highest level
        {peakLevel === undefined ? "" : `, level ${peakLevel}`}.
      </p>
    </Card>
  );
}

function SeasonCard({ xp }: { xp: XpMe }) {
  const toNext = xp.next ? xp.next.at - xp.season_xp : 0;
  return (
    <Card aria-labelledby="season-heading">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <Hint label="A season is one calendar quarter of work XP only. The next one starts you one class below where you finished.">
            <h2 id="season-heading" className="text-13 font-medium text-secondary">
              Season {seasonName(xp.season)}
            </h2>
          </Hint>
          <p className="text-24 font-semibold tracking-tight tabular-nums">
            {xp.season_xp.toLocaleString("en-US")} <span className="text-14 font-medium text-secondary">XP</span>
          </p>
        </div>
        <p className="rounded-full bg-accent-primary/10 px-2.5 py-0.5 text-13 font-semibold text-accent-primary">
          Class {xp.flange_class}
        </p>
      </div>
      <Progress
        className="ui-fill mt-4 h-2.5"
        aria-label="Progress to the next class"
        value={Math.round(xp.progress * 100)}
        max={100}
      />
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
      <ol className="grid grid-cols-3 gap-2 @xl/page:grid-cols-6">
        {FLANGE_CLASSES.map((flange, index) => {
          const reached = flange <= current;
          return (
            <li
              key={flange}
              aria-current={flange === current ? "step" : undefined}
              className={cn(
                "flex flex-col items-center gap-0.5 rounded-lg px-2 py-3 text-center",
                reached ? "bg-accent-primary/10" : "bg-layer-2",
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

/** The chip at the start of a Recent XP row: what kind of grant it was. */
const GRANT_CHIP: Record<XpEvent["kind"], { icon: LucideIcon; tone: string; label: string }> = {
  issue: { icon: CircleCheck, tone: "bg-accent-primary/10 text-accent-primary", label: "Finished work" },
  weight_review: { icon: Scale, tone: "bg-warning-primary/10 text-warning-primary", label: "Size review" },
  event_bonus: { icon: Sparkles, tone: "bg-success-primary/10 text-success-primary", label: "Bonus" },
  capped: { icon: Ban, tone: "bg-layer-3 text-secondary", label: "Over the daily cap" },
};

/** One row of Recent XP: a kind chip, the item and why it paid what it paid, the amount on the right. No divider lines; rows stripe and highlight instead. */
export function GrantRow({ event, total }: { event: XpEvent; total?: number }) {
  const counted = event.kind !== "capped";
  const xp = total ?? event.xp;
  const { reason } = event;
  const chip = GRANT_CHIP[event.kind];
  const Icon = chip.icon;
  return (
    <li
      data-kind={event.kind}
      className="flex items-start gap-3 rounded-lg px-2 py-2.5 transition-colors even:bg-layer-2/40 hover:bg-layer-2/70 @xl/page:px-3"
    >
      <span className={cn("mt-0.5 grid size-8 shrink-0 place-items-center rounded-full", chip.tone)}>
        <Icon className="size-4" aria-hidden />
        <span className="sr-only">{chip.label}</span>
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="truncate text-13 font-medium">
          <span className="text-secondary">{reason.issue_ref}</span> {reason.issue_name}
        </p>
        {!reason.rules && (
          <p className="text-13 text-secondary">
            Size {SIZE[reason.weight]} · {factorsText(reason)}
          </p>
        )}
        <p className="text-13 text-secondary">{describeItem(event)}</p>
        <p className="text-12 text-tertiary">
          {DAY_FORMAT.format(new Date(event.occurred_at))} ·{" "}
          {event.counts_this_season ? "Counts toward this season" : "Not in this season's XP"}
        </p>
      </div>
      <span
        className={cn(
          "mt-1 shrink-0 text-right text-14 font-semibold tabular-nums",
          !counted ? "text-secondary line-through" : xp > 0 ? "text-accent-primary" : "text-secondary",
        )}
      >
        {counted ? `${xp > 0 ? "+" : ""}${xp} XP` : `${xp} XP`}
      </span>
    </li>
  );
}

/** Finished items whose XP waits, with what each one needs. Hidden when nothing waits. */
export function HeldItems({ items }: { items: readonly XpHeldItem[] }) {
  if (items.length === 0) return null;
  return (
    <Section title="Waiting XP">
      <p className="-mt-1 text-12 text-secondary">Not lost. Each item pays once it has what it needs.</p>
      <ul className="-mx-2 flex flex-col gap-0.5 @xl/page:-mx-3" aria-label="Waiting XP">
        {items.map((item) => (
          <li
            key={`${item.issue_ref}-${item.hold}`}
            className="flex items-start gap-3 rounded-lg px-2 py-2.5 transition-colors even:bg-layer-2/40 hover:bg-layer-2/70 @xl/page:px-3"
          >
            <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-full bg-warning-primary/10 text-warning-primary">
              <Hourglass className="size-4" aria-hidden />
            </span>
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <p className="truncate text-13 font-medium">
                <span className="text-secondary">{item.issue_ref}</span> {item.issue_name}
              </p>
              <p className="text-13 text-secondary">{HOLD_TEXT[item.hold]}</p>
              <p className="text-12 text-tertiary">{DAY_FORMAT.format(new Date(item.finished_at))}</p>
            </div>
            {item.xp !== null && (
              <span className="mt-1 shrink-0 text-14 font-semibold text-secondary tabular-nums">{item.xp} XP</span>
            )}
          </li>
        ))}
      </ul>
    </Section>
  );
}

/** XP that is no work item's own (a pack, the first items of a week), among the items it was earned between. */
function ExtraXpRow({
  kind,
  name,
  why,
  at,
  xp,
}: {
  kind: "pack" | "weekly";
  name: string;
  why: string;
  at: string;
  xp: number;
}) {
  const Icon = kind === "pack" ? Package : CalendarCheck;
  return (
    <li
      data-kind={kind}
      className="flex items-start gap-3 rounded-lg px-2 py-2.5 transition-colors even:bg-layer-2/40 hover:bg-layer-2/70 @xl/page:px-3"
    >
      <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-full bg-accent-primary/10 text-accent-primary">
        <Icon className="size-4" aria-hidden />
        <span className="sr-only">{kind === "pack" ? "Pack" : "First items of the week"}</span>
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="truncate text-13 font-medium">{name}</p>
        <p className="text-13 text-secondary">{why}</p>
        <p className="text-12 text-tertiary">{DAY_FORMAT.format(new Date(at))} · Counts toward your level only</p>
      </div>
      <span className="mt-1 shrink-0 text-14 font-semibold text-accent-primary tabular-nums">+{xp} XP</span>
    </li>
  );
}

/** The items that paid nothing, behind one quiet line. */
function ZeroItems({ zero }: { zero: NonNullable<XpMe["zero"]> }) {
  const [open, setOpen] = useState(false);
  if (zero.count === 0) return null;
  const more = zero.count - zero.items.length;
  return (
    <div className="mt-2 flex flex-col gap-1" data-testid="xp-zero">
      <Button
        variant="ghost"
        size="sm"
        className="self-start text-secondary max-sm:h-11"
        aria-expanded={open}
        onClick={() => setOpen((on) => !on)}
      >
        {zero.count} {zero.count === 1 ? "item" : "items"} paid 0 XP. {open ? "Hide" : "See why"}
      </Button>
      {open && (
        <ul className="flex flex-col gap-1.5 px-2 @xl/page:px-3" aria-label="Items that paid 0 XP">
          {zero.items.map((item, index) => (
            <li key={`${item.reason.issue_ref}-${index}`} className="flex flex-col text-12">
              <span className="truncate text-secondary">
                {item.reason.issue_ref} {item.reason.issue_name}
              </span>
              <span className="text-tertiary">
                {ZERO_TEXT[item.why]} · {DAY_FORMAT.format(new Date(item.occurred_at))}
              </span>
            </li>
          ))}
          {more > 0 && <li className="text-12 text-tertiary">And {more} older ones.</li>}
        </ul>
      )}
    </div>
  );
}

export function RecentGrants({
  events,
  packs = [],
  weekly = [],
  zero,
}: {
  events: XpEvent[];
  packs?: PackXp[];
  weekly?: WeekItemXp[];
  zero?: XpMe["zero"];
}) {
  const rows = [
    ...groupRecentGrants(events).map(({ event, total }, index) => ({
      at: event.occurred_at,
      row: <GrantRow key={`${event.kind}-${event.reason.issue_ref}-${index}`} event={event} total={total} />,
    })),
    ...packs.map(({ at, xp, pack }) => ({
      at,
      row: <ExtraXpRow key={`pack-${at}`} kind="pack" name={pack} why="Found while opening the pack" at={at} xp={xp} />,
    })),
    ...weekly.map(({ at, xp, n }) => ({
      at,
      row: (
        <ExtraXpRow
          key={`weekly-${at}-${n}`}
          kind="weekly"
          name={`${["First", "Second", "Third"][n - 1]} finished item of the week`}
          why="On top of what the item paid"
          at={at}
          xp={xp}
        />
      ),
    })),
  ];
  // Sorting is stable, so work items keep the server's order among themselves.
  if (packs.length + weekly.length > 0) rows.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  return (
    <Section title="Recent XP">
      {rows.length === 0 ? (
        <p className="text-13 text-secondary">Nothing yet.</p>
      ) : (
        <ul className="-mx-2 flex flex-col gap-0.5 @xl/page:-mx-3" aria-label="Recent XP">
          {rows.map(({ row }) => row)}
        </ul>
      )}
      {zero && <ZeroItems zero={zero} />}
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
    <li className="flex flex-col gap-3 rounded-lg px-2 py-3 transition-colors even:bg-layer-2/40 hover:bg-layer-2/70 @xl/page:flex-row @xl/page:items-start @xl/page:justify-between @xl/page:px-3">
      <div className="flex min-w-0 flex-col gap-1">
        <p className="text-13 font-medium">
          <span className="text-secondary">{item.issue_ref}</span> {item.issue_name}
          {!item.has_lead && (
            <Badge
              variant="outline"
              className="ml-2 border-transparent bg-warning-subtle align-middle text-warning-primary dark:text-warning-primary"
            >
              No lead in Plaza
            </Badge>
          )}
        </p>
        <p className="text-13">
          {item.estimate ? `Estimate ${item.estimate.label} (${SIZE[item.estimate.weight]})` : "No estimate"}, AI says{" "}
          {SIZE[item.ai.weight]}. Counted as {SIZE[item.paid_weight]} for now.
        </p>
        <p className="text-13 text-secondary">AI: "{item.ai.reason}"</p>
        <p className="text-12 text-secondary">
          {item.recipients.length === 0
            ? "Nobody earned"
            : item.recipients.map((person, index) => (
                <Fragment key={person.sub}>
                  {index > 0 && ", "}
                  <PersonLink sub={person.sub} name={person.name} />
                </Fragment>
              ))}{" "}
          · {DAY_FORMAT.format(new Date(item.earned_at))}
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
        <ul className="-mx-2 flex flex-col gap-0.5 @xl/page:-mx-3">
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
      {xp.isPending && <LoadingBlocks count={3} className="h-64" listClassName="gap-4" />}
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
          <LevelCard level={xp.data.level} peakLevel={xp.data.peak_level} sub={me.data?.sub} />
          <OpenPacksCta />
          {xp.data.effort && <EffortCard effort={xp.data.effort} />}
          <SeasonCard xp={xp.data} />
          <ClassLadder current={xp.data.flange_class} />
          <HeldItems items={xp.data.held ?? []} />
          <RecentGrants
            events={xp.data.recent}
            packs={xp.data.packs}
            weekly={xp.data.effort?.recent}
            zero={xp.data.zero}
          />
          {xp.data.effort && <XpRulesGuide />}
        </>
      )}
      {me.data && !xp.isPending && <ReviewSection admin={me.data.role === "admin"} />}
    </div>
  );
}
