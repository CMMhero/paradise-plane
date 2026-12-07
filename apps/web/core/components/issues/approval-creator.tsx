/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: "Created by" untuk baris persetujuan
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * Pembuat TUGAS, bukan pemohon: atasan bisa membuat tugas untuk staf, lalu staf
 * mengajukan selesai. Penyetuju perlu tahu siapa yang menugaskan.
 */

import { observer } from "mobx-react";
// plane imports
import { useTranslation } from "@plane/i18n";
import { Avatar } from "@plane/ui";
import { cn, getFileURL } from "@plane/utils";
// components
import { MemberProfileTrigger } from "@/components/member-profile";
// hooks
import { useMember } from "@/hooks/store/use-member";

type TApprovalCreatorProps = {
  userId: string | null | undefined;
  className?: string;
};

export const ApprovalCreator = observer(function ApprovalCreator({ userId, className }: TApprovalCreatorProps) {
  const { t } = useTranslation();
  const { getUserDetails } = useMember();
  const user = userId ? getUserDetails(userId) : undefined;
  if (!userId || !user) return null;

  return (
    <span className={cn("flex min-w-0 items-center gap-1.5 text-12 text-tertiary", className)}>
      <span className="shrink-0">{t("common.created_by")}</span>
      <MemberProfileTrigger userId={userId} className="rounded-full">
        <Avatar name={user.display_name} src={getFileURL(user.avatar_url ?? "")} showTooltip={false} />
      </MemberProfileTrigger>
      <span className="truncate text-secondary">{user.display_name}</span>
    </span>
  );
});
