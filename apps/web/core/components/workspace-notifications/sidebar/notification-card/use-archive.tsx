/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: arsipkan satu baris Inbox, dengan Undo
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useTranslation } from "@plane/i18n";
import { TOAST_TYPE, dismissToast, setToast } from "@plane/propel/toast";
// hooks
import { useNotification } from "@/hooks/store/notifications/use-notification";

/** Undo butuh waktu lebih lama daripada kabar biasa. */
const UNDO_MS = 8000;

/**
 * Mengarsipkan baris ini, atau mengembalikannya kalau ia sudah di arsip: aksi yang sama untuk usapan,
 * tombol saat hover, dan menu "...". Selalu dengan Undo, karena usapan gampang keliru.
 */
export const useArchive = (workspaceSlug: string, notificationId: string) => {
  const { t } = useTranslation();
  const { asJson, archiveNotification, unArchiveNotification } = useNotification(notificationId);
  const isArchived = !!asJson.archived_at;

  const fail = (error: unknown) => {
    console.error(error);
    setToast({ type: TOAST_TYPE.ERROR, title: t("common.error.label"), message: t("common.error.message") });
  };

  const toggleArchive = async () => {
    const [run, undo] = isArchived
      ? [unArchiveNotification, archiveNotification]
      : [archiveNotification, unArchiveNotification];
    try {
      await run(workspaceSlug);
    } catch (error) {
      fail(error);
      return;
    }
    const toastId = setToast({
      type: TOAST_TYPE.SUCCESS,
      title: t(isArchived ? "notification.toasts.unarchived" : "notification.toasts.archived"),
      timeout: UNDO_MS,
      actionItems: (
        <button
          type="button"
          className="sasaran-sentuh cursor-pointer rounded-sm px-1 py-0.5 text-body-xs-medium text-accent-primary hover:underline"
          onClick={() => {
            if (toastId) dismissToast(toastId);
            undo(workspaceSlug).catch(fail);
          }}
        >
          {t("ai_work_items.fill.undo")}
        </button>
      ),
    });
  };

  return {
    isArchived,
    toggleArchive,
    label: t(isArchived ? "notification.options.mark_unarchive" : "notification.options.mark_archive"),
  };
};
