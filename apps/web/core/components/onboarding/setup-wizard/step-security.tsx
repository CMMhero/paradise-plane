/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: wizard sambutan (onboarding)
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * Langkah 4: cara masuk dan pemberitahuan.
 * - Passkey / aplikasi autentikator (paradise/MASUK.md): komponen Settings asli.
 * - Sandi hanya bila instance mengizinkan masuk dengan sandi
 *   (`is_email_password_enabled`); kalau dimatikan di God Mode, langkah ini
 *   menjelaskan bahwa tidak ada sandi yang perlu diatur.
 * - Pemberitahuan email/kotak masuk: form Settings asli, tersimpan per sakelar.
 */

import { observer } from "mobx-react";
// plane imports
import { useTranslation } from "@plane/i18n";
// components
import { CaraMasukSettings } from "@/components/settings/profile/content/pages/cara-masuk";
import { NotificationsProfileSettings } from "@/components/settings/profile/content/pages/notifications";
import { ChangePasswordSection } from "@/components/settings/profile/content/pages/security";
// hooks
import { useInstance } from "@/hooks/store/use-instance";
import { useUser } from "@/hooks/store/user";

export const SecurityStep = observer(function SecurityStep() {
  const { t } = useTranslation();
  const { config } = useInstance();
  const { data: user } = useUser();
  const passwordEnabled = config?.is_email_password_enabled === true;

  return (
    <div className="flex flex-col gap-10">
      <p className="text-body-sm-regular text-secondary">{t("setup_wizard_ui.security.intro")}</p>
      <CaraMasukSettings />
      {passwordEnabled ? (
        <div className="flex flex-col gap-2">
          {user?.is_password_autoset && (
            <p className="text-body-xs-regular text-tertiary">{t("setup_wizard_ui.security.password_optional")}</p>
          )}
          <ChangePasswordSection />
        </div>
      ) : (
        <p className="rounded-md border border-subtle bg-layer-1 px-3 py-2 text-body-xs-regular text-secondary">
          {t("setup_wizard_ui.security.password_disabled")}
        </p>
      )}
      <NotificationsProfileSettings />
    </div>
  );
});
