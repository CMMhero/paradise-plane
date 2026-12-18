import type { GameCard, GameId } from "@plaza/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Flame } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { Button } from "../../components/ui/button";
import { useGames } from "../../hooks/use-games";
import { useMe } from "../../hooks/use-me";
import { fetchAnswers, saveAnswers } from "../../lib/games-api";
import { usePlazaLocation } from "../../plaza-context";

const ABOUT: Record<GameId, { title: string; emoji: string; blurb: string; path: string }> = {
  "kata-pipa": {
    title: "Kata Pipa",
    emoji: "🔤",
    blurb: "Guess the five-letter word in six tries.",
    path: "/games/kata-pipa",
  },
  "sambung-pipa": {
    title: "Sambung Pipa",
    emoji: "🛢️",
    blurb: "Turn the pieces until water reaches the valve.",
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
    <li className="flex flex-col gap-4 rounded-xl border bg-layer-1 p-5">
      <div className="flex items-start gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-accent-primary/10 text-24" aria-hidden>
          {about.emoji}
        </span>
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 className="font-semibold">
            {about.title} <span className="text-secondary tabular-nums">#{card.today.number}</span>
          </h2>
          <p className="text-14 text-secondary">{about.blurb}</p>
        </div>
      </div>
      <p className="text-14 font-medium">{statusLine(card)}</p>
      <div className="mt-auto flex items-center justify-between gap-3">
        <span className="flex items-center gap-1.5 text-14 text-secondary">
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
      className="rounded-xl border bg-layer-1 p-5"
      onToggle={(event) => setOpen((event.target as HTMLDetailsElement).open)}
    >
      <summary className="cursor-pointer text-14 font-semibold">Kata Pipa answers (admin, contains spoilers)</summary>
      <div className="mt-4 flex flex-col gap-3">
        <p className="text-14 text-secondary">
          Five-letter words, separated by spaces or commas. At least 30. Today's puzzle never changes; new answers apply
          from the next day.
          {answers.data && !answers.data.custom && " The built-in list is in use."}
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
          className="w-full rounded-lg border bg-surface-1 p-3 font-mono text-14 uppercase outline-none focus-visible:ring-3 focus-visible:ring-accent-strong/50"
        />
        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={() => save.mutate(words)} disabled={save.isPending || draft === null}>
            Save {words.length} words
          </Button>
          <span className="text-14 text-secondary" role="status">
            {save.isError ? "Not saved. Check every word has five letters, and there are at least 30." : ""}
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
    <section className="flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-24 font-semibold tracking-tight">Games</h1>
        <p className="text-secondary">
          One puzzle a day, the same for everyone, new at 00:00 WIB. Games have their own streak and never count toward
          XP or your work streak.
        </p>
      </header>
      {games.error ? (
        <div className="flex flex-col items-start gap-3 rounded-xl border bg-layer-1 p-5">
          <p className="text-14">Today's games didn't load.</p>
          <Button variant="outline" onClick={() => void games.refetch()}>
            Try again
          </Button>
        </div>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2" aria-busy={games.isPending}>
          {games.data?.games.map((card) => (
            <GameTile key={card.today.game} card={card} />
          ))}
        </ul>
      )}
      {me.data?.role === "admin" && <AnswersEditor />}
    </section>
  );
}
