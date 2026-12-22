/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

// components
import { MemberProfileTrigger } from "@/components/member-profile";
import { PlazaName } from "@/components/plaza/plaza-cosmetics";
// hooks
import { useIssueDetail } from "@/hooks/store/use-issue-detail";

type TIssueUser = {
  activityId: string;
  customUserName?: string;
};

export function IssueCreatorDisplay(props: TIssueUser) {
  const { activityId, customUserName } = props;
  // hooks
  const {
    activity: { getActivityById },
  } = useIssueDetail();

  const activity = getActivityById(activityId);

  if (!activity) return <></>;

  return (
    <>
      {customUserName ? (
        <span className="font-medium text-primary">{customUserName || "Sistem"}</span>
      ) : (
        <MemberProfileTrigger userId={activity.actor_detail?.id}>
          <PlazaName userId={activity.actor_detail?.id} className="font-medium text-primary hover:underline">
            {activity.actor_detail?.display_name}
          </PlazaName>
        </MemberProfileTrigger>
      )}
    </>
  );
}
