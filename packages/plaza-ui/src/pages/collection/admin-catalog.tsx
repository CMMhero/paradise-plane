import {
  CATALOG_CATEGORIES,
  CatalogCategoryId,
  type CatalogCategory,
  type CatalogItem,
  type CollectionCatalog,
} from "@plaza/contracts";
import { useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import { Label } from "../../components/ui/label";
import { Skeleton } from "../../components/ui/skeleton";
import { Switch } from "../../components/ui/switch";
import { useCollectionCatalog } from "../../lib/collection-catalog-api";
import { cn } from "../../lib/utils";
import { CatalogCardTile, CatalogTile, catalogMeta, sharePercent } from "./admin-catalog-parts";
import { FilteredItems } from "./item-filters";
import "./book-filters.css";
import "./collection-book.css";

const CATEGORY_PARAM = "catalog";
const CARD_BATCH = 60;

/** The category cards: totals, how many are released, the average ownership and how many nobody owns. */
function Overview({
  categories,
  active,
  members,
  onPick,
}: {
  categories: readonly CatalogCategory[];
  active: CatalogCategoryId;
  members: number;
  onPick: (id: CatalogCategoryId) => void;
}) {
  return (
    <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4" data-testid="catalog-overview">
      {categories.map((category) => (
        <li key={category.id}>
          <Button
            type="button"
            variant="ghost"
            aria-pressed={active === category.id}
            data-category={category.id}
            onClick={() => onPick(category.id)}
            className={cn(
              "h-auto w-full flex-col items-start gap-1 whitespace-normal rounded-xl bg-surface-1 p-3 text-left",
              active === category.id && "ring-2 ring-accent-strong/60",
            )}
          >
            <span className="text-14 font-semibold">{category.label}</span>
            <span className="text-12 text-secondary tabular-nums">
              {category.total} items, {category.released} released
            </span>
            <span className="text-12 tabular-nums">
              {category.counted === 0
                ? "Ownership not tracked"
                : `Owned by ${Math.round(category.average_pct * members)} members on average (${sharePercent(category.average_pct, 1)})`}
            </span>
            {category.nobody > 0 && (
              <Badge variant="outline" className="w-fit">
                {category.nobody} owned by nobody yet
              </Badge>
            )}
          </Button>
        </li>
      ))}
    </ul>
  );
}

/** Cards grouped by series then collection, 60 faces at a time (800 card faces at once would stall a phone). */
function CardGrid({ items, previewOwned }: { items: readonly CatalogItem[]; previewOwned: boolean }) {
  const [limit, setLimit] = useState(CARD_BATCH);
  const visible = items.slice(0, limit);
  const groups = new Map<string, CatalogItem[]>();
  for (const item of visible) {
    const key = `${item.series ?? ""}\u0000${item.group ?? ""}`;
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  return (
    <div className="tcg-root flex flex-col gap-4" data-testid="catalog-cards">
      {[...groups].map(([key, rows]) => {
        const [series, collection] = key.split("\u0000");
        return (
          <section key={key} className="flex flex-col gap-2" aria-label={`${series} ${collection}`}>
            <h3 className="flex items-center gap-2 text-13 font-semibold text-secondary">
              {series}, {collection}
              {!rows[0]?.released && <Badge variant="outline">Not released</Badge>}
            </h3>
            <div className="tcg-filtered">
              {rows.map((item) => (
                <CatalogCardTile key={item.id} item={item} previewOwned={previewOwned} />
              ))}
            </div>
          </section>
        );
      })}
      {limit < items.length && (
        <div className="flex justify-center">
          <Button variant="outline" onClick={() => setLimit(limit + CARD_BATCH)}>
            Show more ({items.length - limit} left)
          </Button>
        </div>
      )}
    </div>
  );
}

/** The admin catalog, from a loaded response (so it renders without the network). */
export function AdminCatalogView({ data }: { data: CollectionCatalog }) {
  const [params, setParams] = useSearchParams();
  const requested = CatalogCategoryId.safeParse(params.get(CATEGORY_PARAM));
  const category = requested.success ? requested.data : CATALOG_CATEGORIES[0];
  const [previewOwned, setPreviewOwned] = useState(false);
  const items = useMemo(() => data.items.filter((item) => item.category === category), [data.items, category]);
  const summary = data.categories.find((c) => c.id === category);
  const pick = (id: CatalogCategoryId) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        next.set(CATEGORY_PARAM, id);
        // Each category has its own filter; start the next one from its stored choice, not this query.
        for (const key of ["q", "owned", "rarity", "cat", "tier", "sort"]) next.delete(key);
        return next;
      },
      { replace: true },
    );

  return (
    <div className="flex flex-col gap-4" data-testid="admin-catalog">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-13 text-secondary">
          Every collectible in Plaza. Owned by counts active members ({data.active_members}); cached{" "}
          {data.cache_seconds}s.
        </p>
        <div className="flex items-center gap-2">
          <Switch id="catalog-preview" checked={previewOwned} onCheckedChange={setPreviewOwned} />
          <Label htmlFor="catalog-preview">Preview as owned</Label>
        </div>
      </div>
      <Overview categories={data.categories} active={category} members={data.active_members} onPick={pick} />
      {summary && (
        <p className="text-13 tabular-nums" data-testid="catalog-summary">
          <b>{summary.label}:</b> {summary.total} items, {summary.released} released,{" "}
          {summary.counted === 0
            ? "ownership not tracked"
            : `owned by ${Math.round(summary.average_pct * data.active_members)} members on average`}
          .
        </p>
      )}
      <FilteredItems
        key={category}
        section={`catalog-${category}`}
        label={summary?.label ?? "Catalog"}
        what="items"
        items={items}
        metaOf={catalogMeta}
        categoryLabel={category === "cards" ? "Collection" : "Group"}
      >
        {(shown) =>
          category === "cards" ? (
            <CardGrid items={shown} previewOwned={previewOwned} />
          ) : (
            <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3" data-testid="catalog-list">
              {shown.map((item) => (
                <CatalogTile key={`${item.category}:${item.id}`} item={item} previewOwned={previewOwned} />
              ))}
            </ul>
          )
        }
      </FilteredItems>
    </div>
  );
}

/** The hub's "Admin catalog" tab. The server refuses anyone who is not a Plaza admin. */
export function AdminCatalog() {
  const catalog = useCollectionCatalog();
  if (catalog.isPending) return <Skeleton className="h-96 rounded-xl bg-layer-1" aria-label="Loading" />;
  if (catalog.isError || !catalog.data)
    return (
      <Card>
        <p className="text-13 text-danger-primary">Could not load the catalog.</p>
        <Button className="mt-3" variant="outline" size="sm" onClick={() => void catalog.refetch()}>
          Try again
        </Button>
      </Card>
    );
  return <AdminCatalogView data={catalog.data} />;
}
