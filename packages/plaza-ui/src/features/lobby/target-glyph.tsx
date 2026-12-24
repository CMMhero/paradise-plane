import { WalletCards } from "lucide-react";
import { TrophyCup } from "../../components/cards/trophy-cup";
import { HELD_CARD_ID } from "./held-card-toy";
import type { GlyphArt } from "./interact-targets";
import { ItemArt } from "./item-art-view";

/** The picture of a choice, `size` CSS pixels: the item itself, a card for the one in your hand, a cup for a showcase, else its emoji. */
export function TargetGlyph({ emoji, art, size }: { emoji: string; art?: GlyphArt; size: number }) {
  if (art === "showcase") return <TrophyCup tone="gold" className="block" style={{ height: size * 0.95 }} />;
  if (art?.item === HELD_CARD_ID)
    return <WalletCards aria-hidden className="block" style={{ width: size, height: size }} />;
  if (art) return <ItemArt id={art.item} size={Math.round(size * 1.15)} className="block" />;
  return (
    <span aria-hidden className="block leading-none" style={{ fontSize: size }}>
      {emoji}
    </span>
  );
}
