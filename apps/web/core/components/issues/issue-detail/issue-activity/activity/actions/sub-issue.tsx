/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: riwayat work item yang rinci
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { observer } from "mobx-react";
import { useTranslation } from "@plane/i18n";
import { WorkItemsIcon } from "@plane/propel/icons";
// hooks
import { useIssueDetail } from "@/hooks/store/use-issue-detail";
// components
import { ActivityWorkItemRef } from "./helpers/activity-change";
import { IssueActivityBlockComponent } from "./";

type TIssueSubIssueActivity = { activityId: string; ends: "top" | "bottom" | undefined };

/**
 * Baris `field="sub_issue"` di riwayat INDUK: ditulis `track_parent` saat sebuah work item
 * dipasang ke / dilepas dari induk ini. Dulu hanya anaknya yang mencatat.
 */
export const IssueSubIssueActivity = observer(function IssueSubIssueActivity(props: TIssueSubIssueActivity) {
  const { activityId, ends } = props;
  const { t } = useTranslation();
  const {
    activity: { getActivityById },
  } = useIssueDetail();

  const activity = getActivityById(activityId);

  if (!activity) return <></>;
  const ditambah = activity.verb === "created";
  return (
    <IssueActivityBlockComponent
      icon={<WorkItemsIcon width={14} height={14} className="text-secondary" aria-hidden="true" />}
      activityId={activityId}
      ends={ends}
    >
      <>
        {ditambah ? t("riwayat_rinci.sub_issue.added") : t("riwayat_rinci.sub_issue.removed")}{" "}
        {ditambah ? (
          <ActivityWorkItemRef
            activity={activity}
            tugas={activity.rincian?.tugas_baru}
            fallbackKey={activity.new_value}
          />
        ) : (
          <ActivityWorkItemRef
            activity={activity}
            tugas={activity.rincian?.tugas_lama}
            fallbackKey={activity.old_value}
          />
        )}
        .
      </>
    </IssueActivityBlockComponent>
  );
});
