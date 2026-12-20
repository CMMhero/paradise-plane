/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: wizard sambutan (onboarding)
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * Logika murni wizard sambutan: urutan langkah, kapan tampil sendiri, ke mana
 * melanjutkan, validasi langkah profil, dan hitungan potong foto profil. Tanpa
 * React supaya bisa diuji langsung (tests/setup-wizard.test.ts).
 *
 * Kemajuan disimpan server di `profile.onboarding_step.wizard_step`. Akun lama
 * tidak punya kunci itu, jadi wizard tidak pernah tampil sendiri bagi mereka;
 * mereka membukanya dari Settings > Preferences.
 */

import { action, makeObservable, observable } from "mobx";
import type { TOnboardingSteps, TSetupWizardStep } from "@plane/types";
import { normalizeDisplayName, validateDisplayName, validatePersonName } from "@plane/utils";

export const SETUP_WIZARD_STEPS: readonly TSetupWizardStep[] = [
  "profile",
  "appearance",
  "preferences",
  "security",
  "tour",
  "done",
];

/** "full" = semua langkah; "tour" = hanya tur singkat (dibuka ulang dari Settings). */
export type TSetupWizardMode = "full" | "tour";

export const stepsForMode = (mode: TSetupWizardMode): readonly TSetupWizardStep[] =>
  mode === "tour" ? (["tour", "done"] as const) : SETUP_WIZARD_STEPS;

const isWizardStep = (value: unknown): value is TSetupWizardStep =>
  typeof value === "string" && (SETUP_WIZARD_STEPS as readonly string[]).includes(value);

/** Langkah tersimpan, atau undefined untuk akun lama (tanpa kunci) dan nilai rusak. */
export const savedWizardStep = (onboarding: Partial<TOnboardingSteps> | undefined): TSetupWizardStep | undefined =>
  isWizardStep(onboarding?.wizard_step) ? onboarding.wizard_step : undefined;

/** Tampil sendiri hanya untuk akun yang memang sedang onboarding dan belum selesai. */
export const shouldAutoShowWizard = (onboarding: Partial<TOnboardingSteps> | undefined): boolean => {
  const saved = savedWizardStep(onboarding);
  return saved !== undefined && saved !== "done";
};

/** Indeks awal: lanjut dari langkah tersimpan bila ada di daftar ini, kalau tidak dari awal. */
export const resumeIndex = (steps: readonly TSetupWizardStep[], saved: TSetupWizardStep | undefined): number => {
  const i = saved ? steps.indexOf(saved) : -1;
  return i < 0 ? 0 : i;
};

/**
 * Langkah yang disimpan saat maju ke `next`. Kemajuan tidak pernah mundur:
 * kembali ke langkah lalu lalu maju lagi tidak menimpa langkah yang lebih jauh.
 * `undefined` = tidak perlu menulis apa pun (akun lama, atau sudah selesai).
 */
export const progressToSave = (
  saved: TSetupWizardStep | undefined,
  next: TSetupWizardStep
): TSetupWizardStep | undefined => {
  if (saved === undefined || saved === "done") return undefined;
  return SETUP_WIZARD_STEPS.indexOf(next) > SETUP_WIZARD_STEPS.indexOf(saved) ? next : undefined;
};

// ---------------------------------------------------------------------------
// Langkah profil
// ---------------------------------------------------------------------------

export type TProfileStepValues = {
  first_name: string;
  last_name: string;
  display_name: string;
  job_title: string;
  phone_extension: string;
};

/** Kunci i18n per bidang yang salah; objek kosong = sah. */
export type TProfileStepErrors = Partial<Record<keyof TProfileStepValues, string>>;

