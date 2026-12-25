import type { BoardDivision, BoardPerson, QuarterId, QuarterInfo, SeasonTrophy } from "@plaza/contracts";
import { Trophy } from "lucide-react";
import type { CSSProperties } from "react";
import { Badge } from "../../../components/ui/badge";
import { PeopleStyles, PersonName as StyledPersonName, PersonTitle } from "../../../components/cosmetics";
import { OpenProfile } from "../../../features/profiles/profile-popup";
import { CrownMark } from "../../../components/achievements/crown-mark";
import { PersonAvatar } from "../../../components/person-avatar";
import { cn } from "../../../lib/utils";
import { podiumFrom, seasonLabel, seasonStatus } from "../api";
import { MovementBadge } from "./movement";
import { MEDAL, medalOf } from "./rank-chip";
import { SeasonPicker } from "./season-picker";
import "./season-podium.css";

/** What the viewer holds, as one line: `2 gold, 1 bronze, 1 division`. Empty when there is none. */
export function trophySummary(trophies: readonly SeasonTrophy[]): string {
  const counts = ([1, 2, 3] as const).flatMap((place) => {
    const n = trophies.filter((t) => t.kind === "person" && t.place === place).length;
    return n > 0 ? [`${n} ${MEDAL[place].name}`] : [];
  });
  const divisions = trophies.filter((t) => t.kind === "division").length;
  return (divisions > 0 ? [...counts, `${divisions} division`] : counts).join(", ");
}

/** Step height and avatar size per podium slot, first place tallest. */
const SLOT = [
  { order: "order-2", step: "h-24 @xl/page:h-28", avatar: 64 },
  { order: "order-1", step: "h-16 @xl/page:h-20", avatar: 52 },
  { order: "order-3", step: "h-12 @xl/page:h-14", avatar: 52 },
] as const;

function PodiumSpot({ person, slot }: { person: BoardPerson | undefined; slot: 0 | 1 | 2 }) {
  const { order, step, avatar } = SLOT[slot];
  const medal = medalOf(person?.rank ?? slot + 1) ?? MEDAL[1];
  // Third place comes up first, first place last.
  const tint = { "--medal": medal.hex, "--lb-turn": 2 - slot } as CSSProperties;
  return (
    <li className={cn("lb-spot flex min-w-0 flex-col items-center justify-end", order)} style={tint}>
      {person ? (
        <OpenProfile
          sub={person.sub}
          name={person.name}
          className="flex w-full min-w-0 flex-col items-center gap-1.5 rounded-xl px-1 pt-2 pb-2 text-center outline-none hover:bg-layer-2/60 focus-visible:ring-2 focus-visible:ring-accent-strong/60"
        >
          <span className="relative">
            <PersonAvatar name={person.name} url={person.avatar_url} size={avatar} sub={person.sub} />
            {slot === 0 && <CrownMark className="absolute -top-3.5 left-1/2 h-4.5 w-6 -translate-x-1/2" />}
          </span>
          <span className="w-full truncate text-13 font-semibold @xl/page:text-14">
            <StyledPersonName sub={person.sub}>{person.name}</StyledPersonName>
          </span>
          <PersonTitle sub={person.sub} className="w-full" />
          <span className="text-12 text-secondary tabular-nums">{person.xp.toLocaleString("en-US")} XP</span>
          <span className="flex items-center gap-1">
            {person.is_me && <Badge className="font-regular">You</Badge>}
            <MovementBadge movement={person.movement} className="min-w-0 justify-center" />
          </span>
        </OpenProfile>
      ) : (
        <span className="flex flex-col items-center gap-1.5 pb-2 text-12 text-secondary">
          <span
            aria-hidden
            className="flex items-center justify-center rounded-full border-2 border-dashed border-subtle"
            style={{ width: avatar, height: avatar }}
          />
          Open spot
        </span>
      )}
      <span
        aria-hidden
        className={cn(
          "lb-step flex w-full items-start justify-center rounded-t-xl pt-1.5 text-20 font-bold tabular-nums",
          "bg-[linear-gradient(180deg,var(--medal),color-mix(in_oklab,var(--medal)_35%,transparent))] text-[#2b2108]",
          step,
        )}
      >
        {person?.rank ?? slot + 1}
      </span>
    </li>
  );
}

