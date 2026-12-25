import { PART_HINT_COST, PART_ROUND_POINTS, PART_ROUNDS, type PartRound } from "@plaza/contracts";
import { Lightbulb } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { GamePageFrame } from "../../components/games/game-page-frame";
import { PartPicture, usePartPicture } from "../../components/games/part-picture";
import { Recap } from "../../components/games/recap";
import { ResultDialog } from "../../components/games/result-dialog";
import { Button } from "../../components/ui/button";
import { useGame, useGameMove, type CardFor } from "../../hooks/use-games";
import { refusalText } from "../../lib/games-api";
import { cn } from "../../lib/utils";
import "../../components/games/kata-pipa.css";
import "../../components/games/minigames.css";

const COVER_TEXT: Record<PartRound["cover"], string> = {
  crop: "A close-up of one spot",
  shadow: "Only its outline",
  blur: "Out of focus",
};
const PLENTY = PART_ROUNDS * PART_ROUND_POINTS;

/** Five dots: named at once, named with help, missed, or still to come. */
function Progress({ rounds, current }: { rounds: readonly PartRound[]; current: number }) {
  return (
    <ol className="flex gap-1.5" aria-label={`Part ${current} of ${PART_ROUNDS}`}>
      {Array.from({ length: PART_ROUNDS }, (_, i) => {
        const round = rounds[i];
        return (
          <li
            key={i}
            className={cn(
              "h-1.5 w-7 rounded-full",
              !round?.over
                ? i + 1 === current
                  ? "bg-inverse"
                  : "bg-layer-3"
                : round.points === PART_ROUND_POINTS
                  ? "bg-[#2f9e58]"
                  : round.points > 0
                    ? "bg-[#e0a21b]"
                    : "bg-[#d23f31]",
            )}
          />
        );
      })}
    </ol>
  );
}

function Lesson({ lesson }: { lesson: NonNullable<PartRound["lesson"]> }) {
  return (
    <dl className="flex flex-col gap-2 text-13">
      {(
        [
          ["Used for", lesson.use],
          ["Tell it apart", lesson.tell],
          ["Watch out", lesson.mixup],
        ] as const
      ).map(([term, text]) => (
        <div key={term}>
          <dt className="text-12 font-semibold text-secondary">{term}</dt>
          <dd>{text}</dd>
        </div>
      ))}
    </dl>
  );
}

