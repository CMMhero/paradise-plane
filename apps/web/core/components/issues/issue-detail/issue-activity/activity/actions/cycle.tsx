/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { observer } from "mobx-react";
import { useTranslation } from "@plane/i18n";
import { CycleIcon } from "@plane/propel/icons";
import type { TIssueActivity } from "@plane/types";
// hooks
import { useIssueDetail } from "@/hooks/store/use-issue-detail";
// components
import { ActivityOldValue } from "./helpers/activity-change";
import { IssueActivityBlockComponent } from "./";

type TIssueCycleActivity = { activityId: string; ends: "top" | "bottom" | undefined };

const TautanCycle = ({ activity, id, nama }: { activity: TIssueActivity; id?: string; nama?: string }) =>
  id ? (
    <a
      href={`/${activity.workspace_detail?.slug}/projects/${activity.project}/cycles/${id}`}
      target="_blank"
      rel="noopener noreferrer"
      className="font-medium break-words text-primary hover:underline"
    >
      {nama}
    </a>
  ) : (
    <span className="font-medium text-primary">{nama}</span>
  );

// Kustomisasi Paradise: kalimat diterjemahkan, pindah cycle menyebut asal dan tujuannya,
// dan "dikeluarkan dari" kini menyebut nama lamanya (dulu nilai baru yang kosong).
export const IssueCycleActivity = observer(function IssueCycleActivity(props: TIssueCycleActivity) {
  const { activityId, ends } = props;
  const { t } = useTranslation();
  // hooks
  const {
    activity: { getActivityById },
  } = useIssueDetail();

  const activity = getActivityById(activityId);

  if (!activity) return <></>;
  return (
    <IssueActivityBlockComponent
      icon={<CycleIcon className="h-4 w-4 flex-shrink-0 text-secondary" />}
      activityId={activityId}
      ends={ends}
    >
      <>
        {activity.verb === "created" ? (
          <>
            {t("riwayat_rinci.cycle.added")}{" "}
            <TautanCycle activity={activity} id={activity.new_identifier} nama={activity.new_value} />
          </>
        ) : activity.verb === "updated" ? (
          <>
            {t("riwayat_rinci.cycle.moved")}{" "}
            <TautanCycle activity={activity} id={activity.new_identifier} nama={activity.new_value} />
            {activity.old_value && (
              <>
                {` (${t("riwayat_rinci.from")} `}
                <ActivityOldValue>{activity.old_value}</ActivityOldValue>
                {")"}
              </>
            )}
          </>
        ) : (
          <>
            {t("riwayat_rinci.cycle.removed")}{" "}
            <TautanCycle activity={activity} id={activity.old_identifier} nama={activity.old_value} />
          </>
        )}
        .
      </>
    </IssueActivityBlockComponent>
  );
});
