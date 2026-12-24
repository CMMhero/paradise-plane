/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: kartu pop-up pemberitahuan
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { Hash, X } from "lucide-react";
import { useTranslation } from "@plane/i18n";
import { IconButton } from "@plane/propel/icon-button";
import { Avatar } from "@plane/ui";
import { cn, getFileURL } from "@plane/utils";
// components
import { IkonKabar, LencanaKabar } from "@/components/notifikasi/ikon-kabar";
import { PlazaAvatarBorder } from "@/components/plaza/plaza-cosmetics";

import type { TRupaKabar } from "@/lib/jenis-kabar";

export type TPopup = {
  /** Unik per kemunculan, bukan per pengirim: dua pesan dari orang yang sama
   * adalah dua kartu. */
  id: string;
  /** Asal kartunya (percakapan, atau rentetan inbox): kartu kerja beruntun
   * memperbarui kartu berpenanda sama yang masih tampil. */
  penanda: string;
  /** Jenis kabarnya, sama dengan kartu obrolan dan baris inbox-nya. "kanal" = pesan di kanal. */
  rupa: TRupaKabar | "kanal";
  judul: string;
  isi: string;
  /** Pemilik `namaOrang`/`avatarUrl`, untuk gaya Plaza-nya. */
  idOrang?: string | undefined;
  namaOrang?: string | undefined;
  avatarUrl?: string | undefined;
  tautan: string;
};

/** Selama ini kartunya bertahan. Cukup untuk membaca dua baris tanpa terburu,
 * masih di bawah ambang orang mulai merasa layarnya dikuasai sesuatu. */
const UMUR = 7000;
/** Sama dengan durasi transisi di bawah. Kartunya baru dibuang SESUDAH animasi
 * keluarnya selesai; membuangnya lebih cepat membuat kartu berikutnya melompat
 * naik sementara yang lama masih separuh terlihat. */
const DURASI = 300;

/**
 * Satu kartu pemberitahuan yang masuk dari kanan, lalu pergi sendiri.
 *
 * Yang dianimasikan hanya `transform` dan `opacity`. Keduanya dikerjakan
 * compositor, jadi kartu yang muncul saat orang sedang menggulung papan berisi
 * ratusan tugas tidak ikut membuat gulirannya tersendat.
 *
 * Hitungan mundurnya berhenti saat kursor ada di atas kartu, lalu dimulai LAGI
 * DARI AWAL begitu kursor pergi. Pemberitahuan yang justru kabur tepat ketika
 * orang mengarahkan kursor untuk membacanya adalah bentuk kecil dari mengejek.
 */
