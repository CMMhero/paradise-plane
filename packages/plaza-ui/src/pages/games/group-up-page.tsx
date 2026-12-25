import type { GroupUpResult, GroupUpToday } from "@plaza/contracts";
import { Shuffle } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { GamePageFrame } from "../../components/games/game-page-frame";
import { GroupUpGrid, MistakeDots, SolvedGroup } from "../../components/games/group-up";
import { ResultDialog } from "../../components/games/result-dialog";
import { useLater } from "../../components/games/use-later";
import { Button } from "../../components/ui/button";
import { useReducedMotion } from "../../standby/hooks";
import { useGame, useGameMove } from "../../hooks/use-games";
import { refusalText } from "../../lib/games-api";

const RESULT_TEXT: Record<GroupUpResult, string> = {
  correct: "Group found",
  one_away: "One away…",
  wrong: "Not a group",
};

/** How long four right tiles hop before their row takes them in. */
const HOP_MS = 520;

/** Fisher-Yates with `Math.random`: a local reshuffle of the tiles, which the server never sees. */
function shuffled<T>(items: readonly T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

export function GroupUpPage() {
  const { card, error, refetch } = useGame("group-up");
  const move = useGameMove("group-up");
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [order, setOrder] = useState<string[] | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [shake, setShake] = useState(false);
  // The board as it was when four tiles were sent: it stays up while they hop, then the row takes their place.
  const [held, setHeld] = useState<GroupUpToday | null>(null);
  const today = held ?? card?.today;
  const reduced = useReducedMotion();
  const later = useLater();
  const [resultOpen, setResultOpen] = useState(false);

  const over = today?.status === "won" || today?.status === "lost";
  const words = useMemo(() => {
    if (!today) return [];
    // A local shuffle keeps its order; solved words drop out of it.
    return order ? order.filter((word) => today.words.includes(word)) : today.words;
  }, [today, order]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 2500);
    return () => clearTimeout(timer);
  }, [notice]);

  function toggle(word: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(word)) next.delete(word);
      else if (next.size < 4) next.add(word);
      return next;
    });
  }

  function submit() {
    if (!today || selected.size !== 4 || move.isPending) return;
    setHeld(today);
    move.mutate(
      { date: today.date, move: { words: [...selected] } },
      {
        onSuccess: (next) => {
          const result = next.today.game === "group-up" ? next.today.guesses.at(-1)?.result : undefined;
          if (result) setNotice(RESULT_TEXT[result]);
          const ended = next.today.status === "won" || next.today.status === "lost";
          const settle = reduced ? 0 : result === "correct" ? HOP_MS : 400;
          if (result !== "correct") {
            setShake(true);
            // The dot goes out at once; only an ended board stays up for the shake.
            if (!ended) setHeld(null);
          }
          later(() => {
            setHeld(null);
            setShake(false);
            if (result === "correct" || ended) setSelected(new Set());
          }, settle);
          if (ended) later(() => setResultOpen(true), settle + (next.today.status === "won" ? 900 : 1100));
        },
        onError: (failure) => {
          setHeld(null);
          setNotice(refusalText(failure, "Could not reach Plaza"));
        },
      },
    );
  }

  const left = today ? today.max_mistakes - today.mistakes : 0;
  const groups = over ? (today?.groups ?? []) : (today?.solved ?? []);

  return (
    <GamePageFrame game="group-up" title="Group Up" number={today?.number} error={error} onRetry={() => void refetch()}>
      {today && (
        <div className="mx-auto flex w-full max-w-lg flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-13 text-secondary">
              {today.theme === "industry" ? "Industry day" : "Everyday words"} · find four groups of four
            </p>
            {!over && <MistakeDots left={left} max={today.max_mistakes} label="Mistakes left" />}
          </div>
          <div className="relative">
            <p
              role="status"
              className={
                notice
                  ? "absolute top-1/2 left-1/2 z-10 -translate-x-1/2 -translate-y-1/2 rounded-md bg-inverse px-3 py-1.5 text-13 font-medium text-inverse shadow-raised-200"
                  : "sr-only"
              }
            >
              {notice}
            </p>
            <div className="flex flex-col gap-1.5 @xl/page:gap-2">
              {groups.length > 0 && (
                <ol className="flex flex-col gap-1.5 @xl/page:gap-2" aria-label={over ? "All groups" : "Groups found"}>
                  {groups.map((group) => (
                    <SolvedGroup key={group.category} group={group} />
                  ))}
                </ol>
              )}
              {!over && (
                <GroupUpGrid
                  words={words}
                  selected={selected}
                  disabled={move.isPending || held !== null}
                  picked={move.isPending ? "sent" : shake ? "shake" : held ? "hop" : null}
                  onToggle={toggle}
                />
              )}
            </div>
          </div>
          {over ? (
            <div className="flex flex-col items-center gap-2 pt-1 text-center">
              <p className="text-13">
                {today.status === "won"
                  ? `Solved with ${today.mistakes === 0 ? "no mistakes" : `${today.mistakes} ${today.mistakes === 1 ? "mistake" : "mistakes"}`}.`
                  : "Out of mistakes. Here are the groups."}{" "}
                New puzzle tomorrow.
              </p>
              <Button onClick={() => setResultOpen(true)}>See result and share</Button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Button variant="outline" onClick={() => setOrder(shuffled(words))} disabled={move.isPending}>
                <Shuffle aria-hidden />
                Shuffle
              </Button>
              <Button
                variant="outline"
                onClick={() => setSelected(new Set())}
                disabled={selected.size === 0 || move.isPending}
              >
                Deselect all
              </Button>
              <Button onClick={submit} disabled={selected.size !== 4 || move.isPending || held !== null}>
                Submit {selected.size}/4
              </Button>
            </div>
          )}
          {card && today.share && (
            <ResultDialog
              open={resultOpen}
              won={today.status === "won"}
              onOpenChange={setResultOpen}
              title={today.status === "won" ? "All four groups found" : "Out of mistakes"}
              summary={
                today.status === "won"
                  ? today.mistakes === 0
                    ? "No mistakes."
                    : `${today.mistakes} ${today.mistakes === 1 ? "mistake" : "mistakes"}.`
                  : `${today.solved.length} of 4 groups found.`
              }
              share={today.share}
              stats={card.stats}
              game="group-up"
              card={card}
              highlight={today.won_label ?? undefined}
            />
          )}
        </div>
      )}
    </GamePageFrame>
  );
}
