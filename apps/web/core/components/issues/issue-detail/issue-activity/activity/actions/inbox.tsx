/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { observer } from "mobx-react";
import { useTranslation } from "@plane/i18n";
// hooks
import { IntakeIcon } from "@plane/propel/icons";
import { useIssueDetail } from "@/hooks/store/use-issue-detail";
// components
import { IssueActivityBlockComponent } from "./";

type TIssueInboxActivity = { activityId: string; ends: "top" | "bottom" | undefined };

// Kustomisasi Paradise: kalimat Intake diterjemahkan.
const KALIMAT_INTAKE: Record<string, string> = {
  "-1": "riwayat_rinci.intake.declined",
  "0": "riwayat_rinci.intake.snoozed",
  "1": "riwayat_rinci.intake.accepted",
  "2": "riwayat_rinci.intake.duplicate",
};

export const IssueInboxActivity = observer(function IssueInboxActivity(props: TIssueInboxActivity) {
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
      icon={<IntakeIcon className="h-4 w-4 flex-shrink-0 text-secondary" />}
      activityId={activityId}
      ends={ends}
    >
      <>{t(KALIMAT_INTAKE[activity.verb] ?? "riwayat_rinci.intake.updated")}</>
    </IssueActivityBlockComponent>
  );
});
