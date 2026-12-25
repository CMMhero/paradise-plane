import { useCallback, useEffect, useState } from "react";
import {
  describeGuess,
  KataPipaBoard,
  KataPipaKeyboard,
  letterMarks,
  revealMs,
} from "../../components/games/kata-pipa";
import { GamePageFrame } from "../../components/games/game-page-frame";
import { ResultDialog } from "../../components/games/result-dialog";
import { useReveal } from "../../components/games/use-reveal";
import { useLater } from "../../components/games/use-later";
import { Button } from "../../components/ui/button";
import { useReducedMotion } from "../../standby/hooks";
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
  const ended = today?.status === "won" || today?.status === "lost";
  const [cheering, setCheering] = useState<number | null>(null);
  const reduced = useReducedMotion();
  const later = useLater();
  // Until the new row's tiles lie still nothing else tells the result: not the keys, not the end.
  const turnMs = reduced || !today ? 0 : revealMs(today.word_length);
  const turning = useReveal(today?.date, today?.guesses.length ?? 0, turnMs, (row) => {
    if (today?.status === "won") setCheering(row);
    if (ended) later(() => setResultOpen(true), today?.status === "won" ? 800 : 500);
  });
  const over = ended && turning === null;
  const playable = Boolean(today) && !ended && !move.isPending;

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
        if (current.length < today.word_length) return refuse("Needs five letters");
        move.mutate(
          { date: today.date, move: { guess: current } },
          {
            onSuccess: (next) => {
              setCurrent("");
              if (next.today.game !== "kata-pipa") return;
              const last = next.today.guesses.at(-1);
              if (last) setAnnouncement(describeGuess(last));
            },
            onError: (failure) => {
              refuse(
                failure instanceof GameMoveError ? refusalText(failure, "Guess not accepted") : "Could not reach Plaza",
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
      game="kata-pipa"
      title="Kata Pipa"
      number={today?.number}
      error={error}
      onRetry={() => void refetch()}
    >
      {today && (
        <div className="flex flex-col items-center gap-4">
          <div className="relative flex w-full justify-center">
            <p
              role="status"
              className={
                notice
                  ? "absolute -top-2 z-10 rounded-md bg-inverse px-3 py-1.5 text-13 font-medium text-inverse shadow-raised-200"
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
            sending={move.isPending}
            turning={turning}
            cheering={cheering}
          />
          {over ? (
            <div className="flex flex-col items-center gap-2 text-center">
              <p className="text-13">
                {today.status === "won" ? "Solved. " : "Not this time. "}
                The word was <strong className="tracking-wide">{today.answer}</strong>.
              </p>
              <Button onClick={() => setResultOpen(true)}>See result and share</Button>
            </div>
          ) : (
            <KataPipaKeyboard
              marks={letterMarks(turning === null ? today.guesses : today.guesses.slice(0, turning))}
              disabled={!playable}
              onKey={onKey}
            />
          )}
          {card && today.share && (
            <ResultDialog
              open={resultOpen}
              won={today.status === "won"}
              onOpenChange={setResultOpen}
              title={today.status === "won" ? `Solved in ${today.guesses.length}` : "Out of guesses"}
              summary={`The word was ${today.answer}.`}
              share={today.share}
              stats={card.stats}
              game="kata-pipa"
              card={card}
              highlight={today.won_label ?? undefined}
            />
          )}
        </div>
      )}
    </GamePageFrame>
  );
}
