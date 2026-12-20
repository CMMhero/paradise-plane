/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: wizard sambutan (onboarding)
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * Langkah 1: nama, nama tampilan, jabatan, ekstensi telepon, foto profil.
 * Foto tersimpan begitu dipotong dan diunggah; bidang teks tersimpan saat
 * "Save and continue" (tombol kaki wizard men-submit form ini lewat `form=`).
 */

import { useState } from "react";
import type { FormEvent } from "react";
import { observer } from "mobx-react";
// plane imports
import { useTranslation } from "@plane/i18n";
import { Button } from "@plane/propel/button";
import { TOAST_TYPE, setToast } from "@plane/propel/toast";
import type { IUser, TUserProfile } from "@plane/types";
import { Input } from "@plane/ui";
import { checkURLValidity, getAssetIdFromUrl, getFileURL, normalizeDisplayName } from "@plane/utils";
// hooks
import { useUser, useUserProfile } from "@/hooks/store/user";
// lib
import type { TProfileStepErrors, TProfileStepValues } from "@/lib/setup-wizard";
import { JOB_TITLE_MAX, PHONE_EXTENSION_MAX, profileStepDefaults, validateProfileStep } from "@/lib/setup-wizard";
// services
import { FileService } from "@/services/file.service";
// local imports
import { AvatarCropDialog } from "./avatar-crop-dialog";

export const PROFILE_FORM_ID = "setup-wizard-profile";

const fileService = new FileService();

type Props = {
  onSaved: () => void;
  onSubmittingChange: (submitting: boolean) => void;
};

type TFieldProps = {
  id: keyof TProfileStepValues;
  label: string;
  required?: boolean;
  hint?: string;
  error?: string;
  children: React.ReactNode;
};

function Field({ id, label, required, hint, error, children }: TFieldProps) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={`setup-${id}`} className="text-body-sm-medium text-secondary">
        {label}
        {required && (
          <span aria-hidden className="text-danger-primary">
            {" *"}
          </span>
        )}
      </label>
      {children}
      {error ? (
        <span id={`setup-${id}-error`} role="alert" className="text-caption-md-medium text-danger-primary">
          {error}
        </span>
      ) : (
        hint && <span className="text-caption-md-medium text-tertiary">{hint}</span>
      )}
    </div>
  );
}

