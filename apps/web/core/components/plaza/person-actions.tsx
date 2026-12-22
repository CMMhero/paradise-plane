/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: aksi orang (profil Plaza + DM)
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * Dua tombol di kartu profil anggota (kartu mention, avatar, halaman profil):
 * "Message" membuka percakapan Obrolan Space dengan orang itu, percakapan yang
 * sama dengan DM dari lobby Plaza (`hostChat`, lihat host-chat.tsx), dan
 * "View profile" membuka profil Plaza orangnya.
 */

import { observer } from "mobx-react";
import { Link } from "react-router";
import { MessageSquare, UserRound } from "lucide-react";
// plane imports
import { useTranslation } from "@plane/i18n";
import { getButtonStyling } from "@plane/propel/button";
import { cn } from "@plane/utils";
// hooks
import { useUser } from "@/hooks/store/user";
import { useParadiseModules } from "@/hooks/use-paradise-module";
import { usePlazaCard } from "@/hooks/use-plaza-card";
// lib
import { plazaProfilePath } from "@/lib/plaza-card";

type ViewProps = {
  /** Jalur DM Obrolan; `null` menyembunyikan Message (diri sendiri, akun nonaktif, modul Chat mati). */
  messagePath: string | null;
  /** Jalur profil Plaza; `null` menyembunyikan View profile (Plaza mati/tak dikenal). */
  profilePath: string | null;
  onNavigate?: () => void;
  /**
   * Opens the Plaza profile in Space's person dialog instead of going to the page
   * (MemberProfileTrigger with Plaza on). The dialog links to the page itself.
   */
  onOpenProfile?: () => void;
};

export const dmPath = (workspaceSlug: string, userId: string) => `/${workspaceSlug}/chat?dengan=${userId}`;

/** Murni dari props supaya aturan tampil/sembunyi bisa diuji tanpa store. */
export function PersonActionsView({ messagePath, profilePath, onNavigate, onOpenProfile }: ViewProps) {
  const { t } = useTranslation();
  if (!messagePath && !profilePath) return null;
  const base = "inline-flex items-center gap-1.5";
  return (
    <>
      {messagePath ? (
        <Link to={messagePath} onClick={onNavigate} className={cn(getButtonStyling("primary", "sm"), base)}>
          <MessageSquare className="size-3.5" aria-hidden />
          {t("profil_ui.send_message")}
        </Link>
      ) : null}
      {profilePath && onOpenProfile ? (
        <button type="button" onClick={onOpenProfile} className={cn(getButtonStyling("secondary", "sm"), base)}>
          <UserRound className="size-3.5" aria-hidden />
          {t("plaza.card.view_profile")}
        </button>
      ) : profilePath ? (
        <Link to={profilePath} onClick={onNavigate} className={cn(getButtonStyling("secondary", "sm"), base)}>
          <UserRound className="size-3.5" aria-hidden />
          {t("plaza.card.view_profile")}
        </Link>
      ) : null}
    </>
  );
}

type Props = {
  workspaceSlug: string;
  userId: string;
  /** Akun nonaktif tidak bisa dihubungi. */
  isActive?: boolean;
  onNavigate?: () => void;
  onOpenProfile?: () => void;
};

export const PersonActions = observer(function PersonActions({
  workspaceSlug,
  userId,
  isActive = true,
  onNavigate,
  onOpenProfile,
}: Props) {
  const { data: currentUser } = useUser();
  const { isModuleEnabled } = useParadiseModules();
  // Kuncinya sama dengan PlazaCardSection: tetap satu request. `isAvailable` sudah memuat fitur Profiles.
  const { card, isLoading, isAvailable } = usePlazaCard(userId);
  const canMessage = currentUser?.id !== userId && isActive && isModuleEnabled("chat");
  // Orang yang tak dikenal Plaza (404) tidak punya profil; selama memuat, tautan memakai sub.
  const showProfile = isAvailable && (isLoading || !!card);
  return (
    <PersonActionsView
      messagePath={canMessage ? dmPath(workspaceSlug, userId) : null}
      profilePath={showProfile ? plazaProfilePath(workspaceSlug, card ?? { handle: null }, userId) : null}
      onNavigate={onNavigate}
      onOpenProfile={onOpenProfile}
    />
  );
});
