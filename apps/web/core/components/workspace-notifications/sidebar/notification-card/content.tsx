/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import type { ReactNode } from "react";
// plane imports
import { useTranslation } from "@plane/i18n";
import type { TNotification } from "@plane/types";
import {
  convertMinutesToHoursMinutesString,
  renderFormattedDate,
  sanitizeCommentForNotification,
  stripAndTruncateHTML,
} from "@plane/utils";
// components
import { LiteTextEditor } from "@/components/editor/lite-text";
import { kalimatGabungan } from "@/components/notifikasi/teks";
import {
  ADDITIONAL_NOTIFICATION_CONTENT_MAP,
  renderAdditionalAction,
  renderAdditionalValue,
  shouldShowConnector,
} from "@/plane-web/components/workspace-notifications/notification-card/content";

// Types
export type TNotificationFieldData = {
  field: string | undefined;
  newValue: string | undefined;
  oldValue: string | undefined;
  verb: string | undefined;
};

export type TNotificationContentDetails = {
  action?: ReactNode;
  value?: ReactNode;
  showConnector?: boolean;
};

export type TNotificationContentHandler = (data: TNotificationFieldData) => TNotificationContentDetails | null;

export type TNotificationContentMap = {
  [key: string]: TNotificationContentHandler;
};

// Kustomisasi Paradise: baris persetujuan (`field: "approval"`) dirender
// di sini, bukan lewat map — teksnya mengikuti bahasa penonton (hook i18n),
// bukan bahasa penerima saat baris dibuat. `verb`: submitted/approved/rejected.
function ApprovalNotificationAction({ verb }: { verb: string | undefined }) {
  const { t } = useTranslation();
  if (verb === "approved") return <>{t("issue.approval.inbox.approved")}</>;
  if (verb === "rejected") return <>{t("issue.approval.inbox.rejected")}</>;
  return <>{t("issue.approval.inbox.submitted")}</>;
}

// Kustomisasi Paradise: baris tenggat (`field: "deadline"`, deadline_reminder_task).
// `newValue` = selisih hari terhadap tenggat: negatif belum lewat, 0 hari ini.
// Verb `approval_overdue` (KEP-84) = baris untuk penyetuju: tugas sudah diajukan
// selesai, belum diputuskan, dan tenggatnya lewat.
function DeadlineNotificationAction({ newValue, verb }: { newValue: string | undefined; verb?: string }) {
  const { t } = useTranslation();
  const selisih = Number(newValue ?? 0);
  if (verb === "approval_overdue") return <>{t("notif_prefs_ui.inbox_approval_overdue", { count: selisih })}</>;
  if (selisih > 0) return <>{t("notif_prefs_ui.inbox_overdue", { count: selisih })}</>;
  if (selisih === 0) return <>{t("notif_prefs_ui.inbox_due_today")}</>;
  return <>{t("notif_prefs_ui.inbox_due_in", { count: -selisih })}</>;
}

// Kustomisasi Paradise: baris DM (`field: "chat"`, plane/utils/inbox_chat.py).
function ChatNotificationAction({ count }: { count: number }) {
  const { t } = useTranslation();
  return <>{t("notif_prefs_ui.inbox_chat_messages", { count })}</>;
}

// Base notification content map for core fields
export const BASE_NOTIFICATION_CONTENT_MAP: TNotificationContentMap = {
  duplicate: ({ verb }) => ({
    action:
      verb === "created"
        ? "marked that this work item is a duplicate of"
        : "marked that this work item is not a duplicate",
    value: null,
    showConnector: false,
  }),
  assignees: ({ newValue, oldValue }) => ({
    action: newValue !== "" ? "added assignee" : "removed assignee",
    value: newValue !== "" ? newValue : oldValue,
    showConnector: false,
  }),
  start_date: ({ newValue }) => ({
    action: newValue !== "" ? "set start date" : "removed the start date",
    value: renderFormattedDate(newValue),
    showConnector: false,
  }),
  target_date: ({ newValue }) => ({
    action: newValue !== "" ? "set due date" : "removed the due date",
    value: renderFormattedDate(newValue),
    showConnector: false,
  }),
  labels: ({ newValue, oldValue }) => ({
    action: newValue !== "" ? "added label" : "removed label",
    value: newValue !== "" ? newValue : oldValue,
    showConnector: false,
  }),
  parent: ({ newValue, oldValue }) => ({
    action: newValue !== "" ? "added parent" : "removed parent",
    value: newValue !== "" ? newValue : oldValue,
    showConnector: false,
  }),
  relates_to: () => ({
    action: "marked that this work item is related to",
    value: null,
    showConnector: true,
  }),
  comment: ({ newValue }, renderCommentBox?: boolean) => ({
    action: "commented",
    value: renderCommentBox ? null : sanitizeCommentForNotification(newValue),
    showConnector: false,
  }),
  archived_at: ({ newValue }) => ({
    action: newValue === "restore" ? "restored the work item" : "archived the work item",
    value: null,
    showConnector: false,
  }),
  None: () => ({
    action: null,
    value: "the work item and assigned it to you.",
    showConnector: false,
  }),
  // Fields below only define value - action falls through to default handler
  attachment: () => ({
    action: null,
    value: "the work item",
    showConnector: true,
  }),
  description: ({ newValue }) => ({
    value: stripAndTruncateHTML(newValue || "", 55),
    showConnector: true,
  }),
  estimate_time: ({ newValue, oldValue }) => ({
    value:
      newValue !== ""
        ? convertMinutesToHoursMinutesString(Number(newValue))
        : convertMinutesToHoursMinutesString(Number(oldValue)),
    showConnector: true,
  }),
};

