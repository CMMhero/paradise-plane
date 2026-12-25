import type { ReactNode } from "react";
import type { Rarity } from "../../components/cards/card-model";
import { Badge } from "../../components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "../../components/ui/dialog";
import { useCollectionActions } from "./collection-context";
import { rarityColor, rarityLabel } from "./collection-model";
import { ItemPreview, type PreviewSubject } from "./item-preview";

/** Everything one detail dialog shows. Built by the section that owns the item, so this stays presentational. */
export type DetailData = {
  title: string;
  subject: PreviewSubject;
  rarity?: Rarity;
  owned: boolean;
  /** Small labels next to the rarity: "Worn", "Animated", "Kept from before". */
  badges?: readonly string[];
  /** How to get it: the requirement, or what the achievement asks for. */
  how: string;
  /** A second line under it: progress toward the next tier, the seasons it was won in. */
  more?: readonly string[];
  /** An achievement's tier ladder and progress, under "How to get it". */
  ladder?: ReactNode;
  /** The item's own buttons (Equip, Wear in lobby, Use cover, Pin to profile). */
  actions?: ReactNode;
  /**
   * When the person got it (ISO). Null: owned, but nothing stored says when (shown as "Unlocked before
   * tracking"). Undefined: say nothing (free items, an older server, or a rule with no record).
   */
  unlockedAt?: string | null;
  /** Somebody else's thing, only to look at: the words say "they". */
  theirs?: boolean;
  /** It is owned, but nothing says how it was got: `how` lists the ways. */
  anyWay?: boolean;
};

const UNLOCK_DAY = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Jakarta",
});

/** "Unlocked 3 Nov 2026", "Unlocked before tracking", or null when nothing should show. */
export function unlockedText(owned: boolean, unlockedAt: string | null | undefined): string | null {
  if (!owned || unlockedAt === undefined) return null;
  if (unlockedAt === null) return "Unlocked before tracking";
  const at = new Date(unlockedAt);
  return Number.isNaN(at.getTime()) ? null : `Unlocked ${UNLOCK_DAY.format(at)}`;
}

/** Focus on the dialog itself: on the preview's first button its tip would open, and take the first Esc. */
export function focusDialog(event: Event) {
  event.preventDefault();
  (event.currentTarget as HTMLElement | null)?.focus({ preventScroll: true });
}

/**
 * One collectible up close: a large preview (dimmed with the requirement when locked), its rarity,
 * how to get it, and the actions. On a phone the shared dialog is a bottom sheet with safe-area padding.
 */
export function CollectibleDetail({ data, onClose }: { data: DetailData | null; onClose: () => void }) {
  return (
    <Dialog open={data !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md" data-testid="collectible-detail" onOpenAutoFocus={focusDialog}>
        {data && <DetailBody data={data} />}
      </DialogContent>
    </Dialog>
  );
}

/** Mounted only while the dialog is open, so a closed dialog needs no `CollectionProvider`. */
function DetailBody({ data }: { data: DetailData }) {
  const { name, wearing } = useCollectionActions();
  const unlocked = unlockedText(data.owned, data.unlockedAt);
  return (
    <>
      <DialogHeader>
        <DialogTitle className="pr-10">{data.title}</DialogTitle>
        <DialogDescription className="flex flex-wrap items-center gap-1.5">
          {data.rarity && (
            <span className="font-semibold" style={{ color: rarityColor(data.rarity) }}>
              {rarityLabel(data.rarity)}
            </span>
          )}
          <Badge variant={data.owned ? "secondary" : "outline"}>{data.owned ? "Owned" : "Locked"}</Badge>
          {data.badges?.map((badge) => (
            <Badge key={badge} variant="outline">
              {badge}
            </Badge>
          ))}
        </DialogDescription>
      </DialogHeader>
      <ItemPreview subject={data.subject} name={name} wearing={wearing} size="large" locked={!data.owned} detail />
      <div className="flex flex-col gap-1">
        <h3 className="text-12 font-semibold tracking-wide text-secondary uppercase">
          {data.owned && !data.anyWay ? (data.theirs ? "How they got it" : "How you got it") : "How to get it"}
        </h3>
        <p className="text-14" data-testid="detail-how">
          {data.how}
        </p>
        {unlocked && (
          <p className="text-13 text-secondary" data-testid="detail-unlocked">
            {unlocked}
          </p>
        )}
        {data.more?.map((line) => (
          <p key={line} className="text-13 text-secondary">
            {line}
          </p>
        ))}
      </div>
      {data.ladder}
      {data.actions && (
        <div className="flex flex-wrap gap-2 pb-1" data-testid="detail-actions">
          {data.actions}
        </div>
      )}
    </>
  );
}
