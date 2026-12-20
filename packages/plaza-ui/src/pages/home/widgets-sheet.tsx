import {
  HOME_GRID,
  readingOrder,
  sizeRange,
  type CellSize,
  type LayoutTile,
  type WidgetDef,
  type WidgetKey,
} from "@plaza/contracts";
import { Label } from "../../components/ui/label";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "../../components/ui/sheet";
import { Switch } from "../../components/ui/switch";
import { SizePicker } from "../../standby/size-picker";
import { CatalogList, useWidgetCatalog } from "../../standby/widget-catalog";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Narrows the widgets offered, beyond switched-off features and what the host draws. */
  allow: (def: WidgetDef, key: WidgetKey) => boolean;
  /** The board being customized, hidden tiles included. */
  tiles: readonly LayoutTile[];
  /** Show (true) or hide (false) a widget: hides keep the tile's place; showing a widget not on the board adds it. */
  onToggle: (widget: WidgetKey, on: boolean) => void;
  /** Resize a widget's tile; omitted on a phone, where width is fixed. */
  onResize?: (id: string, size: CellSize) => void;
  /** Whether the board has room for a tile at a size; steps to sizes it hasn't are disabled. */
  fits?: (id: string, size: CellSize) => boolean;
};

/**
 * Every widget, Space's and Plaza's, grouped and searchable, with a switch to show or hide it and,
 * for the ones shown, its width and height in cells (any size in the widget's range). Widgets on the board come first in each group, in the
 * board's order; drag them on the board to move them.
 */
export function WidgetsSheet({ open, onOpenChange, allow, tiles, onToggle, onResize, fits }: Props) {
  const { groups } = useWidgetCatalog("home", allow);
  const placed = readingOrder(tiles);
  const firstTile = (widget: WidgetKey) => placed.find((t) => t.widget === widget);
  const rank = (key: WidgetKey) => {
    const index = placed.findIndex((t) => t.widget === key);
    return index < 0 ? Number.MAX_SAFE_INTEGER : index;
  };
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle>Widgets</SheetTitle>
          <SheetDescription>
            Switch one off to hide it. It keeps its place for when you switch it back on.
          </SheetDescription>
        </SheetHeader>
        <CatalogList
          groups={groups}
          order={(a, b) => rank(a.key) - rank(b.key)}
          row={(item) => {
            const tile = firstTile(item.key);
            const { min, max } = sizeRange(item.key, HOME_GRID);
            const on = Boolean(tile && !tile.hidden);
            const id = `widget-switch-${item.key.replace(/[^a-z0-9-]/gi, "-")}`;
            return (
              <div className="flex flex-col gap-2 rounded-lg bg-layer-1 p-3">
                <div className="flex items-start gap-3">
                  <span className="mt-0.5 shrink-0 text-secondary">{item.icon}</span>
                  <Label
                    htmlFor={id}
                    className="flex min-w-0 flex-1 flex-col items-start gap-0.5 font-regular leading-normal"
                  >
                    <span className="text-14 font-medium">{item.label}</span>
                    <span className="truncate text-12 text-secondary">{item.description}</span>
                  </Label>
                  <Switch
                    id={id}
                    checked={on}
                    onCheckedChange={(checked) => onToggle(item.key, checked)}
                    aria-label={`Show ${item.label}`}
                  />
                </div>
                {tile && on && onResize && (min.w < max.w || min.h < max.h) && (
                  <div className="pl-7">
                    <SizePicker
                      widget={tile.widget}
                      value={tile}
                      grid={HOME_GRID}
                      label={item.label}
                      onChange={(size) => onResize(tile.id, size)}
                      fits={fits ? (size) => fits(tile.id, size) : undefined}
                    />
                  </div>
                )}
              </div>
            );
          }}
        />
      </SheetContent>
    </Sheet>
  );
}
