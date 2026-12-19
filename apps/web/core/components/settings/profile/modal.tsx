/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, X } from "lucide-react";
import { observer } from "mobx-react";
// plane imports
import { IconButton } from "@plane/propel/icon-button";
import { useTranslation } from "@plane/i18n";
import { PROFILE_SETTINGS } from "@plane/constants";
import { cn } from "@plane/utils";
import { EModalPosition, EModalWidth, ModalCore } from "@plane/ui";
// hooks
import { useCommandPalette } from "@/hooks/store/use-command-palette";
import { useInstance } from "@/hooks/store/use-instance";
import { isProfileTabAvailable, PROFILE_TAB_FALLBACK } from "@/lib/profile-tabs";
// local imports
import { ProfileSettingsContent } from "./content";
import { ProfileSettingsSidebarRoot } from "./sidebar";

export const ProfileSettingsModal = observer(function ProfileSettingsModal() {
  const { t } = useTranslation();
  // store hooks
  const { profileSettingsModal, toggleProfileSettingsModal } = useCommandPalette();
  const { config } = useInstance();
  // derived values
  const diminta = profileSettingsModal.activeTab ?? PROFILE_TAB_FALLBACK;
  const activeTab = isProfileTabAvailable(config, diminta) ? diminta : PROFILE_TAB_FALLBACK;

  // Telepon: daftar menu dulu, ketuk satu untuk membuka isinya. Di md ke atas dua panel tampil bersamaan.
  const [showDetail, setShowDetail] = useState(false);
  useEffect(() => {
    if (profileSettingsModal.isOpen) setShowDetail(profileSettingsModal.activeTab != null);
    // hanya saat modal dibuka; tab yang berganti setelahnya diatur oleh pemilihan menu
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [profileSettingsModal.isOpen]);

  const handleClose = useCallback(() => {
    toggleProfileSettingsModal({
      isOpen: false,
    });
    setTimeout(() => {
      toggleProfileSettingsModal({
        activeTab: null,
      });
    }, 300);
  }, [toggleProfileSettingsModal]);

  return (
    <ModalCore
      isOpen={profileSettingsModal.isOpen}
      handleClose={handleClose}
      position={EModalPosition.SHEET}
      width={EModalWidth.VIXL}
      className="h-dvh rounded-none pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] md:h-175 md:rounded-overlay md:p-0"
    >
      <div className="@container relative size-full">
        <div className="flex size-full">
          <ProfileSettingsSidebarRoot
            activeTab={activeTab}
            className={cn("w-full md:w-[250px] md:rounded-l-xl", showDetail && "max-md:hidden")}
            updateActiveTab={(tab) => {
              toggleProfileSettingsModal({ activeTab: tab });
              setShowDetail(true);
            }}
          />
          <div className={cn("min-w-0 flex-1 flex-col md:flex", showDetail ? "flex" : "max-md:hidden")}>
            <div className="flex shrink-0 items-center gap-1 border-b border-subtle py-2 pr-14 pl-2 text-body-md-medium md:hidden">
              <IconButton
                variant="ghost"
                size="base"
                icon={ArrowLeft}
                aria-label={t("common.back")}
                onClick={() => setShowDetail(false)}
              />
              <p className="truncate">{t(PROFILE_SETTINGS[activeTab].i18n_label)}</p>
            </div>
            <ProfileSettingsContent activeTab={activeTab} className="min-h-0 flex-1 md:rounded-r-xl" />
          </div>
        </div>
        <div className="absolute top-3.5 right-3.5 max-md:top-2">
          <IconButton aria-label={t("close")} size="base" variant="tertiary" icon={X} onClick={handleClose} />
        </div>
      </div>
    </ModalCore>
  );
});