const KartuPopup = ({
  data,
  onTutup,
  onBuka,
}: {
  data: TPopup;
  onTutup: (id: string) => void;
  onBuka: (tautan: string) => void;
}) => {
  const { t } = useTranslation();
  const [terlihat, setTerlihat] = useState(false);
  const [siap, setSiap] = useState(false);
  // Hitungan mundur berhenti selama kursor ATAU fokus papan ketik ada di kartu.
  const [disinggahi, setDisinggahi] = useState(false);
  const [terfokus, setTerfokus] = useState(false);
  const berjalan = siap && !disinggahi && !terfokus;
  const jam = useRef<ReturnType<typeof setTimeout> | null>(null);

  const tutup = useCallback(() => {
    setTerlihat(false);
    setTimeout(() => onTutup(data.id), DURASI);
  }, [data.id, onTutup]);

  useEffect(() => {
    // Dua bingkai, bukan satu: satu bingkai untuk menempelkan elemen dengan
    // keadaan awalnya, satu lagi untuk mengubahnya. Tanpa jeda itu peramban
    // menggabungkan keduanya dan kartunya muncul begitu saja tanpa bergerak.
    const bingkai = requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        setTerlihat(true);
        setSiap(true);
      })
    );
    return () => cancelAnimationFrame(bingkai);
  }, []);

  useEffect(() => {
    if (!berjalan) return;
    jam.current = setTimeout(tutup, UMUR);
    return () => {
      if (jam.current) clearTimeout(jam.current);
    };
    // Isi yang berganti (rentetan bertambah) memulai hitungannya lagi.
    // oxlint-disable-next-line react/exhaustive-effect-dependencies, react-hooks/exhaustive-deps -- data.isi hanya pemicu
  }, [berjalan, tutup, data.isi]);

  // Avatar dipakai untuk SEMUA jenis, termasuk tugas: wajah pemberi tugas lebih
  // cepat dikenali daripada lonceng, dan lencana di sudutlah yang membedakan
  // pesan dari tugas.
  const punyaAvatar = Boolean(data.namaOrang);

  return (
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- hover only pauses the auto-dismiss timer; actions are on the inner button
    <div
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- <output> would change layout semantics of the toast container
      role="status"
      onMouseEnter={() => setDisinggahi(true)}
      onMouseLeave={() => setDisinggahi(false)}
      onFocus={() => setTerfokus(true)}
      onBlur={(e) => {
        // Fokus pindah di dalam kartu (tombol buka -> tombol tutup) tidak dihitung keluar.
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setTerfokus(false);
      }}
      className={cn(
        "group pointer-events-auto relative w-full max-w-full overflow-hidden rounded-popover sm:w-[22rem]",
        "border border-subtle bg-surface-1 shadow-overlay-200",
        "transition-[transform,opacity] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]",
        "motion-reduce:translate-x-0 motion-reduce:transition-opacity",
        terlihat ? "translate-x-0 opacity-100" : "translate-x-[110%] opacity-0"
      )}
    >
      <button
        type="button"
        onClick={() => {
          onBuka(data.tautan);
          tutup();
        }}
        className="flex w-full items-start gap-3 p-3 text-left transition-colors hover:bg-layer-1 focus-visible:bg-layer-1 focus-visible:outline-none"
      >
        <span className="relative mt-0.5 shrink-0">
          {punyaAvatar ? (
            <>
              <PlazaAvatarBorder userId={data.idOrang} size={36}>
                <Avatar name={data.namaOrang} src={getFileURL(data.avatarUrl ?? "")} size={36} shape="circle" />
              </PlazaAvatarBorder>
              {/* Lencana kecil di sudut avatar: dari jauh orang tahu ini pesan atau
                  tugas tanpa membaca satu kata pun. */}
              {data.rupa === "kanal" ? null : <LencanaKabar {...data.rupa} />}
            </>
          ) : data.rupa === "kanal" ? (
            <span className="grid size-9 place-items-center rounded-full bg-layer-3 text-secondary">
              <Hash className="size-4" aria-hidden />
            </span>
          ) : (
            <IkonKabar {...data.rupa} bentuk="kotak" className="size-9" />
          )}
        </span>

        <span className="min-w-0 flex-1 pr-6">
          <span className="block truncate text-13 leading-5 font-semibold text-primary">{data.judul}</span>
          <span className="mt-0.5 line-clamp-2 block text-12 leading-4 [overflow-wrap:anywhere] text-tertiary">
            {data.isi}
          </span>
        </span>
      </button>

      <IconButton
        variant="ghost"
        size="sm"
        icon={X}
        aria-label={t("notification_ui.dismiss")}
        onClick={tutup}
        className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 sentuh:opacity-100"
      />

      {/* Sisa waktunya terlihat, jadi kartu yang menghilang tidak terasa seperti
          gangguan yang tiba-tiba dicabut. Menyusut lewat scaleX supaya tetap
          urusan compositor, bukan tata letak. */}
      <span className="block h-0.5 w-full bg-layer-2">
        <span
          className={cn(
            "block h-full origin-left bg-accent-primary transition-transform ease-linear",
            berjalan ? "scale-x-0" : "scale-x-100"
          )}
          style={{ transitionDuration: berjalan ? `${UMUR}ms` : "150ms" }}
        />
      </span>
    </div>
  );
};

/**
 * Tumpukan kartu di pojok kanan atas.
 *
 * Pojok KANAN ATAS, bukan kanan bawah, karena kanan bawah sudah ditempati toast
 * bawaan aplikasi (`right-3 bottom-3` di propel). Dua hal berbeda yang muncul di
 * titik yang sama akan saling menimpa pada saat paling buruk: ketika keduanya
 * memang sedang ingin memberi tahu sesuatu.
 */
export const TumpukanPopup = ({
  daftar,
  onTutup,
  onBuka,
}: {
  daftar: TPopup[];
  onTutup: (id: string) => void;
  onBuka: (tautan: string) => void;
}) => {
  if (daftar.length === 0) return null;

  return (
    <div className="pointer-events-none fixed top-[4.5rem] right-4 left-4 z-[90] flex flex-col items-end gap-2 sm:left-auto">
      {daftar.map((p) => (
        <KartuPopup key={p.id} data={p} onTutup={onTutup} onBuka={onBuka} />
      ))}
    </div>
  );
};