// Helper to get content details from maps
const getNotificationContentDetails = (
  fieldData: TNotificationFieldData,
  renderCommentBox?: boolean
): TNotificationContentDetails | null => {
  const { field } = fieldData;
  if (!field) return null;

  // Check base map first
  const baseHandler = BASE_NOTIFICATION_CONTENT_MAP[field];
  if (baseHandler) {
    // Special case for comment field that needs renderCommentBox
    if (field === "comment") {
      return (baseHandler as (data: TNotificationFieldData, renderCommentBox?: boolean) => TNotificationContentDetails)(
        fieldData,
        renderCommentBox
      );
    }
    return baseHandler(fieldData);
  }

  // Check additional map from plane-web (EE extensions)
  const additionalHandler = ADDITIONAL_NOTIFICATION_CONTENT_MAP[field];
  if (additionalHandler) {
    return additionalHandler(fieldData);
  }

  return null;
};

export function NotificationContent({
  notification,
  workspaceId,
  workspaceSlug,
  projectId,
  renderCommentBox = false,
}: {
  notification: TNotification;
  workspaceId: string;
  workspaceSlug: string;
  projectId: string;
  renderCommentBox?: boolean;
}) {
  const { t } = useTranslation();
  const { data, triggered_by_details: triggeredBy } = notification;
  const notificationField = data?.issue_activity.field;
  const newValue = data?.issue_activity.new_value;
  const oldValue = data?.issue_activity.old_value;
  const verb = data?.issue_activity.verb;

  const fieldData: TNotificationFieldData = {
    field: notificationField,
    newValue,
    oldValue,
    verb,
  };

  const renderTriggerName = () => (
    <span className="font-medium text-primary">
      {triggeredBy?.is_bot ? triggeredBy.first_name : triggeredBy?.display_name}{" "}
    </span>
  );

  // Persetujuan: aksi terjemahan + tanpa value/connector (label tugas sudah
  // tampil di baris bawah kartu). Alasan penolakan ada di email, bukan di sini.
  if (notificationField === "approval") {
    return (
      <>
        {renderTriggerName()}
        <span className="text-tertiary">
          <ApprovalNotificationAction verb={verb} />
        </span>
        {"."}
      </>
    );
  }

  // Permintaan lintas departemen diterima/ditolak (plane/utils/permintaan_lintas_divisi.py).
  if (notificationField === "cross_division") {
    const alasan = data?.issue_activity.issue_comment;
    return (
      <>
        {renderTriggerName()}
        <span className="text-tertiary">
          {t((verb as string) === "accepted" ? "persetujuan_p29.inbox_accepted" : "persetujuan_p29.inbox_declined", {
            department: newValue ?? "",
          })}
          {alasan ? `: ${alasan}` : ""}
        </span>
        {"."}
      </>
    );
  }

  if (notificationField === "deadline") {
    return (
      <span className="text-primary">
        <DeadlineNotificationAction newValue={newValue} verb={verb} />
      </span>
    );
  }

  // Pengingat Plaza (plane/utils/inbox_plaza.py): kalimat utuh, tanpa pelaku.
  if (notificationField === "plaza") {
    return (
      <span className="text-primary">{t("notif_prefs_ui.inbox_plaza_packs", { count: Number(newValue ?? 1) })}</span>
    );
  }

  if (notificationField === "chat") {
    return (
      <>
        {renderTriggerName()}
        <span className="text-tertiary">
          <ChatNotificationAction count={data?.chat?.jumlah ?? 1} />
        </span>
      </>
    );
  }

  // Kustomisasi Paradise: kabar lebur (plane/utils/gabung_kabar.py). Beberapa
  // perubahan dan komentar dari satu pelaku atas satu work item jadi satu baris.
  // Satu kolom saja tetap dirender seperti biasa di bawah.
  const lebur = kalimatGabungan(data?.gabungan, t);
  if (lebur) {
    return (
      <>
        {renderTriggerName()}
        <span className="text-tertiary">{lebur}</span>
        {"."}
      </>
    );
  }

  // Get content details from map
  const contentDetails = getNotificationContentDetails(fieldData, renderCommentBox);

  // Render action - use map value if defined, otherwise fall through to default handler
  // Note: undefined = fall through to default, null = explicitly no action text
  const renderAction = (): ReactNode => {
    if (!notificationField) return "";
    // Check if action is explicitly defined in map (including null)
    if (contentDetails && "action" in contentDetails) return contentDetails.action;
    // Fallback to default action handler for fields not in map or without action defined
    return renderAdditionalAction(notificationField, verb);
  };

  // Render value - use map value if defined, otherwise fall through to default handler
  const renderValue = (): ReactNode => {
    // Check if value is explicitly defined in map
    if (contentDetails && "value" in contentDetails) return contentDetails.value;
    // Fallback to default value handler for fields not in map or without value defined
    return renderAdditionalValue(notificationField, newValue, oldValue);
  };

  // Determine if connector should be shown - prefer map value, fallback to function
  const showConnector =
    contentDetails?.showConnector !== undefined ? contentDetails.showConnector : shouldShowConnector(notificationField);

  return (
    <>
      {renderTriggerName()}
      <span className="text-tertiary">{renderAction()} </span>
      {verb !== "deleted" && (
        <>
          {showConnector && <span className="text-tertiary">to </span>}
          <span className="font-medium text-primary">{renderValue()}</span>
          {notificationField === "comment" && renderCommentBox && (
            <div className="origin-left scale-75">
              <LiteTextEditor
                editable={false}
                id=""
                initialValue={newValue ?? ""}
                workspaceId={workspaceId}
                workspaceSlug={workspaceSlug}
                projectId={projectId}
                displayConfig={{
                  fontSize: "small-font",
                }}
              />
            </div>
          )}
          {"."}
        </>
      )}
    </>
  );
}
