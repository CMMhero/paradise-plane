/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { lazy, Suspense } from "react";
import { observer } from "mobx-react";

const ProfileSettingsModal = lazy(() =>
  import("@/components/settings/profile/modal").then((module) => ({
    default: module.ProfileSettingsModal,
  }))
);

// Paradise: wizard sambutan (onboarding), tampil di halaman workspace mana pun.
const SetupWizardMount = lazy(() =>
  import("@/components/onboarding/setup-wizard").then((module) => ({
    default: module.SetupWizardMount,
  }))
);

type TGlobalModalsProps = {
  workspaceSlug: string;
};

/**
 * GlobalModals component manages all workspace-level modals across Plane applications.
 *
 * This includes:
 * - Profile settings modal
 * - Paradise: setup wizard (onboarding)
 */
export const GlobalModals = observer(function GlobalModals(props: TGlobalModalsProps) {
  return (
    <Suspense fallback={null}>
      <ProfileSettingsModal />
      <SetupWizardMount workspaceSlug={props.workspaceSlug} />
    </Suspense>
  );
});