function Play({ card }: { card: CardFor<"whats-that-part"> }) {
  const move = useGameMove("whats-that-part");
  const { today } = card;
  const over = today.status === "won" || today.status === "lost";
  // After a round its lesson stays up until Next. A reload goes straight to the round being played.
  const [reading, setReading] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [shake, setShake] = useState<string | null>(null);
  const [resultOpen, setResultOpen] = useState(false);
  const nextButton = useRef<HTMLButtonElement>(null);

  const current = reading ?? today.rounds.at(-1)!.round;
  const round = today.rounds[current - 1]!;
  const picture = usePartPicture(today.date, current);
  // Once a round is over the next picture may be fetched, so Next shows it at once.
  usePartPicture(today.date, current + 1, round.over && current < PART_ROUNDS);

  const looksUsed = round.hints + round.tried.length;
  const canHint = !round.over && looksUsed < 2 && round.points > PART_HINT_COST;

  function send(pick: string | null) {
    if (round.over || move.isPending || (pick !== null && round.tried.includes(pick)) || (pick === null && !canHint))
      return;
    setError(null);
    move.mutate(
      { date: today.date, move: { round: round.round, pick } },
      {
        onSuccess: (next) => {
          if (next.today.game !== "whats-that-part") return;
          const after = next.today.rounds[round.round - 1];
          if (after?.over) setReading(round.round);
          else if (pick !== null) {
            setShake(pick);
            setTimeout(() => setShake(null), 400);
          }
        },
        onError: (failure) => setError(refusalText(failure, "Could not reach Plaza. Try again.")),
      },
    );
  }
  function next() {
    setReading(null);
    if (over) setResultOpen(true);
  }

  useEffect(() => {
    if (round.over) nextButton.current?.focus({ preventScroll: true });
  }, [round.over, current]);

  const latest = useRef({ send, round });
  useEffect(() => {
    latest.current = { send, round };
  });
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || event.repeat) return;
      if ((event.target as Element).closest?.("input, textarea, [contenteditable], [role=dialog]")) return;
      const pick = latest.current.round.options[Number(event.key) - 1];
      if (pick) latest.current.send(pick);
      else if (event.key.toLowerCase() === "h") latest.current.send(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const missed = today.rounds.filter((entry) => entry.over && entry.tried.length > 0);

  if (over && reading === null) {
    return (
      <div className="mx-auto flex w-full max-w-lg flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-13">
            <span className="text-16 font-semibold tabular-nums">
              {today.points} of {PLENTY}
            </span>{" "}
            points. Five new parts tomorrow.
          </p>
          <Button onClick={() => setResultOpen(true)}>See result and share</Button>
        </div>
        <Recap
          remember={today.rounds
            .filter((entry) => !missed.includes(entry))
            .flatMap((entry) => (entry.lesson ? `${entry.lesson.name}: ${entry.lesson.tell}` : []))}
          missed={missed.map((entry) => ({
            title: entry.lesson?.name ?? "",
            was: `You said ${entry.tried.join(", then ")}.`,
            lines: entry.lesson ? [entry.lesson.tell, entry.lesson.mixup] : [],
          }))}
        />
        <ul className="flex flex-col gap-3" aria-label="Today's parts">
          {today.rounds.map((entry) => (
            <Reviewed key={entry.round} date={today.date} round={entry} />
          ))}
        </ul>
        {today.share && (
          <ResultDialog
            open={resultOpen}
            won={today.status === "won"}
            onOpenChange={setResultOpen}
            title={today.status === "won" ? "Good eye" : "Tricky ones today"}
            summary={`${today.points} of ${PLENTY} points, ${today.rounds.filter((entry) => entry.points > 0).length} of ${PART_ROUNDS} named.`}
            remember={(missed.length > 0 ? missed : today.rounds)
              .flatMap((entry) => (entry.lesson ? `${entry.lesson.name}: ${entry.lesson.tell}` : []))
              .slice(0, 3)}
            share={today.share}
            stats={card.stats}
            game="whats-that-part"
            card={card}
            highlight={today.won_label ?? undefined}
          />
        )}
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <Progress rounds={today.rounds} current={current} />
        <p className="text-13 text-secondary tabular-nums">{today.points} points</p>
      </div>
      <div className="relative">
        {picture.data ? (
          <PartPicture
            key={current}
            picture={picture.data}
            round={round}
            label={round.lesson ? round.lesson.name : `Mystery part ${current}: ${COVER_TEXT[round.cover]}`}
          />
        ) : (
          <div className="pz-stage grid place-items-center text-13" role="status">
            {picture.error ? (
              <Button variant="outline" onClick={() => void picture.refetch()}>
                Picture didn't load. Try again
              </Button>
            ) : (
              "Loading the picture"
            )}
          </div>
        )}
        {round.again && <span className="pz-again">Again: you missed this one before</span>}
      </div>

      {round.lesson ? (
        <div className="flex flex-col gap-3" role="status">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-18 font-semibold">{round.lesson.name}</h2>
            <p className="pz-pop shrink-0 text-14 font-semibold tabular-nums">
              {round.points > 0 ? `+${round.points}` : "Missed"}
            </p>
          </div>
          <Lesson lesson={round.lesson} />
          <Button ref={nextButton} onClick={next} className="h-11 w-full">
            {over ? "See your result" : "Next part"}
          </Button>
        </div>
      ) : (
        <>
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-14 font-semibold" role="status">
              {error ??
                (looksUsed === 0
                  ? "What's that part?"
                  : looksUsed === 1
                    ? "A little clearer. Which is it?"
                    : "That's all of it. Which is it?")}
            </h2>
            <p className="shrink-0 text-13 text-secondary tabular-nums">Worth {round.points}</p>
          </div>
          <ul className="grid grid-cols-2 gap-2" aria-label="Which part is it?">
            {round.options.map((option, i) => {
              const wrong = round.tried.includes(option);
              return (
                <li key={option}>
                  <Button
                    type="button"
                    variant="secondary"
                    aria-disabled={wrong || move.isPending || undefined}
                    aria-label={wrong ? `${option}, not this one` : option}
                    aria-keyshortcuts={String(i + 1)}
                    onClick={() => send(option)}
                    className={cn(
                      "h-14 w-full touch-manipulation rounded-xl px-2 text-14 leading-tight font-semibold whitespace-normal max-sm:h-14",
                      wrong && "line-through opacity-45",
                      shake === option && "pz-shake",
                      move.isPending && move.variables.move.pick === option && "pz-sent",
                    )}
                  >
                    {option}
                  </Button>
                </li>
              );
            })}
          </ul>
          <Button variant="outline" onClick={() => send(null)} disabled={!canHint} className="h-10 self-center">
            <Lightbulb aria-hidden />
            Show more, costs {PART_HINT_COST} point
          </Button>
        </>
      )}
    </div>
  );
}

/** One of the day's parts on the end screen: the full picture and its lesson. */
function Reviewed({ date, round }: { date: CardFor<"whats-that-part">["today"]["date"]; round: PartRound }) {
  const picture = usePartPicture(date, round.round);
  if (!round.lesson) return null;
  return (
    <li className="flex gap-3 rounded-xl bg-layer-1 p-3">
      <span className="w-28 shrink-0">
        {picture.data && <PartPicture picture={picture.data} round={round} label={round.lesson.name} />}
      </span>
      <span className="flex min-w-0 flex-col gap-0.5 text-13">
        <span className="flex justify-between gap-2 font-semibold">
          {round.lesson.name}
          <span className="tabular-nums">{round.points > 0 ? `+${round.points}` : "Missed"}</span>
        </span>
        <span className="text-secondary">{round.lesson.use}</span>
        <span>{round.lesson.tell}</span>
      </span>
    </li>
  );
}

export function WhatsThatPartPage() {
  const { card, error, refetch } = useGame("whats-that-part");
  return (
    <GamePageFrame
      game="whats-that-part"
      title="What's That Part?"
      number={card?.today.number}
      error={error}
      onRetry={() => void refetch()}
    >
      {card && <Play key={card.today.date} card={card} />}
    </GamePageFrame>
  );
}
