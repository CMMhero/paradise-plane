/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: satu work item di dalam blok kartu beruntun
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useState } from "react";
import { observer } from "mobx-react";
import { Link } from "react-router";
import type { LucideIcon } from "lucide-react";
import {
  Check,
  CircleCheck,
  CircleX,
  Clock,
  Copy,
  CornerUpLeft,
  Lock,
  MoreHorizontal,
  Pin,
  PinOff,
  X,
} from "lucide-react";
import { useTranslation } from "@plane/i18n";
import { Button } from "@plane/propel/button";
import { IconButton } from "@plane/propel/icon-button";
import { Menu } from "@plane/propel/menu";
import { TOAST_TYPE, setToast } from "@plane/propel/toast";
import { cn, renderFormattedDate } from "@plane/utils";
import type { TPesan } from "@/services/chat.service";
import { FormTolak, useKeputusan } from "../kartu/keputusan";
import { useLabelSebutan } from "../kartu/label-sebutan";
import { bacaKartuTugas } from "../kartu/muatan";
import type { TStatusPersetujuan } from "../kartu/muatan";
import { REAKSI_CEPAT } from "../gelembung";
import { alihkanReaksi, buatPenyaringGanda } from "../reaksi";
import { salinTeks } from "../salin";

export type TAksiPesan = {
  onBalas?: ((pesan: TPesan) => void) | undefined;
  onReaksi?: ((pesan: TPesan, emoji: string, reaksiBaru: TPesan["reaksi"]) => void) | undefined;
  onSematkan?: ((pesan: TPesan, sematkan: boolean) => void) | undefined;
};

const RUPA_STATUS: Record<TStatusPersetujuan, { ikon: LucideIcon; warna: string; label: string }> = {
  menunggu: { ikon: Clock, warna: "text-warning-primary", label: "chatkartu_ui.waiting_label" },
  disetujui: { ikon: CircleCheck, warna: "text-success-primary", label: "chatkartu_ui.approved_label" },
  ditolak: { ikon: CircleX, warna: "text-danger-primary", label: "chatkartu_ui.rejected_label" },
};

type Props = TAksiPesan & {
  id: string;
  pesan: TPesan;
  dariSaya: boolean;
  sayaId: string | undefined;
  namaOrang: (id: string) => string;
  /** Status persetujuan terkini; null = kartu tanpa persetujuan. */
  status: TStatusPersetujuan | null;
  /** False = work item sudah dihapus, diarsipkan, atau tidak boleh dilihat pembaca. */
  tersedia: boolean;
  disorot: boolean;
  onPutus: (persetujuanId: string, status: TStatusPersetujuan) => void;
};

