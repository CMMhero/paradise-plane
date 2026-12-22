import type { ShowcaseItem } from "@plaza/contracts";
import { FINISH_ORDER, type CardDef, type Finish } from "./card-model";
import { CARD_BY_ID } from "./catalog";

/** A stored finish word as a finish, `standard` for anything unknown. */
export const finishOf = (finish: string | null | undefined): Finish =>
  FINISH_ORDER.includes(finish as Finish) ? (finish as Finish) : "standard";

/**
 * The card a pinned ref names: `<cardId>:<finish>` (a showcase ref) or a bare card id, with
 * `finish` for the bare id. Null for an unknown or retired id: the caller draws its fallback.
 */
export function cardOfRef(
  ref: string | null | undefined,
  finish?: string | null,
): { card: CardDef; finish: Finish } | null {
  if (!ref) return null;
  const at = ref.indexOf(":");
  const card = CARD_BY_ID.get(at < 0 ? ref : ref.slice(0, at));
  if (!card) return null;
  return { card, finish: finishOf(at < 0 ? finish : ref.slice(at + 1)) };
}

/** The card a pinned card item names (its ref is `<cardId>:<finish>`), or null for any other kind or an unknown id. */
export const showcaseCard = (item: Pick<ShowcaseItem, "kind" | "ref" | "art" | "finish">) =>
  item.kind !== "card" ? null : cardOfRef(item.ref.includes(":") ? item.ref : item.art, item.finish);
