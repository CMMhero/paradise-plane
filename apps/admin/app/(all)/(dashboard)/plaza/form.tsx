/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: Paradise Plaza key in God Mode
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * PLAZA_SECRET is stored encrypted like the Claude key. The switch cannot be
 * turned on without a key ID and secret: the server treats that as off anyway.
 */

import { Controller, useForm, useWatch } from "react-hook-form";
import { Button } from "@plane/propel/button";
import { TOAST_TYPE, setToast } from "@plane/propel/toast";
import type {
  IFormattedInstanceConfiguration,
  TInstancePlazaConfigurationKeys,
  TInstancePlazaFeatureConfigurationKeys,
  TPlazaFeature,
} from "@plane/types";
import { ToggleSwitch } from "@plane/ui";
// components
import { ControllerInput } from "@/components/common/controller-input";
import { UnsavedBar } from "@/components/common/unsaved-changes";
// hooks
import { useGodmodeStrings } from "@/app/i18n/godmode";
import { useInstance } from "@/hooks/store";

/** Same keys, same order as `KUNCI_FITUR` in apps/api/plane/plaza/fitur.py. */
const FITUR: readonly { key: TPlazaFeature; config: TInstancePlazaFeatureConfigurationKeys }[] = [
  { key: "arena", config: "PLAZA_FEATURE_ARENA" },
  { key: "games", config: "PLAZA_FEATURE_GAMES" },
  { key: "sap-lab", config: "PLAZA_FEATURE_SAP_LAB" },
  { key: "focus", config: "PLAZA_FEATURE_FOCUS" },
  { key: "lobby", config: "PLAZA_FEATURE_LOBBY" },
  { key: "radio", config: "PLAZA_FEATURE_RADIO" },
  { key: "display", config: "PLAZA_FEATURE_DISPLAY" },
  { key: "profiles", config: "PLAZA_FEATURE_PROFILES" },
];

type NilaiPlaza = Record<TInstancePlazaConfigurationKeys, string>;

/** 32 random bytes as hex: the HMAC-SHA256 key Plaza and Space share. */
function rahasiaBaru(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function PlazaForm({ config }: { config: IFormattedInstanceConfiguration }) {
  const { s } = useGodmodeStrings();
  const t = s.settings.plaza;
  const { updateInstanceConfigurations } = useInstance();
  const {
    handleSubmit,
    control,
    setValue,
    reset,
    formState: { isSubmitting, isDirty },
  } = useForm<NilaiPlaza>({
    defaultValues: {
      PLAZA_ENABLED: config.PLAZA_ENABLED === "1" ? "1" : "0",
      PLAZA_KEY_ID: config.PLAZA_KEY_ID ?? "",
      PLAZA_SECRET: config.PLAZA_SECRET ?? "",
      PLAZA_BASE_URL: config.PLAZA_BASE_URL ?? "",
      PLAZA_INTERNAL_URL: config.PLAZA_INTERNAL_URL ?? "",
      // Only "0" turns a feature off, like the server: a missing row means on.
      ...(Object.fromEntries(FITUR.map(({ config: k }) => [k, config[k] === "0" ? "0" : "1"])) as Record<
        TInstancePlazaFeatureConfigurationKeys,
        string
      >),
    },
  });
  const [keyId, rahasia] = useWatch({ control, name: ["PLAZA_KEY_ID", "PLAZA_SECRET"] });
  const lengkap = Boolean(keyId?.trim() && rahasia?.trim());

  const simpan = async (nilai: NilaiPlaza) => {
    const isi = { ...nilai, PLAZA_ENABLED: lengkap ? nilai.PLAZA_ENABLED : "0" };
    try {
      await updateInstanceConfigurations(isi);
      reset(isi);
      setToast({ type: TOAST_TYPE.SUCCESS, title: t.saved, message: t.card_title });
    } catch {
      setToast({ type: TOAST_TYPE.ERROR, title: t.save_failed, message: t.card_title });
    }
  };

  const buatRahasia = () => {
    setValue("PLAZA_SECRET", rahasiaBaru(), { shouldDirty: true });
    setToast({ type: TOAST_TYPE.INFO, title: t.generate, message: t.generated });
  };

  return (
    <div className="space-y-6">
      <UnsavedBar
        label={t.card_title}
        isDirty={isDirty}
        isSaving={isSubmitting}
        onSave={() => handleSubmit(simpan)()}
        onDiscard={() => reset()}
      />
      <div className="flex items-start justify-between gap-6 rounded-card border border-subtle px-4 py-3">
        <div className="space-y-0.5">
          <div className="text-13 font-medium text-primary">{t.enabled}</div>
          <div className="text-11 text-tertiary">{lengkap ? t.enabled_help : t.missing}</div>
        </div>
        <Controller
          control={control}
          name="PLAZA_ENABLED"
          render={({ field: { value, onChange } }) => (
            <ToggleSwitch
              value={lengkap && value === "1"}
              onChange={() => onChange(value === "1" ? "0" : "1")}
              size="sm"
              disabled={!lengkap || isSubmitting}
            />
          )}
        />
      </div>
      <div className="grid grid-cols-1 gap-x-8 gap-y-4 lg:grid-cols-2">
        <ControllerInput
          control={control}
          type="text"
          name="PLAZA_KEY_ID"
          label={t.key_id}
          placeholder="plaza"
          error={false}
          required={false}
        />
        <div className="space-y-2">
          <ControllerInput
            control={control}
            type="password"
            name="PLAZA_SECRET"
            label={t.secret}
            placeholder="64 hex characters"
            error={false}
            required={false}
          />
          <Button variant="secondary" size="sm" onClick={buatRahasia} disabled={isSubmitting}>
            {t.generate}
          </Button>
        </div>
        <ControllerInput
          control={control}
          type="text"
          name="PLAZA_BASE_URL"
          label={t.base_url}
          description={t.base_url_help}
          placeholder="https://space.paradiseperkasa.com/plaza"
          error={false}
          required={false}
        />
        <ControllerInput
          control={control}
          type="text"
          name="PLAZA_INTERNAL_URL"
          label={t.internal_url}
          description={t.internal_url_help}
          placeholder="http://plaza:3000/plaza"
          error={false}
          required={false}
        />
      </div>
      <div className="space-y-2">
        <div>
          <div className="text-13 font-medium text-primary">{t.features_title}</div>
          <div className="text-11 text-tertiary">{t.features_help}</div>
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {FITUR.map(({ key, config: name }) => (
            <div
              key={key}
              className="flex items-center justify-between gap-4 rounded-card border border-subtle px-4 py-2"
            >
              <div className="min-w-0">
                <div className="text-13 font-medium text-primary">{t.features[key].label}</div>
                <div className="text-11 text-tertiary">{t.features[key].help}</div>
              </div>
              <Controller
                control={control}
                name={name}
                render={({ field: { value, onChange } }) => (
                  <ToggleSwitch
                    value={value !== "0"}
                    onChange={() => onChange(value === "0" ? "1" : "0")}
                    size="sm"
                    disabled={isSubmitting}
                  />
                )}
              />
            </div>
          ))}
        </div>
      </div>
      <Button variant="primary" size="lg" onClick={handleSubmit(simpan)} loading={isSubmitting} disabled={!isDirty}>
        {isSubmitting ? t.saving : t.save}
      </Button>
    </div>
  );
}
