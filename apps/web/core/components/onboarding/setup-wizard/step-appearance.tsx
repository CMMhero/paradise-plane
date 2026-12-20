/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: wizard sambutan (onboarding)
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * Langkah 2: tema, bahasa, dan tampilan (KEP-64). Komponen Settings yang sama:
 * setiap pilihan langsung tersimpan dan langsung berlaku ke seluruh aplikasi,
 * termasuk wizard ini dan kartu pratinjau di atas, jadi pratinjaunya nyata.
 */

import { observer } from "mobx-react";
import { Check } from "lucide-react";
// plane imports
import { useTranslation } from "@plane/i18n";
import { Button } from "@plane/propel/button";
// components
import { LanguagePreferenceItem } from "@/components/settings/profile/content/pages/preferences/language-and-timezone-list";
import { PreferensiTampilan } from "@/components/settings/profile/content/pages/preferences/tampilan";
import { ThemeSwitcher } from "@/plane-web/components/preferences/theme-switcher";
// local imports
import { WizardSection } from "./section";

/** Potongan antarmuka contoh yang memakai token yang sama dengan aplikasi. */
function LivePreview() {
  const { t } = useTranslation();
  return (
    <div aria-hidden className="flex flex-col gap-3 rounded-lg border border-subtle bg-surface-1 p-4 shadow-raised-100">
      <p className="text-caption-md-medium text-tertiary">{t("setup_wizard_ui.appearance.preview")}</p>
      <div className="flex items-center gap-3 rounded-md border border-subtle bg-layer-1 px-3 py-2">
        <span className="grid size-4 shrink-0 place-items-center rounded-full bg-accent-primary text-on-color">
          <Check className="size-3" />
        </span>
        <span className="min-w-0 flex-1 truncate text-body-sm-medium text-primary">
          {t("setup_wizard_ui.appearance.preview_task")}
        </span>
        <span className="rounded-control bg-accent-subtle px-2 py-0.5 text-caption-sm-medium text-accent-primary">
          {t("setup_wizard_ui.appearance.preview_badge")}
        </span>
      </div>
      <p className="text-body-xs-regular text-secondary">{t("setup_wizard_ui.appearance.preview_body")}</p>
      <div className="flex gap-2">
        <Button variant="primary" size="base" tabIndex={-1}>
          {t("setup_wizard_ui.appearance.preview_primary")}
        </Button>
        <Button variant="secondary" size="base" tabIndex={-1}>
          {t("setup_wizard_ui.appearance.preview_secondary")}
        </Button>
      </div>
    </div>
  );
}

export const AppearanceStep = observer(function AppearanceStep() {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-6">
      <p className="text-body-sm-regular text-secondary">{t("setup_wizard_ui.appearance.intro")}</p>
      <LivePreview />
      <WizardSection title={t("setup_wizard_ui.appearance.theme_language")}>
        <ThemeSwitcher
          // i18n-ignore: ThemeSwitcher menerjemahkan sendiri kunci title/description ini
          option={{ id: "theme", title: "theme", description: "select_or_customize_your_interface_color_scheme" }}
        />
        <LanguagePreferenceItem />
      </WizardSection>
      <WizardSection
        title={t("setup_wizard_ui.appearance.look")}
        description={t("setup_wizard_ui.appearance.look_desc")}
      >
        <PreferensiTampilan />
      </WizardSection>
    </div>
  );
});
