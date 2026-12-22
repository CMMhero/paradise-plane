/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: kartu profil anggota
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * Isi profil anggota: kontak, penempatan, dan aksi cepat. Satu komponen dipakai
 * dua tempat, kartu popover (`MemberProfileTrigger`) dan sidebar halaman profil
 * (`/[workspaceSlug]/profile/[userId]`), supaya keduanya tidak pernah berbeda isi.
 */

import { observer } from "mobx-react";
import { Link } from "react-router";
import useSWR, { type SWRConfiguration } from "swr";
import { ExternalLink, SquareKanban } from "lucide-react";
// plane imports
import { EUserPermissions, EUserPermissionsLevel } from "@plane/constants";
import { getButtonStyling } from "@plane/propel/button";
import { MemberProfileFields, MemberProfileSkeleton } from "@plane/propel/member-profile-card";
import type { TMemberProfilePlacement } from "@plane/propel/member-profile-card";
import { useTranslation } from "@plane/i18n";
import {
  TINGKAT_ASISTEN_MANAGER,
  TINGKAT_CABANG,
  TINGKAT_DIREKTUR,
  TINGKAT_LEADER,
  TINGKAT_MANAGER,
  TINGKAT_MEMBER,
  TINGKAT_SEKRETARIS,
  TINGKAT_SUPERVISOR,
} from "@plane/services";
import { cn } from "@plane/utils";
// hooks
import { useUser, useUserPermissions } from "@/hooks/store/user";
import { useParadiseModules } from "@/hooks/use-paradise-module";
import { usePlazaCard } from "@/hooks/use-plaza-card";
import { UserService } from "@/services/user.service";
// components
import { dmPath, PersonActions, PersonActionsView } from "@/components/plaza/person-actions";
// lib
import { plazaPublicUrl } from "@/lib/plaza-card";
// local
import { PlazaCardSection } from "./plaza-card-section";
import { useMemberProfile } from "./use-member-profile";

const TINGKAT_DIKENAL = new Set<number>([
  TINGKAT_MEMBER,
  TINGKAT_LEADER,
  TINGKAT_SUPERVISOR,
  TINGKAT_ASISTEN_MANAGER,
  TINGKAT_MANAGER,
  TINGKAT_CABANG,
  TINGKAT_SEKRETARIS,
  TINGKAT_DIREKTUR,
]);

// Sama dengan kunci SWR di `use-aturan-tugas.ts`, jadi status Super Admin diambil sekali per sesi.
const OPSI_STATUS_SUPER_ADMIN: SWRConfiguration = {
  revalidateIfStale: false,
  revalidateOnFocus: false,
};
const userService = new UserService();

type Props = {
  workspaceSlug: string;
  userId: string;
  /** Sembunyikan "View work" saat sudah berada di halaman profil orang itu. */
  showViewWork?: boolean;
  onNavigate?: () => void;
  /** Plaza on: "View profile" opens the full Plaza profile dialog (see MemberProfileTrigger). */
  onOpenProfile?: () => void;
  className?: string;
};

/** "View work" hanya untuk admin workspace dan Super Admin instance. */
function useCanViewWork(workspaceSlug: string, enabled: boolean) {
  const { data: currentUser } = useUser();
  const { allowPermissions } = useUserPermissions();
  const { data: statusAdmin } = useSWR(
    currentUser?.id ? "STATUS_SUPER_ADMIN" : null,
    () => userService.currentUserInstanceAdminStatus(),
    OPSI_STATUS_SUPER_ADMIN
  );
  return (
    enabled &&
    (!!statusAdmin?.is_instance_admin ||
      allowPermissions([EUserPermissions.ADMIN], EUserPermissionsLevel.WORKSPACE, workspaceSlug))
  );
}

function ViewWorkLink({
  workspaceSlug,
  userId,
  onNavigate,
}: {
  workspaceSlug: string;
  userId: string;
  onNavigate?: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Link
      to={`/${workspaceSlug}/profile/${userId}`}
      onClick={onNavigate}
      className={cn(getButtonStyling("secondary", "sm"), "inline-flex items-center gap-1.5")}
    >
      <SquareKanban className="size-3.5" aria-hidden />
      {t("profil_ui.view_work")}
    </Link>
  );
}

