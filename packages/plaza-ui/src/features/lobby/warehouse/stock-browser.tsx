import { WAREHOUSE_CATEGORY_INFO, type StockBand, type WarehouseCategory, type WarehouseItem } from "@plaza/contracts";
import { Search } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { Badge } from "../../../components/ui/badge";
import { Button } from "../../../components/ui/button";
import { Checkbox } from "../../../components/ui/checkbox";
import { Input } from "../../../components/ui/input";
import { Label } from "../../../components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SELECT_NONE,
} from "../../../components/ui/select";
import { Skeleton } from "../../../components/ui/skeleton";
import { cn } from "../../../lib/utils";
import { useWarehouseItems } from "./warehouse-api";
import { BAND_LABEL, bandOf, formatQty, type ItemsFilter } from "./warehouse-model";

/** Sizes the size picker offers, in inches as Inquiry writes them. */
export const SIZE_CHOICES = ["1/4", "1/2", "3/4", "1", "1 1/2", "2", "3", "4", "6", "8", "10", "12"] as const;

/** `value` once it has stopped changing for `ms`. */
function useDebounced<T>(value: T, ms: number): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return settled;
}

export function BandChip({ band }: { band: StockBand }) {
  if (band === "ok") return null;
  return (
    <Badge
      variant={band === "out" ? "destructive" : "secondary"}
      className={cn(band === "low" && "bg-warning-primary/15 text-warning-primary")}
    >
      {BAND_LABEL[band]}
    </Badge>
  );
}

/** Free against on-hand as a thin bar: how much of what is there can still be sold. */
function FreeBar({ item }: { item: WarehouseItem }) {
  const share = item.qty_available > 0 ? Math.min(1, Math.max(0, item.qty_free / item.qty_available)) : 0;
  const band = bandOf(item.qty_free);
  return (
    <div aria-hidden className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-layer-2">
      <div
        className={cn(
          "h-full rounded-full",
          band === "out" ? "bg-danger-primary" : band === "low" ? "bg-warning-primary" : "bg-success-primary",
        )}
        style={{ width: `${Math.max(band === "out" ? 0 : 4, share * 100)}%` }}
      />
    </div>
  );
}

function Row({ item, showCategory }: { item: WarehouseItem; showCategory: boolean }) {
  const band = bandOf(item.qty_free);
  return (
    <tr className="border-b align-top last:border-b-0">
      <td className="py-2 pr-2">
        <div className="text-13 leading-snug font-medium break-words">{item.description || item.material_code}</div>
        <div className="mt-0.5 flex flex-wrap items-center gap-1 text-12 text-secondary">
          <span className="font-mono">{item.material_code}</span>
          {showCategory && <span>· {WAREHOUSE_CATEGORY_INFO[item.category].label}</span>}
          {item.plant && <span>· {item.plant}</span>}
          {item.bin && <span className="truncate">· {item.bin}</span>}
        </div>
      </td>
      <td className="py-2 pr-2 text-13 whitespace-nowrap tabular-nums">{item.size_in ? `${item.size_in}"` : "–"}</td>
      <td className="hidden py-2 pr-2 text-12 text-secondary sm:table-cell">{item.spec ?? "–"}</td>
      <td className="w-28 py-2 text-right">
        <div className="text-13 font-semibold whitespace-nowrap tabular-nums">
          {formatQty(item.qty_free)} <span className="text-12 font-regular text-secondary">{item.unit}</span>
        </div>
        <div className="text-12 whitespace-nowrap text-secondary tabular-nums">of {formatQty(item.qty_available)}</div>
        <FreeBar item={item} />
        <div className="mt-1 flex justify-end">
          <BandChip band={band} />
        </div>
      </td>
    </tr>
  );
}

type Props = {
  /** A rack's own category (fixed), or undefined for the terminal's picker. */
  category?: WarehouseCategory | undefined;
  /** Show the category picker (the terminal) instead of a fixed category (a rack). */
  pickCategory?: boolean;
  plant?: string | undefined;
  /** Placeholder of the search box. */
  placeholder?: string;
};

