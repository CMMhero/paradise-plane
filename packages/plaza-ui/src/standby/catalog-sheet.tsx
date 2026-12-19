import { catalogFor, WIDGETS, type Surface, type WidgetDef, type WidgetKey } from "@plaza/contracts";
import { Plus } from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "../components/ui/sheet";
import { useFeatures } from "../hooks/use-features";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  surface: Surface;
  onPick: (widget: WidgetKey) => void;
  /** Widgets already on the board, marked as such. Adding one again is allowed. */
  present?: ReadonlySet<WidgetKey>;
  /** Narrows the list further, such as room-safe widgets for a room board. */
  allow?: (def: WidgetDef) => boolean;
};

/** The widgets this surface offers, minus any whose feature is off. Picking one adds it and closes the sheet. */
export function CatalogSheet({ open, onOpenChange, surface, onPick, present, allow = () => true }: Props) {
  const features = useFeatures();
  const keys = catalogFor(surface, features.isOn).filter((key) => allow(WIDGETS[key]));
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle>Add a widget</SheetTitle>
          <SheetDescription>
            {surface === "home" ? "It goes in the first free spot on Home." : "It goes in the first free cell."}
          </SheetDescription>
        </SheetHeader>
        <ul className="flex flex-col gap-2 px-4 pb-4" aria-label="Widgets">
          {keys.map((key) => {
            const def: WidgetDef = WIDGETS[key];
            return (
              <li key={key}>
                <button
                  type="button"
                  className="flex w-full items-start gap-3 rounded-lg border bg-layer-1 p-3 text-left hover:bg-layer-1-hover focus-visible:outline-2 focus-visible:outline-accent-strong"
                  onClick={() => {
                    onPick(key);
                    onOpenChange(false);
                  }}
                >
                  <span className="flex flex-1 flex-col gap-0.5">
                    <span className="text-14 font-medium">
                      {def.name}
                      {present?.has(key) && (
                        <span className="ml-2 text-12 font-regular text-secondary">On your board</span>
                      )}
                    </span>
                    <span className="text-12 text-secondary">{def.description}</span>
                  </span>
                  <Plus className="mt-0.5 size-4 shrink-0 text-secondary" aria-hidden />
                </button>
              </li>
            );
          })}
        </ul>
      </SheetContent>
    </Sheet>
  );
}
