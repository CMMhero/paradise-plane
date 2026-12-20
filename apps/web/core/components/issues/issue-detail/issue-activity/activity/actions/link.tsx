/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { observer } from "mobx-react";
import { Link2 } from "lucide-react";
import { useTranslation } from "@plane/i18n";
// hooks
import { useIssueDetail } from "@/hooks/store/use-issue-detail";
import { hrefAman } from "@/lib/riwayat-rinci";
// components
import { ActivityOldValue } from "./helpers/activity-change";
import { IssueActivityBlockComponent, IssueLink } from "./";

type TIssueLinkActivity = { activityId: string; showIssue?: boolean; ends: "top" | "bottom" | undefined };

const Tautan = ({ url, judul, struck = false }: { url?: string; judul?: string; struck?: boolean }) => {
  if (!url) return null;
  const label = judul && judul !== url ? judul : url;
  const href = hrefAman(url);
  // Alamat yang bukan http(s)/mailto (mis. "javascript:") tidak pernah jadi tautan.
  if (!href) return <span className={struck ? "text-tertiary line-through" : "font-medium text-primary"}>{label}</span>;
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      title={url}
      className={`font-medium break-all hover:underline ${struck ? "text-tertiary line-through" : "text-primary"}`}
    >
      {label}
      {judul && judul !== url && <span className="font-regular text-tertiary"> ({url})</span>}
    </a>
  );
};

// Kustomisasi Paradise: tautan disebut dengan judul + alamatnya (dulu cuma kata "link"),
// dan perubahan alamat menyebut alamat lamanya. Judul dibaca server dari baris tautan
// (yang terhapus pun), lihat plane/utils/riwayat_rinci.py.
export const IssueLinkActivity = observer(function IssueLinkActivity(props: TIssueLinkActivity) {
  const { activityId, showIssue = false, ends } = props;
  const { t } = useTranslation();
  // hooks
  const {
    activity: { getActivityById },
  } = useIssueDetail();

  const activity = getActivityById(activityId);

  if (!activity) return <></>;
  const judul = activity.rincian?.tautan?.judul;
  return (
    <IssueActivityBlockComponent
      icon={<Link2 size={14} className="text-secondary" aria-hidden="true" />}
      activityId={activityId}
      ends={ends}
    >
      <>
        {activity.verb === "created" ? (
          <>
            {t("riwayat_rinci.link.added")} <Tautan url={activity.new_value} judul={judul} />
          </>
        ) : activity.verb === "updated" ? (
          <>
            {t("riwayat_rinci.link.changed")}
            {judul ? <span className="font-medium text-primary"> {judul}</span> : null}
            {` ${t("riwayat_rinci.from")} `}
            <ActivityOldValue>{activity.old_value}</ActivityOldValue>
            {` ${t("riwayat_rinci.to")} `}
            <Tautan url={activity.new_value} />
          </>
        ) : (
          <>
            {t("riwayat_rinci.link.removed")} <Tautan url={activity.old_value} judul={judul} struck />
          </>
        )}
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
