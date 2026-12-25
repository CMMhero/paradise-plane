import { buildWarehouse, type RackRunMove, type RackRunToday } from "@plaza/contracts";
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { GamePageFrame } from "../../components/games/game-page-frame";
import { debrief, placeOf } from "../../components/games/rack-run/debrief";
import { clock } from "../../components/games/rack-run/format";
import { createSession, goodsLine, type Answer, type Session } from "../../components/games/rack-run/session";
import { Stage, type EventBus } from "../../components/games/rack-run/stage";
import { ResultDialog } from "../../components/games/result-dialog";
import { Button } from "../../components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "../../components/ui/dialog";
import { useGame, useGameMove } from "../../hooks/use-games";
import { GameMoveError, refusalText } from "../../lib/games-api";

const COARSE = "(pointer: coarse)";
const watchPointer = (listen: () => void) => {
  const query = window.matchMedia?.(COARSE);
  query?.addEventListener("change", listen);
  return () => query?.removeEventListener("change", listen);
};
const useTouch = () =>
  useSyncExternalStore(
    watchPointer,
    () => window.matchMedia?.(COARSE).matches ?? false,
    () => false,
  );

const REDUCED = "(prefers-reduced-motion: reduce)";
const RETRY_MS = 700;
const RETRIES = 10;
const MAX_AGO_MS = 3_600_000;
const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));

