/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { observer } from "mobx-react";
import { useTranslation } from "@plane/i18n";
import { PriorityPropertyIcon } from "@plane/propel/icons";
// hooks
import { useIssueDetail } from "@/hooks/store/use-issue-detail";
// components
import { ActivityChange } from "./helpers/activity-change";
import { IssueActivityBlockComponent, IssueLink } from "./";

type TIssuePriorityActivity = { activityId: string; showIssue?: boolean; ends: "top" | "bottom" | undefined };

const PRIORITAS_BERLABEL = new Set(["urgent", "high", "medium", "low"]);

// Kustomisasi Paradise: prioritas lama ikut disebut, dengan label yang diterjemahkan.
export const IssuePriorityActivity = observer(function IssuePriorityActivity(props: TIssuePriorityActivity) {
  const { activityId, showIssue = true, ends } = props;
  const { t } = useTranslation();
  // hooks
  const {
    activity: { getActivityById },
  } = useIssueDetail();

  const activity = getActivityById(activityId);

  if (!activity) return <></>;

  const label = (nilai: string | undefined) => {
    if (!nilai) return undefined;
    if (PRIORITAS_BERLABEL.has(nilai)) return t(`issue.priority.${nilai}`);
    return nilai === "none" ? t("riwayat_rinci.none") : nilai;
  };
  const lama = label(activity.old_value);

  return (
    <IssueActivityBlockComponent
      icon={<PriorityPropertyIcon className="h-3.5 w-3.5 text-secondary" aria-hidden="true" />}
      activityId={activityId}
      ends={ends}
    >
      <>
        {lama ? t("riwayat_rinci.priority.changed") : t("riwayat_rinci.priority.set")}
        {lama ? (
          <ActivityChange oldValue={lama} newValue={label(activity.new_value)} />
        ) : (
          <span className="font-medium text-primary"> {label(activity.new_value)}</span>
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
