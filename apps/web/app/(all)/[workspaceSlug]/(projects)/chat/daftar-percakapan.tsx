/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: Obrolan
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useMemo, useRef, useState } from "react";
import { observer } from "mobx-react";
import { CheckCheck, Compass, Hash, Lock, NotebookPen, Search, SquarePen, UserPlus, Users } from "lucide-react";
// plane imports
import { useTranslation } from "@plane/i18n";
import { EmptyStateCompact } from "@plane/propel/empty-state";
import { Menu } from "@plane/propel/menu";
import { Avatar, Input } from "@plane/ui";
import { cn, getFileURL, getNumberCount, renderFormattedDate, renderFormattedTime } from "@plane/utils";
// components
import { CountChip } from "@/components/common/count-chip";
import { DenganKehadiran } from "@/components/chat/titik-kehadiran";
import { PlazaAvatarBorder, PlazaName } from "@/components/plaza/plaza-cosmetics";
import { IkonKabar } from "@/components/notifikasi/ikon-kabar";
import { SaklarSuara } from "@/components/notifikasi/saklar-suara";
// hooks
import { useMember } from "@/hooks/store/use-member";
import { usePetaKehadiran } from "@/hooks/use-kehadiran";
// services
import type { THasilCari, TPercakapan, TRuang } from "@/services/chat.service";
// lib
import { teksTanpaMarkdown } from "@/lib/markdown/pesan";
import { jenisGolongan } from "@/lib/jenis-kabar";
import type { TJenisKabar } from "@/lib/jenis-kabar";
import { kalimatRentetan } from "@/lib/rentetan-kartu";
// local imports
import { pilihAnggotaHadir } from "./anggota-hadir";
import { BagianAktif } from "./bagian-aktif";
import { KerangkaDaftar } from "./kerangka-daftar";

/** Jam untuk pesan hari ini, tanggal untuk yang lebih lama.
 *
 * Bukan calculateTimeAgo: hasilnya berbahasa Inggris di UI berbahasa Indonesia,
 * dan "less than a minute ago" cukup panjang untuk mendesak nama orang sampai
 * terpotong jadi "Um...". */
export const waktuRingkas = (waktu: string): string => {
  const tanggal = new Date(waktu);
  const hariIni = new Date().toDateString() === tanggal.toDateString();
  return (hariIni ? renderFormattedTime(waktu) : renderFormattedDate(waktu, "dd MMM")) ?? "";
};

type TFilter = "semua" | "belum" | "grup" | "langsung";
const FILTER: { kunci: TFilter; label: string }[] = [
  { kunci: "semua", label: "chat_ui.filter_all" },
  { kunci: "belum", label: "chat_ui.filter_unread" },
  { kunci: "grup", label: "chat_ui.filter_groups" },
  { kunci: "langsung", label: "chat_ui.filter_direct" },
];

/** Terbaru dulu. Larik masukan selalu larik baru buatan pemanggil, jadi aman diurut di tempat. */
const urutTerbaru = (daftar: TBaris[]): TBaris[] =>
  // oxlint-disable-next-line unicorn/no-array-sort -- larik hasil map/spread, toSorted tidak ada di lib TS
  daftar.sort((a, b) => new Date(b.waktu ?? 0).getTime() - new Date(a.waktu ?? 0).getTime());

/** Satu baris daftar: DM, kanal, atau catatan diri sendiri. */
type TBaris = {
  kunci: string;
  jenis: "dm" | "kanal";
  /** Id anggota untuk DM, id ruang untuk kanal. */
  id: string;
  ruangId: string | null;
  nama: string;
  avatar: string | undefined;
  privat: boolean;
  catatan: boolean;
  preview: string;
  /** Kartu kerja di ujung percakapan: jenisnya, untuk ikon di depan cuplikan. */
  kabar: TJenisKabar | null;
  waktu: string | null;
  belum: number;
  /** Ada percakapan sungguhan; false = anggota yang belum pernah diajak bicara. */
  berisi: boolean;
};

