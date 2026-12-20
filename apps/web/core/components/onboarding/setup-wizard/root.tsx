/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: wizard sambutan (onboarding)
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * Kerangka wizard: lembar penuh di telepon, kartu besar di md ke atas. Setiap
 * langkah memakai komponen Settings yang asli, jadi setiap pilihan langsung
 * tersimpan; tombol Next hanya mencatat kemajuan (`wizard_step`) supaya
 * wizard bisa dilanjutkan dari langkah yang sama sesudah ditutup.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { observer } from "mobx-react";
// plane imports
import { useTranslation } from "@plane/i18n";
import { Button } from "@plane/propel/button";
import { IconButton } from "@plane/propel/icon-button";
import { TOAST_TYPE, setToast } from "@plane/propel/toast";
import type { TSetupWizardStep } from "@plane/types";
import { EModalPosition, EModalWidth, ModalCore } from "@plane/ui";
// hooks
import { useUserProfile } from "@/hooks/store/user";
import { useAppRouter } from "@/hooks/use-app-router";
import { usePlazaAvailability } from "@/hooks/use-plaza";
// lib
import type { TSetupWizardMode } from "@/lib/setup-wizard";
import { progressToSave, resumeIndex, savedWizardStep, stepsForMode } from "@/lib/setup-wizard";
// local imports
import { SetupWizardProgress } from "./progress";
import { AppearanceStep } from "./step-appearance";
import { DoneStep } from "./step-done";
import { PreferencesStep } from "./step-preferences";
import { PROFILE_FORM_ID, ProfileStep } from "./step-profile";
import { SecurityStep } from "./step-security";
import { TourStep, tourCards } from "./step-tour";

/** Cara wizard ditutup: selesai, ditunda (lanjut nanti), atau dilewati seluruhnya. */
export type TSetupWizardCloseReason = "finished" | "postponed" | "skipped";

type Props = {
  mode: TSetupWizardMode;
  workspaceSlug: string;
  onClose: (reason: TSetupWizardCloseReason) => void;
};

