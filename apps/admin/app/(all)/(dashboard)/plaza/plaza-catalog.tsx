/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: Plaza collectibles catalog (read only), God Mode only
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * Every Plaza collectible with its unlock rule and how many active members own it. Space's API
 * reads Plaza's admin catalog server-side. Card art is served by Plaza, not Space, so cards are
 * text rows here; the card faces are in Plaza's Collection hub, tab "Admin catalog".
 */

import { useMemo, useState } from "react";
import useSWR from "swr";
import { Button } from "@plane/propel/button";
import { InstancePlazaCatalogService } from "@plane/services";
import type { TPlazaCatalog, TPlazaCatalogCategory, TPlazaCatalogCategoryId, TPlazaCatalogItem } from "@plane/types";
// local
import { errorText } from "./pack-tiers";
import { catalogShare, filterCatalogItems, type OwnedFilter } from "./plaza-catalog-rows";

const service = new InstancePlazaCatalogService();

const TEXT = {
  off: "Turn Plaza on and save the settings above to see the collectibles.",
  loading: "Loading the catalog from Plaza",
  failed: "Could not load the catalog.",
  retry: "Try again",
  search: "Search by name, rule or group",
  cols: ["Name", "Group", "Rarity", "Requirement", "Released", "Owned by", "Share"],
  owned: { all: "All", owned: "Owned by someone", nobody: "Owned by nobody" } as Record<OwnedFilter, string>,
  nothing: "Nothing matches.",
  cardsNote: "Card art is served by Plaza. Open Plaza's Collection hub, tab Admin catalog, to see the card faces.",
};

function CategoryCard({
  category,
  members,
  selected,
  onPick,
}: {
  category: TPlazaCatalogCategory;
  members: number;
  selected: boolean;
  onPick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onPick}
      className={`flex flex-col gap-1 rounded-card border bg-surface-1 p-3 text-left ${
        selected ? "border-accent-strong" : "border-subtle"
      }`}
    >
      <span className="text-13 font-medium text-primary">{category.label}</span>
      <span className="text-12 text-secondary tabular-nums">
        {category.total} items, {category.released} released
      </span>
      <span className="text-12 text-secondary tabular-nums">
        {category.counted === 0
          ? "Ownership not tracked"
          : `Owned by ${Math.round(category.average_pct * members)} members on average (${catalogShare(category.average_pct, 1)})`}
      </span>
      {category.nobody > 0 && (
        <span className="text-12 font-medium text-warning-primary tabular-nums">
          {category.nobody} owned by nobody yet
        </span>
      )}
    </button>
  );
}

function Row({ item }: { item: TPlazaCatalogItem }) {
  const nobody = item.released && item.owned_by === 0;
  return (
    <tr className={`align-top text-secondary ${nobody ? "bg-warning-subtle" : ""}`} data-nobody={nobody || undefined}>
      <td className="px-3 py-2 text-primary">
        {item.emoji ? `${item.emoji} ` : ""}
        {item.card ? `${String(item.card.no).padStart(3, "0")} ` : ""}
        {item.name}
        {item.hidden && <span className="ml-1 text-tertiary">(hidden)</span>}
        {item.note && <div className="text-tertiary">{item.note}</div>}
      </td>
      <td className="px-3 py-2">{[item.series, item.group].filter(Boolean).join(", ")}</td>
      <td className="px-3 py-2 whitespace-nowrap capitalize">{item.rarity ?? item.tier ?? ""}</td>
      <td className="px-3 py-2">{item.requirement}</td>
      <td className="px-3 py-2 whitespace-nowrap">{item.released ? "Yes" : "Not released"}</td>
      <td className="px-3 py-2 whitespace-nowrap tabular-nums">
        {item.owned_by === null ? "n/a" : nobody ? "Nobody yet" : item.owned_by}
      </td>
      <td className="px-3 py-2 tabular-nums">
        {item.owned_pct === null || item.owned_by === null ? "" : catalogShare(item.owned_pct, item.owned_by)}
      </td>
    </tr>
  );
}

function Catalog({ data }: { data: TPlazaCatalog }) {
  const [category, setCategory] = useState<TPlazaCatalogCategoryId>(data.categories[0]?.id ?? "cards");
  const [query, setQuery] = useState("");
  const [owned, setOwned] = useState<OwnedFilter>("all");
  const rows = useMemo(
    () => filterCatalogItems(data.items, { category, query, owned }),
    [data.items, category, query, owned]
  );
  const summary = data.categories.find((c) => c.id === category);
  return (
    <div className="flex flex-col gap-4">
      <p className="text-13 text-secondary">
        Counts are active members ({data.active_members}), cached {data.cache_seconds}s.
      </p>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {data.categories.map((c) => (
          <CategoryCard
            key={c.id}
            category={c}
            members={data.active_members}
            selected={c.id === category}
            onPick={() => setCategory(c.id)}
          />
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={TEXT.search}
          aria-label={TEXT.search}
          className="w-full max-w-sm rounded-md border border-subtle bg-surface-1 px-3 py-1.5 text-13 text-primary focus:border-accent-strong focus:outline-none max-sm:text-16"
        />
        {(Object.keys(TEXT.owned) as OwnedFilter[]).map((key) => (
          <label key={key} className="flex cursor-pointer items-center gap-2 text-13 text-secondary">
            <input type="radio" name="catalog-owned" checked={owned === key} onChange={() => setOwned(key)} />
            <span>{TEXT.owned[key]}</span>
          </label>
        ))}
      </div>
      {summary && (
        <p className="text-13 text-secondary tabular-nums">
          {summary.label}: showing {rows.length} of {summary.total}.
        </p>
      )}
      {category === "cards" && <p className="text-12 text-tertiary">{TEXT.cardsNote}</p>}
      <div className="overflow-x-auto rounded-card border border-subtle">
        <table className="w-full min-w-[860px] text-left text-12">
          <thead className="text-tertiary">
            <tr>
              {TEXT.cols.map((c) => (
                <th key={c} className="px-3 py-2 font-medium">
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-subtle">
            {rows.map((item) => (
              <Row key={`${item.category}:${item.id}`} item={item} />
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={TEXT.cols.length} className="px-3 py-4 text-tertiary">
                  {TEXT.nothing}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function PlazaCatalog({ enabled }: { enabled: boolean }) {
  const { data, error, isLoading, mutate } = useSWR<TPlazaCatalog>(enabled ? "PLAZA_CATALOG" : null, () =>
    service.catalog()
  );
  if (!enabled) return <p className="text-13 text-tertiary">{TEXT.off}</p>;
  if (error)
    return (
      <div className="flex flex-col items-start gap-2">
        <p className="text-13 text-danger-primary">{errorText(error) ?? TEXT.failed}</p>
        <Button variant="secondary" size="sm" onClick={() => void mutate()}>
          {TEXT.retry}
        </Button>
      </div>
    );
  if (isLoading || !data) return <p className="text-13 text-tertiary">{TEXT.loading}</p>;
  return <Catalog data={data} />;
}
