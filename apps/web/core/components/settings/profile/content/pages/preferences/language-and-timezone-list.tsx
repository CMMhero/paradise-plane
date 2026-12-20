/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { observer } from "mobx-react";
// plane imports
import { SUPPORTED_LANGUAGES, useTranslation } from "@plane/i18n";
import { TOAST_TYPE, setToast } from "@plane/propel/toast";
import { CustomSelect } from "@plane/ui";
// components
import { TimezoneSelect } from "@/components/global";
import { StartOfWeekPreference } from "@/components/profile/start-of-week-preference";
import { SettingsControlItem } from "@/components/settings/control-item";
// hooks
import { useUser, useUserProfile } from "@/hooks/store/user";

const getLanguageLabel = (value: string) => {
  const selectedLanguage = SUPPORTED_LANGUAGES.find((l) => l.value === value);
  if (!selectedLanguage) return value;
  return selectedLanguage.label;
};

/** Zona waktu akun. Dipakai juga oleh wizard sambutan. */
export const TimezonePreferenceItem = observer(function TimezonePreferenceItem() {
  const { data: user, updateCurrentUser } = useUser();
  const { t } = useTranslation();

  const handleTimezoneChange = async (value: string) => {
    try {
      await updateCurrentUser({ user_timezone: value });
      setToast({
        title: "Success!",
        message: "Timezone updated successfully",
        type: TOAST_TYPE.SUCCESS,
      });
    } catch (_error) {
      setToast({
        title: "Error!",
        message: "Failed to update timezone",
        type: TOAST_TYPE.ERROR,
      });
    }
  };

  return (
    <SettingsControlItem
      title={t("timezone")}
      description={t("timezone_setting")}
      control={<TimezoneSelect value={user?.user_timezone || "Asia/Kolkata"} onChange={handleTimezoneChange} />}
    />
  );
});

/** Bahasa antarmuka; berganti seketika (store memanggil setLanguage). Dipakai juga oleh wizard sambutan. */
export const LanguagePreferenceItem = observer(function LanguagePreferenceItem() {
  const {
    userProfile: { data: profile },
  } = useUser();
  const { updateUserProfile } = useUserProfile();
  const { t } = useTranslation();

  const handleLanguageChange = async (value: string) => {
    try {
      await updateUserProfile({ language: value });
      setToast({
        title: "Success!",
        message: "Language updated successfully",
        type: TOAST_TYPE.SUCCESS,
      });
    } catch (_error) {
      setToast({
        title: "Error!",
        message: "Failed to update language",
        type: TOAST_TYPE.ERROR,
      });
    }
  };

  return (
    <SettingsControlItem
      title={t("language")}
      description={`${t("language_setting")} ${t("settings_limits_ui.email_language_hint")}`}
      control={
        <CustomSelect
          value={profile?.language}
          label={profile?.language ? getLanguageLabel(profile?.language) : "Select a language"}
          onChange={handleLanguageChange}
          buttonClassName="border border-subtle-1"
          className="rounded-md"
          input
          placement="bottom-end"
        >
          {SUPPORTED_LANGUAGES.map((item) => (
            <CustomSelect.Option key={item.value} value={item.value}>
              {item.label}
            </CustomSelect.Option>
          ))}
        </CustomSelect>
      }
    />
  );
});

export const ProfileSettingsLanguageAndTimezonePreferencesList = observer(
  function ProfileSettingsLanguageAndTimezonePreferencesList() {
    return (
      <div className="flex flex-col gap-y-1">
        <TimezonePreferenceItem />
        <LanguagePreferenceItem />
        <StartOfWeekPreference
          option={{
            title: "First day of the week",
            description: "This will change how all calendars in your app look.",
          }}
        />
      </div>
    );
  }
);
