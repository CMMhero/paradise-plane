/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { observer } from "mobx-react";
import { useTranslation } from "@plane/i18n";
import type { TIssueRelationTypes } from "@plane/types";
// hooks
import { useIssueDetail } from "@/hooks/store/use-issue-detail";
// Plane-web
import { useTimeLineRelationOptions } from "@/plane-web/components/relations";
// components
import { ActivityWorkItemRef } from "./helpers/activity-change";
import { IssueActivityBlockComponent } from "./";

type TIssueRelationActivity = { activityId: string; ends: "top" | "bottom" | undefined };

// Kustomisasi Paradise: kalimat diterjemahkan dan work item lawannya disebut dengan kode +
// judul (judul hanya bila pembaca boleh melihatnya). Baris relasi menyimpan id lawannya di
// `old_identifier`; server sudah memetakannya ke `tugas_lama` / `tugas_baru`.
export const IssueRelationActivity = observer(function IssueRelationActivity(props: TIssueRelationActivity) {
  const { activityId, ends } = props;
  const { t } = useTranslation();
  // hooks
  const {
    activity: { getActivityById },
  } = useIssueDetail();

  const activity = getActivityById(activityId);
  const ISSUE_RELATION_OPTIONS = useTimeLineRelationOptions();

  if (!activity) return <></>;
  const ditambah = activity.old_value === "";
  const jenis = activity.field as TIssueRelationTypes;
  return (
    <IssueActivityBlockComponent
      icon={activity.field ? ISSUE_RELATION_OPTIONS[jenis]?.icon(14) : <></>}
      activityId={activityId}
      ends={ends}
    >
      <>
        {t(`riwayat_rinci.relation.${jenis}.${ditambah ? "added" : "removed"}`)}{" "}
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
