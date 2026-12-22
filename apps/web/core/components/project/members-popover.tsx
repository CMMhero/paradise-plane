/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useMemo, useState } from "react";
import type { ComponentProps } from "react";
import { observer } from "mobx-react";
import Link from "next/link";
import useSWR from "swr";
import { Search, Settings } from "lucide-react";
import { EUserPermissions, EUserPermissionsLevel, ROLE_DETAILS } from "@plane/constants";
import { useTranslation } from "@plane/i18n";
import { Input } from "@plane/propel/input";
import { Popover } from "@plane/propel/popover";
import type { EUserWorkspaceRoles } from "@plane/types";
import { Avatar, AvatarGroup, Loader } from "@plane/ui";
import { cn, getFileURL } from "@plane/utils";
import { PlazaAvatarBorder, PlazaName } from "@/components/plaza/plaza-cosmetics";
import { useMember } from "@/hooks/store/use-member";
import { useUserPermissions } from "@/hooks/store/user";

/** Daftar dengan kotak cari kalau anggotanya lebih dari ini. */
const SEARCH_THRESHOLD = 8;

const PANEL_CLASS =
  "flex w-72 max-w-[calc(100vw-2rem)] flex-col rounded-popover border-[0.5px] border-strong bg-surface-1 shadow-raised-200";

type TProjectRef = { workspaceSlug: string; projectId: string };

/** Anggota project tanpa akun terhapus, diri sendiri dulu lalu urut nama (urutan store). */
const useProjectMembers = ({ workspaceSlug, projectId }: TProjectRef) => {
  const {
    project: { getProjectMemberIds, getProjectMemberDetails, fetchProjectMembers },
  } = useMember();
  const memberIds = getProjectMemberIds(projectId, true);
  // Halaman project sudah memuatnya; dari sidebar, project lain mungkin belum.
  useSWR(memberIds === null ? ["project-members-panel", projectId] : null, () =>
    fetchProjectMembers(workspaceSlug, projectId)
  );
  const members = (memberIds ?? []).flatMap((id) => getProjectMemberDetails(id, projectId) ?? []);
  return { members, isLoading: memberIds === null };
};

const fullName = (member: { first_name?: string; last_name?: string }) =>
  [member.first_name, member.last_name].filter(Boolean).join(" ");

