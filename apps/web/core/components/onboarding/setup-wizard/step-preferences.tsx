/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: wizard sambutan (onboarding)
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * Langkah 3: zona waktu, awal minggu, urutan riwayat aktivitas, suara
 * pemberitahuan. Semua komponen Settings asli, tersimpan seketika. Zona waktu
 * akun baru bawaan server "UTC"; bila peramban melaporkan zona lain, wizard
 * menawarkan zona itu dengan satu klik.
 */

import { useState } from "react";
import { observer } from "mobx-react";
// plane imports
import { useTranslation } from "@plane/i18n";
import { Button } from "@plane/propel/button";
import { TOAST_TYPE, setToast } from "@plane/propel/toast";
// components
import { StartOfWeekPreference } from "@/components/profile/start-of-week-preference";
import { TimezonePreferenceItem } from "@/components/settings/profile/content/pages/preferences/language-and-timezone-list";
import { PreferensiSuara } from "@/components/settings/profile/content/pages/preferences/suara";
import { PreferensiUrutanAktivitas } from "@/components/settings/profile/content/pages/preferences/urutan-aktivitas";
// hooks
import { useUser } from "@/hooks/store/user";
// local imports
import { WizardSection } from "./section";

const browserTimezone = (): string | undefined => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || undefined;
  } catch {
    return undefined;
  }
};

export const PreferencesStep = observer(function PreferencesStep() {
  const { t } = useTranslation();
  const { data: user, updateCurrentUser } = useUser();
  const [detected] = useState(browserTimezone);
  const [applying, setApplying] = useState(false);

  const suggest = detected && user && detected !== user.user_timezone;

  const applyDetected = async () => {
    if (!detected) return;
    setApplying(true);
    try {
      await updateCurrentUser({ user_timezone: detected });
    } catch {
      setToast({ type: TOAST_TYPE.ERROR, title: t("setup_wizard_ui.preferences.timezone_failed") });
    } finally {
      setApplying(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <p className="text-body-sm-regular text-secondary">{t("setup_wizard_ui.preferences.intro")}</p>
      <WizardSection title={t("setup_wizard_ui.preferences.time")}>
        {suggest && (
          <div className="flex flex-wrap items-center gap-3 rounded-md border border-subtle bg-layer-1 px-3 py-2">
            <p className="min-w-0 flex-1 text-body-xs-regular text-secondary">
              {t("setup_wizard_ui.preferences.timezone_detected", { timezone: detected })}
            </p>
            <Button variant="secondary" size="base" loading={applying} onClick={() => void applyDetected()}>
              {t("setup_wizard_ui.preferences.timezone_use")}
            </Button>
          </div>
        )}
        <TimezonePreferenceItem />
        <StartOfWeekPreference
          option={{
            title: t("setup_wizard_ui.preferences.start_of_week"),
            description: t("setup_wizard_ui.preferences.start_of_week_desc"),
          }}
        />
      </WizardSection>
      <WizardSection title={t("setup_wizard_ui.preferences.activity_sound")}>
        <PreferensiUrutanAktivitas />
        <PreferensiSuara />
      </WizardSection>
    </div>
  );
});
