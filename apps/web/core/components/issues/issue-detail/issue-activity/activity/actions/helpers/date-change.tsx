/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: riwayat work item yang rinci
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { observer } from "mobx-react";
import { CalendarDays } from "lucide-react";
import { useTranslation } from "@plane/i18n";
import { renderFormattedDate } from "@plane/utils";
// hooks
import { useIssueDetail } from "@/hooks/store/use-issue-detail";
// local imports
import { ActivityChange, ActivityOldValue } from "./activity-change";
import { IssueActivityBlockComponent } from "./activity-block";
import { IssueLink } from "./issue-link";

type TDateActivity = {
  activityId: string;
  kind: "start_date" | "due_date";
  showIssue?: boolean;
  ends: "top" | "bottom" | undefined;
};

/**
 * Tanggal mulai / tenggat: "mengubah tenggat dari 3 Des menjadi 5 Des", "menghapus
 * tenggat (3 Des)". Tanggal yang diisi sistem (`Issue.catat_tanggal_otomatis`) diberi
 * tanda "(otomatis)" supaya tidak tampak seperti ada orang yang diam-diam mengubahnya.
 */
export const DateActivity = observer(function DateActivity(props: TDateActivity) {
  const { activityId, kind, showIssue = true, ends } = props;
  const { t } = useTranslation();
  const {
    activity: { getActivityById },
  } = useIssueDetail();

  const activity = getActivityById(activityId);
  if (!activity) return <></>;

  const lama = activity.old_value ? renderFormattedDate(activity.old_value) : undefined;
  const baru = activity.new_value ? renderFormattedDate(activity.new_value) : undefined;
  const otomatis = activity.comment?.startsWith("automatically");

  return (
    <IssueActivityBlockComponent
      icon={<CalendarDays size={14} className="text-secondary" aria-hidden="true" />}
      activityId={activityId}
      ends={ends}
    >
      <>
        {!baru ? (
          <>
            {t(`riwayat_rinci.${kind}.removed`)}
            {lama && (
              <>
                {" ("}
                <ActivityOldValue>{lama}</ActivityOldValue>
                {")"}
              </>
            )}
          </>
        ) : lama ? (
          <>
            {t(`riwayat_rinci.${kind}.changed`)}
            <ActivityChange oldValue={lama} newValue={baru} />
          </>
        ) : (
          <>
            {t(`riwayat_rinci.${kind}.set`)} <span className="font-medium text-primary">{baru}</span>
          </>
        )}
        {otomatis && <span className="text-tertiary"> {t("riwayat_rinci.automatic")}</span>}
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
