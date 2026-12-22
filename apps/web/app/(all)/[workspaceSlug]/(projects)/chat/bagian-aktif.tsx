/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: Obrolan
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useTranslation } from "@plane/i18n";
import { Avatar } from "@plane/ui";
import { getFileURL } from "@plane/utils";
import { DenganKehadiran } from "@/components/chat/titik-kehadiran";
import { PlazaAvatarBorder } from "@/components/plaza/plaza-cosmetics";
import type { TAnggotaHadir } from "./anggota-hadir";

type TProps = {
  anggota: (TAnggotaHadir & { avatar: string | undefined })[];
  onBukaDM: (userId: string) => void;
};

/**
 * "Aktif sekarang": orang yang online atau away, di atas daftar percakapan,
 * sebagai jalur avatar 40px yang digulir ke samping (desktop dan HP sama).
 * Datanya dari peta kehadiran soket (tanpa polling).
 */
export function BagianAktif({ anggota, onBukaDM }: TProps) {
  const { t } = useTranslation();
  const statusTeks = (s: TAnggotaHadir["status"]) => t(`chatux_kelola_ui.presence_${s}`);

  return (
    <section aria-label={t("chat_ui.active_now")} className="min-w-0 border-b border-subtle pb-1">
      <h3 className="px-4 pt-2.5 pb-1 text-12 font-medium text-secondary">
        {t("chat_ui.active_now")} <span className="text-tertiary">({anggota.length})</span>
      </h3>
      {anggota.length === 0 ? (
        <p className="m-0 truncate px-4 pt-0.5 pb-2 text-12 text-tertiary">{t("chat_ui.none_active")}</p>
      ) : (
        <ul className="m-0 flex min-w-0 snap-x snap-proximity [scrollbar-width:none] list-none gap-2 overflow-x-auto px-4 pt-1 pb-2 [&::-webkit-scrollbar]:hidden">
          {anggota.map((a) => {
            const label = `${a.nama} (${statusTeks(a.status)})`;
            return (
              <li key={a.id} className="shrink-0 snap-start">
                <button
                  type="button"
                  onClick={() => onBukaDM(a.id)}
                  title={label}
                  aria-label={label}
                  className="flex size-10 items-center justify-center rounded-full sentuh:size-11"
                >
                  <DenganKehadiran userId={a.id}>
                    <PlazaAvatarBorder userId={a.id} size={40}>
                      <Avatar name={a.nama} src={getFileURL(a.avatar ?? "")} size={40} shape="circle" />
                    </PlazaAvatarBorder>
                  </DenganKehadiran>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
