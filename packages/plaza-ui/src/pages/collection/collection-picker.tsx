import { COLLECTIONS_BY_GROUP } from "@plaza/contracts";
import { ChevronDown } from "lucide-react";
import { COLLECTION_ICON, type CollectionId } from "../../components/cards/card-model";
import { SkinButton } from "../../components/cards/skin-button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "../../components/ui/dropdown-menu";
import type { CardsMe } from "../../lib/cards-api";

/**
 * Every collection under its heading, with how much of it is filled. The chips beside it only cover one heading, so
 * this is the way around the book. One column with thumb-size rows on a phone, two from `sm`.
 */
export function CollectionPicker({
  value,
  onChange,
  counts,
}: {
  value: CollectionId;
  onChange: (next: CollectionId) => void;
  counts: CardsMe["totals"]["by_collection"];
}) {
  const heading = COLLECTIONS_BY_GROUP.find((g) => g.collections.some((c) => c.id === value));
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <SkinButton className="cb-chip cb-pick" aria-label={`${heading?.name}: choose a collection`}>
          {heading?.name}
          <ChevronDown aria-hidden className="size-3.5" />
        </SkinButton>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        collisionPadding={12}
        className="max-h-[min(70dvh,32rem)] w-[min(92vw,34rem)] overflow-y-auto overscroll-contain"
      >
        <DropdownMenuRadioGroup value={value} onValueChange={(next) => onChange(next as CollectionId)}>
          {COLLECTIONS_BY_GROUP.map((group) => (
            <DropdownMenuGroup key={group.id} className="pb-1.5" aria-label={group.name}>
              <DropdownMenuLabel>{group.name}</DropdownMenuLabel>
              <div className="grid sm:grid-cols-2">
                {group.collections.map((item) => {
                  const count = counts[item.id];
                  return (
                    <DropdownMenuRadioItem key={item.id} value={item.id} className="min-h-11 gap-2 sm:min-h-9">
                      <svg
                        viewBox="0 0 24 24"
                        aria-hidden
                        className="size-4 shrink-0 text-secondary"
                        dangerouslySetInnerHTML={{ __html: COLLECTION_ICON[item.id] }}
                      />
                      <span className="min-w-0 flex-1 truncate">{item.name}</span>
                      {count && (
                        <span className="text-12 tabular-nums text-secondary">
                          {count.owned}/{count.total}
                        </span>
                      )}
                    </DropdownMenuRadioItem>
                  );
                })}
              </div>
            </DropdownMenuGroup>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