/** Sama dengan validator `Profile.phone_extension` dan form Settings. */
export const PHONE_EXTENSION_PATTERN = /^[0-9+()#*\-\s]*$/;
export const JOB_TITLE_MAX = 120;
export const PHONE_EXTENSION_MAX = 20;

export const validateProfileStep = (values: TProfileStepValues): TProfileStepErrors => {
  const errors: TProfileStepErrors = {};
  if (values.first_name.trim() === "") errors.first_name = "setup_wizard_ui.profile.first_name_required";
  else if (validatePersonName(values.first_name) !== true) errors.first_name = "setup_wizard_ui.profile.name_invalid";
  if (values.last_name.trim() !== "" && validatePersonName(values.last_name) !== true)
    errors.last_name = "setup_wizard_ui.profile.name_invalid";
  if (normalizeDisplayName(values.display_name) === "")
    errors.display_name = "setup_wizard_ui.profile.display_name_required";
  else if (validateDisplayName(values.display_name) !== true)
    errors.display_name = "setup_wizard_ui.profile.display_name_invalid";
  if (values.job_title.trim().length > JOB_TITLE_MAX) errors.job_title = "setup_wizard_ui.profile.job_title_too_long";
  if (
    !PHONE_EXTENSION_PATTERN.test(values.phone_extension) ||
    values.phone_extension.trim().length > PHONE_EXTENSION_MAX
  )
    errors.phone_extension = "profil_ui.phone_extension_invalid";
  return errors;
};

/** Nilai awal: data yang sudah ada; nama tampilan kosong diisi dari nama depan. */
export const profileStepDefaults = (
  user: { first_name?: string; last_name?: string; display_name?: string } | undefined,
  profile: { job_title?: string; phone_extension?: string } | undefined
): TProfileStepValues => {
  const first = user?.first_name ?? "";
  return {
    first_name: first,
    last_name: user?.last_name ?? "",
    display_name: user?.display_name?.trim() ? user.display_name : (first.trim().split(/\s+/)[0] ?? ""),
    job_title: profile?.job_title ?? "",
    phone_extension: profile?.phone_extension ?? "",
  };
};

// ---------------------------------------------------------------------------
// Potong foto profil (persegi)
// ---------------------------------------------------------------------------

export const AVATAR_OUTPUT_SIZE = 512;
export const AVATAR_ZOOM_MIN = 1;
export const AVATAR_ZOOM_MAX = 4;

export type TCropInput = {
  naturalWidth: number;
  naturalHeight: number;
  /** 1 = sisi terpendek gambar pas memenuhi kotak. */
  zoom: number;
  /** Geser titik tengah, dalam pecahan ukuran potongan (-0.5..0.5 kira-kira). */
  offsetX: number;
  offsetY: number;
};

export type TCropRect = { sx: number; sy: number; size: number };

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/**
 * Persegi sumber yang dipotong dari gambar asli. Potongan selalu berada di
 * dalam gambar: geseran berlebih dijepit ke tepi, jadi tak ada pinggiran kosong.
 */
export const computeCropRect = (input: TCropInput): TCropRect => {
  const zoom = clamp(input.zoom, AVATAR_ZOOM_MIN, AVATAR_ZOOM_MAX);
  const size = Math.min(input.naturalWidth, input.naturalHeight) / zoom;
  const centerX = input.naturalWidth / 2 + input.offsetX * size;
  const centerY = input.naturalHeight / 2 + input.offsetY * size;
  return {
    sx: clamp(centerX - size / 2, 0, input.naturalWidth - size),
    sy: clamp(centerY - size / 2, 0, input.naturalHeight - size),
    size,
  };
};

/** Jepit geseran supaya sesuai potongan yang benar-benar dipakai (tak "menumpuk" di luar tepi). */
export const clampCropOffset = (input: TCropInput): { offsetX: number; offsetY: number } => {
  const rect = computeCropRect(input);
  return {
    offsetX: (rect.sx + rect.size / 2 - input.naturalWidth / 2) / rect.size,
    offsetY: (rect.sy + rect.size / 2 - input.naturalHeight / 2) / rect.size,
  };
};

// ---------------------------------------------------------------------------
// Pembuka wizard (dibagi Settings dan pemasang di lapisan workspace)
// ---------------------------------------------------------------------------

class SetupWizardLauncher {
  /** Mode yang diminta dari Settings; null = tidak diminta. */
  requestedMode: TSetupWizardMode | null = null;
  /** Ditutup ("nanti saja") di sesi ini: jangan tampil sendiri lagi sampai muat ulang. */
  postponed = false;

  constructor() {
    makeObservable(this, {
      requestedMode: observable,
      postponed: observable,
      open: action,
      close: action,
      postpone: action,
    });
  }

  open = (mode: TSetupWizardMode) => {
    this.requestedMode = mode;
  };

  close = () => {
    this.requestedMode = null;
  };

  postpone = () => {
    this.requestedMode = null;
    this.postponed = true;
  };
}

export const setupWizardLauncher = new SetupWizardLauncher();
