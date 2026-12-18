/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: ikon menu Plaza
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import type { LucideIcon } from "lucide-react";
import {
  CalendarDays,
  Crown,
  FlaskConical,
  Gamepad2,
  House,
  MonitorSmartphone,
  NotebookPen,
  PartyPopper,
  Radio,
  Sparkles,
  Timer,
  Trophy,
  UserRound,
  UsersRound,
  UtensilsCrossed,
} from "lucide-react";
import type { PlazaIconName } from "@plaza/ui";
import { cn } from "@plane/utils";
// components
import type { TTintHue } from "@/components/common/tint";
import { TINT_ICON_CLASS } from "@/components/common/tint";

/**
 * `plazaNav` menamai ikonnya dengan nama Lucide; Space menggambarnya dengan
 * Lucide miliknya sendiri. Record, jadi ikon baru dari `pnpm plaza:sync` gagal
 * di check:types sampai dipetakan di sini.
 */
const PLAZA_ICONS: Record<PlazaIconName, { icon: LucideIcon; hue: TTintHue }> = {
  house: { icon: House, hue: "indigo" },
  "calendar-days": { icon: CalendarDays, hue: "crimson" },
  "flask-conical": { icon: FlaskConical, hue: "emerald" },
  trophy: { icon: Trophy, hue: "yellow" },
  sparkles: { icon: Sparkles, hue: "purple" },
  crown: { icon: Crown, hue: "orange" },
  "gamepad-2": { icon: Gamepad2, hue: "pink" },
  timer: { icon: Timer, hue: "crimson" },
  "notebook-pen": { icon: NotebookPen, hue: "emerald" },
  "utensils-crossed": { icon: UtensilsCrossed, hue: "orange" },
  "users-round": { icon: UsersRound, hue: "indigo" },
  radio: { icon: Radio, hue: "pink" },
  "monitor-smartphone": { icon: MonitorSmartphone, hue: "grey" },
  "user-round": { icon: UserRound, hue: "emerald" },
};

export function PlazaNavIcon({ name, className }: { name: PlazaIconName; className?: string }) {
  const { icon: Icon, hue } = PLAZA_ICONS[name];
  return <Icon className={cn("size-4 flex-shrink-0", TINT_ICON_CLASS[hue], className)} aria-hidden />;
}

/** Ikon grup Plaza di sidebar dan breadcrumb. */
export function PlazaIcon({ className }: { className?: string }) {
  return <PartyPopper className={cn("size-4 flex-shrink-0", TINT_ICON_CLASS.purple, className)} aria-hidden />;
}
