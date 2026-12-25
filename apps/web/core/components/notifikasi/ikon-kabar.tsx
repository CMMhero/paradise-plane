/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: ikon satu jenis kabar
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import type { LucideIcon } from "lucide-react";
import {
  ArrowLeftRight,
  AtSign,
  Building2,
  CalendarClock,
  CheckCircle2,
  Clock,
  Gift,
  Info,
  MessageSquare,
  MessageSquareText,
  PencilLine,
  Phone,
  PhoneMissed,
  Sparkles,
  Stamp,
  UserPlus,
  Users,
  Video,
  XCircle,
} from "lucide-react";
import { cn } from "@plane/utils";
import type { TJenisKabar, TKeadaanKabar, TRupaKabar } from "@/lib/jenis-kabar";

/** Ikon dan nama tiap jenis. `Stamp` = ikon menu Approvals. */
export const RUPA_KABAR: Record<TJenisKabar, { ikon: LucideIcon; label: string }> = {
  persetujuan: { ikon: Stamp, label: "chatkartu_ui.kind_approval" },
  tugas: { ikon: UserPlus, label: "chatkartu_ui.kind_assignment" },
  mention: { ikon: AtSign, label: "chatkartu_ui.kind_mention" },
  komentar: { ikon: MessageSquareText, label: "chatkartu_ui.kind_comment" },
  pembaruan: { ikon: PencilLine, label: "chatkartu_ui.kind_update" },
  project: { ikon: Building2, label: "chatkartu_ui.kind_department" },
  tenggat: { ikon: CalendarClock, label: "chatkartu_ui.kind_deadline" },
  lintas_divisi: { ikon: ArrowLeftRight, label: "chatkartu_ui.kind_request" },
  pesan: { ikon: MessageSquare, label: "chatkartu_ui.kind_message" },
  suara: { ikon: Phone, label: "chatkartu_ui.voice_call" },
  video: { ikon: Video, label: "chatkartu_ui.video_call" },
  konferensi: { ikon: Users, label: "chatkartu_ui.group_call" },
  changelog: { ikon: Sparkles, label: "chatkartu_ui.kind_release" },
  plaza: { ikon: Gift, label: "plaza.title" },
  sistem: { ikon: Info, label: "chatkartu_ui.kind_notice" },
};

/** Keadaan menang atas jenis: "ditolak" selalu silang merah, di mana pun tampilnya. */
const RUPA_KEADAAN: Record<TKeadaanKabar, { ikon: LucideIcon | null; warna: string; kotak: string }> = {
  menunggu: { ikon: Clock, warna: "text-warning-primary", kotak: "bg-warning-subtle text-warning-primary" },
  disetujui: { ikon: CheckCircle2, warna: "text-success-primary", kotak: "bg-success-subtle text-success-primary" },
  ditolak: { ikon: XCircle, warna: "text-danger-primary", kotak: "bg-danger-subtle text-danger-primary" },
  terlewat: { ikon: PhoneMissed, warna: "text-danger-primary", kotak: "bg-danger-subtle text-danger-primary" },
  terlambat: { ikon: null, warna: "text-danger-primary", kotak: "bg-danger-subtle text-danger-primary" },
};

type Props = TRupaKabar & {
  /** `polos` = ikonnya saja; `kotak` = di dalam bulatan 24px berwarna, untuk kepala kartu. */
  bentuk?: "polos" | "kotak";
  className?: string;
};

/** Selalu di samping kata yang menyebut jenisnya, jadi disembunyikan dari pembaca layar. */
export function IkonKabar({ jenis, keadaan, bentuk = "polos", className }: Props) {
  const rupa = keadaan ? RUPA_KEADAAN[keadaan] : null;
  const Ikon = rupa?.ikon ?? RUPA_KABAR[jenis].ikon;
  if (bentuk === "kotak")
    return (
      <span
        aria-hidden
        className={cn(
          "grid size-6 shrink-0 place-items-center rounded-full",
          rupa ? rupa.kotak : "bg-accent-subtle text-accent-primary",
          className
        )}
      >
        <Ikon className="size-3.5" />
      </span>
    );
  return <Ikon aria-hidden className={cn("size-3.5 shrink-0", rupa ? rupa.warna : "text-tertiary", className)} />;
}

/** Lencana di sudut avatar: jenis kabarnya terbaca sebelum satu kata pun. Induknya `relative`. */
export function LencanaKabar(rupa: TRupaKabar) {
  return (
    <span className="absolute -right-1 -bottom-1 grid size-4.5 place-items-center rounded-full bg-surface-1">
      <IkonKabar {...rupa} className="size-3" />
    </span>
  );
}
