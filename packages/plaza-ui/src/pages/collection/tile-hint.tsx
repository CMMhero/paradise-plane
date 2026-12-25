import type { ReactElement } from "react";
import { Hint } from "../../components/ui/tooltip";
import type { TileTip } from "./item-how";

/** The hover and focus hint of a tile. The dot repeats nothing: the rarity is written beside it. */
export function TileHint({ tip, children }: { tip: TileTip | undefined; children: ReactElement }) {
  if (!tip) return children;
  return (
    <Hint
      label={
        <span className="flex max-w-60 flex-col gap-0.5 text-left" data-testid="tile-tip">
          <b className="text-13">{tip.name}</b>
          {tip.rarity && <span>{tip.rarity}</span>}
          <span>{tip.how}</span>
        </span>
      }
    >
      {children}
    </Hint>
  );
}
