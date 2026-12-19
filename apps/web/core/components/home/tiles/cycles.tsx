/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: tile "Active cycles" di papan Home
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * Satu permintaan: `cycleStore.fetchWorkspaceCycles` (`GET /workspaces/<slug>/cycles/`,
 * hanya project tempat saya anggota aktif, tanpa arsip). "Berjalan" dihitung dari
 * tanggal mulai dan selesai di klien.
 */

import { endOfDay } from "date-fns";
import { sortBy } from "lodash-es";
import { observer } from "mobx-react";
import Link from "next/link";
import useSWR from "swr";
// plane imports
import { useTranslation } from "@plane/i18n";
import type { ICycle } from "@plane/types";
import { getDate } from "@plane/utils";
// hooks
import { useCycle } from "@/hooks/store/use-cycle";
import { useProject } from "@/hooks/store/use-project";
// local
import type { TTileProps } from "./shared";
import {
  CompactTile,
  TileEmpty,
  TileList,
  TileSkeleton,
  TileViewAll,
  isCompactTile,
  rowsForSize,
  tileRowClass,
} from "./shared";

const MAX_ROWS = 10;

const isRunning = (cycle: ICycle, now: Date) => {
  const start = getDate(cycle.start_date);
  const end = getDate(cycle.end_date);
  return !!start && !!end && start <= now && now <= endOfDay(end);
};

const progressOf = (cycle: ICycle) =>
  cycle.total_issues > 0 ? Math.round((cycle.completed_issues / cycle.total_issues) * 100) : 0;

export const CyclesTile = observer(function CyclesTile({ workspaceSlug, size }: TTileProps) {
  const { t } = useTranslation();
  const { cycleMap, fetchWorkspaceCycles } = useCycle();
  const { joinedProjectIds, getProjectById } = useProject();
  const compact = isCompactTile(size);

  const { isLoading } = useSWR(`HOME_TILE_CYCLES_${workspaceSlug}`, () => fetchWorkspaceCycles(workspaceSlug), {
    revalidateIfStale: true,
    dedupingInterval: 60_000,
  });

  const now = new Date();
  const joined = new Set(joinedProjectIds);
  const active = sortBy(
    Object.values(cycleMap ?? {}).filter((c) => !c.archived_at && joined.has(c.project_id) && isRunning(c, now)),
    (c) => getDate(c.end_date)?.getTime() ?? 0
  );
  const href = active[0] ? `/${workspaceSlug}/projects/${active[0].project_id}/cycles/` : `/${workspaceSlug}/`;

  if (compact)
    return (
      <CompactTile
        label={t("home.tiles.cycles")}
        value={isLoading && active.length === 0 ? "…" : active[0] ? `${progressOf(active[0])}%` : "–"}
        caption={active[0]?.name ?? t("home.tiles.cycles")}
        href={active[0] ? `/${workspaceSlug}/projects/${active[0].project_id}/cycles/${active[0].id}` : href}
      />
    );
  if (isLoading && active.length === 0) return <TileSkeleton />;
  if (active.length === 0) return <TileEmpty text={t("home.tiles.cycles_empty")} />;

  return (
    <TileList>
      {active.slice(0, Math.min(MAX_ROWS, rowsForSize(size, 2))).map((cycle) => {
        const pct = progressOf(cycle);
        return (
          <Link
            key={cycle.id}
            href={`/${workspaceSlug}/projects/${cycle.project_id}/cycles/${cycle.id}`}
            className={`${tileRowClass} flex-col items-stretch gap-1`}
          >
            <span className="flex min-w-0 items-baseline gap-2">
              <span className="min-w-0 flex-1 truncate">{cycle.name}</span>
              <span className="shrink-0 text-11 text-secondary">{pct}%</span>
            </span>
            <span className="h-1 overflow-hidden rounded-full bg-layer-1" aria-hidden>
              <span className="block h-full rounded-full bg-accent-primary" style={{ width: `${pct}%` }} />
            </span>
            <span className="truncate text-11 text-placeholder">{getProjectById(cycle.project_id)?.name}</span>
          </Link>
        );
      })}
      <TileViewAll href={href} label={t("home.tiles.view_all")} />
    </TileList>
  );
});
