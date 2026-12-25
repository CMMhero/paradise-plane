import type { GameCard, GameId } from "@plaza/contracts";
import { Flame } from "lucide-react";
import { Link } from "react-router";
import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import { useItemPacks } from "../../lib/packs-api";
import { GameXpIntro, gamePayText } from "../../components/games/game-xp";
import { useGames } from "../../hooks/use-games";
import { usePlazaLocation } from "../../plaza-context";

const ABOUT: Record<GameId, { title: string; emoji: string; blurb: string }> = {
  "kata-pipa": { title: "Kata Pipa", emoji: "🔤", blurb: "Guess the word in six tries." },
  "sambung-pipa": { title: "Sambung Pipa", emoji: "🛢️", blurb: "Connect the tank to the valve." },
  "group-up": { title: "Group Up", emoji: "🧩", blurb: "Find four groups of four." },
  "spec-match": { title: "Spec Match", emoji: "📐", blurb: "Work out the item a customer wants." },
  "rack-run": { title: "Rack Run", emoji: "🚜", blurb: "Send the forklift: every load to its right bin." },
  "fitting-fit": { title: "Fitting Fit", emoji: "🗂️", blurb: "Drag twelve parts into the right bins." },
  "whats-that-part": { title: "What's That Part?", emoji: "🔎", blurb: "Name five parts from a glimpse of each." },
  "pipe-sort": { title: "Pipe Sort", emoji: "🪵", blurb: "Read twelve pipes and rack them right." },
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
      if (today.status === "playing") return `In progress · ${today.guesses.length} of 6 tries`;
      return today.status === "won" ? `Matched in ${today.guesses.length}` : "Out of tries";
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

function GameTile({ card }: { card: GameCard }) {
  const { href } = usePlazaLocation();
  const about = ABOUT[card.today.game];
  const status = statusLine(card);
  const paid = gamePayText(card);
  const done = card.today.status === "won" || card.today.status === "lost";
  return (
    <li className="flex flex-col gap-3 rounded-xl bg-layer-1 p-4 @xl/page:p-5">
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent-primary/10 text-20" aria-hidden>
          {about.emoji}
        </span>
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 className="text-14 font-semibold">
            {about.title} <span className="text-secondary tabular-nums">#{card.today.number}</span>
          </h2>
          <p className="text-13 text-secondary">{about.blurb}</p>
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
          {card.stats.current_streak}-day streak
        </span>
        <Button asChild variant={done ? "outline" : "default"}>
          <Link to={href(`/games/${card.today.game}`)}>
            {done ? "See result" : card.today.status === "playing" ? "Continue" : "Play"}
          </Link>
        </Button>
      </div>
    </li>
  );
}

export function GamesPage() {
  const games = useGames();
  const packs = useItemPacks();

  return (
    <section className="flex flex-col gap-4">
      <GameXpIntro rates={packs.data?.coins.rates} />
      {games.error ? (
        <Card className="flex flex-col items-start gap-3">
          <p className="text-13">Didn't load.</p>
          <Button variant="outline" onClick={() => void games.refetch()}>
            Try again
          </Button>
        </Card>
      ) : (
        <ul className="grid grid-cols-1 gap-3 @xl/page:grid-cols-2" aria-busy={games.isPending}>
          {games.data?.games.map((card) => (
            <GameTile key={card.today.game} card={card} />
          ))}
        </ul>
      )}
    </section>
  );
}
