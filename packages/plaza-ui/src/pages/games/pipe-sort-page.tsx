import { PIPE_SORT_QUICK_S, type PipeSortToday } from "@plaza/contracts";
import { useEffect, useState } from "react";
import { GamePageFrame } from "../../components/games/game-page-frame";
import { PipeEnd, PipeSide } from "../../components/games/pipe-drawing";
import { SortingGame, type TrayProps } from "../../components/games/sorting-game";
import { Button } from "../../components/ui/button";
import { useGame } from "../../hooks/use-games";

type Pipe = PipeSortToday["items"][number];

/** How many pipes the rack holds and how it is laid out, per pose. `tag` is the room under the rollers for the caliper tag. */
const RACK = {
  end: { lanes: 1, perLane: 4, height: 122, tag: 18 },
  side: { lanes: 2, perLane: 2, height: 74, tag: 0 },
} as const;
const HOLDS = 4;
const ARRIVE_MS = 700;

/** Outside radius on the drawing: to scale on a size day, softened on a wall day so a small pipe's wall can be seen. */
const radiusOf = (pipe: Pipe, largest: number, toScale: boolean) =>
  42 * (pipe.look.od / largest) ** (toScale ? 1 : 0.18);

/**
 * The roller conveyor. Pipes roll in from the right one after the other and close up when one is
 * taken; it holds four at a time and the rest wait outside.
 */
function Conveyor({
  items,
  part,
  today,
  draw,
}: TrayProps<PipeSortToday> & { today: PipeSortToday; draw: (pipe: Pipe) => React.ReactNode }) {
  const { lanes, perLane, height, tag } = RACK[today.pose];
  // One lane list per lane, so a pipe never jumps to the other lane when one is taken.
  const waiting = Array.from({ length: lanes }, (_, lane) =>
    items.filter((item, i) => i % lanes === lane && !item.placed),
  );
  const total = waiting.reduce((sum, lane) => sum + lane.length, 0);
  const [arrived, setArrived] = useState(1);
  const full = arrived >= perLane;
  useEffect(() => {
    if (full) return;
    const timer = setTimeout(() => setArrived((n) => n + 1), ARRIVE_MS);
    return () => clearTimeout(timer);
  }, [arrived, full]);

  return (
    <div className="flex flex-col gap-1">
      <ul
        className="pz-belt"
        data-pose={today.pose}
        style={{ height: height * lanes }}
        aria-label="Pipes on the conveyor"
      >
        {waiting.map((_, lane) => (
          <li key={lane} className="pz-lane" style={{ top: height * (lane + 1) - 12 - tag }} aria-hidden />
        ))}
        {waiting.flatMap((queue, lane) =>
          // One more than fits is drawn outside on the right, so it can roll in.
          queue.slice(0, perLane + 1).map((item, place) => {
            const here = place < Math.min(arrived, perLane);
            return (
              <li
                key={item.id}
                className="pz-slot"
                style={{
                  top: height * lane,
                  width: `${100 / perLane}%`,
                  height,
                  transform: `translateX(${(here ? place : perLane + 0.2) * 100}%)`,
                }}
              >
                {/* oxlint-disable-next-line react/forbid-elements -- game board: a pipe to pick up, not a UI button */}
                <button {...part(item)} disabled={!here}>
                  {draw(item)}
                </button>
              </li>
            );
          }),
        )}
      </ul>
      <p className="text-right text-12 text-secondary tabular-nums">
        {total > HOLDS ? `${total - HOLDS} more on the way` : `${total} left`}
      </p>
    </div>
  );
}

function Chart({ chart }: { chart: PipeSortToday["chart"] }) {
  return (
    <div className="overflow-x-auto rounded-lg bg-layer-1 p-2">
      <table className="w-full text-left text-12">
        <thead>
          <tr className="text-secondary">
            {chart.columns.map((column) => (
              <th key={column} scope="col" className="px-2 py-1 font-medium">
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {chart.rows.map((row) => (
            <tr key={row.join()}>
              {row.map((cell, i) => (
                <td key={chart.columns[i]} className={`px-2 py-1 tabular-nums ${i === 0 ? "font-semibold" : ""}`}>
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function PipeSortPage() {
  const { card, error, refetch } = useGame("pipe-sort");
  const [chartOpen, setChartOpen] = useState(false);
  const today = card?.today;
  const over = today?.status === "won" || today?.status === "lost";
  const largest = Math.max(1, ...(today?.items.map((item) => item.look.od) ?? []));
  // Only the size rule tags a plain diameter; a wall day names the size beside the wall.
  const toScale = !today?.items.some((item) => item.look.tag?.startsWith("NPS"));

  const draw = (pipe: Pipe, tag = true) => (
    <span className="pz-pipe">
      {pipe.again && !pipe.placed && tag && <span className="pz-again">Again</span>}
      {today?.pose === "end" ? (
        <PipeEnd look={pipe.look} radius={radiusOf(pipe, largest, toScale)} />
      ) : (
        <PipeSide look={pipe.look} />
      )}
      {tag && pipe.look.tag && <span className="pz-tag">{pipe.look.tag}</span>}
    </span>
  );

  return (
    <GamePageFrame title="Pipe Sort" number={today?.number} error={error} onRetry={() => void refetch()}>
      {card && today && (
        <SortingGame
          key={today.date}
          card={card}
          quickSeconds={PIPE_SORT_QUICK_S}
          itemName="pipe"
          holder="cradle"
          wonTitle="All twelve racked"
          face={(pipe) => draw(pipe)}
          small={(pipe) => (
            <span className="pz-pipe" data-wide={today.pose === "side" || undefined}>
              {draw(pipe, false)}
            </span>
          )}
          tray={(tray) => (
            <>
              <Conveyor {...tray} today={today} draw={draw} />
              <div className="flex flex-col gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="self-start"
                  aria-expanded={chartOpen}
                  onClick={() => setChartOpen(!chartOpen)}
                >
                  {chartOpen ? "Hide the chart" : "Look it up in the chart"}
                </Button>
                {chartOpen && <Chart chart={today.chart} />}
              </div>
            </>
          )}
          aside={over && <Chart chart={today.chart} />}
        />
      )}
    </GamePageFrame>
  );
}
