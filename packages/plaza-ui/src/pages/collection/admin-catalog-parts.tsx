import type { CatalogItem } from "@plaza/contracts";
import { AvatarBorder, ProfileFrame, StyledName } from "../../components/cosmetics";
import { CARD_BY_ID } from "../../components/cards/catalog";
import { RARITY_INFO } from "../../components/cards/card-model";
import { TcgCard } from "../../components/cards/tcg-card";
import { TrophyCup, type CupTone } from "../../components/cards/trophy-cup";
import { Avatar, AvatarFallback } from "../../components/ui/avatar";
import { Badge } from "../../components/ui/badge";
import { cn } from "../../lib/utils";
import { COVER_COLOR } from "./cover-picker";
import { PackMini } from "./pack-face";
import type { ItemMeta } from "./item-filter";

/** The share as "12%", with "<1%" for a sliver so a real owner never reads as zero. */
export const sharePercent = (pct: number, owners: number) =>
  owners > 0 && pct < 0.01 ? "<1%" : `${Math.round(pct * 100)}%`;

/** The filter's view of a catalog row: "owned" means at least one active member owns it. */
export const catalogMeta = (item: CatalogItem): ItemMeta => ({
  name: item.name,
  text: [
    item.requirement,
    item.group ?? "",
    item.series ?? "",
    item.released ? "" : "not released",
    item.hidden ? "hidden secret" : "",
  ].join(" "),
  rarity: item.rarity,
  owned: (item.owned_by ?? 0) > 0,
  category: item.group,
  tier: null,
});

/** Who owns it: the count, the share, a bar, and a loud flag when nobody does yet. */
export function Ownership({ item }: { item: CatalogItem }) {
  if (item.owned_by === null || item.owned_pct === null)
    return (
      <span className="text-12 text-secondary" data-testid="ownership" data-owned="n/a">
        Not tracked per member
      </span>
    );
  const nobody = item.released && item.owned_by === 0;
  return (
    <div
      className="flex flex-col gap-1"
      data-testid="ownership"
      data-owned={item.owned_by}
      data-nobody={nobody || undefined}
    >
      <div className="flex items-center justify-between gap-2 text-12 tabular-nums">
        <span className={nobody ? "font-semibold text-warning-primary" : "text-secondary"}>
          {nobody ? "Owned by nobody yet" : `Owned by ${item.owned_by}`}
        </span>
        <span className="font-medium">{sharePercent(item.owned_pct, item.owned_by)}</span>
      </div>
      <span className="h-1.5 overflow-hidden rounded-full bg-layer-1" aria-hidden>
        <i
          className="block h-full rounded-full bg-accent-strong"
          style={{ width: `${Math.round(item.owned_pct * 100)}%` }}
        />
      </span>
    </div>
  );
}

const TROPHY_TONE: Record<string, CupTone> = {
  "trophy-person-1": "gold",
  "trophy-person-2": "silver",
  "trophy-person-3": "bronze",
  "trophy-division": "division",
};

/** The same renderer the hub and Space use for this kind of item (card face, ring, name, frame, backdrop, cup, cover, pack). */
export function CatalogPreview({ item }: { item: CatalogItem }) {
  switch (item.category) {
    case "border":
      return (
        <AvatarBorder border={item.id} size={56}>
          <Avatar className="size-14">
            <AvatarFallback className="text-16 font-semibold">AB</AvatarFallback>
          </Avatar>
        </AvatarBorder>
      );
    case "name_style":
      return (
        <StyledName nameStyle={item.id} as="strong" className="text-18">
          Ana Budi
        </StyledName>
      );
    case "card_style":
      return (
        <ProfileFrame cardStyle={item.id} background="none" className="rounded-lg">
          <div className="rounded-md bg-surface-1 px-4 py-3 text-13">Profile card</div>
        </ProfileFrame>
      );
    case "background":
      return (
        <ProfileFrame cardStyle="default" background={item.id} className="rounded-lg p-3">
          <div className="rounded-md bg-surface-1 px-4 py-3 text-13">Behind the card</div>
        </ProfileFrame>
      );
    case "achievements":
      return (
        <span className="text-32 leading-none" aria-hidden>
          {item.emoji ?? "🏅"}
        </span>
      );
    case "trophies":
      return TROPHY_TONE[item.id] ? (
        <TrophyCup tone={TROPHY_TONE[item.id]!} className="h-14 w-20" />
      ) : (
        <span className="text-32">🏆</span>
      );
    case "covers":
      return (
        <span
          className="block h-14 w-10 rounded-sm shadow-raised-200"
          style={{ background: COVER_COLOR[item.id as keyof typeof COVER_COLOR] ?? "#888" }}
          aria-hidden
        />
      );
    case "packs":
      return <PackMini kind={item.id as "standard"} className="w-14" />;
    default:
      return null;
  }
}

