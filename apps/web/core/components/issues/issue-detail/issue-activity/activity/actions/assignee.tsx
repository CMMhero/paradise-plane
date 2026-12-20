/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { observer } from "mobx-react";
import { useTranslation } from "@plane/i18n";
// icons
import { MembersPropertyIcon } from "@plane/propel/icons";
// components
import { MemberProfileTrigger } from "@/components/member-profile";
// hooks;
import { useIssueDetail } from "@/hooks/store/use-issue-detail";
// components
import { IssueActivityBlockComponent, IssueLink } from "./";

type TIssueAssigneeActivity = { activityId: string; showIssue?: boolean; ends: "top" | "bottom" | undefined };

export const IssueAssigneeActivity = observer(function IssueAssigneeActivity(props: TIssueAssigneeActivity) {
  const { activityId, ends, showIssue = true } = props;
  const { t } = useTranslation();
  // hooks
  const {
    activity: { getActivityById },
  } = useIssueDetail();

  const activity = getActivityById(activityId);

  if (!activity) return <></>;
  return (
    <IssueActivityBlockComponent
      icon={<MembersPropertyIcon className="h-3.5 w-3.5 flex-shrink-0 text-secondary" />}
      activityId={activityId}
      ends={ends}
    >
      <>
        {/* Kustomisasi Paradise: kalimat diterjemahkan; nama penerima tetap jadi pemicu kartu profil. */}
        {activity.old_value === "" ? t("riwayat_rinci.assignee.added") : t("riwayat_rinci.assignee.removed")}{" "}
        <MemberProfileTrigger userId={activity.new_identifier ?? activity.old_identifier}>
          <span className="inline-flex items-center font-medium text-primary capitalize hover:underline">
            {activity.new_value && activity.new_value !== "" ? activity.new_value : activity.old_value}
          </span>
        </MemberProfileTrigger>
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
