/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: chip status persetujuan
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * Chip statusnya sendiri ada di `approval-status-chip.tsx`.
 *
 * Badge kartu (KEP-25/26) membaca `approval_status` yang sudah ikut di payload
 * issue, tanpa request tambahan per baris. null = tak pernah butuh
 * persetujuan, tak tampil. Kalau yang membuka papan boleh memutuskan, tombol
 * Setujui (satu klik) dan Tolak ikut tampil. Lihat `approval-actions.tsx`.
 */

import { observer } from "mobx-react";
import { useParams } from "next/navigation";
import { isDisplayPropertyAvailable } from "@plane/constants";
import type { TIssue } from "@plane/types";
// services
import type { TStatusPersetujuan } from "@/services/persetujuan.service";
// local imports
import { ApprovalDecisionButtons, useBarisBolehSayaPutuskan } from "./approval-actions";
import { ApprovalStatusChip } from "./approval-status-chip";

export { ApprovalStatusChip };

/**
 * Status untuk warna baris/kartu: null bila modul Approvals dimatikan di God
 * Mode, supaya layout tak memberi isyarat persetujuan yang fiturnya tak ada.
 */
export const getVisibleApprovalStatus = (issue: TIssue): TStatusPersetujuan | null =>
  isDisplayPropertyAvailable("approval_status") ? (issue.approval_status ?? null) : null;

export const ApprovalCardBadge = observer(function ApprovalCardBadge({ issue }: { issue: TIssue }) {
  const { workspaceSlug } = useParams();
  const status = issue.approval_status ?? null;
  const baris = useBarisBolehSayaPutuskan(workspaceSlug?.toString(), issue);

  if (!status) return <></>;
  if (status !== "menunggu") return <ApprovalStatusChip status={status} />;
  return (
    <span className="flex w-fit max-w-full shrink-0 items-center gap-1.5">
      <ApprovalStatusChip status={status} />
      {baris && workspaceSlug && issue.project_id && (
        <ApprovalDecisionButtons workspaceSlug={workspaceSlug.toString()} projectId={issue.project_id} baris={baris} />
      )}
    </span>
  );
});
