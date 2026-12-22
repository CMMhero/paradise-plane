import type { ShowcaseRef } from "@plaza/contracts";
import { Sparkles } from "lucide-react";
import type { ReactNode } from "react";
import type { Rarity } from "../../components/cards/card-model";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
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
  /** What to pin; null when the item cannot be shown off (or is not owned). */
  show?: ShowcaseRef | null;
  /** An achievement's tier ladder and progress, under "How to get it". */
  ladder?: ReactNode;
  /** The item's own buttons (Equip, Wear in lobby, Use cover, Pin to profile), rendered before Show off. */
  actions?: ReactNode;
  /**
   * When the person got it (ISO). Null: owned, but nothing stored says when (shown as "Unlocked before
   * tracking"). Undefined: say nothing (free items, an older server, or a rule with no record).
   */
  unlockedAt?: string | null;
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

/** "Show off" / "Remove from showcase" for one owned item. */
export function ShowOffButton({ item, className }: { item: ShowcaseRef; className?: string }) {
  const { pins } = useCollectionActions();
  const on = pins.has(item);
  const blocked = !on && pins.full;
  return (
    <>
      <Button
        variant={on ? "outline" : "secondary"}
        className={className}
        disabled={pins.pending || blocked}
        aria-pressed={on}
        data-testid="show-off"
        onClick={() => pins.toggle(item)}
      >
        <Sparkles aria-hidden />
        {on ? "Remove from showcase" : "Show off"}
      </Button>
      {blocked && (
        <p className="w-full text-12 text-secondary">
          Your showcase is full ({pins.max} of {pins.max}). Remove one first, here or in the lobby's Showcase menu.
        </p>
      )}
      {pins.error && (
        <p role="alert" className="w-full text-12 text-danger-primary">
          {pins.error}
        </p>
      )}
    </>
  );
}

/**
 * One collectible up close: a large preview (dimmed with the requirement when locked), its rarity,
 * how to get it, and the actions. On a phone the shared dialog is a bottom sheet with safe-area padding.
 */
export function CollectibleDetail({ data, onClose }: { data: DetailData | null; onClose: () => void }) {
  return (
    <Dialog open={data !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md" data-testid="collectible-detail">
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
      <ItemPreview subject={data.subject} name={name} wearing={wearing} size="large" locked={!data.owned} />
      <div className="flex flex-col gap-1">
        <h3 className="text-12 font-semibold tracking-wide text-secondary uppercase">
          {data.owned ? "How you got it" : "How to get it"}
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
      {(data.actions || (data.owned && data.show)) && (
        <div className="flex flex-wrap gap-2 pb-1" data-testid="detail-actions">
          {data.actions}
          {data.owned && data.show && <ShowOffButton item={data.show} />}
        </div>
      )}
    </>
  );
}