/**
 * Search and browse stock lines: a search box, size and category pickers, "in stock only", and a
 * table of lines with free stock against on-hand, low and out chips, and "Show more".
 */
export function StockBrowser({
  category,
  pickCategory = false,
  plant,
  placeholder = "Search code, size or spec",
}: Props) {
  const id = useId();
  const [q, setQ] = useState("");
  const [size, setSize] = useState<string>(SELECT_NONE);
  const [picked, setPicked] = useState<string>(SELECT_NONE);
  const [inStock, setInStock] = useState(false);
  const query = useDebounced(q, 250);
  const filter: ItemsFilter = {
    category: pickCategory ? (picked === SELECT_NONE ? undefined : (picked as WarehouseCategory)) : category,
    q: query,
    size: size === SELECT_NONE ? "" : size,
    plant: plant ?? "",
    inStock,
  };
  const items = useWarehouseItems(filter);
  const rows = items.data?.pages.flatMap((page) => page.items) ?? [];

  return (
    <section aria-label="Stock lines" className="flex flex-col gap-3">
      <div className="relative">
        <Search
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-secondary"
        />
        <Input
          type="search"
          value={q}
          onChange={(event) => setQ(event.target.value)}
          placeholder={placeholder}
          aria-label="Search stock"
          className="pl-9"
          maxLength={80}
        />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {pickCategory && (
          <Select value={picked} onValueChange={setPicked}>
            <SelectTrigger size="sm" className="w-auto min-w-36" aria-label="Category">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={SELECT_NONE}>All categories</SelectItem>
              {Object.entries(WAREHOUSE_CATEGORY_INFO).map(([value, info]) => (
                <SelectItem key={value} value={value}>
                  {info.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        <Select value={size} onValueChange={setSize}>
          <SelectTrigger size="sm" className="w-auto min-w-28" aria-label="Size">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={SELECT_NONE}>Any size</SelectItem>
            {SIZE_CHOICES.map((choice) => (
              <SelectItem key={choice} value={choice}>
                {choice}"
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <div className="flex items-center gap-2">
          <Checkbox id={`${id}-in-stock`} checked={inStock} onCheckedChange={(value) => setInStock(value === true)} />
          <Label htmlFor={`${id}-in-stock`} className="text-13">
            In stock only
          </Label>
        </div>
      </div>

      {items.isPending ? (
        <div className="flex flex-col gap-2" aria-busy="true">
          {Array.from({ length: 5 }, (_, i) => (
            <Skeleton key={i} className="h-12 w-full" />
          ))}
        </div>
      ) : items.isError ? (
        <p role="alert" className="text-14 text-danger-primary">
          Could not load the stock. Try again in a moment.
        </p>
      ) : rows.length === 0 ? (
        <p className="py-6 text-center text-14 text-secondary">Nothing matches.</p>
      ) : (
        <div className={cn("transition-opacity", items.isPlaceholderData && "opacity-60")}>
          <table className="w-full table-fixed border-collapse text-left">
            <thead>
              <tr className="border-b text-12 text-secondary">
                <th scope="col" className="py-1.5 pr-2 font-medium">
                  Item
                </th>
                <th scope="col" className="w-14 py-1.5 pr-2 font-medium">
                  Size
                </th>
                <th scope="col" className="hidden w-24 py-1.5 pr-2 font-medium sm:table-cell">
                  Spec
                </th>
                <th scope="col" className="w-28 py-1.5 text-right font-medium">
                  Free
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((item) => (
                <Row key={item.id} item={item} showCategory={pickCategory} />
              ))}
            </tbody>
          </table>
          {items.hasNextPage && (
            <Button
              variant="outline"
              size="sm"
              className="mt-3 w-full"
              disabled={items.isFetchingNextPage}
              onClick={() => void items.fetchNextPage()}
            >
              {items.isFetchingNextPage ? "Loading…" : "Show more"}
            </Button>
          )}
        </div>
      )}
    </section>
  );
}
