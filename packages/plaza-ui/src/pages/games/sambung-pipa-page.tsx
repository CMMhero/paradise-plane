import { applyTaps, flow, type PuzzleDate } from "@plaza/contracts";
import { useEffect, useMemo, useState } from "react";
import { GamePageFrame } from "../../components/games/game-page-frame";
import { ResultDialog } from "../../components/games/result-dialog";
import { SambungPipaGrid } from "../../components/games/sambung-pipa";
import { Button } from "../../components/ui/button";
import { useGame, useGameMove } from "../../hooks/use-games";
import { refusalText } from "../../lib/games-api";

/** Same cap as the server's move schema. */
const MAX_TAPS = 2000;

/** Taps in progress survive a reload in this browser. The server sees them only once the water reaches the valve. */
const storageKey = (date: PuzzleDate) => `plaza-sambung-pipa-${date}`;

/** Saved taps are untrusted: keep them only if every one is a cell index of today's grid. */
function readTaps(date: PuzzleDate, cells: number): number[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(storageKey(date)) ?? "[]");
    const valid = (cell: unknown) => Number.isInteger(cell) && (cell as number) >= 0 && (cell as number) < cells;
    return Array.isArray(parsed) && parsed.length <= MAX_TAPS && parsed.every(valid) ? parsed : [];
  } catch {
    return [];
  }
}

function writeTaps(date: PuzzleDate, taps: number[] | null) {
  try {
    if (taps) localStorage.setItem(storageKey(date), JSON.stringify(taps));
    else localStorage.removeItem(storageKey(date));
  } catch {
    // Storage can be blocked; the game still works, it just won't survive a reload.
  }
}

export function SambungPipaPage() {
  const { card, error, refetch } = useGame("sambung-pipa");
  const move = useGameMove("sambung-pipa");
  const today = card?.today;
  const [taps, setTaps] = useState<number[]>([]);
  const [resultOpen, setResultOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const date = today?.date;
  const cells = today ? today.size * today.size : 0;
  useEffect(() => {
    if (date) setTaps(readTaps(date, cells));
  }, [date, cells]);

  const won = today?.status === "won";
  const shown = won ? (today.taps ?? []) : taps;
  const board = useMemo(() => {
    if (!today) return null;
    const tiles = applyTaps(today.tiles, shown);
    const turns = today.tiles.map(() => 0);
    for (const cell of shown) turns[cell]!++;
    return { tiles, turns, ...flow({ size: today.size, tankRow: today.tank_row, valveRow: today.valve_row, tiles }) };
  }, [today, shown]);

  function submit(date: PuzzleDate, final: number[]) {
    move.mutate(
      { date, move: { taps: final } },
      {
        onSuccess: () => {
          writeTaps(date, null);
          setResultOpen(true);
        },
        onError: (failure) => {
          setNotice(refusalText(failure, "Plaza didn't accept that. Try once more."));
        },
      },
    );
  }

  function onTurn(cell: number) {
    if (!today || won || move.isPending || taps.length >= MAX_TAPS) return;
    const next = [...taps, cell];
    setTaps(next);
    writeTaps(today.date, next);
    setNotice(null);
    const tiles = applyTaps(today.tiles, next);
    if (flow({ size: today.size, tankRow: today.tank_row, valveRow: today.valve_row, tiles }).connected) {
      submit(today.date, next);
    }
  }

  /** A connected board that Plaza hasn't accepted: a failed send, including one from before a reload. */
  const unsent = Boolean(today && board?.connected && !won && !move.isPending);

  return (
    <GamePageFrame
      title="Sambung Pipa"
      number={today?.number}
      intro="Tap a piece to turn it a quarter turn. Water fills every piece joined to the tank. Connect the tank to the valve in as few turns as you can. Par is a guide, not a limit: you can keep turning until the water gets through."
      error={error}
      onRetry={() => void refetch()}
    >
      {today && board && (
        <div className="flex flex-col items-center gap-4">
          <p className="text-14 tabular-nums" aria-live="polite">
            <span className="font-semibold">{shown.length}</span> {shown.length === 1 ? "turn" : "turns"}
            <span className="text-secondary">
              {" "}
              · par {today.par} · {today.size} × {today.size}
            </span>
          </p>
          <SambungPipaGrid
            size={today.size}
            tankRow={today.tank_row}
            valveRow={today.valve_row}
            start={today.tiles}
            tiles={board.tiles}
            turns={board.turns}
            filled={board.filled}
            connected={board.connected}
            disabled={won || move.isPending}
            onTurn={onTurn}
          />
          {(notice || unsent) && (
            <div className="flex items-center gap-2 text-14" role="status">
              {notice ?? "The water reaches the valve, but Plaza hasn't saved it yet."}
              {unsent && (
                <Button size="sm" variant="outline" onClick={() => submit(today.date, taps)}>
                  Send again
                </Button>
              )}
            </div>
          )}
          {won && (
            <div className="flex flex-col items-center gap-2 text-center">
              <p className="text-14">Water reaches the valve. Come back tomorrow for a new grid.</p>
              <Button onClick={() => setResultOpen(true)}>See result and share</Button>
            </div>
          )}
          {card && today.share && (
            <ResultDialog
              open={resultOpen}
              onOpenChange={setResultOpen}
              title={`Connected in ${shown.length} turns`}
              summary={
                shown.length <= today.par
                  ? "No wasted turns. That's par or better."
                  : `Par was ${today.par}, so ${shown.length - today.par} over.`
              }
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
