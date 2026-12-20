/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: wizard sambutan (onboarding)
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useTranslation } from "@plane/i18n";
import type { TSetupWizardStep } from "@plane/types";
import { cn } from "@plane/utils";

type Props = {
  steps: readonly TSetupWizardStep[];
  index: number;
  /** Langkah terjauh yang pernah dibuka; langkah sampai sini bisa diklik untuk kembali. */
  furthest: number;
  onJump: (index: number) => void;
};

export function SetupWizardProgress({ steps, index, furthest, onJump }: Props) {
  const { t } = useTranslation();
  const current = steps[index] ?? "done";

  return (
    <nav aria-label={t("setup_wizard_ui.progress_label")}>
      <p className="text-caption-md-medium text-tertiary">
        {t("setup_wizard_ui.step_of", { current: index + 1, total: steps.length })}
      </p>
      <h2 className="mt-0.5 truncate text-h5-semibold text-primary">{t(`setup_wizard_ui.steps.${current}`)}</h2>
      <ol className="mt-3 flex gap-1.5">
        {steps.map((step, i) => {
          const reachable = i <= furthest && i !== index;
          return (
            <li key={step} className="min-w-0 flex-1">
              <button
                type="button"
                disabled={!reachable}
                onClick={() => onJump(i)}
                aria-current={i === index ? "step" : undefined}
                aria-label={t(`setup_wizard_ui.steps.${step}`)}
                title={t(`setup_wizard_ui.steps.${step}`)}
                className={cn(
                  "block h-1.5 w-full rounded-full transition-colors focus-visible:ring-2 focus-visible:ring-accent-strong focus-visible:outline-none",
                  i <= index ? "bg-accent-primary" : i <= furthest ? "bg-accent-subtle" : "bg-layer-3",
                  reachable ? "cursor-pointer" : "cursor-default"
                )}
              />
              <span
                className={cn(
                  "mt-1.5 hidden truncate text-caption-sm-medium md:block",
                  i === index ? "text-primary" : "text-tertiary"
                )}
              >
                {t(`setup_wizard_ui.steps.${step}`)}
              </span>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
