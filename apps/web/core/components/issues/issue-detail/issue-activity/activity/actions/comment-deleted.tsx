/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: riwayat work item yang rinci
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { observer } from "mobx-react";
import { MessageSquareX } from "lucide-react";
import { useTranslation } from "@plane/i18n";
// components
import { IssueActivityBlockComponent } from "./";

type TIssueCommentDeletedActivity = { activityId: string; ends: "top" | "bottom" | undefined };

/**
 * Komentar yang dihapus tidak punya kartu lagi, jadi tanpa baris ini riwayat diam saja.
 * Isinya sengaja TIDAK ditampilkan: menghapus komentar berarti tidak ingin isinya terbaca.
 * Komentar yang disunting sudah bertanda "(edited)" di kartunya sendiri.
 */
export const IssueCommentDeletedActivity = observer(function IssueCommentDeletedActivity(
  props: TIssueCommentDeletedActivity
) {
  const { activityId, ends } = props;
  const { t } = useTranslation();
  return (
    <IssueActivityBlockComponent
      icon={<MessageSquareX size={14} className="text-secondary" aria-hidden="true" />}
      activityId={activityId}
      ends={ends}
    >
      {t("riwayat_rinci.comment_deleted")}
    </IssueActivityBlockComponent>
  );
});
