import type { Surface, WidgetDef, WidgetKey } from "@plaza/contracts";
import { Plus } from "lucide-react";
import { Button } from "../components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "../components/ui/sheet";
import { CatalogList, useWidgetCatalog } from "./widget-catalog";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  surface: Surface;
  onPick: (widget: WidgetKey) => void;
  /** Widgets already on the board, marked as such. Adding one again is allowed. */
  present?: ReadonlySet<WidgetKey>;
  /** Narrows the list further, such as room-safe widgets for a room board. */
  allow?: (def: WidgetDef, key: WidgetKey) => boolean;
};

/** The widgets this surface offers, Space's and Plaza's, with search. Picking one adds it and closes the sheet. */
export function CatalogSheet({ open, onOpenChange, surface, onPick, present, allow }: Props) {
  const { groups } = useWidgetCatalog(surface, allow);
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle>Add a widget</SheetTitle>
          <SheetDescription>
            {surface === "home" ? "It goes in the first free spot on Home." : "It goes in the first free cell."}
          </SheetDescription>
        </SheetHeader>
        <CatalogList
          groups={groups}
          row={(item) => (
            <Button
              type="button"
              variant="ghost"
              className="flex h-auto w-full items-start justify-start gap-3 rounded-lg bg-layer-1 p-3 text-left font-regular whitespace-normal hover:bg-layer-1-hover focus-visible:outline-2 focus-visible:outline-accent-strong"
              onClick={() => {
                onPick(item.key);
                onOpenChange(false);
              }}
            >
              <span className="mt-0.5 shrink-0 text-secondary">{item.icon}</span>
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="text-14 font-medium">
                  {item.label}
                  {present?.has(item.key) && (
                    <span className="ml-2 text-12 font-regular text-secondary">On your board</span>
                  )}
                </span>
                <span className="truncate text-12 text-secondary">{item.description}</span>
              </span>
              <Plus className="mt-0.5 size-4 shrink-0 text-secondary" aria-hidden />
            </Button>
          )}
        />
      </SheetContent>
    </Sheet>
  );
}