export const ButirRentetan = observer(function ButirRentetan(props: Props) {
  const { id, pesan, dariSaya, sayaId, namaOrang, status, tersedia, disorot, onPutus } = props;
  const { t } = useTranslation();
  const kartu = bacaKartuTugas(pesan.muatan, useLabelSebutan());
  const { tugas, project, persetujuan, detail } = kartu;
  const keputusan = useKeputusan(kartu, (baru) => persetujuan && onPutus(persetujuan.id, baru));
  const [bolehJalan] = useState(() => buatPenyaringGanda());

  const judul = tugas?.judul || project.nama || pesan.isi;
  const tautan = tugas && tersedia ? `/${kartu.slug}/projects/${project.id}/issues/${tugas.id}` : "";
  // Syarat yang sama dengan kartu tunggal; server memeriksa ulang kewenangannya.
  const bolehPutuskan = !dariSaya && tersedia && detail.verb === "submitted" && !!persetujuan && status === "menunggu";
  const rupa = status ? RUPA_STATUS[status] : null;
  const keterangan = tersedia
    ? [
        rupa ? "" : tugas?.state,
        pesan.jenis === "tugas" && tugas?.tenggat
          ? t("chatkartu_ui.due", { date: renderFormattedDate(tugas.tenggat) })
          : "",
      ]
    : [t("chatkartu_ui.unavailable")];
  const alasan = detail.verb === "rejected" ? (persetujuan?.alasan ?? "") : "";
  const isi = detail.batal
    ? t("chatkartu_ui.reverted")
    : [
        detail.perubahan.join(", "),
        detail.jumlahKomentar > 1 ? t("chatkartu_ui.merged_comments", { count: detail.jumlahKomentar }) : "",
        detail.komentar,
      ]
        .filter(Boolean)
        .join("\n");

  const jalankan = (kunci: string, aksi: () => void) => {
    if (bolehJalan(kunci)) aksi();
  };
  const beriReaksi = (emoji: string) =>
    jalankan(`reaksi:${emoji}`, () =>
      props.onReaksi?.(pesan, emoji, sayaId ? alihkanReaksi(pesan.reaksi, emoji, sayaId) : pesan.reaksi)
    );
  const salin = async () => {
    const berhasil = await salinTeks(`${tugas?.nomor ?? ""} ${judul}`.trim());
    setToast(
      berhasil
        ? { type: TOAST_TYPE.SUCCESS, title: t("chat_ui.copied") }
        : { type: TOAST_TYPE.ERROR, title: t("chat_ui.copy_failed") }
    );
  };

  return (
    <li
      id={id}
      className={cn(
        "flex scroll-my-16 flex-col gap-1.5 px-2.5 py-2 transition-colors duration-700",
        disorot && "bg-accent-subtle"
      )}
    >
      <div className="flex items-start gap-2">
        {rupa ? (
          <rupa.ikon className={cn("mt-0.5 size-4 shrink-0", rupa.warna)} aria-hidden />
        ) : tersedia ? null : (
          <Lock className="mt-0.5 size-4 shrink-0 text-tertiary" aria-hidden />
        )}
        <div className="min-w-0 flex-1">
          <p className="line-clamp-2 text-13 font-medium [overflow-wrap:anywhere]" title={judul}>
            {tautan ? (
              <Link to={tautan} className="text-primary hover:underline">
                {judul}
              </Link>
            ) : (
              <span className="text-tertiary">{judul}</span>
            )}
          </p>
          <p className="text-12 [overflow-wrap:anywhere] text-tertiary">
            {pesan.baru ? (
              <span className="font-medium text-accent-primary">{`${t("chatkartu_ui.new_label")} · `}</span>
            ) : null}
            {[tugas?.nomor, project.nama !== judul ? project.nama : "", ...keterangan].filter(Boolean).join(" · ")}
            {rupa && tersedia ? <span className={rupa.warna}>{` · ${t(rupa.label)}`}</span> : null}
            {pesan.disematkan ? <Pin className="ml-1 inline size-3" aria-label={t("chat_ui.pinned")} /> : null}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {bolehPutuskan && !keputusan.menolak ? (
            <span className="hidden items-center gap-1 @sm:flex">
              <IconButton
                variant="secondary"
                size="base"
                icon={Check}
                iconClassName="text-success-primary"
                onClick={() => void keputusan.putuskan("setujui")}
                disabled={keputusan.sibuk}
                title={t("chatkartu_ui.approve")}
                aria-label={`${t("chatkartu_ui.approve")}: ${judul}`}
              />
              <IconButton
                variant="secondary"
                size="base"
                icon={X}
                iconClassName="text-danger-primary"
                onClick={() => keputusan.setMenolak(true)}
                disabled={keputusan.sibuk}
                title={t("chatkartu_ui.reject")}
                aria-label={`${t("chatkartu_ui.reject")}: ${judul}`}
              />
            </span>
          ) : null}
          <Menu
            ariaLabel={`${t("common.options")}: ${judul}`}
            optionsClassName="min-w-44"
            customButton={
              <span
                className="flex size-7 items-center justify-center rounded-button text-tertiary hover:bg-layer-transparent-hover hover:text-primary sentuh:size-9"
                title={t("common.options")}
              >
                <MoreHorizontal className="size-3.5" />
              </span>
            }
          >
            {props.onReaksi ? (
              <div className="flex items-center gap-0.5 pb-1">
                {REAKSI_CEPAT.map((e) => (
                  <Menu.MenuItem
                    key={e}
                    onClick={() => beriReaksi(e)}
                    className="size-8 justify-center rounded-button px-0 text-center text-16"
                  >
                    <span aria-label={t("chat_ui.react_with", { emoji: e })}>{e}</span>
                  </Menu.MenuItem>
                ))}
              </div>
            ) : null}
            {props.onBalas ? (
              <Menu.MenuItem
                onClick={() => jalankan("balas", () => props.onBalas?.(pesan))}
                className="flex items-center gap-2"
              >
                <CornerUpLeft className="size-3.5 shrink-0" />
                {t("chat_ui.reply")}
              </Menu.MenuItem>
            ) : null}
            <Menu.MenuItem onClick={() => jalankan("salin", () => void salin())} className="flex items-center gap-2">
              <Copy className="size-3.5 shrink-0" />
              {t("chat_ui.copy")}
            </Menu.MenuItem>
            {props.onSematkan ? (
              <Menu.MenuItem
                onClick={() => jalankan("sematkan", () => props.onSematkan?.(pesan, !pesan.disematkan))}
                className="flex items-center gap-2"
              >
                {pesan.disematkan ? <PinOff className="size-3.5 shrink-0" /> : <Pin className="size-3.5 shrink-0" />}
                {pesan.disematkan ? t("chat_ui.unpin") : t("chat_ui.pin")}
              </Menu.MenuItem>
            ) : null}
          </Menu>
        </div>
      </div>

      {alasan || isi ? (
        <p
          className={cn(
            "line-clamp-3 border-l-2 pl-2 text-12 [overflow-wrap:anywhere] whitespace-pre-line text-secondary",
            alasan ? "border-danger-strong" : "border-subtle",
            rupa && "ml-6"
          )}
        >
          {alasan || isi}
        </p>
      ) : null}
      {/* Daftar sempit (HP, panel lobby): tombol bernama di baris sendiri, supaya
          judulnya memakai seluruh lebar dan jari tidak salah pilih. */}
      {bolehPutuskan && !keputusan.menolak ? (
        <div className="ml-6 flex gap-1.5 @sm:hidden">
          <Button
            variant="primary"
            size="base"
            onClick={() => void keputusan.putuskan("setujui")}
            disabled={keputusan.sibuk}
          >
            {t("chatkartu_ui.approve")}
          </Button>
          <Button
            variant="error-outline"
            size="base"
            onClick={() => keputusan.setMenolak(true)}
            disabled={keputusan.sibuk}
          >
            {t("chatkartu_ui.reject")}
          </Button>
        </div>
      ) : null}
      {keputusan.menolak ? <FormTolak keputusan={keputusan} /> : null}
      {pesan.reaksi.length > 0 ? (
        <div className={cn("flex flex-wrap gap-1", rupa && "ml-6")}>
          {pesan.reaksi.map((r) => {
            const punyaSaya = !!sayaId && r.orang.includes(sayaId);
            return (
              <button
                key={r.emoji}
                type="button"
                onClick={() => beriReaksi(r.emoji)}
                title={r.orang.map(namaOrang).join(", ")}
                aria-pressed={punyaSaya}
                data-sentuh-lega
                className={cn(
                  "flex items-center gap-1 rounded-control border bg-layer-1 px-1.5 py-px text-12 hover:bg-layer-2",
                  punyaSaya ? "border-accent-strong text-accent-primary" : "border-subtle text-secondary"
                )}
              >
                <span>{r.emoji}</span>
                <span>{r.orang.length}</span>
              </button>
            );
          })}
        </div>
      ) : null}
    </li>
  );
});
