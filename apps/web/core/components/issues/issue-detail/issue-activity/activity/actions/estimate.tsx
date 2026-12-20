/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { observer } from "mobx-react";
import { useTranslation } from "@plane/i18n";
import { EstimatePropertyIcon } from "@plane/propel/icons";
// hooks
import { useIssueDetail } from "@/hooks/store/use-issue-detail";
// components
import { ActivityChange, ActivityOldValue } from "./helpers/activity-change";
import { IssueActivityBlockComponent, IssueLink } from "./";

type TIssueEstimateActivity = { activityId: string; showIssue?: boolean; ends: "top" | "bottom" | undefined };

// Kustomisasi Paradise: estimasi lama -> baru (dulu hanya nilai baru, tanpa spasi).
export const IssueEstimateActivity = observer(function IssueEstimateActivity(props: TIssueEstimateActivity) {
  const { activityId, showIssue = true, ends } = props;
  const { t } = useTranslation();
  // hooks
  const {
    activity: { getActivityById },
  } = useIssueDetail();

  const activity = getActivityById(activityId);

  if (!activity) return <></>;

  return (
    <IssueActivityBlockComponent
      icon={<EstimatePropertyIcon className="h-3.5 w-3.5 text-secondary" aria-hidden="true" />}
      activityId={activityId}
      ends={ends}
    >
      <>
        {!activity.new_value ? (
          <>
            {t("riwayat_rinci.estimate.removed")}
            {activity.old_value && (
              <>
                {" ("}
                <ActivityOldValue>{activity.old_value}</ActivityOldValue>
                {")"}
              </>
            )}
          </>
        ) : activity.old_value ? (
          <>
            {t("riwayat_rinci.estimate.changed")}
            <ActivityChange oldValue={activity.old_value} newValue={activity.new_value} />
          </>
        ) : (
          <>
            {t("riwayat_rinci.estimate.set")} <span className="font-medium text-primary">{activity.new_value}</span>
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