export const SetupWizard = observer(function SetupWizard({ mode, workspaceSlug, onClose }: Props) {
  const { t } = useTranslation();
  const router = useAppRouter();
  const { data: profile, updateUserProfile, updateTourCompleted } = useUserProfile();
  const { availability } = usePlazaAvailability();
  // derived values
  const steps = stepsForMode(mode);
  const saved = savedWizardStep(profile?.onboarding_step);
  /** Putaran pertama (masih onboarding) menyimpan kemajuan; putaran ulang dari Settings tidak. */
  const firstRun = saved !== undefined && saved !== "done";
  const cards = tourCards(availability === "available");
  // states: lanjut dari langkah tersimpan hanya di putaran pertama
  const [index, setIndex] = useState(() => (firstRun ? resumeIndex(steps, saved) : 0));
  const [furthest, setFurthest] = useState(index);
  const [tourIndex, setTourIndex] = useState(0);
  const [busy, setBusyState] = useState(false);
  // Penjaga klik ganda; ref, bukan state, supaya closure lama (mis. onSaved) membaca nilai terbaru.
  const busyRef = useRef(false);
  const setBusy = useCallback((value: boolean) => {
    busyRef.current = value;
    setBusyState(value);
  }, []);
  const scrollRef = useRef<HTMLDivElement>(null);

  const step = steps[index] ?? "done";
  const isLast = index === steps.length - 1;

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
  }, [index]);

  /** Simpan langkah wizard; galat hanya diberitahukan, wizard tetap jalan (pilihan di langkahnya sudah tersimpan). */
  const saveStep = useCallback(
    async (wizardStep: TSetupWizardStep) => {
      if (!profile) return;
      const result = await updateUserProfile({
        onboarding_step: { ...profile.onboarding_step, wizard_step: wizardStep },
      });
      if (!result) setToast({ type: TOAST_TYPE.ERROR, title: t("setup_wizard_ui.save_progress_failed") });
    },
    [profile, updateUserProfile, t]
  );

  /** Tur dianggap dilihat begitu orangnya melewati langkah tur (maju, bukan lewati seluruh wizard). */
  const markTourSeen = useCallback(async () => {
    if (profile?.is_tour_completed) return;
    try {
      await updateTourCompleted();
    } catch {
      // flag ini hanya catatan; gagal tidak menghalangi apa pun
    }
  }, [profile?.is_tour_completed, updateTourCompleted]);

  const goTo = (target: number) => {
    setIndex(target);
    setFurthest((f) => Math.max(f, target));
    if (steps[target] === "tour") setTourIndex(0);
  };

  const next = async () => {
    if (busyRef.current) return;
    const target = steps[index + 1];
    if (!target) return;
    setBusy(true);
    try {
      if (step === "tour") await markTourSeen();
      const toSave = firstRun ? progressToSave(saved, target) : undefined;
      if (toSave) await saveStep(toSave);
      goTo(index + 1);
    } finally {
      setBusy(false);
    }
  };

  const back = () => {
    if (step === "tour" && tourIndex > 0) {
      setTourIndex(tourIndex - 1);
      return;
    }
    if (index > 0) goTo(index - 1);
  };

  const finish = async (path?: string) => {
    if (busyRef.current) return;
    setBusy(true);
    try {
      if (firstRun) await saveStep("done");
      onClose("finished");
      if (path) router.push(path);
    } finally {
      setBusy(false);
    }
  };

  const skipAll = async () => {
    if (busyRef.current) return;
    setBusy(true);
    try {
      if (firstRun) await saveStep("done");
      onClose("skipped");
    } finally {
      setBusy(false);
    }
  };

  const handlePrimary = () => {
    if (step === "tour" && tourIndex < cards.length - 1) {
      setTourIndex(tourIndex + 1);
      return;
    }
    if (isLast) void finish();
    else void next();
  };

  const primaryLabel = isLast
    ? t("setup_wizard_ui.finish")
    : step === "tour" && tourIndex < cards.length - 1
      ? t("common.next")
      : t("setup_wizard_ui.continue");

  return (
    <ModalCore
      isOpen
      handleClose={() => onClose("postponed")}
      position={EModalPosition.SHEET}
      width={EModalWidth.XXXXL}
      className="h-dvh rounded-none pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] md:h-[min(85dvh,52rem)] md:rounded-overlay md:p-0"
    >
      <div className="flex size-full flex-col" aria-label={t("setup_wizard_ui.title")}>
        <header className="flex shrink-0 items-start gap-3 border-b border-subtle px-4 pt-4 pb-3 md:px-6">
          <div className="min-w-0 flex-1">
            <SetupWizardProgress steps={steps} index={index} furthest={furthest} onJump={goTo} />
          </div>
          <IconButton
            variant="ghost"
            size="base"
            icon={X}
            aria-label={firstRun ? t("setup_wizard_ui.finish_later") : t("close")}
            title={firstRun ? t("setup_wizard_ui.finish_later") : t("close")}
            onClick={() => onClose("postponed")}
          />
        </header>

        <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto px-4 py-5 md:px-6">
          <div className="mx-auto w-full max-w-2xl">
            {step === "profile" && <ProfileStep onSubmittingChange={setBusy} onSaved={() => void next()} />}
            {step === "appearance" && <AppearanceStep />}
            {step === "preferences" && <PreferencesStep />}
            {step === "security" && <SecurityStep />}
            {step === "tour" && <TourStep cards={cards} index={tourIndex} onSelect={setTourIndex} />}
            {step === "done" && (
              <DoneStep
                workspaceSlug={workspaceSlug}
                replay={!firstRun}
                busy={busy}
                onOpen={(path) => void finish(path)}
              />
            )}
          </div>
        </div>

        <footer className="flex shrink-0 flex-wrap items-center gap-2 border-t border-subtle px-4 py-3 md:px-6">
          {firstRun && !isLast && (
            <Button variant="link" size="base" onClick={() => void skipAll()} disabled={busy}>
              {t("setup_wizard_ui.skip_all")}
            </Button>
          )}
          <div className="ml-auto flex items-center gap-2">
            {(index > 0 || (step === "tour" && tourIndex > 0)) && (
              <Button variant="secondary" size="lg" onClick={back} disabled={busy}>
                {t("common.back")}
              </Button>
            )}
            {step === "profile" && (
              <Button variant="ghost" size="lg" onClick={() => void next()} disabled={busy}>
                {t("setup_wizard_ui.skip_step")}
              </Button>
            )}
            {step === "tour" && tourIndex < cards.length - 1 && (
              <Button variant="ghost" size="lg" onClick={() => void next()} disabled={busy}>
                {t("setup_wizard_ui.tour.skip")}
              </Button>
            )}
            {step === "profile" ? (
              <Button variant="primary" size="lg" type="submit" form={PROFILE_FORM_ID} loading={busy}>
                {t("setup_wizard_ui.save_and_continue")}
              </Button>
            ) : (
              <Button variant="primary" size="lg" onClick={handlePrimary} loading={busy}>
                {primaryLabel}
              </Button>
            )}
          </div>
        </footer>
      </div>
    </ModalCore>
  );
});
