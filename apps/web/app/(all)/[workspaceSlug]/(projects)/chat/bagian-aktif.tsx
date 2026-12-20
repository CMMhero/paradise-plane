/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: Obrolan
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useState } from "react";
import { useTranslation } from "@plane/i18n";
import { Avatar } from "@plane/ui";
import { cn, getFileURL } from "@plane/utils";
import { DenganKehadiran } from "@/components/chat/titik-kehadiran";
import type { TAnggotaHadir } from "./anggota-hadir";

/** Baris yang terlihat di desktop sebelum "Tampilkan semua". */
const BATAS_DESKTOP = 4;

type TProps = {
  anggota: (TAnggotaHadir & { avatar: string | undefined })[];
  dengan: string | null;
  onBukaDM: (userId: string) => void;
};

/**
 * "Aktif sekarang": orang yang online atau away, di atas daftar percakapan.
 * Layar sempit = jalur avatar yang bisa digulir; desktop = daftar pendek yang
 * bisa dibuka penuh. Datanya dari peta kehadiran soket (tanpa polling).
 */
export function BagianAktif({ anggota, dengan, onBukaDM }: TProps) {
  const { t } = useTranslation();
  const [semua, setSemua] = useState(false);
  if (anggota.length === 0) return null;
  const tampil = semua ? anggota : anggota.slice(0, BATAS_DESKTOP);
  const sisa = anggota.length - BATAS_DESKTOP;
  const statusTeks = (s: TAnggotaHadir["status"]) => t(`chatux_kelola_ui.presence_${s}`);

  return (
    <section aria-label={t("chat_ui.active_now")} className="border-b border-subtle pb-1">
      <h3 className="px-4 pt-2.5 pb-1 text-12 font-medium text-secondary">
        {t("chat_ui.active_now")} <span className="text-tertiary">({anggota.length})</span>
      </h3>

      {/* Layar sempit: jalur avatar. */}
      <ul className="m-0 flex [scrollbar-width:none] list-none gap-3 overflow-x-auto px-4 pt-1 pb-2 md:hidden">
        {anggota.map((a) => (
          <li key={a.id} className="shrink-0">
            <button
              type="button"
              onClick={() => onBukaDM(a.id)}
              title={`${a.nama} (${statusTeks(a.status)})`}
              className="flex w-14 flex-col items-center gap-1 sentuh:min-h-16"
            >
              <DenganKehadiran userId={a.id}>
                <Avatar name={a.nama} src={getFileURL(a.avatar ?? "")} size={44} shape="circle" />
              </DenganKehadiran>
              <span className="w-full truncate text-center text-11 text-secondary">{a.nama}</span>
            </button>
          </li>
        ))}
      </ul>

      {/* Desktop: daftar pendek. */}
      <div className="hidden md:block">
        <ul className="m-0 list-none p-0">
          {tampil.map((a) => (
            <li key={a.id}>
              <button
                type="button"
                onClick={() => onBukaDM(a.id)}
                className={cn(
                  "flex w-full items-center gap-2.5 px-4 py-1.5 text-left hover:bg-layer-1",
                  a.id === dengan && "bg-layer-1-selected"
                )}
              >
                <DenganKehadiran userId={a.id}>
                  <Avatar name={a.nama} src={getFileURL(a.avatar ?? "")} size={28} shape="circle" />
                </DenganKehadiran>
                <span className="min-w-0 flex-1 truncate text-13 font-medium text-primary">{a.nama}</span>
                <span className="shrink-0 text-11 text-tertiary">{statusTeks(a.status)}</span>
              </button>
            </li>
          ))}
        </ul>
        {sisa > 0 ? (
          <button
            type="button"
            aria-expanded={semua}
            onClick={() => setSemua((v) => !v)}
            className="px-4 py-1 text-12 font-medium text-accent-primary hover:underline"
          >
            {semua ? t("chat_ui.show_fewer") : t("chat_ui.show_all_active", { count: anggota.length })}
          </button>
        ) : null}
      </div>
    </section>
  );
}
