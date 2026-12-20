import {
  categoryOfBind,
  WAREHOUSE_CATEGORY_INFO,
  type WarehouseCategory,
  type WarehouseSummary,
  type WarehouseTally,
} from "@plaza/contracts";
import { useState } from "react";
import { Button } from "../../../components/ui/button";
import { Progress } from "../../../components/ui/progress";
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
import type { ObjectPanelProps } from "../world-objects";
import { StockBrowser } from "./stock-browser";
import { useWarehouseSummary } from "./warehouse-api";
import { categoryBars, formatQty, freshness, inStockShare, tallyOf } from "./warehouse-model";

/** "Demo data" banner and the snapshot's age; warns when the feed looks stuck. */
function SnapshotNote({ summary, fetchedAt }: { summary: WarehouseSummary; fetchedAt: number }) {
  if (summary.demo)
    return (
      <p role="note" className="rounded-lg border border-warning-strong/40 bg-warning-subtle px-3 py-2 text-13">
        <strong className="font-semibold">Demo data.</strong> These are sample lines until the stock feed sends the real
        Inquiry Stock snapshot.
      </p>
    );
  // Aged at fetch time (refetched every few minutes), so render stays pure.
  const fresh = freshness(summary.imported_at, fetchedAt);
  return (
    <p className={cn("text-12", fresh.stale ? "text-warning-primary" : "text-secondary")}>
      Stock as of {fresh.text} · {formatQty(summary.row_count)} lines from {summary.source}
      {fresh.stale && " · the feed may have stopped"}
    </p>
  );
}

function Stat({ label, value, tone }: { label: string; value: number; tone?: "low" | "out" }) {
  return (
    <div className="rounded-lg bg-layer-1 px-3 py-2">
      <div
        className={cn(
          "text-18 font-semibold tabular-nums",
          tone === "out" && value > 0 && "text-danger-primary",
          tone === "low" && value > 0 && "text-warning-primary",
        )}
      >
        {formatQty(value)}
      </div>
      <div className="text-12 text-secondary">{label}</div>
    </div>
  );
}

function TallyStats({ tally }: { tally: WarehouseTally }) {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      <Stat label="Lines" value={tally.lines} />
      <Stat label="In stock" value={tally.in_stock} />
      <Stat label="Low" value={tally.low} tone="low" />
      <Stat label="Out" value={tally.out} tone="out" />
    </div>
  );
}

function SummarySkeleton() {
  return (
    <div className="flex flex-col gap-2" aria-busy="true">
      <Skeleton className="h-5 w-2/3" />
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-14" />
        ))}
      </div>
    </div>
  );
}

/** A rack: that category's counts, its in-stock share, then its lines to search. */
export function RackPanel({ object }: ObjectPanelProps) {
  const category = categoryOfBind(object.bind) ?? "other";
  const summary = useWarehouseSummary();
  const info = WAREHOUSE_CATEGORY_INFO[category];
  const tally = summary.data ? tallyOf(summary.data, category) : null;
  return (
    <div className="flex flex-col gap-4 p-4">
      {summary.isPending ? (
        <SummarySkeleton />
      ) : summary.isError || !tally ? (
        <p role="alert" className="text-14 text-danger-primary">
          Could not load the stock. Try again in a moment.
        </p>
      ) : (
        <>
          <SnapshotNote summary={summary.data} fetchedAt={summary.dataUpdatedAt} />
          <TallyStats tally={tally} />
          <div>
            <div className="mb-1 flex justify-between text-12 text-secondary">
              <span>{info.label} in stock</span>
              <span className="tabular-nums">{Math.round(inStockShare(tally) * 100)}%</span>
            </div>
            <Progress
              value={tally.in_stock}
              max={Math.max(1, tally.lines)}
              aria-label={`${info.label} lines in stock`}
              indicatorClassName="bg-success-primary"
            />
          </div>
        </>
      )}
      <StockBrowser category={category} placeholder={`Search ${info.label.toLowerCase()}: size, spec, code`} />
    </div>
  );
}

/** Lines per category as bars (green in stock, red out); a tap filters the list below. */
function CategoryBars({
  summary,
  picked,
  onPick,
}: {
  summary: WarehouseSummary;
  picked: WarehouseCategory | null;
  onPick: (category: WarehouseCategory | null) => void;
}) {
  return (
    <ul className="flex flex-col gap-1.5" aria-label="Lines per category">
      {categoryBars(summary).map((bar) => {
        const active = picked === bar.category;
        return (
          <li key={bar.category}>
            <Button
              variant="ghost"
              aria-pressed={active}
              onClick={() => onPick(active ? null : bar.category)}
              className={cn(
                "grid h-auto w-full grid-cols-[5.5rem_1fr_auto] items-center gap-2 px-1.5 py-1 text-left text-13 font-regular max-sm:h-auto",
                active && "bg-layer-2",
              )}
            >
              <span className="truncate">{bar.label}</span>
              <span aria-hidden className="h-2.5 overflow-hidden rounded-full bg-layer-2">
                <span className="flex h-full" style={{ width: `${Math.max(2, bar.size * 100)}%` }}>
                  <span className="h-full bg-success-primary" style={{ width: `${bar.share * 100}%` }} />
                  <span className="h-full flex-1 bg-danger-primary/70" />
                </span>
              </span>
              <span className="text-12 text-secondary tabular-nums">
                {formatQty(bar.tally.in_stock)}/{formatQty(bar.tally.lines)}
              </span>
            </Button>
          </li>
        );
      })}
    </ul>
  );
}

/** The stock terminal: the whole warehouse at a glance, by plant, and a search across everything. */
export function StockTerminalPanel() {
  const summary = useWarehouseSummary();
  const [plant, setPlant] = useState<string>(SELECT_NONE);
  const [picked, setPicked] = useState<WarehouseCategory | null>(null);
  const data = summary.data;
  const plantRow = data?.plants.find((row) => (row.plant ?? "") === plant);
  const tally = plant !== SELECT_NONE && plantRow ? plantRow : data?.total;

  return (
    <div className="flex flex-col gap-4 p-4">
      {summary.isPending ? (
        <SummarySkeleton />
      ) : summary.isError || !data || !tally ? (
        <p role="alert" className="text-14 text-danger-primary">
          Could not load the stock. Try again in a moment.
        </p>
      ) : (
        <>
          <SnapshotNote summary={data} fetchedAt={summary.dataUpdatedAt} />
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-14 font-semibold">
              {plant === SELECT_NONE ? "All plants" : `Plant ${plant || "unknown"}`}
            </h3>
            <Select value={plant} onValueChange={setPlant}>
              <SelectTrigger size="sm" className="w-auto min-w-32" aria-label="Plant">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={SELECT_NONE}>All plants</SelectItem>
                {data.plants
                  .filter((row) => row.plant)
                  .map((row) => (
                    <SelectItem key={row.plant} value={row.plant!}>
                      {row.plant}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </div>
          <TallyStats tally={tally} />
          <CategoryBars summary={data} picked={picked} onPick={setPicked} />
        </>
      )}
      <StockBrowser
        key={picked ?? "all"}
        pickCategory={picked === null}
        category={picked ?? undefined}
        plant={plant === SELECT_NONE ? undefined : plant}
        placeholder={picked ? `Search ${WAREHOUSE_CATEGORY_INFO[picked].label.toLowerCase()}` : "Search all stock"}
      />
    </div>
  );
}
