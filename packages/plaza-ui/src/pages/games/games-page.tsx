import type { GameCard, GameId } from "@plaza/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Flame } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import { useGames } from "../../hooks/use-games";
import { useMe } from "../../hooks/use-me";
import { fetchAnswers, saveAnswers } from "../../lib/games-api";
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
    <li className="flex flex-col gap-3 rounded-xl border bg-layer-1 p-4 sm:p-5">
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

/** Admins edit Kata Pipa's answers here. The list is a spoiler, so it stays closed until asked for. */
function AnswersEditor() {
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<string | null>(null);
  const answers = useQuery({ queryKey: ["kata-pipa-answers"], queryFn: fetchAnswers, enabled: open });
  const save = useMutation({
    mutationFn: (words: string[]) => saveAnswers(words),
    onSuccess: (data) => {
      client.setQueryData(["kata-pipa-answers"], data);
      setDraft(null);
    },
  });
  const text = draft ?? answers.data?.words.join(" ") ?? "";
  const words = text.split(/[\s,]+/).filter(Boolean);

  return (
    <details
      className="rounded-xl border bg-layer-1 p-4 sm:p-5"
      onToggle={(event) => setOpen((event.target as HTMLDetailsElement).open)}
    >
      <summary className="cursor-pointer py-2.5 text-14 font-semibold sm:py-1">
        Kata Pipa answers (admin, spoilers)
      </summary>
      <div className="mt-4 flex flex-col gap-3">
        <p className="text-12 text-secondary">
          Five-letter words, at least 30. Applies from tomorrow.
          {answers.data && !answers.data.custom && " Using the built-in list."}
        </p>
        <label className="sr-only" htmlFor="kata-pipa-answers">
          Answer words
        </label>
        <textarea
          id="kata-pipa-answers"
          value={text}
          onChange={(event) => setDraft(event.target.value)}
          rows={6}
          spellCheck={false}
          className="w-full rounded-lg border bg-surface-1 p-3 font-mono text-14 uppercase outline-none max-sm:text-16 focus-visible:ring-3 focus-visible:ring-accent-strong/50"
        />
        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={() => save.mutate(words)} disabled={save.isPending || draft === null}>
            Save {words.length} words
          </Button>
          <span className="text-13 text-secondary" role="status">
            {save.isError ? "Not saved. Needs 30+ five-letter words." : ""}
            {save.isSuccess && draft === null ? "Saved." : ""}
          </span>
        </div>
      </div>
    </details>
  );
}

export function GamesPage() {
  const games = useGames();
  const me = useMe();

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
      {me.data?.role === "admin" && <AnswersEditor />}
    </section>
  );
}
