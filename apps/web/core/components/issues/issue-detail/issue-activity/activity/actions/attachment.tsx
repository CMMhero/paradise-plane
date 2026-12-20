/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { observer } from "mobx-react";
import { Paperclip } from "lucide-react";
import { useTranslation } from "@plane/i18n";
import { getFileURL } from "@plane/utils";
// hooks
import { useIssueDetail } from "@/hooks/store/use-issue-detail";
import { labelTipeBerkas, namaLampiranDariNilai, ukuranBerkas } from "@/lib/riwayat-rinci";
// components
import { IssueActivityBlockComponent, IssueLink } from "./";

type TIssueAttachmentActivity = { activityId: string; showIssue?: boolean; ends: "top" | "bottom" | undefined };

// Kustomisasi Paradise: lampiran disebut nama, ukuran, dan tipenya, dengan tautan membuka
// berkasnya selama masih ada. Sumbernya, berurutan: daftar lampiran yang sedang dimuat
// (paling segar), rincian dari server (`plane/utils/riwayat_rinci.py`, juga untuk berkas
// yang sudah dihapus), lalu nilai baris itu sendiri (baris lama: alamat penyimpanan).
export const IssueAttachmentActivity = observer(function IssueAttachmentActivity(props: TIssueAttachmentActivity) {
  const { activityId, showIssue = true, ends } = props;
  const { t } = useTranslation();
  // hooks
  const {
    activity: { getActivityById },
    attachment: { getAttachmentById, getAttachmentsByIssueId },
  } = useIssueDetail();

  const activity = getActivityById(activityId);

  if (!activity) return <></>;

  const ditambah = activity.verb === "created";
  const idLampiran = activity.new_identifier ?? activity.old_identifier;
  const hidup = idLampiran ? getAttachmentById(idLampiran) : undefined;
  const rincian = activity.rincian?.lampiran;
  const nama =
    hidup?.attributes.name ||
    rincian?.nama ||
    namaLampiranDariNilai(ditambah ? activity.new_value : activity.old_value);
  const ukuran = ukuranBerkas(hidup?.attributes.size ?? rincian?.ukuran);
  const tipe = labelTipeBerkas(nama, hidup?.attributes.type ?? rincian?.tipe);
  // Daftar lampiran tugas ini sudah dimuat dan berkasnya tidak ada di sana = sudah dihapus,
  // walau rincian dari server (diambil lebih awal) masih membawa alamatnya.
  const daftarDimuat = activity.issue ? getAttachmentsByIssueId(activity.issue) !== undefined : false;
  const alamat = hidup?.asset_url ?? (daftarDimuat ? undefined : (rincian?.url ?? undefined));
  const keterangan = [ukuran, tipe].filter(Boolean).join(", ");

  return (
    <IssueActivityBlockComponent
      icon={<Paperclip size={14} className="text-secondary" aria-hidden="true" />}
      activityId={activityId}
      ends={ends}
    >
      <>
        {!nama ? (
          ditambah ? (
            t("riwayat_rinci.attachment.added_unknown")
          ) : (
            t("riwayat_rinci.attachment.removed_unknown")
          )
        ) : (
          <>
            {ditambah ? t("riwayat_rinci.attachment.added") : t("riwayat_rinci.attachment.removed")}{" "}
            {alamat ? (
              <a
                href={getFileURL(alamat)}
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium break-all text-primary hover:underline"
              >
                {nama}
              </a>
            ) : (
              <span className={`font-medium break-all ${ditambah ? "text-primary" : "text-tertiary line-through"}`}>
                {nama}
              </span>
            )}
            {keterangan && <span className="text-tertiary"> ({keterangan})</span>}
            {ditambah && idLampiran && !alamat && (rincian || daftarDimuat) && (
              <span className="text-tertiary"> · {t("riwayat_rinci.attachment.deleted_file")}</span>
            )}
            {showIssue && (
              <>
                {" · "}
                <IssueLink activityId={activityId} />
              </>
            )}
            .
          </>
        )}
      </>
    </IssueActivityBlockComponent>
  );
});