export const ProfileStep = observer(function ProfileStep({ onSaved, onSubmittingChange }: Props) {
  const { t } = useTranslation();
  const { data: user, updateCurrentUser } = useUser();
  const { data: profile, updateUserProfile } = useUserProfile();
  // states
  const [values, setValues] = useState<TProfileStepValues>(() => profileStepDefaults(user, profile));
  const [errors, setErrors] = useState<TProfileStepErrors>({});
  const [cropOpen, setCropOpen] = useState(false);
  const [removing, setRemoving] = useState(false);

  if (!user) return null;

  const avatarUrl = user.avatar_url ? getFileURL(user.avatar_url) : undefined;
  const initial = (values.display_name || values.first_name || user.email || "?").trim().charAt(0).toUpperCase();

  const set = (key: keyof TProfileStepValues) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setValues((v) => ({ ...v, [key]: value }));
    if (errors[key]) setErrors((er) => ({ ...er, [key]: undefined }));
  };

  const inputProps = (key: keyof TProfileStepValues) => ({
    id: `setup-${key}`,
    name: key,
    value: values[key],
    onChange: set(key),
    hasError: Boolean(errors[key]),
    "aria-invalid": Boolean(errors[key]),
    "aria-describedby": errors[key] ? `setup-${key}-error` : undefined,
    className: "w-full",
  });

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const found = validateProfileStep(values);
    setErrors(found);
    const firstInvalid = (Object.keys(found) as (keyof TProfileStepValues)[])[0];
    if (firstInvalid) {
      document.getElementById(`setup-${firstInvalid}`)?.focus();
      return;
    }

    const userPayload: Partial<IUser> = {};
    const first = values.first_name.trim();
    const last = values.last_name.trim();
    const display = normalizeDisplayName(values.display_name);
    if (first !== (user.first_name ?? "")) userPayload.first_name = first;
    if (last !== (user.last_name ?? "")) userPayload.last_name = last;
    if (display !== (user.display_name ?? "")) userPayload.display_name = display;

    const profilePayload: Partial<TUserProfile> = {};
    const jobTitle = values.job_title.trim();
    const extension = values.phone_extension.trim();
    if (jobTitle !== (profile?.job_title ?? "")) profilePayload.job_title = jobTitle;
    if (extension !== (profile?.phone_extension ?? "")) profilePayload.phone_extension = extension;

    onSubmittingChange(true);
    let ok = true;
    try {
      if (Object.keys(userPayload).length > 0) await updateCurrentUser(userPayload);
      if (Object.keys(profilePayload).length > 0) ok = (await updateUserProfile(profilePayload)) !== undefined;
    } catch {
      ok = false;
    }
    onSubmittingChange(false);
    if (!ok) {
      setToast({ type: TOAST_TYPE.ERROR, title: t("setup_wizard_ui.profile.save_failed") });
      return;
    }
    onSaved();
  };

  const removeAvatar = async () => {
    const current = user.avatar_url;
    if (!current) return;
    setRemoving(true);
    try {
      // Sama dengan modal unggah di Settings: hapus berkasnya, lalu kosongkan URL di akun.
      if (checkURLValidity(current)) await fileService.deleteOldUserAsset(current);
      else await fileService.deleteUserAsset(getAssetIdFromUrl(current));
      await updateCurrentUser({ avatar_url: "" });
    } catch {
      setToast({ type: TOAST_TYPE.ERROR, title: t("setup_wizard_ui.profile.photo_remove_failed") });
    } finally {
      setRemoving(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <p className="text-body-sm-regular text-secondary">{t("setup_wizard_ui.profile.intro")}</p>

      <section className="flex items-center gap-4" aria-label={t("setup_wizard_ui.profile.photo")}>
        <span className="grid size-20 shrink-0 place-items-center overflow-hidden rounded-full border border-subtle bg-layer-3 text-h4-semibold text-secondary">
          {avatarUrl ? (
            <img src={avatarUrl} alt={t("setup_wizard_ui.profile.photo")} className="size-full object-cover" />
          ) : (
            <span aria-hidden>{initial}</span>
          )}
        </span>
        <div className="flex flex-col gap-2">
          <p className="text-body-sm-medium text-primary">{t("setup_wizard_ui.profile.photo")}</p>
          <p className="text-caption-md-medium text-tertiary">{t("setup_wizard_ui.profile.photo_hint")}</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="base" type="button" onClick={() => setCropOpen(true)}>
              {avatarUrl ? t("setup_wizard_ui.profile.photo_change") : t("setup_wizard_ui.profile.photo_upload")}
            </Button>
            {avatarUrl && (
              <Button variant="ghost" size="base" type="button" loading={removing} onClick={() => void removeAvatar()}>
                {t("setup_wizard_ui.profile.photo_remove")}
              </Button>
            )}
          </div>
        </div>
      </section>

      <form
        id={PROFILE_FORM_ID}
        noValidate
        onSubmit={(e) => void handleSubmit(e)}
        className="grid gap-4 sm:grid-cols-2"
      >
        <Field id="first_name" label={t("first_name")} required error={errors.first_name && t(errors.first_name)}>
          <Input {...inputProps("first_name")} maxLength={50} autoComplete="given-name" />
        </Field>
        <Field id="last_name" label={t("last_name")} error={errors.last_name && t(errors.last_name)}>
          <Input {...inputProps("last_name")} maxLength={50} autoComplete="family-name" />
        </Field>
        <Field
          id="display_name"
          label={t("display_name")}
          required
          hint={t("setup_wizard_ui.profile.display_name_hint")}
          error={errors.display_name && t(errors.display_name)}
        >
          <Input {...inputProps("display_name")} maxLength={50} autoComplete="nickname" />
        </Field>
        <Field id="job_title" label={t("profil_ui.job_title")} error={errors.job_title && t(errors.job_title)}>
          <Input
            {...inputProps("job_title")}
            maxLength={JOB_TITLE_MAX}
            placeholder={t("profil_ui.job_title_placeholder")}
            autoComplete="organization-title"
          />
        </Field>
        <Field
          id="phone_extension"
          label={t("profil_ui.phone_extension")}
          error={errors.phone_extension && t(errors.phone_extension)}
        >
          <Input
            {...inputProps("phone_extension")}
            maxLength={PHONE_EXTENSION_MAX}
            inputMode="tel"
            placeholder={t("profil_ui.phone_extension_placeholder")}
          />
        </Field>
        <div className="flex flex-col gap-1">
          <span className="text-body-sm-medium text-secondary">{t("auth.common.email.label")}</span>
          <span className="truncate py-1.5 text-body-sm-regular text-tertiary">{user.email}</span>
        </div>
      </form>

      <AvatarCropDialog
        isOpen={cropOpen}
        onClose={() => setCropOpen(false)}
        onUploaded={async (assetUrl) => {
          await updateCurrentUser({ avatar_url: assetUrl });
        }}
      />
    </div>
  );
});
