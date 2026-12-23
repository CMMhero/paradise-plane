import { SPEC_FIELDS, SpecGuess } from "@plaza/contracts";
import { useEffect, useState } from "react";
import { GamePageFrame } from "../../components/games/game-page-frame";
import { ResultDialog } from "../../components/games/result-dialog";
import { AnswerCard, ClueCard, ClueKey, GuessBuilder, GuessRows, specSummary } from "../../components/games/spec-match";
import { Button } from "../../components/ui/button";
import { useGame, useGameMove } from "../../hooks/use-games";
import { refusalText } from "../../lib/games-api";

export function SpecMatchPage() {
  const { card, error, refetch } = useGame("spec-match");
  const move = useGameMove("spec-match");
  const today = card?.today;
  const [draft, setDraft] = useState<Partial<SpecGuess>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [resultOpen, setResultOpen] = useState(false);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 3000);
    return () => clearTimeout(timer);
  }, [notice]);

  const over = today?.status === "won" || today?.status === "lost";
  const complete = SpecGuess.safeParse(draft);
  const repeat =
    complete.success &&
    (today?.guesses ?? []).some((guess) => SPEC_FIELDS.every((field) => guess.spec[field] === complete.data[field]));

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!today || !complete.success || repeat || move.isPending) return;
    move.mutate(
      { date: today.date, move: complete.data },
      {
        onSuccess: (next) => {
          if (next.today.status === "won" || next.today.status === "lost") setResultOpen(true);
          else setNotice(`Guess ${next.today.game === "spec-match" ? next.today.guesses.length : ""} checked`);
        },
        onError: (failure) => setNotice(refusalText(failure, "Could not reach Plaza")),
      },
    );
  }

  const tries = today?.guesses.length ?? 0;

  return (
    <GamePageFrame title="Spec Match" number={today?.number} error={error} onRetry={() => void refetch()}>
      {today && (
        <div className="mx-auto flex w-full max-w-lg flex-col gap-4">
          <p className="text-13 text-secondary">
            Work out the exact item the customer wants.{" "}
            {over ? "" : `${today.max_tries - tries} of ${today.max_tries} tries left.`}
          </p>
          <ClueCard today={today} />
          <GuessRows guesses={today.guesses} />
          {over ? (
            <div className="flex flex-col gap-3">
              {today.answer && <AnswerCard spec={today.answer} />}
              <p className="text-13">
                {today.status === "won" ? `Matched in ${tries}.` : "Out of tries."} New enquiry tomorrow.
              </p>
              <Button className="self-start" onClick={() => setResultOpen(true)}>
                See result and share
              </Button>
            </div>
          ) : (
            <form className="flex flex-col gap-3 rounded-xl bg-layer-1 p-4" onSubmit={submit} aria-label="Your guess">
              <GuessBuilder draft={draft} disabled={move.isPending} onChange={setDraft} />
              <div className="flex flex-wrap items-center gap-3">
                <Button type="submit" disabled={!complete.success || repeat || move.isPending}>
                  Check guess {tries + 1}
                </Button>
                <span className="text-13 text-secondary" role="status">
                  {repeat ? "You already tried that one." : (notice ?? "")}
                </span>
              </div>
            </form>
          )}
          <ClueKey />
          {card && today.share && today.answer && (
            <ResultDialog
              open={resultOpen}
              onOpenChange={setResultOpen}
              title={today.status === "won" ? `Matched in ${tries}` : "Out of tries"}
              summary={`The item: ${specSummary(today.answer)}.`}
              share={today.share}
              stats={card.stats}
              game="spec-match"
              card={card}
              highlight={today.won_label ?? undefined}
            />
          )}
        </div>
      )}
    </GamePageFrame>
  );
}
