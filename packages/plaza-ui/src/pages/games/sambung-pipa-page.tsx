import { applyTaps, flow, type PuzzleDate } from "@plaza/contracts";
import { useMemo, useState } from "react";
import { GamePageFrame } from "../../components/games/game-page-frame";
import { ResultDialog } from "../../components/games/result-dialog";
import { SambungPipaGrid } from "../../components/games/sambung-pipa";
import { useLater } from "../../components/games/use-later";
import { Button } from "../../components/ui/button";
import { Hint } from "../../components/ui/tooltip";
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

const NO_TAPS: number[] = [];

export function SambungPipaPage() {
  const { card, error, refetch } = useGame("sambung-pipa");
  const move = useGameMove("sambung-pipa");
  const today = card?.today;
  const [taps, setTaps] = useState<number[]>([]);
  const [resultOpen, setResultOpen] = useState(false);
  const later = useLater();
  const [notice, setNotice] = useState<string | null>(null);

  const date = today?.date;
  const cells = today ? today.size * today.size : 0;
  // A new puzzle (or the first one to load) picks up its saved taps while rendering, not in an effect.
  const puzzle = date ? `${date}:${cells}` : null;
  const [loadedPuzzle, setLoadedPuzzle] = useState<string | null>(null);
  if (date && puzzle !== loadedPuzzle) {
    setLoadedPuzzle(puzzle);
    setTaps(readTaps(date, cells));
  }

  const won = today?.status === "won";
  const shown = won ? (today.taps ?? NO_TAPS) : taps;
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
          // The water runs through first.
          later(() => setResultOpen(true), 1100);
        },
        onError: (failure) => {
          setNotice(refusalText(failure, "Not accepted. Try again."));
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
      game="sambung-pipa"
      title="Sambung Pipa"
      number={today?.number}
      error={error}
      onRetry={() => void refetch()}
    >
      {today && board && (
        <div className="flex flex-col items-center gap-4">
          <Hint label="Tap a piece to turn it. Connect the tank to the valve. Par is a guide, not a limit.">
            <p className="text-13 tabular-nums" aria-live="polite">
              <span className="font-semibold">{shown.length}</span> {shown.length === 1 ? "turn" : "turns"}
              <span className="text-secondary">
                {" "}
                · par {today.par} · {today.size} × {today.size}
              </span>
            </p>
          </Hint>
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
            <div className="flex flex-wrap items-center gap-2 text-13" role="status">
              {notice ?? "Connected, but not saved yet."}
              {unsent && (
                <Button size="sm" variant="outline" onClick={() => submit(today.date, taps)}>
                  Send again
                </Button>
              )}
            </div>
          )}
          {won && (
            <div className="flex flex-col items-center gap-2 text-center">
              <p className="text-13">Connected. New grid tomorrow.</p>
              <Button onClick={() => setResultOpen(true)}>See result and share</Button>
            </div>
          )}
          {card && today.share && (
            <ResultDialog
              open={resultOpen}
              won={today.status === "won"}
              onOpenChange={setResultOpen}
              title={`Connected in ${shown.length} turns`}
              summary={
                shown.length <= today.par ? "Par or better." : `${shown.length - today.par} over par ${today.par}.`
              }
              share={today.share}
              stats={card.stats}
              game="sambung-pipa"
              card={card}
              highlight={today.won_label ?? undefined}
            />
          )}
        </div>
      )}
    </GamePageFrame>
  );
}
