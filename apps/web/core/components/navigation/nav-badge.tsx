/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: lencana tujuan navigasi
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { NotificationAppSidebarOption } from "@/components/workspace-notifications/notification-app-sidebar-option";
import { ChatUnreadBadge } from "@/plane-web/components/workspace/sidebar/chat-unread-badge";
import { PersetujuanBadge } from "@/plane-web/components/workspace/sidebar/sidebar-item";

/** Keys whose destination carries an unread/pending count. */
export const NAV_BADGE_KEYS = ["chat", "inbox", "persetujuan"] as const;

/** The same count chips the sidebar shows, for the bottom bar and the More menu. */
export function NavBadge({ itemKey, workspaceSlug }: { itemKey: string; workspaceSlug: string }) {
  if (itemKey === "chat") return <ChatUnreadBadge workspaceSlug={workspaceSlug} />;
  if (itemKey === "inbox") return <NotificationAppSidebarOption workspaceSlug={workspaceSlug} />;
  if (itemKey === "persetujuan") return <PersetujuanBadge workspaceSlug={workspaceSlug} />;
  return null;
}
