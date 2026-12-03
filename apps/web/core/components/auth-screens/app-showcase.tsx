/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: panel kiri layar masuk untuk aplikasi SSO
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useState } from "react";
import { useTranslation } from "@plane/i18n";
import { cn } from "@plane/utils";
import ParadiseLogo from "@/app/assets/images/paradise-logo.png?url";
import type { TAplikasiMasuk } from "@/hooks/use-aplikasi-masuk";

/** Logo aplikasi dari aplikasinya sendiri; huruf depan namanya kalau gagal dimuat. */
export function AppLogo({ aplikasi, className }: { aplikasi: TAplikasiMasuk; className?: string }) {
  const [gagal, setGagal] = useState(false);
  if (gagal)
    return (
      <span
        aria-hidden
        className={cn("grid place-items-center rounded-card bg-accent-primary font-semibold text-on-color", className)}
      >
        {aplikasi.name.charAt(0).toUpperCase()}
      </span>
    );
  return (
    <img
      src={aplikasi.logo_url}
      alt=""
      onError={() => setGagal(true)}
      className={cn("object-contain", className)}
      referrerPolicy="no-referrer"
    />
  );
}

// Same frame as AuthShowcase, but the panel belongs to the app: its logo, name,
// description and address. Space stays in the corner as the account provider.
export function AppShowcase({ aplikasi, className }: { aplikasi: TAplikasiMasuk; className?: string }) {
  const { t } = useTranslation();
  const host = new URL(aplikasi.base_url).host;

  return (
    <aside
      aria-label={t("login_ui.app_panel_label")}
      className={cn(
        "relative flex-col overflow-hidden rounded-card px-7 pt-7 pb-6 text-pamer-panel-teks pamer-panel",
        className
      )}
    >
      <div className="flex items-center gap-2.5">
        <img src={ParadiseLogo} alt="" width={32} height={32} className="size-8 object-contain" />
        <span className="text-16 font-semibold tracking-tight">Space Paradise Perkasa</span>
      </div>

      <div className="flex flex-1 flex-col items-center justify-center text-center">
        <div className="grid size-28 place-items-center rounded-[28px] bg-white shadow-overlay-200">
          <AppLogo aplikasi={aplikasi} className="size-18 text-32" />
        </div>
        <h2 className="mt-7 text-32 font-semibold tracking-tight">{aplikasi.name}</h2>
        {aplikasi.description && (
          <p className="mt-2 max-w-sm text-14 text-pretty text-pamer-panel-teks-2">{aplikasi.description}</p>
        )}
        <p className="mt-4 font-mono text-12 text-pamer-panel-teks-2">{host}</p>
      </div>

      <p className="text-center text-13 text-pamer-panel-teks-2">{t("login_ui.app_panel_note")}</p>
    </aside>
  );
}
