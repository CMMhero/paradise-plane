/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { observer } from "mobx-react";
import { AlignLeft } from "lucide-react";
import { useTranslation } from "@plane/i18n";
// hooks
import { useIssueDetail } from "@/hooks/store/use-issue-detail";
import { KOMENTAR_DESKRIPSI_AKHIR, ringkasPerubahanTeks, teksDariHtml } from "@/lib/riwayat-rinci";
// components
import { IssueActivityBlockComponent, IssueLink } from "./";

type TIssueDescriptionActivity = { activityId: string; showIssue?: boolean; ends: "top" | "bottom" | undefined };

// Kustomisasi Paradise: ringkasan sebelum/sesudah, HANYA untuk baris yang ditandai
// KOMENTAR_DESKRIPSI_AKHIR. Baris lama menyimpan isi dari simpan-otomatis pertama
// (beberapa huruf saja), jadi ringkasannya akan menyesatkan: cukup "menyunting deskripsi".
export const IssueDescriptionActivity = observer(function IssueDescriptionActivity(props: TIssueDescriptionActivity) {
  const { activityId, showIssue = true, ends } = props;
  const { t } = useTranslation();
  // hooks
  const {
    activity: { getActivityById },
  } = useIssueDetail();

  const activity = getActivityById(activityId);

  if (!activity) return <></>;

  const ringkasan =
    activity.comment === KOMENTAR_DESKRIPSI_AKHIR
      ? ringkasPerubahanTeks(teksDariHtml(activity.old_value), teksDariHtml(activity.new_value))
      : undefined;
  const kalimat =
    ringkasan?.jenis === "diisi"
      ? t("riwayat_rinci.description.added")
      : ringkasan?.jenis === "dikosongkan"
        ? t("riwayat_rinci.description.cleared")
        : t("riwayat_rinci.description.edited");
  const dihapus =
    ringkasan && (ringkasan.jenis === "diubah" || ringkasan.jenis === "dikosongkan") ? ringkasan.dihapus : "";
  const ditambah = ringkasan && (ringkasan.jenis === "diubah" || ringkasan.jenis === "diisi") ? ringkasan.ditambah : "";

  return (
    <IssueActivityBlockComponent
      icon={<AlignLeft size={14} className="text-secondary" aria-hidden="true" />}
      activityId={activityId}
      ends={ends}
      detail={
        dihapus || ditambah ? (
          <div className="flex flex-col gap-1 rounded-md border border-subtle bg-layer-1 px-2.5 py-1.5 text-caption-sm-regular">
            {dihapus && (
              <p className="break-words">
                <span className="text-tertiary">{t("riwayat_rinci.description.removed_text")}: </span>
                <del className="text-danger-primary">{dihapus}</del>
              </p>
            )}
            {ditambah && (
              <p className="break-words">
                <span className="text-tertiary">{t("riwayat_rinci.description.added_text")}: </span>
                <ins className="text-success-primary no-underline">{ditambah}</ins>
              </p>
            )}
          </div>
        ) : undefined
      }
    >
      <>
        {kalimat}
        {showIssue && (
          <>
            {" · "}
            <IssueLink activityId={activityId} />
          </>
        )}
        .
      </>
    </IssueActivityBlockComponent>
  );
});
