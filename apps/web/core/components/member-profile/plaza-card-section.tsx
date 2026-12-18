/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: kartu Plaza di kartu profil anggota
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * Lencana yang disematkan, streak, kelas flange, dan tautan profil Plaza di
 * kartu profil. Bagian ini diam bila Plaza tidak tersedia atau tak mengenal
 * orangnya (lihat `usePlazaCard`).
 */

import { Link } from "react-router";
import { ExternalLink, UserRound } from "lucide-react";
// plane imports
import { useTranslation } from "@plane/i18n";
import { getButtonStyling } from "@plane/propel/button";
import { Tooltip } from "@plane/propel/tooltip";
import { cn } from "@plane/utils";
// hooks
import { usePlazaCard } from "@/hooks/use-plaza-card";
// lib
import { PLAZA_CARD_MAX_BADGES, plazaProfilePath, plazaPublicUrl, type TPlazaCard } from "@/lib/plaza-card";

/** Tinggi baris lencana; kerangka dan isi memakainya bersama supaya kartu tidak melompat. */
const CHIP_ROW_CLASS = "min-h-6";

export function PlazaCardSkeleton({ className }: { className?: string }) {
  return (
    <div className={cn("flex flex-col gap-2 border-t border-subtle pt-3", className)} aria-busy>
      <div className={cn("flex items-center gap-1.5", CHIP_ROW_CLASS)}>
        <div className="size-6 animate-pulse rounded-sm bg-layer-1" />
        <div className="size-6 animate-pulse rounded-sm bg-layer-1" />
        <div className="h-6 w-16 animate-pulse rounded-sm bg-layer-1" />
      </div>
      <div className="h-7 w-28 animate-pulse rounded-sm bg-layer-1" />
    </div>
  );
}

type ViewProps = {
  card: TPlazaCard;
  workspaceSlug: string;
  userId: string;
  onNavigate?: () => void;
  className?: string;
};

/** Isi bagian Plaza; murni dari props supaya bisa diuji tanpa SWR. */
export function PlazaCardView({ card, workspaceSlug, userId, onNavigate, className }: ViewProps) {
  const { t } = useTranslation();
  const publicUrl = plazaPublicUrl(card);
  const badges = card.pinned_badges.slice(0, PLAZA_CARD_MAX_BADGES);
  return (
    <div className={cn("flex flex-col gap-2 border-t border-subtle pt-3", className)}>
      <div className={cn("flex flex-wrap items-center gap-1.5", CHIP_ROW_CLASS)}>
        {badges.map((badge) => (
          <Tooltip key={badge.code} tooltipContent={`${badge.name} · SCH ${badge.tier}`} position="top">
            <span className="inline-flex size-6 cursor-help items-center justify-center rounded-sm bg-layer-1 text-14">
              <span aria-hidden>{badge.emoji}</span>
              <span className="sr-only">{`${badge.name}, SCH ${badge.tier}`}</span>
            </span>
          </Tooltip>
        ))}
        {card.streak > 0 ? (
          <Tooltip tooltipContent={t("plaza.card.streak", { count: card.streak })} position="top">
            <span
              className="inline-flex h-6 cursor-help items-center rounded-sm bg-layer-1 px-1.5 text-12 font-medium text-secondary"
              aria-label={t("plaza.card.streak", { count: card.streak })}
            >
              <span aria-hidden>{`🔥 ${card.streak}`}</span>
            </span>
          </Tooltip>
        ) : null}
        <span className="inline-flex h-6 items-center rounded-sm bg-layer-1 px-1.5 text-12 font-medium text-secondary">
          {t("plaza.card.flange_class", { class: card.flange_class })}
        </span>
      </div>
      <div className="flex flex-wrap gap-2">
        <Link
          to={plazaProfilePath(workspaceSlug, card, userId)}
          onClick={onNavigate}
          className={cn(getButtonStyling("secondary", "sm"), "inline-flex items-center gap-1.5")}
        >
          <UserRound className="size-3.5" aria-hidden />
          {t("plaza.card.view_profile")}
        </Link>
        {publicUrl ? (
          <a
            href={publicUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={cn(getButtonStyling("secondary", "sm"), "inline-flex items-center gap-1.5")}
          >
            <ExternalLink className="size-3.5" aria-hidden />
            {t("plaza.card.public_page")}
          </a>
        ) : null}
      </div>
    </div>
  );
}

type Props = Omit<ViewProps, "card">;

export function PlazaCardSection({ userId, ...rest }: Props) {
  const { card, isLoading, isAvailable } = usePlazaCard(userId);
  if (!isAvailable) return null;
  if (isLoading) return <PlazaCardSkeleton className={rest.className} />;
  if (!card) return null;
  return <PlazaCardView card={card} userId={userId} {...rest} />;
}