export const MemberProfileDetails = observer(function MemberProfileDetails({
  workspaceSlug,
  userId,
  showViewWork = true,
  onNavigate,
  onOpenProfile,
  className,
}: Props) {
  const { t } = useTranslation();
  const { profile, error, isLoading } = useMemberProfile(workspaceSlug, userId);
  // Mulai mengambil kartu Plaza bersamaan dengan profil; kuncinya sama dengan PlazaCardSection, jadi tetap satu request.
  usePlazaCard(userId);
  const bisaLihatKerja = useCanViewWork(workspaceSlug, showViewWork);

  if (error) return <p className={cn("text-12 text-tertiary", className)}>{t("profil_ui.load_failed")}</p>;
  if (isLoading || !profile) return <MemberProfileSkeleton className={className} />;

  // Direktur dan sekretaris jabatannya melekat pada perusahaan, bukan pada divisi atau
  // departemen, jadi barisnya tanpa tempat tetap harus tampil sebagai jenjang.
  const placements: TMemberProfilePlacement[] = profile.penempatan
    .map((p) => ({
      key: `${p.departemen?.id ?? ""}-${p.divisi?.id ?? ""}-${p.cabang?.id ?? ""}-${p.tingkat}`,
      // Direktur Cabang tidak duduk di satu divisi: cabangnya yang tampil sebagai unit.
      division: p.divisi ?? p.cabang ?? null,
      department: p.departemen,
      levelLabel: TINGKAT_DIKENAL.has(p.tingkat) ? t(`profil_ui.level_${p.tingkat}`) : null,
    }))
    .filter((p) => p.department || p.division || p.levelLabel);

  return (
    <div className={cn("flex flex-col gap-3", className)}>
      <MemberProfileFields
        labels={{
          placement: t("profil_ui.org_placement"),
          morePlacements: (count) => t("profil_ui.more_placements", { count }),
          email: t("profil_ui.email"),
          phoneExtension: t("profil_ui.phone_extension"),
          notSet: t("profil_ui.not_set"),
        }}
        placements={placements}
        email={profile.email}
        phoneExtension={profile.phone_extension}
      />
      <div className="flex flex-wrap gap-2">
        <PersonActions
          workspaceSlug={workspaceSlug}
          userId={userId}
          isActive={profile.is_active}
          onNavigate={onNavigate}
          onOpenProfile={onOpenProfile}
        />
        {bisaLihatKerja ? <ViewWorkLink workspaceSlug={workspaceSlug} userId={userId} onNavigate={onNavigate} /> : null}
      </div>
      <PlazaCardSection workspaceSlug={workspaceSlug} userId={userId} onNavigate={onNavigate} />
    </div>
  );
});

/**
 * Aksi Space saja, untuk kaki dialog profil Plaza (`MemberProfileSheet`): Message,
 * View work, dan halaman publik Plaza. "View profile" tidak ikut, karena dialognya
 * sudah menampilkan profil itu dan menautkan halamannya sendiri.
 */
export const MemberProfileActionsRow = observer(function MemberProfileActionsRow({
  workspaceSlug,
  userId,
  onNavigate,
}: {
  workspaceSlug: string;
  userId: string;
  onNavigate?: () => void;
}) {
  const { t } = useTranslation();
  const { data: currentUser } = useUser();
  const { isModuleEnabled } = useParadiseModules();
  const { profile } = useMemberProfile(workspaceSlug, userId);
  const { card } = usePlazaCard(userId);
  const bisaLihatKerja = useCanViewWork(workspaceSlug, true);
  const canMessage = currentUser?.id !== userId && (profile?.is_active ?? true) && isModuleEnabled("chat");
  const publicUrl = card ? plazaPublicUrl(card) : null;
  if (!canMessage && !bisaLihatKerja && !publicUrl) return null;
  return (
    <div className="flex flex-wrap gap-2">
      <PersonActionsView
        messagePath={canMessage ? dmPath(workspaceSlug, userId) : null}
        profilePath={null}
        onNavigate={onNavigate}
      />
      {bisaLihatKerja ? <ViewWorkLink workspaceSlug={workspaceSlug} userId={userId} onNavigate={onNavigate} /> : null}
      {publicUrl ? (
        <a
          href={publicUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={cn(getButtonStyling("secondary", "sm"), "inline-flex items-center gap-1.5")}
        >
          <ExternalLink className="size-3.5" aria-hidden />
          {t("plaza.card.public_page")}
        </a>
      ) : null}
    </div>
  );
});
