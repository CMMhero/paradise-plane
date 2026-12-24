import type { ShowcaseItem } from "@plaza/contracts";
import { Medal } from "../../components/achievements/medal";
import { TrophyCup } from "../../components/cards/trophy-cup";
import { ItemArt } from "./item-art-view";
import { showcaseMark } from "./showcase-marks";

/**
 * One showcase item as a picture alone, `size` CSS pixels, for the plate and the small round slots: the
 * gadget itself, the medal, the cup, and for things that are worn (a border, a look) their mark.
 */
export function ShowcaseArt({ item, size, idle = false }: { item: ShowcaseItem; size: number; idle?: boolean }) {
  const mark = showcaseMark(item);
  if (mark.kind === "item") return <ItemArt id={mark.id} size={size} idle={idle} />;
  if (mark.kind === "medal") return <Medal code={mark.code} tier={item.tone} size={size} />;
  if (mark.kind === "trophy") return <TrophyCup tone={mark.tone} style={{ height: size * 0.72 }} />;
  return (
    <svg
      viewBox="0 0 24 24"
      width={size * 0.62}
      height={size * 0.62}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      // Our own constant emblem (contracts medal-art.ts).
      dangerouslySetInnerHTML={{ __html: mark.markup }}
    />
  );
}
