/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

// components
import { observer } from "mobx-react";
import { useParams } from "next/navigation";
import { cn } from "@plane/utils";
import { PlazaLobbyNavButton } from "@/components/plaza/lobby-nav-button";
import { PlazaStandbyNavButton } from "@/components/plaza/standby-nav-button";
import { PlazaFocusNavButton } from "@/components/plaza/focus-nav-button";
import { PlazaRadioNavButton } from "@/components/plaza/radio-nav-button";
import { TopNavPowerK } from "@/components/navigation";
import { TopNavMoreMenu } from "@/components/navigation/more-menu";
import { NotificationsPopover } from "@/components/workspace-notifications/popover/root";
import { UserMenuRoot } from "@/components/workspace/sidebar/user-menu-root";
import { WorkspaceMenuRoot } from "@/components/workspace/sidebar/workspace-menu-root";
import { useAppRailPreferences } from "@/hooks/use-navigation-preferences";
import { useParadiseModules } from "@/hooks/use-paradise-module";

export const TopNavigationRoot = observer(function TopNavigationRoot() {
  // router
  const { workspaceSlug } = useParams();

  // store hooks
  const { preferences } = useAppRailPreferences();
  // Modul "inbox" dimatikan di God Mode = rute /notifications ditutup; lonceng ikut hilang.
  const { isModuleEnabled } = useParadiseModules();

  const showLabel = preferences.displayMode === "icon_with_label";

  return (
    <div
      className={cn(
        "z-[27] flex min-h-10 w-full items-center bg-canvas px-3.5 transition-all duration-300 max-sm:px-2",
        {
          "px-2": !showLabel,
        }
      )}
    >
      {/* Workspace Menu */}
      <div className="min-w-0 flex-1">
        <WorkspaceMenuRoot variant="top-navigation" />
      </div>
      {/* Power K Search */}
      <div className="shrink-0 px-1 max-sm:px-0">
        <TopNavPowerK />
      </div>
      {/* Additional Actions */}
      <div className="flex shrink-0 items-center justify-end gap-1 max-sm:gap-0 md:flex-1">
        {/* Paradise: lonceng membuka popover di tempat (lihat workspace-notifications/popover),
            bukan pindah ke /notifications. Lencana jumlah ikut pindah ke sana. */}
        {/* Paradise (2.48): di ponsel bilah ini kepenuhan dan menu pengguna terdorong keluar layar. Inbox
            sudah ada di bilah bawah, Standby untuk layar dinding (Plaza, Display): keduanya disembunyikan di sana. */}
        {workspaceSlug && isModuleEnabled("inbox") && (
          <div className="contents max-sm:hidden">
            <NotificationsPopover workspaceSlug={workspaceSlug.toString()} />
          </div>
        )}
        {/* Radio Plaza: tetap terpasang antar rute, jadi musiknya tidak putus. */}
        <PlazaRadioNavButton />
        {/* Timer fokus Plaza: hitung mundur di bilah, popover preset. */}
        <PlazaFocusNavButton />
        {/* Lobby Plaza: tetap tersambung selama orangnya online, lencana chat belum dibaca. */}
        <PlazaLobbyNavButton />
        {/* Standby: layar penuh papan, satu ketukan dari navbar. */}
        <div className="contents max-sm:hidden">
          <PlazaStandbyNavButton />
        </div>
        {/* Paradise (2.30): Segarkan dan menu Bantuan pindah ke menu More (titik tiga),
            bersama menu favorit. "Dokumentasi" dibuang dari sana: isinya cuma tautan
            ke Wiki, yang sudah ada di sidebar dengan perilaku sama. Radio dan Lobby
            tetap di bilah: keduanya widget Plaza yang membawa tombol, popover, dan
            status hidupnya sendiri (musik, lencana belum dibaca) tanpa hook yang
            bisa dibaca dari luar, dan @plaza/ui tidak boleh disunting di sini. */}
        <TopNavMoreMenu />
        {/* Link "Star us on GitHub" dibuang: ini instrumen promosi upstream, tidak
            ada gunanya di alat internal kantor. Header hak cipta di berkas sumber,
            LICENSE, dan NOTICE.md TETAP, yang dibuang merek produk, bukan
            atribusi hukum. */}
        <div className="flex size-8 items-center justify-center rounded-md hover:bg-layer-1-hover sentuh:size-10">
          <UserMenuRoot />
        </div>
      </div>
    </div>
  );
});
