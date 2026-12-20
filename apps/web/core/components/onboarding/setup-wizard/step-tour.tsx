/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: wizard sambutan (onboarding)
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * Langkah 5: tur singkat, satu kartu per bagian penting. Pengganti tur Plane
 * lama (work items, modules, views, pages) yang tidak menyebut Obrolan, Wiki,
 * atau Plaza sama sekali. Kartu Plaza hanya tampil bila Plaza terbuka bagi
 * orang ini. Navigasi kartu diatur oleh kaki wizard (root.tsx).
 */

import type { LucideIcon } from "lucide-react";
import { BookOpen, Building2, ListTodo, MessagesSquare, PartyPopper, Star } from "lucide-react";
// plane imports
import { useTranslation } from "@plane/i18n";
import { cn } from "@plane/utils";

export type TTourCardKey = "chat" | "wiki" | "departments" | "work_items" | "plaza" | "favorites";

export type TTourCard = { key: TTourCardKey; icon: LucideIcon };

const ALL_CARDS: TTourCard[] = [
  { key: "chat", icon: MessagesSquare },
  { key: "wiki", icon: BookOpen },
  { key: "departments", icon: Building2 },
  { key: "work_items", icon: ListTodo },
  { key: "plaza", icon: PartyPopper },
  { key: "favorites", icon: Star },
];

/** Kartu tur; Plaza dilewati bila tidak tersedia bagi orang ini. */
export const tourCards = (plazaAvailable: boolean): TTourCard[] =>
  ALL_CARDS.filter((card) => card.key !== "plaza" || plazaAvailable);

type Props = {
  cards: TTourCard[];
  index: number;
  onSelect: (index: number) => void;
};

export function TourStep({ cards, index, onSelect }: Props) {
  const { t } = useTranslation();
  const card = cards[Math.min(index, cards.length - 1)];
  if (!card) return null;
  const Icon = card.icon;

  return (
    <div className="flex flex-col gap-6">
      <p className="text-body-sm-regular text-secondary">{t("setup_wizard_ui.tour.intro")}</p>
      <article
        aria-live="polite"
        className="flex flex-col gap-4 rounded-lg border border-subtle bg-layer-1 p-5 md:flex-row md:items-start md:p-6"
      >
        <span className="grid size-14 shrink-0 place-items-center rounded-lg bg-accent-subtle text-accent-primary">
          <Icon className="size-7" aria-hidden />
        </span>
        <div className="flex min-w-0 flex-col gap-2">
          <p className="text-caption-md-medium text-tertiary">
            {t("setup_wizard_ui.tour.card_of", { current: index + 1, total: cards.length })}
          </p>
          <h3 className="text-h5-semibold text-primary">{t(`setup_wizard_ui.tour.${card.key}_title`)}</h3>
          <p className="text-body-sm-regular text-secondary">{t(`setup_wizard_ui.tour.${card.key}_body`)}</p>
          <p className="text-body-xs-regular text-tertiary">{t(`setup_wizard_ui.tour.${card.key}_where`)}</p>
        </div>
      </article>
      <div className="flex justify-center gap-2" role="tablist" aria-label={t("setup_wizard_ui.tour.cards_label")}>
        {cards.map((c, i) => (
          <button
            key={c.key}
            type="button"
            role="tab"
            aria-selected={i === index}
            aria-label={t(`setup_wizard_ui.tour.${c.key}_title`)}
            onClick={() => onSelect(i)}
            className={cn(
              "h-2 rounded-full transition-all focus-visible:ring-2 focus-visible:ring-accent-strong focus-visible:outline-none sentuh:h-3",
              i === index ? "w-6 bg-accent-primary" : "w-2 bg-layer-3 hover:bg-accent-subtle"
            )}
          />
        ))}
      </div>
    </div>
  );
}
