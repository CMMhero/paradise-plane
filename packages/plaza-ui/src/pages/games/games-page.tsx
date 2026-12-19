import type { GameCard, GameId } from "@plaza/contracts";
import { Flame } from "lucide-react";
import { Link } from "react-router";
import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import { useGames } from "../../hooks/use-games";
import { usePlazaLocation } from "../../plaza-context";

const ABOUT: Record<GameId, { title: string; emoji: string; blurb: string; path: string }> = {
  "kata-pipa": {
    title: "Kata Pipa",
    emoji: "🔤",
    blurb: "Guess the word in six tries.",
    path: "/games/kata-pipa",
  },
  "sambung-pipa": {
    title: "Sambung Pipa",
    emoji: "🛢️",
    blurb: "Connect the tank to the valve.",
    path: "/games/sambung-pipa",
  },
};

function statusLine({ today }: GameCard): string {
  if (today.status === "new") {
    return today.game === "sambung-pipa" ? `Not played · ${today.size} × ${today.size} grid` : "Not played";
  }
  if (today.status === "playing") {
    return today.game === "kata-pipa" ? `In progress · ${today.guesses.length} of 6 guesses` : "In progress";
  }
  if (today.status === "lost") return "Out of guesses";
  return today.game === "kata-pipa"
    ? `Solved in ${today.guesses.length}`
    : `Connected in ${today.taps?.length ?? 0} turns (par ${today.par})`;
}

function GameTile({ card }: { card: GameCard }) {
  const { href } = usePlazaLocation();
  const about = ABOUT[card.today.game];
  const done = card.today.status === "won" || card.today.status === "lost";
  return (
    <li className="flex flex-col gap-3 rounded-xl bg-layer-1 p-4 sm:p-5">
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
      <p className="text-13 font-medium">{statusLine(card)}</p>
      <div className="mt-auto flex items-center justify-between gap-3">
        <span className="flex items-center gap-1.5 text-13 text-secondary">
          <Flame className="size-4 text-accent-primary" aria-hidden />
          {card.stats.current_streak}-day streak
        </span>
        <Button asChild variant={done ? "outline" : "default"}>
          <Link to={href(about.path)}>
            {done ? "See result" : card.today.status === "playing" ? "Continue" : "Play"}
          </Link>
        </Button>
      </div>
    </li>
  );
}

export function GamesPage() {
  const games = useGames();

  return (
    <section className="flex flex-col gap-4">
      {games.error ? (
        <Card className="flex flex-col items-start gap-3">
          <p className="text-13">Didn't load.</p>
          <Button variant="outline" onClick={() => void games.refetch()}>
            Try again
          </Button>
        </Card>
      ) : (
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2" aria-busy={games.isPending}>
          {games.data?.games.map((card) => (
            <GameTile key={card.today.game} card={card} />
          ))}
        </ul>
      )}
    </section>
  );
}
