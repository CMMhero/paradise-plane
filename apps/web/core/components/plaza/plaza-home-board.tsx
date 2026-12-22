/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: satu beranda, satu papan widget
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * Beranda Space adalah satu papan bento: widget Space sendiri dan widget Plaza
 * di grid yang sama. Tombol "Sesuaikan" di header beranda (state
 * `showWidgetSettings` di store Home) menyalakan mode sunting papan. Selama
 * papan belum bisa dimuat, `fallback` (daftar widget lama) yang tampil.
 */

import { lazy, Suspense } from "react";
import type { ReactNode } from "react";
import { observer } from "mobx-react";
// hooks
import { useHomeHostWidgets } from "@/components/home/host-widgets";
import { useHome } from "@/hooks/store/use-home";
import { plazaTokens } from "@/hooks/use-plaza";

const PlazaHomeBoard = lazy(() => import("@plaza/ui").then((m) => ({ default: m.PlazaHomeBoard })));

type Props = { workspaceSlug: string; features: string[] | undefined; fallback: ReactNode; loading: ReactNode };

export const PlazaHome = observer(function PlazaHome({ workspaceSlug, features, fallback, loading }: Props) {
  const { showWidgetSettings, toggleWidgetSettings } = useHome();
  const host = useHomeHostWidgets(workspaceSlug);
  // data-space-home-board: globals.css hides Plaza's own Wrapped banner and overlay inside it, so
  // Space's WrappedBanner (home/root.tsx) is the only Wrapped indicator on the home page.
  return (
    <div data-space-home-board>
      <Suspense fallback={loading}>
        <PlazaHomeBoard
          basePath={`/${workspaceSlug}/plaza`}
          workspaceSlug={workspaceSlug}
          getToken={plazaTokens.getToken}
          features={features}
          hostWidgets={host.widgets}
          hostEnabled={host.enabled}
          fallback={fallback}
          customizing={showWidgetSettings}
          onCustomizingChange={toggleWidgetSettings}
        />
      </Suspense>
    </div>
  );
});
