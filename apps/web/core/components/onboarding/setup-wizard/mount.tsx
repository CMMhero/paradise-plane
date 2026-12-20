/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: wizard sambutan (onboarding)
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * Dipasang sekali di lapisan workspace (GlobalModals), jadi wizard muncul di
 * halaman mana pun orangnya mendarat (halaman awal bisa Home, Your work, atau
 * Inbox). Tampil sendiri hanya untuk akun yang sedang onboarding
 * (`shouldAutoShowWizard`); selain itu hanya bila diminta dari Settings.
 * "Nanti saja" menyembunyikannya sampai halaman dimuat ulang; kemajuan tetap
 * tersimpan di server, jadi wizard lanjut dari langkah yang sama.
 */

import { lazy, Suspense } from "react";
import { observer } from "mobx-react";
// hooks
import { useUserProfile } from "@/hooks/store/user";
// lib
import { setupWizardLauncher, shouldAutoShowWizard } from "@/lib/setup-wizard";

const SetupWizard = lazy(() => import("./root").then((module) => ({ default: module.SetupWizard })));

type Props = { workspaceSlug: string };

export const SetupWizardMount = observer(function SetupWizardMount({ workspaceSlug }: Props) {
  const { data: profile } = useUserProfile();
  const { requestedMode, postponed } = setupWizardLauncher;
  const auto = !postponed && Boolean(profile?.id) && shouldAutoShowWizard(profile?.onboarding_step);
  const mode = requestedMode ?? (auto ? "full" : null);

  if (!mode || !workspaceSlug) return null;

  return (
    <Suspense fallback={null}>
      <SetupWizard
        key={mode}
        mode={mode}
        workspaceSlug={workspaceSlug}
        onClose={(reason) => (reason === "postponed" ? setupWizardLauncher.postpone() : setupWizardLauncher.close())}
      />
    </Suspense>
  );
});
