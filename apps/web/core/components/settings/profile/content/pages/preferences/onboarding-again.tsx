/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: wizard sambutan (onboarding)
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * "Show onboarding again": buka wizard sambutan penuh atau hanya tur singkat.
 * Tidak mengubah flag apa pun; wizard yang dibuka ulang hanya menyimpan
 * pilihan di tiap langkah. Dari halaman /settings/profile (di luar workspace)
 * pindah dulu ke workspace terakhir, karena wizard dipasang di lapisan workspace.
 */

import { observer } from "mobx-react";
import { useParams } from "next/navigation";
// plane imports
import { useTranslation } from "@plane/i18n";
import { Button } from "@plane/propel/button";
// components
import { SettingsBoxedControlItem } from "@/components/settings/boxed-control-item";
// hooks
import { useCommandPalette } from "@/hooks/store/use-command-palette";
import { useWorkspace } from "@/hooks/store/use-workspace";
import { useUserProfile } from "@/hooks/store/user";
import { useAppRouter } from "@/hooks/use-app-router";
// lib
import type { TSetupWizardMode } from "@/lib/setup-wizard";
import { setupWizardLauncher } from "@/lib/setup-wizard";

export const ShowOnboardingAgain = observer(function ShowOnboardingAgain() {
  const { t } = useTranslation();
  const { workspaceSlug } = useParams();
  const router = useAppRouter();
  const { toggleProfileSettingsModal } = useCommandPalette();
  const { workspaces } = useWorkspace();
  const { data: profile } = useUserProfile();

  const fallbackSlug =
    (profile?.last_workspace_id && workspaces[profile.last_workspace_id]?.slug) ||
    Object.values(workspaces ?? {})[0]?.slug;
  const slug = workspaceSlug?.toString() || fallbackSlug;

  const start = (mode: TSetupWizardMode) => {
    toggleProfileSettingsModal({ isOpen: false });
    setupWizardLauncher.open(mode);
    if (!workspaceSlug && slug) router.push(`/${slug}/`);
  };

  return (
    <SettingsBoxedControlItem
      title={t("setup_wizard_ui.settings.title")}
      description={t("setup_wizard_ui.settings.description")}
      control={
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" disabled={!slug} onClick={() => start("tour")}>
            {t("setup_wizard_ui.settings.tour_only")}
          </Button>
          <Button variant="primary" disabled={!slug} onClick={() => start("full")}>
            {t("setup_wizard_ui.settings.full")}
          </Button>
        </div>
      }
    />
  );
});
