import {
  COSMETIC_KINDS,
  RARITIES,
  type EquippedStyles,
  type LobbyAvatar,
  type PersonShowcase,
  type ShowcaseItem,
} from "@plaza/contracts";
import { useMemo, useState } from "react";
import { showcaseCard } from "../../components/cards/card-ref";
import { CardInspector, type Inspected } from "../../components/cards/card-inspector";
import type { Rarity } from "../../components/cards/card-model";
import { stylesOf, usePeopleStyles } from "../../components/cosmetics";
import { Button } from "../../components/ui/button";
import { cn } from "../../lib/utils";
import { CollectibleDetail, unlockedText, type DetailData } from "./collectible-detail";
import { CollectionProvider } from "./collection-context";
import { CollectTile } from "./collection-items";
import { rarityColor, rarityLabel } from "./collection-model";
import type { TileTip } from "./item-how";
import { ItemPreview, showcaseSubject } from "./item-preview";
import { PersonaProvider, type Persona } from "./persona";

/** What is known about how one thing was got: words, and when (ISO). `ways`: only the ways there are. */
export type Got = { how: string; at?: string | null; ways?: boolean };
/** Things whose line says more than their kind and rarity: which season, which print. */
const TOLD: ReadonlySet<ShowcaseItem["kind"]> = new Set(["card", "trophy", "badge", "achievement"]);
export const showcaseKey = (item: Pick<ShowcaseItem, "kind" | "ref">) => `${item.kind}:${item.ref}`;

const rarityOf = (item: ShowcaseItem): Rarity | null =>
  (RARITIES as readonly string[]).includes(item.tone) ? (item.tone as Rarity) : null;
const capital = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

/** Whether they have it on now: a style on their profile, a part on their figure. */
function wornNow(item: ShowcaseItem, wearing: EquippedStyles, avatar: LobbyAvatar | null): boolean {
  if (item.kind === "look") {
    const at = item.ref.indexOf(":");
    return avatar !== null && String(avatar[item.ref.slice(0, at) as keyof LobbyAvatar]) === item.ref.slice(at + 1);
  }
  return (
    (COSMETIC_KINDS as readonly string[]).includes(item.kind) &&
    wearing[item.kind as (typeof COSMETIC_KINDS)[number]] === item.ref
  );
}

const nothing = () => {};

/**
 * Somebody's showcase in the Collection's own tiles, drawn on that person: their figure, their picture, their name.
 * A tile opens the Collection's detail, only to look at. The lobby's popup and panel, the profile and the top of the
 * Collection all use this one.
 */
export function ShowcaseTiles({
  sub,
  name,
  items,
  persona,
  gotOf,
  own = false,
  strip = false,
}: {
  /** Whose they are, for the styles they wear; null leaves the plain ones. */
  sub: string | null;
  name: string;
  items: readonly ShowcaseItem[];
  persona: Persona | null;
  gotOf: (item: ShowcaseItem) => Got | null;
  own?: boolean;
  /** One row that scrolls sideways, for the top of the Collection. */
  strip?: boolean;
}) {
  const [open, setOpen] = useState<ShowcaseItem | null>(null);
  const [card, setCard] = useState<Inspected | null>(null);
  const subs = useMemo(() => (sub ? [sub] : []), [sub]);
  const wearing = stylesOf(usePeopleStyles(subs), sub ?? "");
  const avatar = persona?.avatar ?? null;

  const tile = (item: ShowcaseItem) => {
    const rarity = rarityOf(item);
    const worn = wornNow(item, wearing, avatar);
    const got = gotOf(item);
    const since = unlockedText(true, got?.at ?? undefined);
    const caption = rarity ? rarityLabel(rarity) : capital(item.tone);
    const tip: TileTip = {
      name: item.label,
      rarity: caption,
      how: [got?.how ?? item.detail, since].filter(Boolean).join(" · "),
    };
    return (
      <CollectTile
        key={showcaseKey(item)}
        testId="showcase-item"
        preview={<ItemPreview subject={showcaseSubject(item)} name={name} wearing={wearing} />}
        heading={item.label}
        label={`${item.label}, ${caption}${worn ? ", worn" : ""}`}
        caption={caption}
        captionColor={rarity ? rarityColor(rarity) : undefined}
        state={worn ? "worn" : "owned"}
        stateLabel={worn ? undefined : item.kind === "trophy" ? "Won" : rarity ? undefined : "Earned"}
        onOpen={() => setOpen(item)}
        tip={tip}
        data={{ item: showcaseKey(item), rarity: rarity ?? undefined }}
      />
    );
  };

  const detail = (item: ShowcaseItem): DetailData => {
    const got = gotOf(item);
    const found = showcaseCard(item);
    return {
      title: item.label,
      subject: showcaseSubject(item),
      rarity: rarityOf(item) ?? undefined,
      owned: true,
      theirs: !own,
      anyWay: got?.ways,
      badges: wornNow(item, wearing, avatar) ? ["Worn"] : undefined,
      how: got?.how ?? item.detail,
      more: got && TOLD.has(item.kind) && !got.how.includes(item.detail) ? [item.detail] : undefined,
      unlockedAt: got?.at ?? undefined,
      actions: found && (
        <Button
          variant="outline"
          onClick={() => {
            setOpen(null);
            setCard({ card: found.card, finish: found.finish });
          }}
        >
          See the card up close
        </Button>
      ),
    };
  };

  const body = (
    <CollectionProvider name={name} wearing={wearing} onEquip={nothing} equipPending={false} how={() => ""}>
      <ul
        data-testid="showcase-items"
        className={cn(
          strip
            ? "flex gap-1 overflow-x-auto pb-1 [&>li]:w-36 [&>li]:shrink-0"
            : "grid grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] gap-1",
        )}
      >
        {items.map(tile)}
      </ul>
      <CollectibleDetail data={open && detail(open)} onClose={() => setOpen(null)} />
      <CardInspector inspected={card} onClose={() => setCard(null)} />
    </CollectionProvider>
  );
  return persona ? <PersonaProvider value={persona}>{body}</PersonaProvider> : body;
}

/** How each thing in a showcase was got, from the answer about that person. */
export const gotFrom =
  (got: PersonShowcase["got"]) =>
  (item: ShowcaseItem): Got | null =>
    got?.[showcaseKey(item)] ?? null;