function TopDivision({ entry }: { entry: BoardDivision }) {
  return (
    <div className="flex items-center gap-3 rounded-xl bg-layer-2/60 px-3 py-2.5">
      <span aria-hidden className="text-24 leading-none">
        {entry.division.emoji}
      </span>
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="text-12 font-semibold tracking-wide text-secondary uppercase">Top division</span>
        <span className="flex min-w-0 items-center gap-2">
          <span className="truncate text-14 font-semibold">{entry.division.nama}</span>
          {entry.is_mine && <Badge className="font-regular">Yours</Badge>}
        </span>
      </div>
      <span className="flex shrink-0 flex-col items-end leading-tight">
        <span className="text-14 font-semibold tabular-nums">
          {entry.score.toLocaleString("en-US", { maximumFractionDigits: 1 })}
        </span>
        <span className="text-12 text-secondary">XP each</span>
      </span>
    </div>
  );
}

/**
 * The page's hero: the season being viewed with its live countdown (or that it is final), the
 * season picker, and that season's podium read from its board: the top three people and the top
 * division. For the running season this is the live standing; a closed season shows its final
 * one. The viewer's trophy shelf sits under it.
 */
export function SeasonPodium({
  season,
  people,
  division,
  trophies,
  now,
  onSeason,
}: {
  season: QuarterInfo;
  people: readonly BoardPerson[];
  /** The season's first-ranked division, if any. */
  division: BoardDivision | undefined;
  trophies: readonly SeasonTrophy[];
  now: Date;
  onSeason: (id: QuarterId) => void;
}) {
  const top = podiumFrom(people);
  const status = seasonStatus(season, now);
  const summary = trophySummary(trophies);
  return (
    <section
      aria-labelledby="leaderboard-season"
      className="flex flex-col gap-4 overflow-hidden rounded-xl bg-layer-1 bg-[radial-gradient(120%_80%_at_50%_0%,color-mix(in_oklab,var(--bg-accent-primary)_14%,transparent),transparent_70%)] p-4 @xl/page:p-5"
    >
      <div className="flex flex-col gap-3 @xl/page:flex-row @xl/page:items-start @xl/page:justify-between">
        <div className="flex min-w-0 flex-col gap-1">
          <h2 id="leaderboard-season" className="flex items-center gap-2 text-18 font-semibold">
            <Trophy className="size-5 shrink-0 text-accent-primary" aria-hidden />
            <span className="truncate">{seasonLabel(season.id)}</span>
          </h2>
          <p className="flex items-center gap-2 text-13 text-secondary">
            {status.live ? (
              <>
                <span className="relative flex size-2">
                  <span className="absolute inline-flex size-full animate-ping rounded-full bg-success-primary opacity-60 motion-reduce:animate-none" />
                  <span className="relative inline-flex size-2 rounded-full bg-success-primary" />
                </span>
                <span>
                  <span className="font-medium text-primary">Live</span> · {status.text}
                </span>
              </>
            ) : (
              status.text
            )}
          </p>
        </div>
        <SeasonPicker season={season} onChange={onSeason} />
      </div>

      {top.length === 0 ? (
        <p className="rounded-xl bg-layer-2/60 px-3 py-6 text-center text-13 text-secondary">
          {status.live
            ? "Nobody has earned XP yet this season. The first finished task takes gold."
            : "Nobody earned XP that season."}
        </p>
      ) : (
        <PeopleStyles subs={top.map((person) => person.sub)}>
          <ol
            aria-label={status.live ? "Top three people right now" : "Top three people"}
            className="mx-auto grid w-full max-w-xl grid-cols-3 items-end gap-2 @xl/page:gap-4"
          >
            <PodiumSpot person={top[0]} slot={0} />
            <PodiumSpot person={top[1]} slot={1} />
            <PodiumSpot person={top[2]} slot={2} />
          </ol>
        </PeopleStyles>
      )}

      {division && <TopDivision entry={division} />}

      {summary && <p className="text-13 text-secondary">Your trophies: {summary}.</p>}
      {status.live && (
        <p className="text-12 text-secondary">
          Standings move as work is finished. The top three and the top division win trophies when the season ends.
        </p>
      )}
    </section>
  );
}
