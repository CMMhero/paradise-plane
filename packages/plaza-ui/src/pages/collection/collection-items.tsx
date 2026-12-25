import { rulesPrice } from "@plaza/contracts";
import { Check, Pin } from "lucide-react";
import { Link } from "react-router";
import { CoinArt } from "../../components/coins/coin";
import { Button } from "../../components/ui/button";
import { cn } from "../../lib/utils";
import { usePlazaLocation } from "../../plaza-context";
import { rarityColor, rarityLabel, type StyleKind, type ViewItem } from "./collection-model";
import { useCollectionActions } from "./collection-context";
import { itemTip, type TileTip } from "./item-how";
import { ItemPreview, type PreviewSubject } from "./item-preview";
import { TileHint } from "./tile-hint";
import "./collect-tile.css";

export type TileState = "worn" | "owned" | "locked";
const STATE_LABEL: Record<TileState, string> = { worn: "Worn", owned: "Owned", locked: "Locked" };

/** The mark on the picture of what is worn now. */
export function WearingMark() {
  return (
    <span className="ct-worn" data-testid="wearing-mark" aria-hidden>
      <Check /> Wearing
    </span>
  );
}

/**
 * The one tile every collectible list uses (borders, styles, looks, achievements): a preview, a name, and one
 * quiet line under it (`caption`, then the state). The whole tile is a single 44px+ button that opens the detail
 * dialog; every action lives there, so all lists look and behave the same.
 */
export function CollectTile({
  preview,
  heading,
  label,
  caption,
  captionColor,
  state,
  stateLabel,
  onOpen,
  testId = "collection-item",
  data,
  pinned = false,
  tip,
}: {
  preview: React.ReactNode;
  /** The tile's name line. */
  heading: string;
  /** The accessible name, without "Open details". */
  label: string;
  /** What the second line says: a rarity, a progress. */
  caption?: string;
  captionColor?: string;
  state: TileState;
  /** Replaces the state's word (achievements say Earned). */
  stateLabel?: string;
  onOpen: () => void;
  testId?: string;
  data?: Record<string, string | boolean | undefined>;
  /** Pinned to the profile (achievements): a small pin before the state word. */
  pinned?: boolean;
  /** The hover and focus hint: the name, and how it was got or how to get it. */
  tip?: TileTip;
}) {
  const attrs = Object.fromEntries(Object.entries(data ?? {}).map(([key, value]) => [`data-${key}`, value]));
  return (
    <li
      data-testid={testId}
      data-state={state}
      data-pinned={pinned || undefined}
      {...attrs}
      className="min-w-0 [contain-intrinsic-size:auto_170px] [content-visibility:auto]"
    >
      <TileHint tip={tip}>
        {/* oxlint-disable-next-line react/forbid-elements -- a whole tile is the tap target; Button's chrome does not fit */}
        <button
          type="button"
          onClick={onOpen}
          aria-label={`${label}${pinned ? ", pinned to profile" : ""}. Open details`}
          data-worn={state === "worn" || undefined}
          className="ct flex h-full w-full min-w-0 flex-col gap-2 rounded-xl bg-layer-transparent-hover p-2 text-left outline-none transition-colors hover:bg-layer-transparent-active @xl/page:p-2.5"
        >
          <span className="ct-pic">
            {preview}
            {state === "worn" && <WearingMark />}
          </span>
          <span className="flex min-w-0 flex-col px-0.5">
            <span className="truncate text-14 font-medium">{heading}</span>
            <span className="flex min-w-0 items-center gap-1 text-11 text-secondary @4xl/page:text-12">
              {caption && (
                <span
                  className="min-w-0 truncate font-medium"
                  style={captionColor ? { color: captionColor } : undefined}
                >
                  {caption}
                </span>
              )}
              {pinned && (
                <Pin aria-hidden data-testid="pinned-marker" className="size-3 shrink-0 text-accent-primary" />
              )}
              {/* The pill and the lock on the picture say "worn" and "locked", and a plain one is owned: the line keeps
                  its room for the rarity. */}
              <span className={cn("shrink-0", caption && !stateLabel && "sr-only")}>
                {caption && <span aria-hidden>· </span>}
                {stateLabel ?? STATE_LABEL[state]}
              </span>
            </span>
          </span>
        </button>
      </TileHint>
    </li>
  );
}

/** A style, look or border as a tile. Its rarity is the caption; its state is worn, owned or locked. */
export function ItemTile({ item, subject, onOpen }: { item: ViewItem; subject: PreviewSubject; onOpen: () => void }) {
  const { name, how } = useCollectionActions();
  return (
    <CollectTile
      preview={<ItemPreview subject={subject} name={name} locked={!item.owned} />}
      heading={item.name}
      label={`${item.name}, ${rarityLabel(item.rarity)}, ${item.equipped ? "worn" : item.owned ? "owned" : "locked"}`}
      caption={rarityLabel(item.rarity)}
      captionColor={rarityColor(item.rarity)}
      state={item.equipped ? "worn" : item.owned ? "owned" : "locked"}
      onOpen={onOpen}
      tip={itemTip(item, how)}
      data={{ item: item.id, owned: item.owned, rarity: item.rarity }}
    />
  );
}

/** The shared error line under a section. */
export function InlineError({ message }: { message: string | null }) {
  return message ? (
    <p role="alert" className="text-13 text-danger-primary">
      {message}
    </p>
  ) : null;
}

/** The Equip button of a style, in its detail dialog. */
export function EquipButton({ kind, item }: { kind: StyleKind; item: ViewItem }) {
  const { onEquip, equipPending } = useCollectionActions();
  return (
    <Button disabled={!item.owned || item.equipped || equipPending} onClick={() => onEquip(kind, item.id)}>
      {item.equipped ? "Worn" : "Equip"}
    </Button>
  );
}

/** A lobby look part's action in its detail dialog: it is worn in the lobby customiser. */
export function WearInLobby({ item }: { item: ViewItem }) {
  const { href } = usePlazaLocation();
  return item.owned ? (
    <Button asChild size="sm" variant="outline">
      <Link to={href("/lobby")}>Wear in lobby</Link>
    </Button>
  ) : null;
}

/** A locked item the shop sells: its price, and the way there with the item already open. */
export function BuyInShop({ item, shopKey }: { item: ViewItem; shopKey: string }) {
  const { href } = usePlazaLocation();
  const price = item.owned ? null : rulesPrice(item.rules);
  if (price === null) return null;
  return (
    <Button asChild className="max-sm:h-11">
      <Link to={`${href("/collection/shop")}?item=${encodeURIComponent(shopKey)}`} data-testid="buy-in-shop">
        <CoinArt /> Buy for {price} coins
      </Link>
    </Button>
  );
}
