/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: Plaza pack simulation, God Mode only
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import {
  FINISHES,
  RARITIES,
  type Finish,
  type PackCategory,
  type PackKind,
  type Pull,
  type Rarity,
} from "@plaza/contracts";
import { Button } from "@plane/propel/button";
// components
import { StatCard } from "@/components/common/paradise";
// local
import {
  BATCH_SIZES,
  COLLECTION_NAME,
  HAS_UNRELEASED_SERIES,
  RARITY_COLOR,
  cardOf,
  catalogFor,
  emptyTally,
  expectedOdds,
  finishLabel,
  observedShares,
  openMany,
  openOne,
  packShare,
  percent,
  rarityLabel,
  type Tally,
} from "./pack-simulation-model";
import { CATEGORY_OPTIONS, PACK_TIERS, categoryFromValue, packLine, tierOf, tierOptionLabel } from "./pack-tiers";

const TEXT = {
  intro: "Open pretend packs with the real roll and the real card catalog. Nothing is saved and nobody gets a card.",
  tier: "Pack size",
  category: "Category",
  tallyNote: "Odds are for the whole pack; a small category can lack a rarity and then rolls the nearest one it has.",
  unreleased: "Include cards not released yet",
  one: "Open one pack",
  openAnother: "Open another",
  reveal: { step: "Card by card", all: "All at once" },
  next: "Reveal next",
  revealAll: "Reveal all",
  facedown: "Face down",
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

/** True when the OS asks for less motion; the reveal then swaps without a transition. */
function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(
    (notify) => {
      const query = window.matchMedia("(prefers-reduced-motion: reduce)");
      query.addEventListener("change", notify);
      return () => query.removeEventListener("change", notify);
    },
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    () => false
  );
}

function PullCard({ pull, shown, reduced }: { pull: Pull; shown: boolean; reduced: boolean }) {
  const card = cardOf(pull.cardId);
  const color = RARITY_COLOR[pull.rarity];
  return (
    <li
      className={`flex min-h-24 flex-col justify-between rounded-card border p-3 ${reduced ? "" : "transition-all duration-300"} ${
        shown ? "bg-surface-1 opacity-100" : "border-dashed border-subtle bg-layer-1 opacity-60"
      }`}
      style={shown ? { borderColor: color } : undefined}
      aria-label={shown ? undefined : TEXT.facedown}
    >
      {shown ? (
        <>
          <div>
            <div className="text-13 font-medium text-primary">{card?.name ?? pull.cardId}</div>
            <div className="text-11 text-tertiary">
              {card ? (COLLECTION_NAME.get(card.collection) ?? card.collection) : ""}
            </div>
          </div>
          <div className="mt-2 flex items-center justify-between gap-2 text-11">
            <span className="flex items-center gap-1.5 font-medium text-primary">
              <span aria-hidden className="inline-block size-2 rounded-full" style={{ backgroundColor: color }} />
              {rarityLabel(pull.rarity)}
            </span>
            <span className="text-tertiary">{finishLabel(pull.finish)}</span>
          </div>
        </>
      ) : (
        <span className="m-auto text-13 text-tertiary" aria-hidden>
          ?
        </span>
      )}
    </li>
  );
}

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

const chip = (active: boolean) =>
  `rounded-md border px-2.5 py-1 text-13 ${
    active ? "border-accent-strong bg-accent-subtle text-primary" : "border-subtle text-secondary hover:bg-layer-1"
  }`;

export function PackSimulation() {
  const reduced = usePrefersReducedMotion();
  const [kind, setKind] = useState<PackKind>("standard");
  const [category, setCategory] = useState("");
  const [includeUnreleased, setIncludeUnreleased] = useState(false);
  const [stepwise, setStepwise] = useState(true);
  const [pulls, setPulls] = useState<{ key: string; pull: Pull }[] | null>(null);
  const packNo = useRef(0);
  const [revealed, setRevealed] = useState(0);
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
    setPulls(null);
    setTally(null);
    setRevealed(0);
  };

  const openPack = () => {
    const next = openOne(kind, catalog, Math.random, categoryFromValue(category) as PackCategory);
    packNo.current += 1;
    const pack = packNo.current;
    setPulls(next.map((pull, slot) => ({ key: `${pack}-${slot}`, pull })));
    setRevealed(stepwise ? 0 : next.length);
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
          <Button variant="primary" size="sm" onClick={openPack} disabled={running !== null}>
            {pulls ? TEXT.openAnother : TEXT.one}
          </Button>
          <fieldset className="m-0 flex items-center gap-1 border-0 p-0">
            <legend className="sr-only">Reveal mode</legend>
            <button type="button" aria-pressed={stepwise} className={chip(stepwise)} onClick={() => setStepwise(true)}>
              {TEXT.reveal.step}
            </button>
            <button
              type="button"
              aria-pressed={!stepwise}
              className={chip(!stepwise)}
              onClick={() => setStepwise(false)}
            >
              {TEXT.reveal.all}
            </button>
          </fieldset>
          {pulls && revealed < pulls.length && (
            <>
              <Button variant="secondary" size="sm" onClick={() => setRevealed((n) => n + 1)}>
                {TEXT.next}
              </Button>
              <Button variant="secondary" size="sm" onClick={() => setRevealed(pulls.length)}>
                {TEXT.revealAll}
              </Button>
            </>
          )}
        </div>
        {pulls && <p className="text-13 font-medium text-primary">{packLine(kind, categoryFromValue(category))}</p>}
        {pulls && (
          <ul className="grid grid-cols-2 gap-2 md:grid-cols-4" aria-live="polite">
            {pulls.map(({ key, pull }, i) => (
              <PullCard key={key} pull={pull} shown={i < revealed} reduced={reduced} />
            ))}
          </ul>
        )}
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
