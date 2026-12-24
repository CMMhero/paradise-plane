/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: Plaza pack odds, God Mode only
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FINISHES, RARITIES, type Finish, type PackCategory, type PackKind, type Rarity } from "@plaza/contracts";
import { Button } from "@plane/propel/button";
// components
import { StatCard } from "@/components/common/paradise";
// local
import {
  BATCH_SIZES,
  HAS_UNRELEASED_SERIES,
  RARITY_COLOR,
  catalogFor,
  emptyTally,
  expectedOdds,
  finishLabel,
  observedShares,
  openMany,
  packShare,
  percent,
  rarityLabel,
  type Tally,
} from "./pack-simulation-model";
import { CATEGORY_OPTIONS, PACK_TIERS, categoryFromValue, packLine, tierOf, tierOptionLabel } from "./pack-tiers";

const TEXT = {
  intro:
    "Check the odds: thousands of pretend packs with the real roll and the real card catalog. To open one for real, use Collection and pack opening above.",
  tier: "Pack size",
  category: "Category",
  tallyNote: "Odds are for the whole pack; a small category can lack a rarity and then rolls the nearest one it has.",
  unreleased: "Include cards not released yet",
  many: (n: number) => `Open ${n.toLocaleString("en-US")} packs`,
  running: (done: number, total: number) =>
    `Opened ${done.toLocaleString("en-US")} of ${total.toLocaleString("en-US")}`,
  cancel: "Stop",
  tally: "Tally",
  tallyEmpty: "Open a batch of packs to compare what comes out with the tier's odds.",
  rarity: "Rarity",
  finish: "Finish",
  observed: "Observed",
  configured: "Configured",
  packs: "Packs opened",
  cards: "Cards drawn",
  legendary: "Packs with a legendary or better",
  mythic: "Packs with a mythic or better",
};

