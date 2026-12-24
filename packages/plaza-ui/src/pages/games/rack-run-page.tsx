import { buildWarehouse, RACK_RUN_LESSONS, type RackRunMove, type RackRunToday } from "@plaza/contracts";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { GamePageFrame } from "../../components/games/game-page-frame";
import { debrief, placeOf } from "../../components/games/rack-run/debrief";
import { clock } from "../../components/games/rack-run/format";
import { LoadTag } from "../../components/games/rack-run/panels";
import { createSession, type Answer, type Session } from "../../components/games/rack-run/session";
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

const RETRY_MS = 700;
const RETRIES = 12;
const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));

type Notice = { text: string; bad: boolean };

export function RackRunPage() {
  const { card, error, refetch } = useGame("rack-run");
  const { mutateAsync } = useGameMove("rack-run");
  const today = card?.today;
  const touch = useTouch();
  const [driving, setDriving] = useState(false);
  const [resultOpen, setResultOpen] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [bus] = useState<EventBus>(() => ({ listen: null }));
  const finished = useRef(false);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), notice.bad ? 4200 : 2200);
    return () => clearTimeout(timer);
  }, [notice]);

  /** Sends a move and waits out "too soon" and a lost connection, with the forks holding still meanwhile. */
  const send = useCallback(
    async (date: RackRunToday["date"], move: RackRunMove): Promise<{ answer: Answer; today: RackRunToday | null }> => {
      for (let tries = 0; ; tries++) {
        try {
          const next = (await mutateAsync({ date, move })).today;
          if (next.game !== "rack-run") return { answer: "failed", today: null };
          const wrong = next.mistakes.at(-1);
          const done =
            move.type === "place"
              ? next.loads.some((load) => load.id === move.load && load.placed === move.bin)
              : next.carrying !== null;
          if (!done && wrong) setNotice({ text: RACK_RUN_LESSONS[wrong.why].hint, bad: true });
          if (next.status === "won" || next.status === "lost") finished.current = true;
          return { answer: done ? "ok" : "wrong", today: next };
        } catch (failure) {
          const refused = failure instanceof GameMoveError;
          if (tries < RETRIES && (refused ? failure.code === "too_soon" : tries < 2)) {
            await pause(RETRY_MS);
            continue;
          }
          // The browser and the server disagree about the shift: read it again.
          if (refused) void refetch();
          setNotice({ text: refusalText(failure, "Could not reach Plaza. Try again."), bad: true });
          return { answer: "failed", today: null };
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
        send: (move) => send(today.date, move),
        say: (text) => setNotice({ text, bad: false }),
        emit: (event) => bus.listen?.(event),
      }),
    );
  }
  useEffect(() => {
    if (today) session?.sync(today);
  }, [today, session]);

  const over = today?.status === "won" || today?.status === "lost";
  useEffect(() => {
    if (!over || !finished.current) return;
    finished.current = false;
    // Let the last load land and the tick show first.
    const timer = setTimeout(() => {
      setDriving(false);
      setResultOpen(true);
    }, 1500);
    return () => clearTimeout(timer);
  }, [over]);

  const floor = today?.floor;
  const warehouse = useMemo(() => (floor ? buildWarehouse(floor) : null), [floor]);

  if (!today || !session || !warehouse) {
    return (
      <GamePageFrame title="Rack Run" number={undefined} error={error} onRetry={() => void refetch()}>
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
      active={driving && !resultOpen}
      notice={notice}
      {...(mode === "full" && { onExit: () => setDriving(false) })}
    />
  );
  const deliveries = today.loads.filter((load) => load.dir === "in").length;
  const orders = today.loads.length - deliveries;

  return (
    <GamePageFrame title="Rack Run" number={today.number} error={error} onRetry={() => void refetch()}>
      <div className="flex w-full flex-col gap-4">
        {!over && !driving && (
          <section className="flex flex-col gap-3" aria-label="Today's shift">
            <div className="flex flex-col gap-1">
              <h2 className="text-16 font-semibold">
                {today.status === "playing" ? "Your shift is running" : "Today's shift"}
              </h2>
              <p className="max-w-prose text-13 text-secondary">
                {deliveries} deliveries to put away and {orders} {orders === 1 ? "order" : "orders"} to ship. Read the
                tags and plan the order first: the clock starts at your first pick-up. A bin that is full may be the one
                an order empties.
              </p>
            </div>
            <Button className="min-h-11 self-start px-5" onClick={() => setDriving(true)} data-testid="rack-run-start">
              {today.status === "playing" ? "Continue driving" : "Start driving"}
            </Button>
            <ul className="grid grid-cols-1 gap-2 @xl/page:grid-cols-2 @4xl/page:grid-cols-3" aria-label="Loads">
              {today.loads.map((load) => (
                <li key={load.id}>
                  <LoadTag load={load} />
                </li>
              ))}
            </ul>
            <div className="grid gap-3 rounded-xl bg-layer-1 p-4 text-13 @xl/page:grid-cols-2">
              <div className="flex flex-col gap-1">
                <h3 className="font-semibold">Where things go</h3>
                <ul className="list-disc pl-4 text-secondary">
                  <li>HOLD tag: the quality area, whatever it is.</li>
                  <li>Pipe: the cantilever, rack E, by size.</li>
                  <li>The rest: the rack whose sign fits, then the bay of its size.</li>
                  <li>
                    Heavy goods low: over {today.limits.heavy} kg on level 1, under {today.limits.light} kg on level 3.
                  </li>
                  <li>Orders: take the oldest lot (first in, first out) to an OUT lane.</li>
                  <li>A bin code reads rack, bay, level: A-03-2.</li>
                </ul>
              </div>
              <div className="flex flex-col gap-1">
                <h3 className="font-semibold">Driving</h3>
                <ul className="list-disc pl-4 text-secondary">
                  {touch ? (
                    <>
                      <li>Push the stick where the truck should go. Push it backwards to back up.</li>
                      <li>Tap a level to raise or lower the forks.</li>
                      <li>The big button picks up and puts down when the corners turn green.</li>
                    </>
                  ) : (
                    <>
                      <li>Arrow keys or WASD drive. It steers with the rear wheels, so the tail swings out.</li>
                      <li>E and Q, or 1 to 3, raise and lower the forks.</li>
                      <li>Space picks up and puts down when the corners turn green.</li>
                    </>
                  )}
                  <li>Three mistakes end the shift. A hard knock adds 5 seconds.</li>
                </ul>
              </div>
            </div>
          </section>
        )}

        {!touch && driving && stage("inline")}
        {touch && (
          <Dialog open={driving} onOpenChange={setDriving}>
            <DialogContent
              showCloseButton={false}
              className="inset-0 block h-dvh max-h-none w-full max-w-none overflow-hidden rounded-none p-2 pt-[max(0.5rem,env(safe-area-inset-top))] pr-[max(0.5rem,env(safe-area-inset-right))] pb-[max(0.5rem,env(safe-area-inset-bottom))] pl-[max(0.5rem,env(safe-area-inset-left))] sm:inset-0 sm:w-full sm:max-w-none sm:translate-x-0 sm:translate-y-0 sm:rounded-none sm:pb-2"
              onOpenAutoFocus={(event) => event.preventDefault()}
            >
              <DialogTitle className="sr-only">Rack Run</DialogTitle>
              <DialogDescription className="sr-only">
                Drive the forklift with the stick and the buttons.
              </DialogDescription>
              {stage("full")}
            </DialogContent>
          </Dialog>
        )}

        {over && (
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
                      {load.id} · {load.size} {load.name.toLowerCase()} {load.rating}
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
            onOpenChange={setResultOpen}
            title={
              today.status === "won"
                ? `Shift done in ${clock(today.seconds ?? 0)}, par ${clock(today.par)}`
                : "Three mistakes, shift over"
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
