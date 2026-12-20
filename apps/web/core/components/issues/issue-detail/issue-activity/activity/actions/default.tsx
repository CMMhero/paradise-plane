/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { observer } from "mobx-react";
// plane imports
import { useTranslation } from "@plane/i18n";
import { WorkItemsIcon } from "@plane/propel/icons";
import { EInboxIssueSource } from "@plane/types";
// hooks
import { capitalizeFirstLetter } from "@plane/utils";
import { useIssueDetail } from "@/hooks/store/use-issue-detail";
// local imports
import { IssueActivityBlockComponent } from "./";

type TIssueDefaultActivity = { activityId: string; ends: "top" | "bottom" | undefined };

// `IntakeIssue.source` permintaan lintas divisi (`SOURCE_LINTAS_DIVISI` di API).
const SUMBER_LINTAS_DIVISI = "CROSSDIV";

// Kustomisasi Paradise:
// - permintaan lintas divisi menyebut peminta dan divisi asalnya (barisnya tanpa aktor:
//   `created_by` sengaja kosong, jadi dulu kalimatnya tanpa nama sama sekali);
// - draf yang dijadikan work item (`verb="updated"`, field kosong) dulu tampil sebagai
//   "deleted a work item"; sekarang "membuat work item ini dari draf".
export const IssueDefaultActivity = observer(function IssueDefaultActivity(props: TIssueDefaultActivity) {
  const { activityId, ends } = props;
  const { t } = useTranslation();
  // hooks
  const {
    activity: { getActivityById },
  } = useIssueDetail();

  const activity = getActivityById(activityId);

  if (!activity) return <></>;
  const source = activity.source_data?.source as string | undefined;
  const lintasDivisi = source === SUMBER_LINTAS_DIVISI ? activity.source_data?.extra?.crossdiv : undefined;

  const kalimat = () => {
    if (activity.verb === "deleted") return t("riwayat_rinci.deleted");
    if (activity.verb !== "created") return t("riwayat_rinci.created_from_draft");
    if (source === SUMBER_LINTAS_DIVISI)
      return t("riwayat_rinci.created_crossdiv", { origin: lintasDivisi?.asal_identifier ?? "-" });
    if (source && source !== EInboxIssueSource.IN_APP)
      return t("riwayat_rinci.created_via", { source: capitalizeFirstLetter(source.toLowerCase()) });
    return t("riwayat_rinci.created");
  };

  return (
    <IssueActivityBlockComponent
      activityId={activityId}
      icon={<WorkItemsIcon width={14} height={14} className="text-secondary" aria-hidden="true" />}
      ends={ends}
      customUserName={!activity.actor_detail && lintasDivisi?.peminta ? lintasDivisi.peminta : undefined}
    >
      <span>{kalimat()}</span>
    </IssueActivityBlockComponent>
  );
});
