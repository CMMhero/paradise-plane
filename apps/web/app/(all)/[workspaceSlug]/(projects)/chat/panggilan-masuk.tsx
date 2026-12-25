/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: kartu panggilan masuk
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useState } from "react";
import { Phone, PhoneOff, Video } from "lucide-react";
import { useTranslation } from "@plane/i18n";
import { Avatar } from "@plane/propel/avatar";
import { Button } from "@plane/propel/button";
import { DismissButton, useSwipeAway } from "@plane/propel/swipe-away";
// components
import { LencanaKabar } from "@/components/notifikasi/ikon-kabar";
import { PlazaAvatarBorder, PlazaCardSurface, PlazaName } from "@/components/plaza/plaza-cosmetics";

type Props = {
  /** Id penelepon, untuk gaya Plaza-nya (bingkai, latar, cincin avatar, gaya nama). */
  userId: string | null | undefined;
  nama: string;
  avatar?: string;
  video: boolean;
  onAngkat: (video: boolean) => void;
  onTolak: () => void;
  /** Kartunya dibuang tanpa jawaban: nada deringnya berhenti, panggilannya tidak ditolak. */
  onSembunyi: () => void;
};

const arahBuang = () =>
  window.matchMedia?.("(width < 40rem)").matches ? (["up", "left", "right"] as const) : (["right", "up"] as const);

/**
 * Kartu panggilan masuk, tampil di halaman MANA PUN di workspace.
 *
 * Kartu di pojok, bukan layar penuh: orang yang sedang mengetik di work item
 * tidak boleh kehilangan apa yang sedang ia kerjakan hanya karena ada yang
 * menelepon. Layar penuh baru muncul sesudah ia mengangkat.
 *
 * Panggilan video menawarkan "angkat tanpa video": menolak panggilan hanya
 * karena belum siap tampil di kamera itu lebih buruk daripada menjawab dengan
 * suara saja.
 *
 * Dibuang (usapan, silang, Escape) bukan menolak: kartunya hilang dan deringnya
 * diam, si penelepon tetap mendengar nada tunggu. Selama itu panggilannya masih
 * bisa diangkat dari tombol telepon di percakapan dengannya.
 */
export function PanggilanMasuk(props: Props) {
  // Hidup selama panggilan ini berdering (penyedia-panggilan.tsx), jadi panggilan berikutnya tampil lagi.
  const [sembunyi, setSembunyi] = useState(false);
  if (sembunyi) return null;
  return (
    <KartuDering
      {...props}
      onSembunyi={() => {
        setSembunyi(true);
        props.onSembunyi();
      }}
    />
  );
}

function KartuDering({ userId, nama, avatar, video, onAngkat, onTolak, onSembunyi }: Props) {
  const { t } = useTranslation();
  const { ref, away } = useSwipeAway<HTMLDivElement>({ ways: arahBuang, onAway: onSembunyi });
  const judul = video ? t("chat_ui.call_ring.incoming_video") : t("chat_ui.call_ring.incoming_voice");

  return (
    <div
      ref={ref}
      role="alertdialog"
      aria-modal="false"
      aria-labelledby="panggilan-masuk-judul"
      aria-describedby="panggilan-masuk-nama"
      className="fixed inset-x-3 top-3 z-50 overflow-hidden rounded-card border border-subtle bg-layer-3 shadow-overlay-200 select-none sm:inset-x-auto sm:right-4 sm:w-80"
    >
      {/* Kartu dalam gaya Plaza penelepon; bawaan = kartu polos seperti sebelumnya. */}
      <PlazaCardSurface userId={userId} bodyClassName="flex flex-col gap-3 p-4" surfaceClassName="bg-layer-3">
        <div className="flex items-center gap-3">
          <span className="relative flex shrink-0">
            <PlazaAvatarBorder userId={userId} size={40}>
              <Avatar name={nama} src={avatar} size={40} shape="circle" />
            </PlazaAvatarBorder>
            <LencanaKabar jenis={video ? "video" : "suara"} />
          </span>
          <div className="min-w-0 flex-1">
            <PlazaName as="div" userId={userId} className="truncate text-14 font-medium text-primary">
              <span id="panggilan-masuk-nama">{nama}</span>
            </PlazaName>
            <p id="panggilan-masuk-judul" className="truncate text-12 text-tertiary">
              {judul}
            </p>
          </div>
          <DismissButton aria-label={t("notification_ui.dismiss")} onClick={away} className="-my-2 -mr-2 self-start" />
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Button variant="error-fill" size="lg" prependIcon={<PhoneOff />} onClick={onTolak}>
            {t("chat_ui.call_ring.decline")}
          </Button>
          {video ? (
            <Button variant="secondary" size="lg" prependIcon={<Phone />} onClick={() => onAngkat(false)}>
              {t("chat_ui.call_ring.accept_voice_only")}
            </Button>
          ) : null}
          <Button
            variant="primary"
            size="lg"
            prependIcon={video ? <Video /> : <Phone />}
            onClick={() => onAngkat(video)}
          >
            {t("chat_ui.call_ring.accept")}
          </Button>
        </div>
      </PlazaCardSurface>
    </div>
  );
}
