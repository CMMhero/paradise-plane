/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: perintah Power K untuk Plaza
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useMemo } from "react";
import {
  BookMarked,
  Gamepad2,
  MonitorSmartphone,
  PartyPopper,
  Radio,
  Timer,
  Trophy,
  UserRound,
  UsersRound,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { PlazaIconName } from "@plaza/ui/nav";
// plane imports
import { useTranslation } from "@plane/i18n";
// components
import type { TPowerKCommandConfig, TPowerKContext } from "@/components/power-k/core/types";
// hooks
import { usePlazaAvailability } from "@/hooks/use-plaza";
// local imports
import { plazaCommandSpecs, plazaDestinationName, plazaHref } from "./plaza-model";
import type { TPlazaCommandSpec } from "./plaza-model";

/** Ikon area, sama dengan sidebar (plaza-nav-icon.tsx). Record: ikon baru gagal di check:types sampai dipetakan. */
const IKON_AREA: Record<PlazaIconName, LucideIcon> = {
  trophy: Trophy,
  "gamepad-2": Gamepad2,
  "book-marked": BookMarked,
  timer: Timer,
  "users-round": UsersRound,
  radio: Radio,
  "monitor-smartphone": MonitorSmartphone,
  "user-round": UserRound,
};

const slugOf = (ctx: TPowerKContext) => ctx.params.workspaceSlug?.toString();
const inWorkspace = (ctx: TPowerKContext) => Boolean(slugOf(ctx));

/** Menjalankan satu perintah: aksi lewat API Plaza bila ada, selain itu buka halamannya. */
async function jalankan(spec: TPlazaCommandSpec, ctx: TPowerKContext) {
  const slug = slugOf(ctx);
  if (!slug) return;
  if (spec.run === "toggle-radio") {
    // Dimuat saat dipakai: Plaza tidak masuk bundel utama Space.
    const { toggleRadio } = await import("@plaza/ui");
    if (toggleRadio()) return;
  }
  ctx.router.push(plazaHref(slug, spec.path));
}

/** Satu perintah Power K dari spesifikasinya; `title` berisi judul (dan parameternya). */
function perintah(
  spec: TPlazaCommandSpec,
  title: Pick<TPowerKCommandConfig, "i18n_title" | "i18n_params">,
  plazaName: string
): TPowerKCommandConfig {
  return {
    id: spec.id,
    type: "action",
    group: "navigation",
    icon: spec.icon ? IKON_AREA[spec.icon] : PartyPopper,
    // Juga nama Inggrisnya, supaya orang yang UI-nya bukan Inggris tetap menemukannya.
    keywords: [plazaName, spec.label, ...(spec.area ? [spec.area] : []), ...spec.keywords],
    action: (ctx) => jalankan(spec, ctx),
    isEnabled: inWorkspace,
    isVisible: inWorkspace,
    closeOnSelect: true,
    ...title,
  };
}

/**
 * Perintah Power K untuk Plaza: tiap area, tab, halaman, game, dan aksi yang dikenal Plaza
 * (diturunkan dari daftarnya sendiri, lihat plaza-model.ts). Tampil dengan aturan yang sama
 * dengan menu Plaza di sidebar: hanya bila Plaza tersedia untuk akun ini, dan hanya halaman
 * yang fiturnya nyala di God Mode.
 */
export const usePowerKPlazaCommands = (): TPowerKCommandConfig[] => {
  const { t } = useTranslation();
  const { availability, features } = usePlazaAvailability();
  const tersedia = availability === "available" || availability === "error";

  return useMemo(() => {
    if (!tersedia) return [];
    const nama = (key: string, fallback: string) => {
      const terjemahan = t(key);
      return terjemahan && terjemahan !== key ? terjemahan : fallback;
    };
    return plazaCommandSpecs(features).map((spec) => {
      const area = spec.area ? nama(`plaza.nav.${spec.area}`, spec.area) : "";
      const title =
        spec.kind === "action"
          ? { i18n_title: spec.labelKey }
          : {
              i18n_title: "power_k.plaza.go_to",
              i18n_params: {
                name: plazaDestinationName(area, nama(spec.labelKey, spec.label), spec.key === spec.area),
              },
            };
      return perintah(spec, title, t("plaza.title"));
    });
  }, [t, tersedia, features]);
};
