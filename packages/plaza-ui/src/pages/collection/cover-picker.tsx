import { SkinButton } from "../../components/cards/skin-button";
import { Hint } from "../../components/ui/tooltip";
import type { CardsMe, CoverId } from "../../lib/cards-api";

export const COVER_COLOR: Record<CoverId, string> = {
  bara: "#e0352b",
  senja: "#b26ad9",
  sumi: "#4c66cc",
  hutan: "#5c9d5d",
  leather: "#8a5a2c",
  gold: "#d9a93c",
};

/** The cover swatches. A locked cover is disabled and says what unlocks it, in the label and on hover. */
export function CoverPicker({
  covers,
  selected,
  error,
  onPick,
}: {
  covers: CardsMe["covers"];
  selected: CoverId;
  error?: string | null;
  onPick: (cover: CoverId) => void;
}) {
  return (
    <div className="tcg-covers tcg-root" role="group" aria-label="Book cover">
      <span className="text-13 text-secondary">Cover:</span>
      {covers.map((item) => {
        const swatch = (
          <SkinButton
            className="tcg-swatch"
            aria-pressed={selected === item.id}
            disabled={!item.unlocked}
            onClick={() => onPick(item.id)}
            data-cover={item.id}
            data-locked={!item.unlocked || undefined}
          >
            <i style={{ background: COVER_COLOR[item.id] }} />
            {item.name}
            {!item.unlocked && <small>· {item.requirement}</small>}
          </SkinButton>
        );
        return item.unlocked ? (
          <span key={item.id} className="inline-flex">
            {swatch}
          </span>
        ) : (
          <Hint key={item.id} label={item.requirement}>
            <span className="inline-flex">{swatch}</span>
          </Hint>
        );
      })}
      {error && <span className="text-13 text-danger-primary">{error}</span>}
    </div>
  );
}
