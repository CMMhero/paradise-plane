/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { observer } from "mobx-react";
import { useTranslation } from "@plane/i18n";
import { ParentPropertyIcon } from "@plane/propel/icons";
// hooks
import { useIssueDetail } from "@/hooks/store/use-issue-detail";
// components
import { ActivityWorkItemRef } from "./helpers/activity-change";
import { IssueActivityBlockComponent, IssueLink } from "./";

type TIssueParentActivity = { activityId: string; showIssue?: boolean; ends: "top" | "bottom" | undefined };

// Kustomisasi Paradise: induk disebut dengan kode + judul (judul hanya bila pembaca boleh
// melihatnya, lihat plane/utils/riwayat_rinci.py), dan penggantian menyebut induk lamanya.
export const IssueParentActivity = observer(function IssueParentActivity(props: TIssueParentActivity) {
  const { activityId, showIssue = true, ends } = props;
  const { t } = useTranslation();
  // hooks
  const {
    activity: { getActivityById },
  } = useIssueDetail();

  const activity = getActivityById(activityId);

  if (!activity) return <></>;
  const lama = (
    <ActivityWorkItemRef
      activity={activity}
      tugas={activity.rincian?.tugas_lama}
      fallbackKey={activity.old_value}
      struck
    />
  );
  const baru = (
    <ActivityWorkItemRef activity={activity} tugas={activity.rincian?.tugas_baru} fallbackKey={activity.new_value} />
  );
  return (
    <IssueActivityBlockComponent
      icon={<ParentPropertyIcon className="h-3.5 w-3.5 text-secondary" aria-hidden="true" />}
      activityId={activityId}
      ends={ends}
    >
      <>
        {!activity.new_value ? (
          <>
            {t("riwayat_rinci.parent.removed")} {lama}
          </>
        ) : activity.old_value ? (
          <>
            {t("riwayat_rinci.parent.changed")} {t("riwayat_rinci.from")} {lama} {t("riwayat_rinci.to")} {baru}
          </>
        ) : (
          <>
            {t("riwayat_rinci.parent.set")} {baru}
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