export function RackRunPage() {
  const { card, error, refetch } = useGame("rack-run");
  const { mutateAsync } = useGameMove("rack-run");
  const today = card?.today;
  const touch = useTouch();
  /** On a touch screen the shift opens over the page; elsewhere it is simply there. */
  const [opened, setOpened] = useState(false);
  const [resultOpen, setResultOpen] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [bus] = useState<EventBus>(() => ({ listen: null }));
  /** The shift was played on this screen: when it ends, the last load lands before the result shows. */
  const [live, setLive] = useState(false);

  /** Sends a move, and again after a short wait when the line drops or the truck was a blink too quick. */
  const send = useCallback(
    async (date: RackRunToday["date"], move: RackRunMove, since: () => number): Promise<Answer> => {
      for (let tries = 0; ; tries++) {
        try {
          const sent = move.type === "done" ? { ...move, ago: Math.min(MAX_AGO_MS, Math.round(since())) } : move;
          const next = (await mutateAsync({ date, move: sent })).today;
          if (next.game !== "rack-run") return "failed";
          setProblem(null);
          if (move.type !== "send" || next.jobs.some((job) => job.load === move.load)) return "ok";
          return next.loads.some((load) => load.id === move.load && load.placed) ? "ok" : "wrong";
        } catch (failure) {
          const refused = failure instanceof GameMoveError;
          if (tries < RETRIES && (!refused || failure.code === "too_soon")) {
            if (tries === 1) setProblem("Could not reach Plaza. Trying again.");
            await pause(RETRY_MS * Math.min(6, tries + 1));
            continue;
          }
          // The shift ended while the truck was still on its way.
          if (refused && failure.code === "finished") return "failed";
          // The browser and the server disagree about the shift: read it again and go on from there.
          await refetch();
          setSession(null);
          setProblem(refusalText(failure, "Could not reach Plaza. Try again."));
          return "failed";
        }
      }
    },
    [mutateAsync, refetch],
  );

  // One truck per day. Made while rendering, so the first paint already has it.
  if (today && session?.today.date !== today.date) {
    setSession(
      createSession({
        today,
        send: (move, since) => send(today.date, move, since),
        emit: (event) => bus.listen?.(event),
        still: () => window.matchMedia?.(REDUCED).matches ?? false,
      }),
    );
  }
  useEffect(() => {
    if (today) session?.sync(today);
  }, [today, session]);

  const over = today?.status === "won" || today?.status === "lost";
  if (today && !over && !live) setLive(true);
  useEffect(() => {
    if (!over || !live) return;
    // Let the last load land and the tick show first.
    const timer = setTimeout(() => {
      setLive(false);
      setOpened(false);
      setResultOpen(true);
    }, 1500);
    return () => clearTimeout(timer);
  }, [over, live]);

  const floor = today?.floor;
  const warehouse = useMemo(() => (floor ? buildWarehouse(floor) : null), [floor]);

  if (!today || !session || !warehouse) {
    return (
      <GamePageFrame game="rack-run" title="Rack Run" number={undefined} error={error} onRetry={() => void refetch()}>
        {null}
      </GamePageFrame>
    );
  }

  const stage = (mode: "inline" | "full") => (
    <Stage
      session={session}
      today={today}
      bus={bus}
      mode={mode}
      active={!resultOpen}
      problem={problem}
      {...(mode === "full" && { onExit: () => setOpened(false) })}
    />
  );
  const playing = !over || live;

  return (
    <GamePageFrame game="rack-run" title="Rack Run" number={today.number} error={error} onRetry={() => void refetch()}>
      <div className="flex w-full flex-col gap-4">
        {playing && !touch && stage("inline")}
        {playing && touch && (
          <p className="text-13 text-secondary">
            Tap a pallet, then tap where it goes. The forklift does the rest. {today.loads.length} loads, about a
            minute.
          </p>
        )}
        {playing && touch && (
          <Button className="min-h-12 self-start px-6" onClick={() => setOpened(true)} data-testid="rack-run-start">
            {today.status === "playing" ? "Go on with the shift" : "Start the shift"}
          </Button>
        )}
        {playing && (
          <details className="rounded-xl bg-layer-1 p-3 text-13" open={touch}>
            <summary className="cursor-pointer font-semibold">Where things go</summary>
            <ul className="mt-2 list-disc pl-4 text-secondary">
              <li>HOLD tag: the quality area. Pipe: rack E.</li>
              <li>The rest: the rack whose sign fits, then the bay of its size.</li>
              <li>
                Heavy goods low: over {today.limits.heavy} kg on level 1, under {today.limits.light} kg on level 3.
              </li>
              <li>Orders: the oldest lot goes to an OUT lane. It may free the bin a delivery needs.</li>
              <li>The clock starts with your first move. {today.allowed} wrong places end the shift.</li>
            </ul>
          </details>
        )}
        {touch && (
          <Dialog open={opened && playing} onOpenChange={setOpened}>
            <DialogContent
              showCloseButton={false}
              className="inset-0 block h-dvh max-h-none w-full max-w-none overflow-hidden rounded-none p-2 pt-[max(0.5rem,env(safe-area-inset-top))] pr-[max(0.5rem,env(safe-area-inset-right))] pb-[max(0.5rem,env(safe-area-inset-bottom))] pl-[max(0.5rem,env(safe-area-inset-left))] sm:inset-0 sm:w-full sm:max-w-none sm:translate-x-0 sm:translate-y-0 sm:rounded-none sm:pb-2"
              onOpenAutoFocus={(event) => event.preventDefault()}
            >
              <DialogTitle className="sr-only">Rack Run</DialogTitle>
              <DialogDescription className="sr-only">
                Tap a pallet, then tap where it goes. The forklift does the rest.
              </DialogDescription>
              {stage("full")}
            </DialogContent>
          </Dialog>
        )}

        {over && !live && (
          <section className="flex flex-col gap-3" aria-label="How the shift went">
            <p className="max-w-prose text-13" data-testid="rack-run-debrief">
              {debrief(today)} New shift tomorrow.
            </p>
            <Button className="self-start" onClick={() => setResultOpen(true)}>
              See result and share
            </Button>
            <h3 className="text-12 font-semibold tracking-wide text-secondary uppercase">Where each load belonged</h3>
            <ul className="flex flex-col gap-1 rounded-xl bg-layer-1 p-1">
              {today.loads.map((load) => {
                const missed = today.mistakes.filter((entry) => entry.load === load.id);
                return (
                  <li key={load.id} className="flex flex-col gap-0.5 p-3">
                    <span className="flex flex-wrap items-baseline gap-x-2 text-13 font-semibold">
                      {load.id} · {goodsLine(load)}
                      <span className="text-12 font-medium text-secondary">
                        {missed.length > 0
                          ? `tried ${missed.map((entry) => entry.bin).join(" and ")}`
                          : load.placed
                            ? "right first time"
                            : "not moved"}
                      </span>
                    </span>
                    <span className="text-13 text-secondary">{placeOf(load, today, warehouse)}</span>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {card && today.share && (
          <ResultDialog
            open={resultOpen}
            won={today.status === "won"}
            onOpenChange={setResultOpen}
            title={
              today.status === "won"
                ? `Shift done in ${clock(today.seconds ?? 0)}, par ${clock(today.par)}`
                : "Too many mistakes, shift over"
            }
            summary={debrief(today)}
            share={today.share}
            stats={card.stats}
            game="rack-run"
            card={card}
            highlight={today.won_label ?? undefined}
          />
        )}
      </div>
    </GamePageFrame>
  );
}
