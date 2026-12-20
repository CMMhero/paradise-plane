/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { observer } from "mobx-react";
import { RotateCcw } from "lucide-react";
import { useTranslation } from "@plane/i18n";
// hooks
import { ArchiveIcon } from "@plane/propel/icons";
import { useIssueDetail } from "@/hooks/store/use-issue-detail";
// components
import { IssueActivityBlockComponent } from "./";

type TIssueArchivedAtActivity = { activityId: string; ends: "top" | "bottom" | undefined };

// Kustomisasi Paradise: arsip otomatis (`new_value="archive"`, aktor "Sistem") dibedakan
// dari arsip manual (`manual_archive`), dan kalimatnya diterjemahkan.
export const IssueArchivedAtActivity = observer(function IssueArchivedAtActivity(props: TIssueArchivedAtActivity) {
  const { activityId, ends } = props;
  const { t } = useTranslation();
  // hooks
  const {
    activity: { getActivityById },
  } = useIssueDetail();

  const activity = getActivityById(activityId);

  if (!activity) return <></>;

  const otomatis = activity.new_value === "archive";
  return (
    <IssueActivityBlockComponent
      icon={
        activity.new_value === "restore" ? (
          <RotateCcw className="h-3.5 w-3.5 text-secondary" aria-hidden="true" />
        ) : (
          <ArchiveIcon className="h-3.5 w-3.5 text-secondary" aria-hidden="true" />
        )
      }
      activityId={activityId}
      ends={ends}
      customUserName={otomatis ? "Sistem" : undefined}
    >
      {activity.new_value === "restore"
        ? t("riwayat_rinci.archive.restored")
        : otomatis
          ? t("riwayat_rinci.archive.automatic")
          : t("riwayat_rinci.archive.archived")}
    </IssueActivityBlockComponent>
  );
});
