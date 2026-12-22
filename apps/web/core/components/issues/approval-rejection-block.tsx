/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: alasan penolakan sebagai blok mirip komentar
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { observer } from "mobx-react";
// plane imports
import { useTranslation } from "@plane/i18n";
import { Avatar } from "@plane/ui";
import { getFileURL, renderFormattedDate } from "@plane/utils";
// components
import { PlazaAvatarBorder } from "@/components/plaza/plaza-cosmetics";
// hooks
import { useMember } from "@/hooks/store/use-member";
// services
import type { TPersetujuanPenugasan } from "@/services/persetujuan.service";
import { ApprovalStatusChip } from "./approval-card-badge";

type Props = {
  baris: Pick<TPersetujuanPenugasan, "alasan" | "diputuskan_oleh" | "diputuskan_oleh_nama" | "diputuskan_pada">;
};

/**
 * Alasan penolakan sebagai blok berpenulis seperti komentar: avatar penolak, "Rejected
 * oleh X pada tanggal", lalu isi alasannya utuh (tidak dipotong, baris baru dipertahankan).
 * Dulu cuma satu baris abu-abu yang dipotong dua baris dan tooltip yang tidak muncul di HP.
 */
export const ApprovalRejectionBlock = observer(function ApprovalRejectionBlock({ baris }: Props) {
  const { t } = useTranslation();
  const { getUserDetails } = useMember();
  const alasan = baris.alasan?.trim();
  if (!alasan) return null;

  const penolak = baris.diputuskan_oleh ? getUserDetails(baris.diputuskan_oleh) : undefined;
  const nama = penolak?.display_name ?? baris.diputuskan_oleh_nama ?? "";
  const tanggal = baris.diputuskan_pada ? renderFormattedDate(baris.diputuskan_pada) : null;

  return (
    <figure className="my-2 flex gap-3 rounded-lg border border-danger-subtle bg-danger-subtle p-3">
      <PlazaAvatarBorder userId={baris.diputuskan_oleh} size={20}>
        <Avatar name={nama || "?"} src={getFileURL(penolak?.avatar_url ?? "")} showTooltip={false} />
      </PlazaAvatarBorder>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <figcaption className="flex flex-wrap items-center gap-x-2 gap-y-1 text-12 text-tertiary">
          <ApprovalStatusChip status="ditolak" />
          {nama && <span>{t("issue.approval.queue.row_rejected_by", { name: nama, date: tanggal ?? "-" })}</span>}
        </figcaption>
        <blockquote className="text-13 leading-5 break-words whitespace-pre-wrap text-primary">{alasan}</blockquote>
      </div>
    </figure>
  );
});
