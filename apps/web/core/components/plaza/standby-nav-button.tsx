/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: tombol Standby di navbar
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { observer } from "mobx-react";
import { MonitorPlay } from "lucide-react";
import { usePathname, useParams, useRouter } from "next/navigation";
import { useTranslation } from "@plane/i18n";
// hooks
import { usePlazaAvailability } from "@/hooks/use-plaza";
import { isPlazaFeatureOn } from "@/lib/plaza-features";

/**
 * Masuk ke layar Standby (papan layar penuh) dari navbar mana pun. Sama dengan tombol
 * Standby di Plaza: layar penuh lewat klik ini (butuh gestur), lalu Standby kembali
 * ke halaman asal saat ditutup. Hanya muncul bila Plaza terpasang dan fitur `display` nyala.
 */
export const PlazaStandbyNavButton = observer(function PlazaStandbyNavButton() {
  const { t } = useTranslation();
  const { workspaceSlug } = useParams();
  const pathname = usePathname();
  const router = useRouter();
  const { availability, features } = usePlazaAvailability();
  const slug = workspaceSlug?.toString();

  if (!slug || availability !== "available" || !isPlazaFeatureOn(features, "display")) return null;

  const enter = () => {
    if (!document.fullscreenElement) void document.documentElement.requestFullscreen?.().catch(() => {});
    router.push(`/${slug}/plaza/standby?from=${encodeURIComponent(pathname)}&start=manual`);
  };

  return (
    <button
      type="button"
      onClick={enter}
      aria-label={t("nav_menu.standby")}
      title={t("nav_menu.standby_hint")}
      className="grid size-8 shrink-0 place-items-center rounded-md text-secondary hover:bg-layer-1-hover hover:text-primary focus-visible:outline-2 focus-visible:outline-accent-strong sentuh:size-10"
    >
      <MonitorPlay className="size-4" aria-hidden />
    </button>
  );
});
