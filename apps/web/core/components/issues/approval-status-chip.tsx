/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: chip status persetujuan
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

/**
 * SATU komponen status persetujuan untuk semua layar (kartu kanban/list/
 * spreadsheet, sidebar detail, peek, halaman Persetujuan, kartu obrolan): ikon,
 * warna, dan label hanya diputuskan di sini, supaya "Menunggu" di papan dan di
 * antrean tidak pernah tampil beda lagi.
 */

import type { ReactNode } from "react";
import { CheckCircle2, Clock, XCircle } from "lucide-react";
import { useTranslation } from "@plane/i18n";
import { Badge, type TBadgeVariant } from "@plane/propel/badge";
import { Tooltip } from "@plane/propel/tooltip";
// hooks
import { usePlatformOS } from "@/hooks/use-platform-os";
// services
import type { TStatusPersetujuan } from "@/services/persetujuan.service";

/** Ikon dan warna satu status; dipakai juga kartu obrolan, inbox, dan Home. */
export const TAMPILAN_STATUS: Record<TStatusPersetujuan, { icon: typeof Clock; variant: TBadgeVariant }> = {
  menunggu: { icon: Clock, variant: "warning" },
  disetujui: { icon: CheckCircle2, variant: "success" },
  ditolak: { icon: XCircle, variant: "danger" },
};

type TApprovalStatusChipProps = {
  status: TStatusPersetujuan;
  /** Nama pemutus; untuk "disetujui" labelnya menjadi "Approved by <nama>". */
  decidedBy?: string | null;
  /** Kata lain dari nama statusnya ("9 approved"). */
  label?: string;
  /** Isi tooltip (pemutus, tanggal, alasan). Tanpa ini chip memakai `title` biasa. */
  tooltipContent?: ReactNode;
};

/**
 * Badge standar propel (KEP-64): ukuran, padding, radius, dan warna datang dari
 * komponennya, bukan ditulis di sini. Varian mengikuti status (warning/success/
 * danger). Pembungkus `w-fit` hanya tata letak: di kartu kanban induknya
 * flex-col, jadi tanpa itu badge melar memenuhi kartu.
 */
export function ApprovalStatusChip({ status, decidedBy, label: kata, tooltipContent }: TApprovalStatusChipProps) {
  const { t } = useTranslation();
  const { isMobile } = usePlatformOS();
  const { icon: Icon, variant } = TAMPILAN_STATUS[status];
  const label =
    kata ??
    (status === "menunggu"
      ? t("issue.approval.badge.pending")
      : status === "ditolak"
        ? t("issue.approval.badge.rejected")
        : decidedBy
          ? t("issue.approval.sidebar.approved_by", { name: decidedBy })
          : t("issue.approval.badge.approved"));

  const chip = (
    <span className="flex w-fit max-w-full shrink-0">
      <Badge variant={variant} prependIcon={<Icon aria-hidden />} title={tooltipContent ? undefined : label}>
        <span className="truncate">{label}</span>
      </Badge>
    </span>
  );

  if (!tooltipContent) return chip;
  return (
    <Tooltip tooltipContent={tooltipContent} isMobile={isMobile}>
      {chip}
    </Tooltip>
  );
}
