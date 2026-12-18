import { useCallback, useEffect, useState } from "react";
import { describeGuess, KataPipaBoard, KataPipaKeyboard, letterMarks } from "../../components/games/kata-pipa";
import { GamePageFrame } from "../../components/games/game-page-frame";
import { ResultDialog } from "../../components/games/result-dialog";
import { Button } from "../../components/ui/button";
import { useGame, useGameMove } from "../../hooks/use-games";
import { GameMoveError, refusalText } from "../../lib/games-api";

const TEXT_FIELDS = "input, textarea, select, [contenteditable]:not([contenteditable=false])";
/** Elements that act on Enter themselves. */
const OWN_KEYS =
  "button, a[href], summary, [role=button], [role=link], [role=menuitem], [role=tab], [role=checkbox], [role=switch]";

export function KataPipaPage() {
  const { card, error, refetch } = useGame("kata-pipa");
  const move = useGameMove("kata-pipa");
  const [current, setCurrent] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const [shake, setShake] = useState(false);
  const [resultOpen, setResultOpen] = useState(false);

  const today = card?.today;
  const over = today?.status === "won" || today?.status === "lost";
  const playable = Boolean(today) && !over && !move.isPending;

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 2500);
    return () => clearTimeout(timer);
  }, [notice]);

  const refuse = useCallback((text: string) => {
    setNotice(text);
    setShake(true);
    setTimeout(() => setShake(false), 400);
  }, []);

  const onKey = useCallback(
    (key: string) => {
      if (!today || !playable) return;
      if (key === "Backspace") return setCurrent((typed) => typed.slice(0, -1));
      if (key === "Enter") {
        if (current.length < today.word_length) return refuse("Five letters, please");
        move.mutate(
          { date: today.date, move: { guess: current } },
          {
            onSuccess: (next) => {
              setCurrent("");
              const last = next.today.game === "kata-pipa" ? next.today.guesses.at(-1) : undefined;
              if (last) setAnnouncement(describeGuess(last));
              if (next.today.status === "won" || next.today.status === "lost") setResultOpen(true);
            },
            onError: (failure) => {
              refuse(
                failure instanceof GameMoveError
                  ? refusalText(failure, "That guess didn't go through")
                  : "Couldn't reach Plaza. Try again.",
              );
              if (failure instanceof GameMoveError && failure.code === "day_changed") setCurrent("");
            },
          },
        );
        return;
      }
      if (/^[A-Z]$/.test(key) && current.length < today.word_length) setCurrent((typed) => typed + key);
    },
    [today, playable, current, move, refuse],
  );

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented || !playable || resultOpen) return;
      const target = event.target instanceof Element ? event.target : null;
      if (target?.closest(TEXT_FIELDS)) return;
      if (event.key === "Backspace") {
        // Nothing else uses Backspace, so it works with an on-screen key focused too.
        event.preventDefault();
        onKey("Backspace");
      } else if (event.key === "Enter") {
        // A focused button or link keeps its own Enter, so the game takes it only from the page body.
        if (target?.closest(OWN_KEYS)) return;
        event.preventDefault();
        onKey("Enter");
      } else if (/^[a-zA-Z]$/.test(event.key)) {
        onKey(event.key.toUpperCase());
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onKey, playable, resultOpen]);

  return (
    <GamePageFrame
      title="Kata Pipa"
      number={today?.number}
      intro="Guess the five-letter word in six tries. Every tile carries a mark as well as a colour. ✓ (green) is the right letter in the right spot, ● (amber) is in the word but elsewhere, ✕ (grey) is not in the word. Words are in English and come from piping, the warehouse and the office, plus everyday ones."
      error={error}
      onRetry={() => void refetch()}
    >
      {today && (
        <div className="flex flex-col items-center gap-5">
          <div className="relative flex w-full justify-center">
            <p
              role="status"
              className={
                notice
                  ? "absolute -top-2 z-10 rounded-md bg-inverse px-3 py-1.5 text-14 font-medium text-inverse shadow-raised-200"
                  : "sr-only"
              }
            >
              {notice}
            </p>
            <p className="sr-only" aria-live="polite">
              {announcement}
            </p>
          </div>
          <KataPipaBoard
            guesses={today.guesses}
            current={over ? "" : current}
            maxGuesses={today.max_guesses}
            wordLength={today.word_length}
            shake={shake}
          />
          {over ? (
            <div className="flex flex-col items-center gap-2 text-center">
              <p className="text-14">
                {today.status === "won" ? "Solved. " : "Not this time. "}
                The word was <strong className="tracking-wide">{today.answer}</strong>.
              </p>
              <Button onClick={() => setResultOpen(true)}>See result and share</Button>
            </div>
          ) : (
            <KataPipaKeyboard marks={letterMarks(today.guesses)} disabled={!playable} onKey={onKey} />
          )}
          {card && today.share && (
            <ResultDialog
              open={resultOpen}
              onOpenChange={setResultOpen}
              title={today.status === "won" ? `Solved in ${today.guesses.length}` : "Out of guesses"}
              summary={`The word was ${today.answer}.`}
              share={today.share}
              stats={card.stats}
              highlight={today.won_label ?? undefined}
            />
          )}
        </div>
      )}
    </GamePageFrame>
  );
}
