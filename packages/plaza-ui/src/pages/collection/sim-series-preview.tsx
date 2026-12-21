import { SERIES } from "@plaza/contracts";
import { Badge } from "../../components/ui/badge";
import { TcgCard } from "../../components/cards/tcg-card";
import { cardNumber } from "../../components/cards/card-model";
import "./book-filters.css";
import "./collection-book.css";

/**
 * Simulation only: the series that are not out yet (Series 2 today) with every card shown as owned,
 * so an admin can see the whole of what packs will draw from once the series ships.
 */
export function SimSeriesPreview() {
  const unreleased = SERIES.filter((series) => !series.released);
  if (unreleased.length === 0) return null;
  return (
    <div className="tcg-root flex flex-col gap-4" data-testid="sim-unreleased-series">
      {unreleased.map((series) => (
        <section key={series.id} className="flex flex-col gap-3" aria-label={series.name}>
          <div className="flex items-center gap-2">
            <h2 className="text-14 font-semibold">{series.name}</h2>
            <Badge variant="outline">Not released, simulated</Badge>
            <span className="text-12 text-secondary">{series.cards.length} cards</span>
          </div>
          {series.collections.map((collection) => {
            const cards = series.cards.filter((card) => card.collection === collection.id);
            return (
              <div key={collection.id} className="flex flex-col gap-2">
                <h3 className="text-13 font-semibold text-secondary">
                  {collection.name} ({cards.length})
                </h3>
                <div className="tcg-filtered">
                  {cards.map((card) => (
                    <div className="tcg-pocket" key={card.id} data-slot-state="owned">
                      <TcgCard
                        card={card}
                        finish={card.rarity === "mythic" ? "rainbow" : "standard"}
                        total={series.cards.length}
                        tilt={0.4}
                      />
                      <span className="sr-only">
                        {cardNumber(card.no)} {card.name}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </section>
      ))}
    </div>
  );
}