/** Isi popover: cari, daftar anggota dengan peran, dan tautan ke pengaturan anggota. */
export const ProjectMembersPanel = observer(function ProjectMembersPanel({ workspaceSlug, projectId }: TProjectRef) {
  const { t } = useTranslation();
  const { allowPermissions } = useUserPermissions();
  const { members, isLoading } = useProjectMembers({ workspaceSlug, projectId });
  const [query, setQuery] = useState("");

  const canManage =
    allowPermissions(
      [EUserPermissions.ADMIN, EUserPermissions.MEMBER],
      EUserPermissionsLevel.PROJECT,
      workspaceSlug,
      projectId
    ) || allowPermissions([EUserPermissions.ADMIN], EUserPermissionsLevel.WORKSPACE, workspaceSlug);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return members;
    return members.filter(({ member }) =>
      [member.display_name, fullName(member), member.email].some((value) => value?.toLowerCase().includes(needle))
    );
  }, [members, query]);

  return (
    <>
      <div className="flex items-center justify-between gap-2 px-3 pt-3 pb-2">
        <p className="text-13 font-medium text-primary">{t("project_members_ui.title")}</p>
        {!isLoading && (
          <span className="text-12 text-tertiary">{t("project_members_ui.count", { count: members.length })}</span>
        )}
      </div>
      {members.length > SEARCH_THRESHOLD && (
        <div className="relative px-3 pb-2">
          <Search className="pointer-events-none absolute top-1/2 left-5 size-3.5 -translate-y-1/2 text-placeholder" />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t("project_members_ui.search")}
            aria-label={t("project_members_ui.search")}
            className="w-full pl-7"
            // oxlint-disable-next-line jsx-a11y/no-autofocus -- the panel opens on purpose to find someone
            autoFocus
          />
        </div>
      )}
      <ul className="vertical-scrollbar scrollbar-sm max-h-80 overflow-y-auto px-1.5 pb-1.5">
        {isLoading && (
          <Loader className="space-y-1 px-1.5">
            <Loader.Item height="36px" />
            <Loader.Item height="36px" />
            <Loader.Item height="36px" />
          </Loader>
        )}
        {!isLoading && visible.length === 0 && (
          <li className="px-1.5 py-2 text-12 text-tertiary">
            {t(members.length === 0 ? "project_members_ui.empty" : "project_members_ui.no_match")}
          </li>
        )}
        {visible.map(({ member, role, original_role }) => {
          const roleDetails = ROLE_DETAILS[Number(original_role ?? role) as EUserWorkspaceRoles];
          const name = fullName(member);
          return (
            <li key={member.id} className="flex items-center gap-2.5 rounded-sm px-1.5 py-1.5">
              <PlazaAvatarBorder userId={member.id} size={20}>
                <Avatar name={member.display_name} src={getFileURL(member.avatar_url)} size="md" showTooltip={false} />
              </PlazaAvatarBorder>
              <div className="min-w-0 flex-1">
                <PlazaName as="div" userId={member.id} className="truncate text-13 text-primary">
                  {member.display_name}
                </PlazaName>
                {name && name !== member.display_name && <p className="truncate text-11 text-tertiary">{name}</p>}
              </div>
              {roleDetails && <span className="shrink-0 text-11 text-tertiary">{t(roleDetails.i18n_title)}</span>}
            </li>
          );
        })}
      </ul>
      {canManage && (
        <Link
          href={`/${workspaceSlug}/settings/projects/${projectId}/members`}
          className="flex items-center gap-2 border-t-[0.5px] border-subtle px-3 py-2 text-12 text-secondary hover:bg-layer-1 hover:text-primary"
        >
          <Settings className="size-3.5" aria-hidden="true" />
          {t("project_members_ui.manage")}
        </Link>
      )}
    </>
  );
});

/** Tombol header halaman work item: tumpukan avatar + jumlah, klik membuka daftar anggota. */
export const ProjectMembersButton = observer(function ProjectMembersButton({
  workspaceSlug,
  projectId,
  className,
}: TProjectRef & { className?: string }) {
  const { t } = useTranslation();
  const {
    project: { getProjectMemberIds },
    getUserDetails,
  } = useMember();
  const memberIds = getProjectMemberIds(projectId, true);
  if (!memberIds?.length) return null;

  return (
    <Popover>
      <Popover.Button
        render={
          <button
            type="button"
            aria-label={t("project_members_ui.trigger", { count: memberIds.length })}
            className={cn(
              "flex h-8 items-center gap-1.5 rounded-md border-[0.5px] border-subtle-1 px-1.5 text-12 text-secondary hover:bg-layer-1",
              className
            )}
          />
        }
      >
        <AvatarGroup max={3} showTooltip={false} size="md">
          {memberIds.map((id) => {
            const user = getUserDetails(id);
            return user ? <Avatar key={id} name={user.display_name} src={getFileURL(user.avatar_url)} /> : null;
          })}
        </AvatarGroup>
        <span className="tabular-nums">{memberIds.length}</span>
      </Popover.Button>
      <Popover.Panel side="bottom" align="end" positionerClassName="z-40" className={PANEL_CLASS}>
        <ProjectMembersPanel workspaceSlug={workspaceSlug} projectId={projectId} />
      </Popover.Panel>
    </Popover>
  );
});

/** Daftar anggota yang dibuka dari luar (menu sidebar), dijangkarkan ke elemen pemanggil. */
export function ProjectMembersAnchoredPopover({
  workspaceSlug,
  projectId,
  open,
  onOpenChange,
  anchor,
}: TProjectRef & {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  anchor: ComponentProps<typeof Popover.Panel>["anchor"];
}) {
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <Popover.Panel side="right" align="start" anchor={anchor} positionerClassName="z-40" className={PANEL_CLASS}>
        <ProjectMembersPanel workspaceSlug={workspaceSlug} projectId={projectId} />
      </Popover.Panel>
    </Popover>
  );
}