type TDaftarPercakapanProps = {
  cari: string;
  onCari: (nilai: string) => void;
  onCariIsi: () => void;
  onBersihkanCari: () => void;
  mencari: boolean;
  hasilCari: THasilCari[] | null;
  /** Kanal dan percakapan sudah tiba (atau gagal); sebelum itu kerangka. */
  siap: boolean;
  /** `/chat/`: DM dan kanal yang diikuti, lengkap dengan pesan terakhir. */
  percakapan: TPercakapan[];
  daftarKanal: TRuang[];
  /** Anggota yang lolos saringan nama, diri sendiri paling atas. */
  orang: { id: string; terakhir: TPercakapan | undefined }[];
  dengan: string | null;
  ruangAktif: string | null;
  meId: string | undefined;
  onBukaDM: (userId: string) => void;
  onBukaKanal: (ruangId: string) => void;
  /** Hasil pencarian isi: buka percakapannya dan lompat ke pesannya. */
  onBukaHasil: (hasil: THasilCari) => void;
  onBuatKanal: () => void;
  onJelajah: () => void;
  onTandaiBaca: (ruangId: string) => void;
};

export const DaftarPercakapan = observer(function DaftarPercakapan(props: TDaftarPercakapanProps) {
  const { cari, siap, percakapan, daftarKanal, orang, dengan, ruangAktif, meId, hasilCari } = props;
  const { t } = useTranslation();
  const {
    workspace: { getWorkspaceMemberDetails },
  } = useMember();
  const [filter, setFilter] = useState<TFilter>("semua");
  const kotakCariRef = useRef<HTMLInputElement>(null);
  const petaKehadiran = usePetaKehadiran();

  const namaAnggota = (id: string) => getWorkspaceMemberDetails(id)?.member?.display_name ?? t("chat_ui.member");

  /** "Anda: " / "Nama: " / kosong. DM lawan tidak diberi awalan, seperti IG. */
  const awalan = (p: TPercakapan, kanal: boolean): string => {
    if (p.dari_saya) return t("chat_ui.you_prefix");
    if (kanal && p.pengirim) return `${namaAnggota(p.pengirim)}: `;
    return "";
  };
  const cuplikan = (p: TPercakapan, kanal: boolean): string =>
    `${awalan(p, kanal)}${kalimatRentetan(p.rentetan, t) ?? (teksTanpaMarkdown(p.isi) || t("chat_ui.sent_attachment"))}`;

  const baris: TBaris[] = useMemo(() => {
    const kunciCari = cari.trim().toLowerCase();
    const peta = new Map(percakapan.map((p) => [p.id, p]));

    const dm: TBaris[] = orang.map(({ id, terakhir }) => {
      const anggota = getWorkspaceMemberDetails(id)?.member;
      const catatan = id === meId;
      const nama = anggota?.display_name ?? t("chat_ui.member");
      return {
        kunci: `dm-${id}`,
        jenis: "dm",
        id,
        ruangId: terakhir?.id ?? null,
        nama: catatan ? `${nama} (${t("chat_ui.you")})` : nama,
        avatar: anggota?.avatar_url,
        privat: false,
        catatan,
        preview: terakhir
          ? cuplikan(terakhir, false)
          : catatan
            ? t("chat_ui.notes_to_self")
            : t("chat_ui.message_to", { name: nama }),
        kabar: terakhir?.rentetan ? jenisGolongan(terakhir.rentetan.golongan) : null,
        waktu: terakhir?.created_at ?? null,
        belum: terakhir?.belum_dibaca ?? 0,
        berisi: Boolean(terakhir) || catatan,
      };
    });

    const kanal: TBaris[] = daftarKanal
      .filter((r) => r.ikut && (!kunciCari || (r.nama ?? "").toLowerCase().includes(kunciCari)))
      .map((r) => {
        const p = peta.get(r.id);
        return {
          kunci: `kanal-${r.id}`,
          jenis: "kanal",
          id: r.id,
          ruangId: r.id,
          nama: r.nama ?? t("chat_ui.channel"),
          avatar: undefined,
          privat: r.tipe === "privat",
          catatan: false,
          preview: p && p.isi !== "" ? cuplikan(p, true) : r.topik || t("chat_ui.no_messages"),
          kabar: null,
          waktu: p?.created_at ?? r.pesan_terakhir_pada,
          belum: r.belum_dibaca,
          berisi: true,
        };
      });

    const catatan = dm.filter((b) => b.catatan);
    const ngobrol = urutTerbaru([...dm.filter((b) => !b.catatan && b.berisi), ...kanal]);
    const belumNgobrol = dm.filter((b) => !b.catatan && !b.berisi);

    switch (filter) {
      case "belum":
        return [...catatan, ...ngobrol].filter((b) => b.belum > 0);
      case "grup":
        return urutTerbaru(kanal);
      case "langsung":
        return [...catatan, ...ngobrol.filter((b) => b.jenis === "dm"), ...belumNgobrol];
      default:
        return [...catatan, ...ngobrol, ...belumNgobrol];
    }
    // cuplikan dan t berubah tiap render; datanya sudah ada di dependensi lain.
    // oxlint-disable-next-line react/exhaustive-effect-dependencies, react-hooks/exhaustive-deps
  }, [cari, percakapan, daftarKanal, orang, filter, meId, getWorkspaceMemberDetails, t]);

  // Online/away di atas percakapan. `orang` sudah menurut saringan nama; filter
  // "belum" dan "grup" tidak relevan untuk bagian ini.
  const aktif = useMemo(
    () =>
      filter === "belum" || filter === "grup"
        ? []
        : pilihAnggotaHadir(
            orang.map((o) => o.id),
            petaKehadiran,
            meId,
            namaAnggota
          ).map((a) => ({
            id: a.id,
            nama: a.nama,
            status: a.status,
            avatar: getWorkspaceMemberDetails(a.id)?.member?.avatar_url,
          })),
    // namaAnggota dibuat ulang tiap render; datanya sudah ada di dependensi lain.
    // oxlint-disable-next-line react/exhaustive-effect-dependencies, react-hooks/exhaustive-deps
    [filter, orang, petaKehadiran, meId, getWorkspaceMemberDetails, t]
  );

  const kosongPesan =
    filter === "belum"
      ? t("chat_ui.no_unread")
      : filter === "grup"
        ? t("chat_ui.no_groups")
        : t("chat_ui.no_teammates");

  return (
    <>
      {/* Kepala: judul + tombol pesan baru yang menonjol. */}
      <div className="flex items-center gap-2 px-4 pt-3 pb-2">
        <h2 className="min-w-0 flex-1 truncate text-18 font-semibold text-primary">{t("chat_ui.messages_title")}</h2>
        <SaklarSuara />
        <Menu
          ariaLabel={t("chat_ui.new_message")}
          placement="bottom"
          optionsClassName="min-w-56"
          customButton={
            <span
              title={t("chat_ui.new_message")}
              className="grid size-9 place-items-center rounded-button bg-accent-primary text-on-color hover:opacity-90 sentuh:size-11"
            >
              <SquarePen className="size-4" />
            </span>
          }
        >
          <Menu.MenuItem
            onClick={() => {
              setFilter("langsung");
              kotakCariRef.current?.focus();
            }}
            className="flex items-center gap-2"
          >
            <UserPlus className="size-3.5 shrink-0" />
            {t("chat_ui.new_dm")}
          </Menu.MenuItem>
          <Menu.MenuItem onClick={props.onBuatKanal} className="flex items-center gap-2">
            <Users className="size-3.5 shrink-0" />
            {t("chat_ui.new_group")}
          </Menu.MenuItem>
          <Menu.MenuItem
            onClick={() => meId && props.onBukaDM(meId)}
            disabled={!meId}
            className="flex items-center gap-2"
          >
            <NotebookPen className="size-3.5 shrink-0" />
            {t("chat_ui.new_note")}
          </Menu.MenuItem>
          <Menu.MenuItem onClick={props.onJelajah} className="flex items-center gap-2">
            <Compass className="size-3.5 shrink-0" />
            {t("chat_ui.browse_channels")}
          </Menu.MenuItem>
        </Menu>
      </div>

      <div className="px-4 pb-2">
        <div className="flex items-center gap-2 search-field border border-subtle bg-layer-1 px-2.5 py-2 focus-within:border-accent-strong">
          <Search className="size-4 shrink-0 text-tertiary" />
          <Input
            ref={kotakCariRef}
            type="text"
            mode="true-transparent"
            value={cari}
            onChange={(e) => props.onCari(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") props.onCariIsi();
              if (e.key === "Escape") props.onBersihkanCari();
            }}
            placeholder={t("chat_ui.search_placeholder")}
            aria-label={t("chat_ui.search_label")}
            className="w-full p-0 text-primary placeholder:text-placeholder"
          />
          {cari.trim().length >= 3 ? (
            <button
              type="button"
              onClick={props.onCariIsi}
              disabled={props.mencari}
              aria-label={t("chat_ui.search_messages")}
              title={t("chat_ui.search_messages")}
              className="shrink-0 rounded-button px-1.5 py-0.5 text-12 font-medium text-accent-primary hover:bg-layer-2 disabled:opacity-50"
            >
              {props.mencari ? "…" : t("chat_ui.search_content_short")}
            </button>
          ) : null}
        </div>
      </div>

      {/* Chip saring. Bisa digulir ke samping di layar sempit. */}
      <fieldset
        aria-label={t("chat_ui.filter_label")}
        className="m-0 flex min-w-0 [scrollbar-width:none] gap-1.5 overflow-x-auto border-0 px-4 pt-0 pb-2.5"
      >
        {FILTER.map((f) => (
          <button
            key={f.kunci}
            type="button"
            aria-pressed={filter === f.kunci}
            onClick={() => setFilter(f.kunci)}
            className={cn(
              "shrink-0 rounded-overlay px-3 py-1 text-12 font-medium transition-colors sentuh:py-2",
              filter === f.kunci
                ? "bg-accent-primary text-on-color"
                : "bg-layer-3 text-secondary hover:bg-layer-2 hover:text-primary"
            )}
          >
            {t(f.label)}
          </button>
        ))}
      </fieldset>

      <div className="flex-1 overflow-y-auto border-t border-subtle">
        {hasilCari ? (
          <div>
            <div className="flex items-center justify-between px-4 py-2">
              <p className="text-12 font-medium text-secondary">
                {hasilCari.length > 0 ? t("chat_ui.messages_found", { count: hasilCari.length }) : ""}
              </p>
              <button
                type="button"
                onClick={props.onBersihkanCari}
                className="text-12 text-tertiary hover:text-primary"
              >
                {t("close")}
              </button>
            </div>
            {hasilCari.length === 0 ? (
              <EmptyStateCompact
                assetKey="search"
                title={t("chat_ui.no_matching_messages")}
                assetClassName="size-16"
                rootClassName="px-page-x py-8"
              />
            ) : null}
            {hasilCari.map((h) => {
              // Pesan kanal tidak punya lawan bicara. Judulnya diambil dari
              // nama kanal, dan membukanya lewat id ruang.
              const anggota = h.lawan_bicara ? getWorkspaceMemberDetails(h.lawan_bicara)?.member : undefined;
              const kanal = daftarKanal.find((r) => r.id === h.ruang);
              const judul = anggota?.display_name ?? kanal?.nama ?? t("chat_ui.conversation");
              return (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => {
                    props.onBukaHasil(h);
                    props.onBersihkanCari();
                  }}
                  className="flex w-full flex-col items-start gap-0.5 px-4 py-2 text-left hover:bg-layer-1"
                >
                  <span className="flex w-full items-center justify-between gap-2 text-12">
                    <span className="truncate font-medium text-primary">{judul}</span>
                    <span className="shrink-0 text-tertiary">{waktuRingkas(h.created_at)}</span>
                  </span>
                  <span className="line-clamp-2 text-12 text-secondary">
                    {h.dari_saya ? t("chat_ui.you_prefix") : ""}
                    {teksTanpaMarkdown(h.isi)}
                  </span>
                </button>
              );
            })}
          </div>
        ) : !siap ? (
          <KerangkaDaftar />
        ) : baris.length === 0 && aktif.length === 0 ? (
          // Kosong tanpa kata kunci berarti memang belum ada isinya, bukan hasil
          // pencarian. "Tidak ada yang cocok" di situ menyesatkan.
          <EmptyStateCompact
            assetKey={cari.trim() ? "search" : "members"}
            title={cari.trim() ? t("chat_ui.no_matching_people") : kosongPesan}
            assetClassName="size-16"
            rootClassName="px-page-x py-8"
          />
        ) : (
          <>
            <BagianAktif anggota={aktif} onBukaDM={props.onBukaDM} />
            {baris.map((b) => {
              const aktifBaris = b.jenis === "dm" ? b.id === dengan : b.id === ruangAktif;
              const adaBaru = b.belum > 0;
              return (
                <div
                  key={b.kunci}
                  className={cn(
                    "group relative flex items-center hover:bg-layer-1",
                    aktifBaris && "bg-layer-1-selected"
                  )}
                >
                  <button
                    type="button"
                    onClick={() => (b.jenis === "dm" ? props.onBukaDM(b.id) : props.onBukaKanal(b.id))}
                    className="flex min-w-0 flex-1 items-center gap-3 px-4 py-2.5 text-left sentuh:min-h-16"
                  >
                    {b.jenis === "dm" ? (
                      <DenganKehadiran userId={b.catatan ? null : b.id}>
                        <PlazaAvatarBorder userId={b.id} size={48}>
                          <Avatar name={b.nama} src={getFileURL(b.avatar ?? "")} size={48} shape="circle" />
                        </PlazaAvatarBorder>
                      </DenganKehadiran>
                    ) : (
                      <span className="grid size-12 shrink-0 place-items-center rounded-full bg-layer-3 text-secondary">
                        {b.privat ? <Lock className="size-5" /> : <Hash className="size-5" />}
                      </span>
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline justify-between gap-2">
                        {/* Belum dibaca ditandai tebal, bukan cuma lencana. Angka
                          saja mudah terlewat saat menyapu daftar dengan mata. */}
                        <span
                          className={cn("truncate text-14 text-primary", adaBaru ? "font-semibold" : "font-medium")}
                        >
                          {b.jenis === "dm" ? <PlazaName userId={b.id}>{b.nama}</PlazaName> : b.nama}
                        </span>
                        {b.waktu && b.berisi ? (
                          <span className={cn("shrink-0 text-12", adaBaru ? "text-accent-primary" : "text-tertiary")}>
                            {waktuRingkas(b.waktu)}
                          </span>
                        ) : null}
                      </span>
                      <span className="mt-0.5 flex items-center justify-between gap-2">
                        <span
                          className={cn(
                            "truncate text-13",
                            adaBaru ? "font-medium text-primary" : "text-tertiary",
                            !b.berisi && "italic"
                          )}
                        >
                          {b.kabar ? (
                            <IkonKabar jenis={b.kabar} className="mr-1 inline-block align-[-2px] text-current" />
                          ) : null}
                          {b.preview}
                        </span>
                        {adaBaru ? (
                          <CountChip variant="unread" count={getNumberCount(b.belum)} className="shrink-0" />
                        ) : null}
                      </span>
                    </span>
                  </button>
                  {/* Aksi baris saat disorot: tandai dibaca. Sematkan dan bisukan
                    belum ada di server, jadi tidak ditawarkan. */}
                  {adaBaru && b.ruangId ? (
                    <button
                      type="button"
                      onClick={() => b.ruangId && props.onTandaiBaca(b.ruangId)}
                      title={t("chat_ui.mark_read")}
                      aria-label={t("chat_ui.mark_read")}
                      className="absolute top-1.5 right-2 hidden size-7 place-items-center rounded-button border border-subtle bg-surface-1 text-secondary shadow-raised-200 group-hover:grid hover:text-primary"
                    >
                      <CheckCheck className="size-3.5" />
                    </button>
                  ) : null}
                </div>
              );
            })}
          </>
        )}
      </div>
    </>
  );
});
