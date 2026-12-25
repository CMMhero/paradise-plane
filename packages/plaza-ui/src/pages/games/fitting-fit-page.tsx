import { FITTING_FIT_QUICK_S, type FittingFitToday } from "@plaza/contracts";
import { cardArtSources } from "../../components/cards/card-art";
import { GamePageFrame } from "../../components/games/game-page-frame";
import { SortingGame } from "../../components/games/sorting-game";
import { useGame } from "../../hooks/use-games";

type Part = FittingFitToday["items"][number];

/** A part as it lies in the tray: its render and name, or the name alone, stamped like a tag. */
function PartTile({ part }: { part: Part }) {
  return (
    <>
      {part.again && !part.placed && <span className="pz-again">Again</span>}
      {part.art && (
        <img {...cardArtSources(part.art)} sizes="(max-width: 639px) 90px, 160px" alt="" draggable={false} />
      )}
      <b>{part.label}</b>
    </>
  );
}

const SmallPart = ({ part }: { part: Part }) =>
  part.art ? <img {...cardArtSources(part.art)} sizes="66px" alt="" draggable={false} /> : <small>{part.label}</small>;

export function FittingFitPage() {
  const { card, error, refetch } = useGame("fitting-fit");
  return (
    <GamePageFrame
      game="fitting-fit"
      title="Fitting Fit"
      number={card?.today.number}
      error={error}
      onRetry={() => void refetch()}
    >
      {card && (
        <SortingGame
          key={card.today.date}
          card={card}
          quickSeconds={FITTING_FIT_QUICK_S}
          itemName="part"
          holder="crate"
          wonTitle="All twelve sorted"
          face={(part) => (
            <span className="pz-tile flex size-full flex-col" data-plain={part.art ? undefined : true}>
              <PartTile part={part} />
            </span>
          )}
          small={(part) => <SmallPart part={part} />}
          tray={({ items, part }) => (
            // Every part keeps its place, so nothing moves under the hand while sorting.
            <ul className="pz-tray" aria-label="Parts to sort">
              {items.map((item) => (
                <li key={item.id} className="min-w-0">
                  {item.placed ? (
                    <span className="pz-gap pz-tile block" />
                  ) : (
                    // oxlint-disable-next-line react/forbid-elements -- game board: a part to pick up, not a UI button
                    <button {...part(item)}>
                      <span className="pz-tile flex w-full flex-col" data-plain={item.art ? undefined : true}>
                        <PartTile part={item} />
                      </span>
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        />
      )}
    </GamePageFrame>
  );
}
