/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: wizard sambutan (onboarding)
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { describe, expect, it } from "vite-plus/test";
import type { TOnboardingSteps } from "@plane/types";
import {
  AVATAR_ZOOM_MAX,
  SETUP_WIZARD_STEPS,
  clampCropOffset,
  computeCropRect,
  profileStepDefaults,
  progressToSave,
  resumeIndex,
  savedWizardStep,
  setupWizardLauncher,
  shouldAutoShowWizard,
  stepsForMode,
  validateProfileStep,
} from "@/lib/setup-wizard";

const onboarding = (wizard_step?: unknown): TOnboardingSteps =>
  ({
    profile_complete: true,
    workspace_create: true,
    workspace_invite: true,
    workspace_join: true,
    ...(wizard_step === undefined ? {} : { wizard_step }),
  }) as TOnboardingSteps;

const validProfile = {
  first_name: "Budi",
  last_name: "Santoso",
  display_name: "Budi",
  job_title: "Sales Executive",
  phone_extension: "1234",
};

describe("kapan wizard tampil sendiri", () => {
  it("akun lama tanpa wizard_step tidak dipaksa", () => {
    expect(shouldAutoShowWizard(onboarding())).toBe(false);
    expect(shouldAutoShowWizard(undefined)).toBe(false);
  });

  it("akun baru dan yang belum selesai tampil", () => {
    expect(shouldAutoShowWizard(onboarding("profile"))).toBe(true);
    expect(shouldAutoShowWizard(onboarding("tour"))).toBe(true);
  });

  it("selesai atau nilai rusak tidak tampil", () => {
    expect(shouldAutoShowWizard(onboarding("done"))).toBe(false);
    expect(shouldAutoShowWizard(onboarding("hack"))).toBe(false);
    expect(savedWizardStep(onboarding(42))).toBeUndefined();
  });
});

describe("langkah dan kelanjutan", () => {
  it("mode penuh berisi semua langkah, mode tur hanya tur dan selesai", () => {
    expect(stepsForMode("full")).toEqual(SETUP_WIZARD_STEPS);
    expect(stepsForMode("tour")).toEqual(["tour", "done"]);
  });

  it("lanjut dari langkah tersimpan", () => {
    expect(resumeIndex(SETUP_WIZARD_STEPS, "preferences")).toBe(2);
    expect(resumeIndex(SETUP_WIZARD_STEPS, undefined)).toBe(0);
    // langkah tersimpan yang tak ada di mode tur: mulai dari awal mode itu
    expect(resumeIndex(stepsForMode("tour"), "appearance")).toBe(0);
  });

  it("kemajuan tidak pernah mundur", () => {
    expect(progressToSave("profile", "appearance")).toBe("appearance");
    expect(progressToSave("security", "appearance")).toBeUndefined();
    expect(progressToSave("tour", "done")).toBe("done");
  });

  it("akun lama dan putaran ulang tidak menulis apa pun", () => {
    expect(progressToSave(undefined, "appearance")).toBeUndefined();
    expect(progressToSave("done", "tour")).toBeUndefined();
  });
});

describe("validasi langkah profil", () => {
  it("data lengkap sah", () => {
    expect(validateProfileStep(validProfile)).toEqual({});
  });

  it("nama depan dan nama tampilan wajib", () => {
    const errors = validateProfileStep({ ...validProfile, first_name: " ", display_name: "  " });
    expect(errors.first_name).toBe("setup_wizard_ui.profile.first_name_required");
    expect(errors.display_name).toBe("setup_wizard_ui.profile.display_name_required");
  });

  it("nama belakang boleh kosong tapi harus sah bila diisi", () => {
    expect(validateProfileStep({ ...validProfile, last_name: "" })).toEqual({});
    expect(validateProfileStep({ ...validProfile, last_name: "<script>" }).last_name).toBe(
      "setup_wizard_ui.profile.name_invalid"
    );
  });

  it("ekstensi telepon dan jabatan mengikuti aturan server", () => {
    expect(validateProfileStep({ ...validProfile, phone_extension: "abc" }).phone_extension).toBe(
      "profil_ui.phone_extension_invalid"
    );
    expect(validateProfileStep({ ...validProfile, phone_extension: "+62 (21) 5-#*" })).toEqual({});
    expect(validateProfileStep({ ...validProfile, job_title: "x".repeat(121) }).job_title).toBe(
      "setup_wizard_ui.profile.job_title_too_long"
    );
  });

  it("nama tampilan kosong diisi dari kata pertama nama depan", () => {
    const values = profileStepDefaults({ first_name: "Siti Aminah", last_name: "", display_name: "" }, undefined);
    expect(values.display_name).toBe("Siti");
    expect(profileStepDefaults({ first_name: "A", display_name: "Ani" }, { job_title: "HR" })).toMatchObject({
      display_name: "Ani",
      job_title: "HR",
      phone_extension: "",
    });
  });
});

describe("potong foto profil", () => {
  it("zoom 1 tanpa geser = persegi terbesar di tengah", () => {
    expect(computeCropRect({ naturalWidth: 400, naturalHeight: 200, zoom: 1, offsetX: 0, offsetY: 0 })).toEqual({
      sx: 100,
      sy: 0,
      size: 200,
    });
  });

  it("zoom memperkecil potongan dan dijepit ke batas", () => {
    const rect = computeCropRect({ naturalWidth: 400, naturalHeight: 400, zoom: 99, offsetX: 0, offsetY: 0 });
    expect(rect.size).toBe(400 / AVATAR_ZOOM_MAX);
  });

  it("geseran berlebih tidak keluar dari gambar", () => {
    const input = { naturalWidth: 400, naturalHeight: 200, zoom: 1, offsetX: 5, offsetY: -5 };
    const rect = computeCropRect(input);
    expect(rect.sx).toBe(200);
    expect(rect.sy).toBe(0);
    const clamped = clampCropOffset(input);
    expect(clamped.offsetX).toBeCloseTo(0.5);
    expect(clamped.offsetY).toBe(0);
  });
});

describe("pembuka wizard", () => {
  it("buka, tutup, dan tunda", () => {
    setupWizardLauncher.open("tour");
    expect(setupWizardLauncher.requestedMode).toBe("tour");
    setupWizardLauncher.close();
    expect(setupWizardLauncher.requestedMode).toBeNull();
    setupWizardLauncher.open("full");
    setupWizardLauncher.postpone();
    expect(setupWizardLauncher.requestedMode).toBeNull();
    expect(setupWizardLauncher.postponed).toBe(true);
  });
});
