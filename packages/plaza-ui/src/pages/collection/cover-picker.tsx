import { useState } from "react";
import { SkinButton } from "../../components/cards/skin-button";
import { Button } from "../../components/ui/button";
import type { CardsMe, CoverId } from "../../lib/cards-api";
import { CollectibleDetail } from "./collectible-detail";
import { coverDetail } from "./detail-data";
import { ItemPreview } from "./item-preview";

export const COVER_COLOR: Record<CoverId, string> = {
  bara: "#e0352b",
  senja: "#b26ad9",
  sumi: "#4c66cc",
  hutan: "#5c9d5d",
  leather: "#8a5a2c",
  gold: "#d9a93c",
};

/**
 * The book covers as small tiles with the real cover drawn on them. Tap one to open it up close
 * (what it takes to unlock, Use, Show off); an unlocked one also has a one-tap Use under it. A locked
 * cover is dimmed with its requirement, never hidden.
 */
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
  const [open, setOpen] = useState<CoverId | null>(null);
  const current = covers.find((cover) => cover.id === open) ?? null;
  const use = (cover: CardsMe["covers"][number]) => (
    <Button
      disabled={!cover.unlocked || selected === cover.id}
      onClick={() => {
        onPick(cover.id);
        setOpen(null);
      }}
    >
      {selected === cover.id ? "In use" : "Use this cover"}
    </Button>
  );
  return (
    <div className="tcg-covers tcg-root" role="group" aria-label="Book cover">
      <span className="tcg-covers-t">Cover</span>
      <ul className="tcg-cover-row">
        {covers.map((cover) => (
          <li key={cover.id} className="tcg-cover-tile">
            <SkinButton
              className="tcg-cover-open"
              aria-pressed={selected === cover.id}
              aria-label={`${cover.name} cover${cover.unlocked ? "" : `, locked: ${cover.requirement}`}. Open details`}
              onClick={() => setOpen(cover.id)}
              data-cover={cover.id}
              data-locked={!cover.unlocked || undefined}
            >
              <ItemPreview
                subject={{ kind: "cover", id: cover.id }}
                name=""
                locked={!cover.unlocked}
                className="h-24 bg-transparent"
              />
              <span className="tcg-cover-name">{cover.name}</span>
              {!cover.unlocked && <small>{cover.requirement}</small>}
            </SkinButton>
            {cover.unlocked && selected !== cover.id && (
              <SkinButton className="tcg-cover-use" onClick={() => onPick(cover.id)}>
                Use
              </SkinButton>
            )}
          </li>
        ))}
      </ul>
      {error && <span className="text-13 text-danger-primary">{error}</span>}
      <CollectibleDetail
        data={current && coverDetail(current, selected === current.id, current.unlocked ? use(current) : undefined)}
        onClose={() => setOpen(null)}
      />
    </div>
  );
}
