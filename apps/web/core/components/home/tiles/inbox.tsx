/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: tile "Inbox" di papan Home
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * Hitungan belum dibaca dan daftar terbaru dari store pemberitahuan workspace.
 * Kunci SWR sama dengan lencana sidebar (hitungan) dan popover lonceng (daftar),
 * jadi permintaan yang sama digabung, bukan diulang.
 */

import { observer } from "mobx-react";
import Link from "next/link";
import useSWR from "swr";
// plane imports
import { ENotificationLoader, ENotificationQueryParamType } from "@plane/constants";
import { useTranslation } from "@plane/i18n";
import { cn, generateWorkItemLink } from "@plane/utils";
// components
import { IkonKabar } from "@/components/notifikasi/ikon-kabar";
import { NotificationContent } from "@/components/workspace-notifications/sidebar/notification-card/content";
// hooks
import { useWorkspaceNotifications } from "@/hooks/store/notifications";
import { useNotification } from "@/hooks/store/notifications/use-notification";
import { useProject } from "@/hooks/store/use-project";
import { useWorkspace } from "@/hooks/store/use-workspace";
import { rupaNotifikasi } from "@/lib/jenis-kabar";
// local
import type { TTileProps } from "./shared";
import { CompactTile, TileEmpty, TileList, TileSkeleton, TileViewAll, isCompactTile, rowsForSize } from "./shared";

const MAX_ROWS = 12;

const InboxRow = observer(function InboxRow({
  workspaceSlug,
  workspaceId,
  notificationId,
}: {
  workspaceSlug: string;
  workspaceId: string;
  notificationId: string;
}) {
  const { asJson: notification } = useNotification(notificationId);
  const { getProjectIdentifierById } = useProject();
  const projectId = notification?.project || undefined;
  const issue = notification?.data?.issue;
  const field = notification?.data?.issue_activity?.field;
  if (!notification?.id || !field) return null;
  const isChat = field === "chat";
  const isPlaza = field === "plaza";
  if (!projectId && !isChat && !isPlaza) return null;

  const isUnread = !notification.read_at;
  const workItemKey = issue?.identifier && issue?.sequence_id ? `${issue.identifier}-${issue.sequence_id}` : undefined;
  // Sama dengan popover lonceng: chat dan lintas divisi punya halaman sendiri,
  // intake hanya terbuka di tampilan penuh.
  const fullViewHref = `/${workspaceSlug}/notifications/`;
  const href = isChat
    ? `/${workspaceSlug}/chat/${notification.data?.chat?.pengirim_id ? `?dengan=${notification.data.chat.pengirim_id}` : ""}`
    : isPlaza
      ? `/${workspaceSlug}/plaza/collection/`
      : field === "cross_division"
        ? `/${workspaceSlug}/tugas-lintas-divisi/`
        : notification.is_inbox_issue === true || !workItemKey
          ? fullViewHref
          : generateWorkItemLink({
              workspaceSlug,
              projectId,
              issueId: issue?.id,
              projectIdentifier: issue?.identifier ?? getProjectIdentifierById(projectId),
              sequenceId: issue?.sequence_id,
            });

  return (
    <Link
      href={href}
      className="flex min-w-0 items-start gap-2 rounded-md px-1.5 py-1.5 hover:bg-layer-transparent-hover"
    >
      <span
        aria-hidden
        className={cn("mt-1.5 size-1.5 shrink-0 rounded-full", isUnread ? "bg-accent-primary" : "bg-transparent")}
      />
      <IkonKabar {...rupaNotifikasi(notification)} className="mt-0.5" />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className={cn("line-clamp-1 text-13 break-words", isUnread ? "text-primary" : "text-secondary")}>
          <NotificationContent
            notification={notification}
            workspaceId={workspaceId}
            workspaceSlug={workspaceSlug}
            projectId={projectId ?? ""}
          />
        </span>
        {!isChat && !isPlaza && (
          <span className="flex min-w-0 items-baseline gap-1.5 text-11 text-placeholder">
            {workItemKey && <span className="shrink-0 font-medium">{workItemKey}</span>}
            <span className="truncate">{issue?.name}</span>
          </span>
        )}
      </span>
    </Link>
  );
});

export const InboxTile = observer(function InboxTile({ workspaceSlug, size }: TTileProps) {
  const { t } = useTranslation();
  const { getWorkspaceBySlug } = useWorkspace();
  const { unreadNotificationsCount, getUnreadNotificationsCount, getNotifications, notificationIdsByWorkspaceId } =
    useWorkspaceNotifications();
  const compact = isCompactTile(size);
  const workspace = getWorkspaceBySlug(workspaceSlug);
  const href = `/${workspaceSlug}/notifications/`;
  const unread = unreadNotificationsCount.total_unread_notifications_count;

  // Kecil: cukup hitungannya (kunci lencana sidebar). Besar: daftar penuh (kunci popover).
  const { isLoading: countLoading } = useSWR(
    compact && workspace ? "WORKSPACE_UNREAD_NOTIFICATION_COUNT" : null,
    () => getUnreadNotificationsCount(workspaceSlug),
    { dedupingInterval: 30_000 }
  );
  const { isLoading: listLoading } = useSWR(
    !compact && workspace ? `WORKSPACE_NOTIFICATION_${workspaceSlug}` : null,
    () => getNotifications(workspaceSlug, ENotificationLoader.MUTATION_LOADER, ENotificationQueryParamType.CURRENT),
    { dedupingInterval: 30_000 }
  );

  if (compact)
    return (
      <CompactTile
        label={t("home.tiles.inbox")}
        value={countLoading ? "…" : unread}
        caption={t("home.tiles.unread", { count: unread })}
        href={href}
      />
    );

  const ids = workspace ? (notificationIdsByWorkspaceId(workspace.id) ?? []) : [];
  if (listLoading && ids.length === 0) return <TileSkeleton />;
  if (!workspace || ids.length === 0) return <TileEmpty text={t("home.tiles.inbox_empty")} />;

  return (
    <TileList>
      <p className="px-1.5 text-11 font-medium text-secondary">{t("home.tiles.unread", { count: unread })}</p>
      {ids.slice(0, Math.min(MAX_ROWS, rowsForSize(size, 2))).map((id) => (
        <InboxRow key={id} workspaceSlug={workspaceSlug} workspaceId={workspace.id} notificationId={id} />
      ))}
      <TileViewAll href={href} label={t("home.tiles.view_all")} />
    </TileList>
  );
});
