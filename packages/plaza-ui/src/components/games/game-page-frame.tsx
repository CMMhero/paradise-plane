import type { GameId } from "@plaza/contracts";
import { useGame } from "../../hooks/use-games";
import { GameIcon } from "./game-icon";
import { HowToPlay } from "./how-to";
import { Card } from "../ui/card";
import { LoadError } from "../ui/load-state";
import { Skeleton } from "../ui/skeleton";
import { PageHeader } from "../ui/page-header";
import { usePlazaLocation } from "../../plaza-context";

type BoardShape = "letters" | "pipes" | "words" | "stage" | "bins" | "form";

const SHAPE: Record<GameId, BoardShape> = {
  "kata-pipa": "letters",
  "sambung-pipa": "pipes",
  "group-up": "words",
  "spec-match": "form",
  "fitting-fit": "bins",
  "pipe-sort": "bins",
  "whats-that-part": "stage",
  "rack-run": "stage",
};

type Props = {
  title: string;
  number: number | undefined;
  error: Error | null;
  onRetry: () => void;
  game: GameId;
  children: React.ReactNode;
};

const cells = (count: number, className: string) =>
  Array.from({ length: count }, (_, i) => <Skeleton key={i} className={className} />);

/** The board's outline at its own size, so nothing jumps when the day's puzzle arrives. */
function Shape({ of }: { of: BoardShape }) {
  return (
    <div role="status" className="flex w-full flex-col items-center">
      <span className="sr-only">Loading…</span>
      {of === "letters" && (
        <div className="grid w-full max-w-[min(20rem,100%)] grid-cols-5 gap-1.5 pt-4">
          {cells(30, "aspect-square rounded-md")}
        </div>
      )}
      {of === "pipes" && <Skeleton className="mt-9 aspect-square w-full max-w-md rounded-xl" />}
      {of === "words" && (
        <div className="grid w-full max-w-lg grid-cols-4 gap-1.5 pt-8 @xl/page:gap-2">
          {cells(16, "h-16 rounded-lg @xl/page:h-20")}
        </div>
      )}
      {of === "stage" && (
        <div className="grid w-full max-w-lg grid-cols-2 gap-2 pt-8">
          <Skeleton className="col-span-2 aspect-[7/5] max-h-[42vh] w-full rounded-xl" />
          <Skeleton className="col-span-2 my-1 h-5 w-40" />
          {cells(4, "h-14 rounded-xl")}
        </div>
      )}
      {of === "bins" && (
        <div className="grid w-full max-w-2xl grid-cols-4 gap-1.5 pt-14">{cells(12, "aspect-square rounded-lg")}</div>
      )}
      {of === "form" && (
        <div className="flex w-full max-w-lg flex-col gap-4 pt-8">
          <Skeleton className="h-40 rounded-xl" />
          <Skeleton className="h-64 rounded-xl" />
        </div>
      )}
    </div>
  );
}

/** Header with "How to play", loading and error states shared by every game page. */
export function GamePageFrame({ title, number, error, onRetry, game, children }: Props) {
  const { href } = usePlazaLocation();
  const { card } = useGame(game);
  return (
    <section className="flex flex-col gap-4">
      <PageHeader
        back={{ to: href("/games"), label: "Games" }}
        title={
          <>
            <GameIcon game={game} className="mr-2.5 inline-block size-8 align-[-0.6rem]" />
            {title}
            {number !== undefined && <span className="ml-2 text-secondary tabular-nums">#{number}</span>}
          </>
        }
        actions={<HowToPlay game={game} played={card?.stats.played ?? null} />}
      />
      {error ? (
        <Card>
          <LoadError onRetry={onRetry}>The game did not load.</LoadError>
        </Card>
      ) : number === undefined ? (
        <Shape of={SHAPE[game]} />
      ) : (
        children
      )}
    </section>
  );
}
