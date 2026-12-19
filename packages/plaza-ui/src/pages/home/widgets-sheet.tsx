import {
  readingOrder,
  sizeOf,
  WIDGETS,
  type LayoutTile,
  type TileSize,
  type WidgetDef,
  type WidgetKey,
} from "@plaza/contracts";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "../../components/ui/sheet";
import { Switch } from "../../components/ui/switch";
import { cn } from "../../lib/utils";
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
  onResize?: (id: string, size: { w: number; h: number }) => void;
};

/**
 * Every widget, Space's and Plaza's, grouped and searchable, with a switch to show or hide it and,
 * for the ones shown, the sizes it allows. Widgets on the board come first in each group, in the
 * board's order; drag them on the board to move them.
 */
export function WidgetsSheet({ open, onOpenChange, allow, tiles, onToggle, onResize }: Props) {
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
            const def: WidgetDef = WIDGETS[item.key];
            const tile = firstTile(item.key);
            const on = Boolean(tile && !tile.hidden);
            const id = `widget-switch-${item.key.replace(/[^a-z0-9-]/gi, "-")}`;
            return (
              <div className="flex flex-col gap-2 rounded-lg bg-layer-1 p-3">
                <div className="flex items-start gap-3">
                  <span className="mt-0.5 shrink-0 text-secondary">{item.icon}</span>
                  <label htmlFor={id} className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="text-14 font-medium">{item.label}</span>
                    <span className="truncate text-12 text-secondary">{item.description}</span>
                  </label>
                  <Switch
                    id={id}
                    checked={on}
                    onCheckedChange={(checked) => onToggle(item.key, checked)}
                    aria-label={`Show ${item.label}`}
                  />
                </div>
                {tile && on && onResize && def.sizes.length > 1 && (
                  <div className="flex flex-wrap gap-1 pl-7" role="group" aria-label={`${item.label} size`}>
                    {sortedSizes(def.sizes).map((size) => {
                      const { w, h } = sizeOf(size);
                      const current = tile.w === w && tile.h === h;
                      return (
                        <button
                          key={size}
                          type="button"
                          aria-pressed={current}
                          className={cn(
                            "rounded-md px-2 py-0.5 text-12 tabular-nums",
                            current ? "bg-accent-subtle text-accent-primary" : "bg-layer-2 text-secondary",
                          )}
                          onClick={() => onResize(tile.id, { w, h })}
                        >
                          {w}×{h}
                        </button>
                      );
                    })}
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

const sortedSizes = (sizes: readonly TileSize[]) =>
  [...sizes].sort((a, b) => {
    const x = sizeOf(a);
    const y = sizeOf(b);
    return x.w * x.h - y.w * y.h || x.w - y.w;
  });
