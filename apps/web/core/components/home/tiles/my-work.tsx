/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: tile "My work" di papan Home
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * Tugas terbuka yang ditugaskan ke saya. Sumber data sama dengan tab "Assigned"
 * di profil: `UserService.getUserProfileIssues` (`/user-issues/<userId>/`), jadi
 * visibilitas project (privat, tamu) diputuskan server, bukan klien.
 */

import { observer } from "mobx-react";
import Link from "next/link";
import useSWR from "swr";
// plane imports
import { useTranslation } from "@plane/i18n";
import { PriorityIcon, StateGroupIcon } from "@plane/propel/icons";
import type { TBaseIssue } from "@plane/types";
import { generateWorkItemLink } from "@plane/utils";
// hooks
import { useProject } from "@/hooks/store/use-project";
import { useProjectState } from "@/hooks/store/use-project-state";
import { useUser } from "@/hooks/store/user";
// services
import { UserService } from "@/services/user.service";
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

const userService = new UserService();

/** Grup state yang masih "terbuka" (bukan completed/cancelled). */
const OPEN_STATE_GROUPS = "backlog,unstarted,started";
const MAX_ROWS = 12;

export const MyWorkTile = observer(function MyWorkTile({ workspaceSlug, size }: TTileProps) {
  const { t } = useTranslation();
  const { data: currentUser } = useUser();
  const { getStateById } = useProjectState();
  const { getProjectIdentifierById } = useProject();
  const userId = currentUser?.id;
  const compact = isCompactTile(size);
  const limit = compact ? 1 : Math.min(MAX_ROWS, rowsForSize(size));

  const { data, isLoading, error } = useSWR(
    userId ? `HOME_TILE_MY_WORK_${workspaceSlug}_${userId}_${limit}` : null,
    () =>
      userService.getUserProfileIssues(workspaceSlug, userId as string, {
        assignees: userId,
        state_group: OPEN_STATE_GROUPS,
        sub_issue: true,
        order_by: "-updated_at",
        cursor: `${limit}:0:0`,
        per_page: String(limit),
      }),
    { revalidateIfStale: true, dedupingInterval: 30_000 }
  );

  const items: TBaseIssue[] = Array.isArray(data?.results) ? (data.results as TBaseIssue[]) : [];
  const total = data?.total_count ?? items.length;
  const href = `/${workspaceSlug}/profile/${userId ?? ""}/assigned/`;

  if (compact)
    return (
      <CompactTile
        label={t("home.tiles.my_work")}
        value={isLoading ? "…" : error ? "–" : total}
        caption={t("home.tiles.my_work")}
        href={href}
      />
    );
  if (isLoading && !data) return <TileSkeleton rows={limit > 4 ? 4 : limit} />;
  if (items.length === 0) return <TileEmpty text={t("home.tiles.my_work_empty")} />;

  return (
    <TileList>
      {items.map((issue) => {
        const state = getStateById(issue.state_id);
        const link = generateWorkItemLink({
          workspaceSlug,
          projectId: issue.project_id,
          issueId: issue.id,
          projectIdentifier: getProjectIdentifierById(issue.project_id),
          sequenceId: issue.sequence_id,
        });
        return (
          <Link key={issue.id} href={link} className={tileRowClass}>
            <StateGroupIcon
              stateGroup={state?.group ?? "backlog"}
              color={state?.color}
              className="size-4 shrink-0"
              percentage={state?.order}
            />
            <span className="min-w-0 flex-1 truncate">{issue.name}</span>
            <PriorityIcon priority={issue.priority} withContainer size={12} />
          </Link>
        );
      })}
      <TileViewAll href={href} label={t("home.tiles.view_all")} />
    </TileList>
  );
});
