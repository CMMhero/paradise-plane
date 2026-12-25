import type { GameCard, GameId, SapDailyCard } from "@plaza/contracts";
import { Check, Flame } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router";
import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import { Skeleton } from "../../components/ui/skeleton";
import { useItemPacks } from "../../lib/packs-api";
import { GameIcon, type IconGame } from "../../components/games/game-icon";
import { GameXpIntro, gamePayText } from "../../components/games/game-xp";
import { useFeatures } from "../../hooks/use-features";
import { useGames } from "../../hooks/use-games";
import { useSapDaily } from "../../hooks/use-sap-lab";
import { usePlazaLocation } from "../../plaza-context";

const ABOUT: Record<GameId, { name: string; blurb: string }> = {
  "kata-pipa": { name: "Kata Pipa", blurb: "Guess the word in six tries." },
  "sambung-pipa": { name: "Sambung Pipa", blurb: "Connect the tank to the valve." },
  "group-up": { name: "Group Up", blurb: "Find four groups of four." },
  "spec-match": { name: "Spec Match", blurb: "Translate customers' inquiries into item lines." },
  "rack-run": { name: "Rack Run", blurb: "Send the forklift: every load to its right bin." },
  "fitting-fit": { name: "Fitting Fit", blurb: "Drag twelve parts into the right bins." },
  "whats-that-part": { name: "What's That Part?", blurb: "Name five parts from a glimpse of each." },
  "pipe-sort": { name: "Pipe Sort", blurb: "Read twelve pipes and rack them right." },
};

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

function statusLine({ today }: GameCard): string {
  switch (today.game) {
    case "kata-pipa":
      if (today.status === "new") return "Not played";
      if (today.status === "playing") return `In progress · ${today.guesses.length} of 6 guesses`;
      return today.status === "won" ? `Solved in ${today.guesses.length}` : "Out of guesses";
    case "sambung-pipa":
      if (today.status === "new") return `Not played · ${today.size} × ${today.size} grid`;
      if (today.status === "playing") return "In progress";
      return `Connected in ${today.taps?.length ?? 0} turns (par ${today.par})`;
    case "group-up": {
      const theme = today.theme === "industry" ? "Industry day" : "Everyday words";
      if (today.status === "new") return `Not played · ${theme}`;
      if (today.status === "playing") return `In progress · ${today.solved.length} of 4 groups`;
      return today.status === "won" ? `Solved · ${plural(today.mistakes, "mistake")}` : "Out of mistakes";
    }
    case "spec-match":
      if (today.status === "new") return "Not played";
      if (today.status === "playing")
        return `In progress · ${today.inquiries.filter((inquiry) => inquiry.line !== null).length} of ${today.inquiry_total} inquiries`;
      if (today.old_rules) return "Finished";
      return today.slips === 0 ? "No slips" : plural(today.slips, "slip");
    case "whats-that-part":
      if (today.status === "new") return "Not played";
      if (today.status === "playing") return `In progress · ${today.rounds.filter((r) => r.over).length} of 5 parts`;
      return `${today.points} of 20 points`;
    case "fitting-fit":
    case "pipe-sort":
      if (today.status === "new") return `Not played · ${today.scheme.title}`;
      if (today.status === "playing") {
        return `In progress · ${today.items.filter((item) => item.placed).length} of ${today.items.length} sorted`;
      }
      return today.status === "won" ? `Sorted · ${plural(today.mistakes.length, "mistake")}` : "Out of mistakes";
    case "rack-run":
      if (today.status === "new") return `Not played · ${today.loads.length} loads`;
      if (today.status === "playing")
        return `In progress · ${today.loads.filter((load) => load.placed).length} of ${today.loads.length} loads`;
      return today.status === "won" ? `Put away · ${plural(today.mistakes.length, "mistake")}` : "Out of mistakes";
  }
}

type TileProps = {
  icon: IconGame;
  name: string;
  number: number;
  blurb: string;
  status: string;
  /** What a finished play paid. */
  paid: string | null;
  streak: number;
  state: "new" | "playing" | "done";
  to: string;
};

