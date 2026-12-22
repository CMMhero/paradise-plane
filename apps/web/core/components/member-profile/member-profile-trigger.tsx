/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: kartu profil anggota
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * Bungkus nama/avatar anggota mana pun supaya klik membuka kartu profilnya.
 *
 *   <MemberProfileTrigger userId={id}>
 *     <ButtonAvatars userIds={id} />
 *   </MemberProfileTrigger>
 *
 * Aturan yang dijaga di sini, bukan di tiap pemakai:
 * - Akun terhapus (KEP-50), bot, dan id yang tidak dikenal workspace dirender
 *   apa adanya tanpa kartu: tidak ada profil yang bisa dibuka.
 * - Klik tidak bocor ke induk (kartu kanban, baris tabel, tautan work item).
 * - Data profil baru diminta saat kartu dibuka (lihat `useMemberProfile`).
 * - Plaza nyala (profile-mode.ts): klik/tap pada orangnya membuka profil Plaza
 *   lengkap (`MemberProfileSheet`). Kartu hover (mention, sebutan di Obrolan)
 *   tetap kartu ringkas dalam bingkai Plaza orangnya; klik pada kepalanya atau
 *   "View profile" membuka profil lengkapnya. Di layar sentuh tidak ada hover,
 *   jadi tap pertama langsung membuka profil lengkap. Plaza mati, belum
 *   diketahui, atau orangnya tanpa profil Plaza: kartu ringkas seperti biasa.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { observer } from "mobx-react";
import { useParams } from "next/navigation";
// plane imports
import { useTranslation } from "@plane/i18n";
import { MemberProfileBadge, MemberProfileHeader, MemberProfilePopover } from "@plane/propel/member-profile-card";
import { Avatar } from "@plane/ui";
import { getFileURL } from "@plane/utils";
// components
import { DenganKehadiran, StatusKehadiranTeks } from "@/components/chat/titik-kehadiran";
import { PlazaAvatarBorder, PlazaCardSurface, PlazaName } from "@/components/plaza/plaza-cosmetics";
// hooks
import { useMember } from "@/hooks/store/use-member";
import { useUser } from "@/hooks/store/user";
import { useParadiseModules } from "@/hooks/use-paradise-module";
// store
import { isListableMember } from "@/store/member/utils";
// local
import { MemberProfileDetails } from "./member-profile-details";
import { loadPlazaProfileView, MemberProfileSheet } from "./member-profile-sheet";
import { resolvePopoverChange, useMemberProfileMode } from "./profile-mode";
import { useMemberProfile } from "./use-member-profile";

type Props = {
  userId: string | null | undefined;
  children: ReactNode;
  className?: string;
  /** Default "bottom". */
  side?: "top" | "bottom" | "left" | "right";
  align?: "start" | "center" | "end";
  /** Buka kartu saat pointer singgah (mention), selain lewat klik. Default mati. */
  openOnHover?: boolean;
};

/** Jeda sebelum kartu hover terbuka / tertutup, supaya lewat sekilas tidak memunculkannya. */
const HOVER_OPEN_DELAY_MS = 350;
const HOVER_CLOSE_DELAY_MS = 150;
/** Lebar dan padding kartu; sama dengan panel bawaan propel, jadi tampilan biasa tidak berubah. */
const CARD_BODY_CLASS = "flex w-72 max-w-full flex-col gap-3 p-4";
/** Kartu ringkas di dalam dialog (orang tanpa profil Plaza): selebar dialognya. */
const SHEET_CARD_BODY_CLASS = "flex w-full flex-col gap-3 p-4";

const framedCard = (userId: string, body: ReactNode, bodyClassName = CARD_BODY_CLASS) => (
  <PlazaCardSurface userId={userId} bodyClassName={bodyClassName}>
    {body}
  </PlazaCardSurface>
);

type TCardHeaderProps = {
  workspaceSlug: string;
  userId: string;
  /** Plaza nyala: kepala kartu (avatar + nama) membuka profil lengkap. */
  onOpenProfile?: () => void;
};

const CardHeader = observer(function CardHeader({ workspaceSlug, userId, onOpenProfile }: TCardHeaderProps) {
  const { t } = useTranslation();
  const { getUserDetails } = useMember();
  const { isModuleEnabled } = useParadiseModules();
  const { data: currentUser } = useUser();
  // Sudah ada di cache SWR karena MemberProfileDetails memintanya dengan kunci yang sama.
  const { profile } = useMemberProfile(workspaceSlug, userId);
  const user = getUserDetails(userId);
  const fullName = [user?.first_name, user?.last_name].filter(Boolean).join(" ") || user?.display_name;
  // Kehadiran datang dari soket obrolan; tanpa modul chat statusnya tidak bermakna.
  const showPresence = isModuleEnabled("chat");
  // Cincin avatar dan gaya nama Plaza; bingkai dan latarnya membungkus seluruh kartu (`frame` di bawah).
  const header = (
    <MemberProfileHeader
      avatar={
        <DenganKehadiran userId={showPresence ? userId : null}>
          <PlazaAvatarBorder userId={userId} size={40}>
            <Avatar
              src={getFileURL(user?.avatar_url ?? "")}
              name={user?.display_name}
              size={40}
              className="text-18"
              showTooltip={false}
            />
          </PlazaAvatarBorder>
        </DenganKehadiran>
      }
      fullName={<PlazaName userId={userId}>{fullName ?? ""}</PlazaName>}
      handle={user?.display_name ?? ""}
      badges={
        <>
          {currentUser?.id === userId ? <MemberProfileBadge>{t("profil_ui.you")}</MemberProfileBadge> : null}
          {showPresence ? (
            <span className="text-11 text-tertiary">
              · <StatusKehadiranTeks userId={userId} />
            </span>
          ) : null}
          {profile && !profile.is_active ? (
            <MemberProfileBadge tone="danger">{t("profil_ui.deactivated")}</MemberProfileBadge>
          ) : null}
        </>
      }
    />
  );
  if (!onOpenProfile) return header;
  // Sasaran klik untuk pointer saja: "View profile" di bawahnya adalah jalur keyboard yang sama,
  // jadi kepala kartu tidak jadi tab stop kedua.
  return (
    <button
      type="button"
      tabIndex={-1}
      onClick={onOpenProfile}
      className="-m-1.5 cursor-pointer rounded-md p-1.5 text-left transition-colors hover:bg-layer-transparent-hover"
    >
      {header}
    </button>
  );
});