/** One catalog row for every category but the cards: preview, name, rarity, requirement, flags and ownership. */
export function CatalogTile({ item, previewOwned }: { item: CatalogItem; previewOwned: boolean }) {
  const nobody = item.released && item.owned_by === 0;
  const color = item.rarity ? RARITY_INFO[item.rarity].color : undefined;
  return (
    <li
      data-testid="catalog-item"
      data-item={item.id}
      data-category={item.category}
      data-released={item.released}
      data-nobody={nobody || undefined}
      className={cn(
        "flex flex-col gap-2 rounded-xl border-l-4 bg-surface-1 p-3",
        nobody && !previewOwned && "ring-1 ring-warning-primary/60",
        !item.released && !previewOwned && "opacity-60",
      )}
      style={{ borderLeftColor: color ?? "transparent" }}
    >
      <div className="flex min-h-14 items-center justify-center">
        <CatalogPreview item={item} />
      </div>
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col">
          <span className="truncate text-14 font-medium">{item.name}</span>
          <span className="text-12 font-semibold" style={{ color }}>
            {item.rarity ? RARITY_INFO[item.rarity].label : (item.tier ?? "")}
          </span>
        </div>
        <div className="flex flex-wrap justify-end gap-1">
          {!item.released && <Badge variant="outline">Not released</Badge>}
          {item.hidden && <Badge variant="secondary">Hidden</Badge>}
          {item.animated && <Badge variant="ghost">Animated</Badge>}
          {previewOwned && <Badge>Preview</Badge>}
        </div>
      </div>
      <p className="text-12 text-secondary" data-testid="catalog-requirement">
        {item.requirement}
      </p>
      {item.note && <p className="text-12 text-secondary">{item.note}</p>}
      {item.tiers.length > 0 && (
        <ul className="flex flex-wrap gap-1" aria-label="Tiers">
          {item.tiers.map((tier) => (
            <li key={tier.tier}>
              <Badge variant="outline">
                SCH {tier.tier}: {tier.threshold} ({tier.owned_by})
              </Badge>
            </li>
          ))}
        </ul>
      )}
      {item.pack && (
        <p className="text-12 text-secondary tabular-nums" data-testid="pack-odds">
          {item.pack.size} cards, floor {item.pack.floor}
          {item.pack.guaranteed ? `, ${item.pack.guaranteed.slots}x ${item.pack.guaranteed.rarity}+` : ""}. Odds{" "}
          {Object.entries(item.pack.rates)
            .filter(([, rate]) => rate > 0)
            .map(([rarity, rate]) => `${rarity} ${rate}%`)
            .join(", ")}
          . Finish{" "}
          {Object.entries(item.pack.finish)
            .map(([finish, rate]) => `${finish} ${rate}%`)
            .join(", ")}
          .
        </p>
      )}
      <div className="mt-auto">
        <Ownership item={item} />
      </div>
    </li>
  );
}

/** One card: the real card face (standard, or rainbow for a mythic), its number and how many own each finish. */
export function CatalogCardTile({ item, previewOwned }: { item: CatalogItem; previewOwned: boolean }) {
  const card = CARD_BY_ID.get(item.id);
  const nobody = item.released && item.owned_by === 0;
  const first = item.card?.finishes[0]?.finish;
  return (
    <div
      className={cn("flex flex-col gap-1", !item.released && !previewOwned && "opacity-60")}
      data-testid="catalog-card"
      data-item={item.id}
      data-released={item.released}
      data-nobody={nobody || undefined}
    >
      <div
        className={cn("tcg-pocket", nobody && !previewOwned && "ring-2 ring-warning-primary/70")}
        data-slot-state="owned"
      >
        {card ? (
          <TcgCard card={card} finish={(first ?? "standard") as "standard"} tilt={0.4} interactive={false} />
        ) : (
          <span className="text-12">{item.name}</span>
        )}
      </div>
      <div className="flex flex-col text-12 leading-tight">
        <span className="truncate font-medium">
          {String(item.card?.no ?? "").padStart(3, "0")} {item.name}
        </span>
        <Ownership item={item} />
        {item.card && item.card.finishes.length > 1 && (
          <span className="text-secondary tabular-nums">
            {item.card.finishes.map((f) => `${f.finish} ${f.owned_by}`).join(" · ")}
          </span>
        )}
        {!item.released && <Badge variant="outline">Not released</Badge>}
      </div>
    </div>
  );
}