function GameTile({ icon, name, number, blurb, status, paid, streak, state, to }: TileProps) {
  const { href } = usePlazaLocation();
  const done = state === "done";
  return (
    <li className="pz-gametile relative flex flex-col gap-3 rounded-xl bg-layer-1 p-4 hover:bg-layer-1-hover @xl/page:p-5">
      <div className="flex items-start gap-3">
        <span className="relative shrink-0">
          <GameIcon game={icon} className="size-14" />
          {done && (
            <span
              className="absolute -right-1.5 -bottom-1.5 grid size-5 place-items-center rounded-full bg-success-primary text-white"
              aria-hidden
            >
              <Check className="size-3.5" strokeWidth={3} />
            </span>
          )}
        </span>
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 className="text-14 font-semibold">
            {name} <span className="text-secondary tabular-nums">#{number}</span>
          </h2>
          <p className="text-13 text-secondary">{blurb}</p>
        </div>
      </div>
      <div className="flex flex-col gap-0.5">
        {/* "Solved in 3" is already in "Solved in 3: 5 XP". */}
        {!paid?.startsWith(status) && <p className="text-13 font-medium">{status}</p>}
        {paid && <p className="text-13 text-accent-primary tabular-nums">{paid}</p>}
      </div>
      <div className="mt-auto flex items-center justify-between gap-3">
        <span className="flex items-center gap-1.5 text-13 text-secondary">
          <Flame className="size-4 text-accent-primary" aria-hidden />
          {streak}-day streak
        </span>
        <Button asChild variant={done ? "outline" : "default"}>
          {/* The whole tile is the link's target; the button is only where it shows. */}
          <Link to={href(to)} className="after:absolute after:inset-0 after:rounded-xl">
            {done ? "See result" : state === "playing" ? "Continue" : "Play"}
          </Link>
        </Button>
      </div>
    </li>
  );
}

function DailyGameTile({ card }: { card: GameCard }) {
  const { game, number, status } = card.today;
  return (
    <GameTile
      icon={game}
      {...ABOUT[game]}
      number={number}
      status={statusLine(card)}
      paid={gamePayText(card)}
      streak={card.stats.current_streak}
      state={status === "won" || status === "lost" ? "done" : status}
      to={`/games/${game}`}
    />
  );
}

/** The Daily SAP keeps its own rules: every day is finished, none is lost, and it pays no XP. */
function SapTile({ card }: { card: SapDailyCard }) {
  const answered = card.items.filter((entry) => entry.result).length;
  return (
    <GameTile
      icon="daily-sap"
      name="Daily SAP"
      number={card.number}
      blurb="Four short SAP questions, about 3 minutes."
      status={
        card.status === "done"
          ? `Finished · ${card.score ?? 0} of ${card.items.length} right`
          : card.status === "playing"
            ? `In progress · ${answered} of ${card.items.length} answered`
            : "Not played"
      }
      paid={card.status === "done" ? "Counts for your work-day streak" : null}
      streak={card.stats.current_streak}
      state={card.status}
      to="/sap-lab/daily"
    />
  );
}

const GAMES = Object.keys(ABOUT).length;

/** A game's tile before it is here: the same rows at the same size, so nothing moves when it comes. */
const TileShape = () => (
  <li className="flex flex-col gap-3 rounded-xl bg-layer-1 p-4 @xl/page:p-5">
    <div className="flex items-start gap-3">
      <Skeleton className="size-14 rounded-xl" />
      <div className="flex flex-1 flex-col gap-2 pt-1">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-3.5 w-44 max-w-full" />
      </div>
    </div>
    <Skeleton className="h-4 w-24" />
    <div className="mt-auto flex items-center justify-between gap-3">
      <Skeleton className="h-4 w-24" />
      <Skeleton className="h-8 w-14 max-sm:h-10" />
    </div>
  </li>
);

const Failed = ({ onRetry }: { onRetry: () => void }) => (
  <Card className="flex flex-col items-start gap-3">
    <p className="text-13">Didn't load.</p>
    <Button variant="outline" onClick={onRetry}>
      Try again
    </Button>
  </Card>
);

const LIST = "grid grid-cols-1 gap-3 @xl/page:grid-cols-2";

function DailyGames({ children }: { children: ReactNode }) {
  const games = useGames();
  if (games.error)
    return (
      <>
        <Failed onRetry={() => void games.refetch()} />
        <ul className={LIST}>{children}</ul>
      </>
    );
  return (
    <ul className={LIST} aria-busy={games.isPending}>
      {games.isPending && Array.from({ length: GAMES }, (_, i) => <TileShape key={i} />)}
      {games.data?.games.map((card) => (
        <DailyGameTile key={card.today.game} card={card} />
      ))}
      {children}
    </ul>
  );
}

function DailySap() {
  const daily = useSapDaily();
  if (daily.error)
    return (
      <li>
        <Failed onRetry={() => void daily.refetch()} />
      </li>
    );
  return daily.data ? <SapTile card={daily.data} /> : <TileShape />;
}

/** Everything to play today: the daily games and the Daily SAP, each while its switch is on. */
export function GamesPage() {
  const features = useFeatures();
  const packs = useItemPacks();
  const sap = features.isOn("sap-lab") && <DailySap />;

  return (
    <section className="flex flex-col gap-4">
      {features.isOn("games") ? (
        <>
          <GameXpIntro rates={packs.data?.coins.rates} />
          <DailyGames>{sap}</DailyGames>
        </>
      ) : (
        <ul className={LIST}>{sap}</ul>
      )}
    </section>
  );
}