export const MemberProfileTrigger = observer(function MemberProfileTrigger({
  userId,
  children,
  className,
  side = "bottom",
  align = "start",
  openOnHover = false,
}: Props) {
  const { t } = useTranslation();
  const { workspaceSlug } = useParams();
  const { getUserDetails } = useMember();
  const mode = useMemberProfileMode();
  const [isOpen, setIsOpen] = useState(false);
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const hoverTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearHoverTimer = useCallback(() => {
    if (hoverTimer.current) clearTimeout(hoverTimer.current);
    hoverTimer.current = null;
  }, []);
  // Satu pemasa untuk buka dan tutup: pointer pindah dari pemicu ke kartu membatalkan penutupan.
  const hoverTo = useCallback(
    (next: boolean) => {
      clearHoverTimer();
      // Selama profil lengkap terbuka, pointer yang lewat pemicu tidak memunculkan kartu di atasnya.
      if (next && isSheetOpen) return;
      hoverTimer.current = setTimeout(() => setIsOpen(next), next ? HOVER_OPEN_DELAY_MS : HOVER_CLOSE_DELAY_MS);
    },
    [clearHoverTimer, isSheetOpen]
  );
  useEffect(() => clearHoverTimer, [clearHoverTimer]);
  const openSheet = useCallback(() => {
    clearHoverTimer();
    setIsOpen(false);
    setIsSheetOpen(true);
  }, [clearHoverTimer]);
  // Kartu hover terbuka = klik berikutnya kemungkinan ke profil lengkap: muat chunk-nya sekarang.
  useEffect(() => {
    if (isOpen && mode === "plaza") void loadPlazaProfileView().catch(() => undefined);
  }, [isOpen, mode]);
  // Base UI's trigger toggles on click, but with openOnHover the card is usually
  // already open by the time the pointer presses it, so a toggle would close the
  // card the user just reached for. A press only opens; Escape, an outside press
  // or leaving the card close it. With Plaza on a press opens the full profile instead.
  const onOpenChange = useCallback(
    (next: boolean, details: { reason: string }) => {
      clearHoverTimer();
      const action = resolvePopoverChange(mode, openOnHover, next, details.reason);
      if (action === "sheet") openSheet();
      else if (action === "set") setIsOpen(next);
    },
    [clearHoverTimer, openOnHover, mode, openSheet]
  );

  const user = userId ? getUserDetails(userId) : undefined;
  const slug = workspaceSlug?.toString();
  if (!userId || !slug || !user || !isListableMember(user)) return <>{children}</>;
  const onOpenProfile = mode === "plaza" ? openSheet : undefined;

  return (
    <>
      <MemberProfilePopover
        open={isOpen}
        onOpenChange={onOpenChange}
        ariaLabel={t("profil_ui.open_profile", { name: user.display_name })}
        triggerClassName={className}
        side={side}
        align={align}
        hoverHandlers={
          openOnHover ? { onMouseEnter: () => hoverTo(true), onMouseLeave: () => hoverTo(false) } : undefined
        }
        // Bingkai + latar Plaza orangnya untuk seluruh kartu, seperti kartu profil di Plaza.
        frame={(body) => framedCard(userId, body)}
        card={
          <>
            <CardHeader workspaceSlug={slug} userId={userId} onOpenProfile={onOpenProfile} />
            <MemberProfileDetails
              workspaceSlug={slug}
              userId={userId}
              onNavigate={() => setIsOpen(false)}
              onOpenProfile={onOpenProfile}
            />
          </>
        }
      >
        {children}
      </MemberProfilePopover>
      {isSheetOpen ? (
        <MemberProfileSheet
          workspaceSlug={slug}
          userId={userId}
          name={user.display_name}
          onClose={() => setIsSheetOpen(false)}
          fallback={framedCard(
            userId,
            <>
              <CardHeader workspaceSlug={slug} userId={userId} />
              <MemberProfileDetails workspaceSlug={slug} userId={userId} onNavigate={() => setIsSheetOpen(false)} />
            </>,
            SHEET_CARD_BODY_CLASS
          )}
        />
      ) : null}
    </>
  );
});