function OddsTable<K extends string>({
  title,
  keys,
  label,
  observed,
  configured,
  color,
}: {
  title: string;
  keys: readonly K[];
  label: (k: K) => string;
  observed: Record<K, number> | null;
  configured: Record<K, number>;
  color?: (k: K) => string;
}) {
  return (
    <table className="w-full text-13">
      <thead>
        <tr className="text-left text-11 text-tertiary">
          <th className="py-1 font-medium">{title}</th>
          <th className="py-1 text-right font-medium">{TEXT.observed}</th>
          <th className="py-1 text-right font-medium">{TEXT.configured}</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-subtle">
        {keys.map((k) => (
          <tr key={k}>
            <td className="py-1.5 text-primary">
              <span className="flex items-center gap-1.5">
                {color && (
                  <span
                    aria-hidden
                    className="inline-block size-2 rounded-full"
                    style={{ backgroundColor: color(k) }}
                  />
                )}
                {label(k)}
              </span>
            </td>
            <td className="py-1.5 text-right text-primary tabular-nums">{observed ? percent(observed[k]) : "-"}</td>
            <td className="py-1.5 text-right text-tertiary tabular-nums">{percent(configured[k])}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function PackSimulation() {
  const [kind, setKind] = useState<PackKind>("standard");
  const [category, setCategory] = useState("");
  const [includeUnreleased, setIncludeUnreleased] = useState(false);
  const [tally, setTally] = useState<Tally | null>(null);
  const [running, setRunning] = useState<{ done: number; total: number } | null>(null);
  const run = useRef(0);

  const tier = tierOf(kind);
  const catalog = useMemo(() => catalogFor(includeUnreleased), [includeUnreleased]);
  const odds = useMemo(() => expectedOdds(kind), [kind]);

  const stop = useCallback(() => {
    run.current += 1;
    setRunning(null);
  }, []);
  useEffect(() => () => void (run.current += 1), []);

  const reset = () => {
    stop();
    setTally(null);
  };

  const openBatch = async (total: number) => {
    const mine = (run.current += 1);
    setTally(emptyTally());
    setRunning({ done: 0, total });
    const result = await openMany({
      kind,
      category: categoryFromValue(category) as PackCategory,
      total,
      catalog,
      isCancelled: () => run.current !== mine,
      onProgress: (t) => {
        if (run.current !== mine) return;
        setTally({ ...t, rarity: { ...t.rarity }, finish: { ...t.finish } });
        setRunning({ done: t.packs, total });
      },
    });
    if (run.current !== mine) return;
    setTally(result);
    setRunning(null);
  };

  const observed = tally && tally.packs > 0 ? observedShares(tally) : null;

  return (
    <div className="flex flex-col gap-6">
      <p className="text-13 text-tertiary">{TEXT.intro}</p>

      <div className="flex flex-wrap items-end gap-4">
        <label className="flex flex-col gap-1.5 text-13 font-medium text-primary">
          {TEXT.tier}
          <select
            value={kind}
            onChange={(e) => {
              setKind(e.target.value as PackKind);
              reset();
            }}
            className="font-normal rounded-md border border-subtle bg-surface-1 px-2 py-1.5 text-13 text-primary focus:border-accent-strong focus:outline-none"
          >
            {PACK_TIERS.map((t) => (
              <option key={t.kind} value={t.kind}>
                {tierOptionLabel(t)} ({t.rank})
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1.5 text-13 font-medium text-primary">
          {TEXT.category}
          <select
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              reset();
            }}
            className="font-normal rounded-md border border-subtle bg-surface-1 px-2 py-1.5 text-13 text-primary focus:border-accent-strong focus:outline-none"
          >
            {CATEGORY_OPTIONS.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </label>
        {HAS_UNRELEASED_SERIES && (
          <label className="flex items-center gap-2 pb-1.5 text-13 text-primary">
            <input
              type="checkbox"
              checked={includeUnreleased}
              onChange={(e) => {
                setIncludeUnreleased(e.target.checked);
                reset();
              }}
            />
            {TEXT.unreleased}
          </label>
        )}
        <span className="pb-1.5 text-11 text-tertiary">
          {packLine(kind, categoryFromValue(category))}. {tier.hint}.
        </span>
      </div>

      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {BATCH_SIZES.map((n) => (
            <Button key={n} variant="secondary" size="sm" onClick={() => void openBatch(n)} disabled={running !== null}>
              {TEXT.many(n)}
            </Button>
          ))}
          {running && (
            <>
              <output className="text-13 text-tertiary">{TEXT.running(running.done, running.total)}</output>
              <Button variant="secondary" size="sm" onClick={stop}>
                {TEXT.cancel}
              </Button>
            </>
          )}
        </div>
        {!tally ? (
          <p className="text-13 text-tertiary">{TEXT.tallyEmpty}</p>
        ) : (
          <div className="flex flex-col gap-4">
            <p className="text-13 font-medium text-primary">
              {packLine(kind, categoryFromValue(category))}
              <span className="font-normal text-tertiary">. {TEXT.tallyNote}</span>
            </p>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <StatCard label={TEXT.packs} value={tally.packs.toLocaleString("en-US")} />
              <StatCard label={TEXT.cards} value={tally.cards.toLocaleString("en-US")} />
              <StatCard
                label={TEXT.legendary}
                value={percent(packShare(tally, tally.withLegendary))}
                hint={`${tally.withLegendary.toLocaleString("en-US")} packs`}
              />
              <StatCard
                label={TEXT.mythic}
                value={percent(packShare(tally, tally.withMythic))}
                hint={`${tally.withMythic.toLocaleString("en-US")} packs`}
              />
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="rounded-card border border-subtle p-3">
                <OddsTable<Rarity>
                  title={TEXT.rarity}
                  keys={RARITIES}
                  label={rarityLabel}
                  observed={observed?.rarity ?? null}
                  configured={odds.rarity}
                  color={(r) => RARITY_COLOR[r]}
                />
              </div>
              <div className="rounded-card border border-subtle p-3">
                <OddsTable<Finish>
                  title={TEXT.finish}
                  keys={FINISHES}
                  label={finishLabel}
                  observed={observed?.finish ?? null}
                  configured={odds.finish}
                />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
