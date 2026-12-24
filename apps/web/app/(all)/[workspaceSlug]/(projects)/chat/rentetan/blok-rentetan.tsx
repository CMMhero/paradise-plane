/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: blok kartu kerja beruntun di percakapan
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useState } from "react";
import { observer } from "mobx-react";
import { Link } from "react-router";
import useSWR from "swr";
import { Check, CheckCheck, ChevronDown, ChevronUp } from "lucide-react";
import { useTranslation } from "@plane/i18n";
import { Button, getButtonStyling } from "@plane/propel/button";
import { Avatar } from "@plane/ui";
import { cn, getFileURL, renderFormattedTime } from "@plane/utils";
import { MemberProfileTrigger } from "@/components/member-profile";
import { PlazaAvatarBorder } from "@/components/plaza/plaza-cosmetics";
import { useMember } from "@/hooks/store/use-member";
import { kunciKalimat } from "@/lib/rentetan-kartu";
import { ChatService } from "@/services/chat.service";
import type { TPesan } from "@/services/chat.service";
import { bacaKartuTugas } from "../kartu/muatan";
import type { TKartuTugas, TStatusPersetujuan } from "../kartu/muatan";
import { warnaKartu } from "../kartu/warna";
import { ButirRentetan } from "./butir-rentetan";
import type { TAksiPesan } from "./butir-rentetan";
import { ringkasRentetan } from "./rentetan";
import type { TBarisRentetan } from "./rentetan";

const chatService = new ChatService();

/** Butir yang tampil sebelum "Show all". Menyembunyikan satu butir saja tidak ada gunanya. */
const JUMLAH_TAMPIL = 5;
/** INFO_MAKS di `chat_rujukan.py`: id per permintaan. */
const MAKS_ID_INFO = 50;

/** Id work item yang tidak bisa dibuka pembaca ini (dihapus, diarsipkan, privat). */
const ambilTakTersedia = async (slug: string, ids: string[]): Promise<string[]> => {
  const potongan: string[][] = [];
  for (let i = 0; i < ids.length; i += MAKS_ID_INFO) potongan.push(ids.slice(i, i + MAKS_ID_INFO));
  const hasil = await Promise.all(potongan.map((p) => chatService.infoRujukan(slug, [], p)));
  return hasil.flatMap((h) => Object.values(h.tugas).flatMap((i) => (i.boleh ? [] : [i.id])));
};

const polos = (): string => "";

type Props = TAksiPesan & {
  baris: TBarisRentetan;
  sayaId: string | undefined;
  namaOrang: (id: string) => string;
  terbuka: boolean;
  onAlih: (kunci: string) => void;
  /** Id pesan yang baru dilompati. */
  disorot?: string | null;
  idElemen: (pesanId: string) => string;
};

/**
 * Kartu kerja beruntun dari satu orang sebagai SATU blok: satu judul, satu
 * ringkasan yang ikut berubah, dan daftar ringkas work item-nya. Bukan
 * gelembung pesan, jadi tidak mengikuti gaya gelembung pribadi.
 */
export const BlokRentetan = observer(function BlokRentetan(props: Props) {
  const { baris, sayaId, namaOrang, terbuka, onAlih, disorot, idElemen } = props;
  const { golongan, pesan, dariSaya, putusan, ringkas } = baris;
  const { t } = useTranslation();
  const {
    workspace: { getWorkspaceMemberDetails },
  } = useMember();
  // Keputusan yang baru ditekan di sini; server menyusul lewat siaran "sunting".
  const [lokal, setLokal] = useState<Record<string, TStatusPersetujuan>>({});
  const warna = warnaKartu(dariSaya);

  const statusKartu = (kartu: TKartuTugas): TStatusPersetujuan | null => {
    if (golongan === "hasil") return kartu.detail.verb === "rejected" ? "ditolak" : "disetujui";
    if (golongan !== "minta") return null;
    const id = kartu.persetujuan?.id ?? "";
    // Riwayat lama tidak ikut ditarik ulang; `putusan` dari kartu hasil menambalnya.
    return lokal[id] ?? putusan.get(id) ?? kartu.persetujuan?.status ?? "menunggu";
  };
  const butir = pesan.map((p) => {
    const kartu = bacaKartuTugas(p.muatan, polos);
    return { pesan: p, tugasId: kartu.tugas?.id ?? "", slug: kartu.slug, status: statusKartu(kartu) };
  });
  const slug = butir[0].slug;
  const jumlahStatus = (status: TStatusPersetujuan) => butir.filter((b) => b.status === status).length;
  const menunggu = jumlahStatus("menunggu");

  // Yang ditolak lebih dulu: itu yang harus dikerjakan lagi. Permintaan tetap urut
  // waktu; mengurutkannya menurut status membuat baris melompat di bawah kursor.
  const urut =
    golongan === "hasil"
      ? [...butir.filter((b) => b.status === "ditolak"), ...butir.filter((b) => b.status !== "ditolak")]
      : butir;
  const tertutup = ringkas
    ? urut.filter((b) => b.status === "ditolak")
    : urut.length <= JUMLAH_TAMPIL + 1
      ? urut
      : urut.slice(0, JUMLAH_TAMPIL);
  const tampil = terbuka ? urut : tertutup;

  // oxlint-disable-next-line unicorn/no-array-sort -- larik baru dari Set, aman diurut di tempat
  const ids = [...new Set(tampil.map((b) => b.tugasId).filter(Boolean))].sort();
  const { data: takTersedia } = useSWR(
    slug && ids.length > 0 ? `CHAT_RENTETAN_INFO_${slug}_${ids.join(",")}` : null,
    () => ambilTakTersedia(slug, ids),
    { revalidateOnFocus: false, keepPreviousData: true }
  );

  const pengirimId = pesan[0].pengirim ?? "";
  const pengirim = getWorkspaceMemberDetails(pengirimId)?.member;
  const [kunciJudul, isiJudul] = kunciKalimat("batch", ringkasRentetan(golongan, pesan));
  const judul = dariSaya
    ? t(`${kunciJudul}_self`, isiJudul)
    : t(kunciJudul, { ...isiJudul, name: namaOrang(pengirimId) });
  const rincian =
    golongan === "minta"
      ? [
          { status: "disetujui", kunci: "chatkartu_ui.count_approved", jumlah: jumlahStatus("disetujui") },
          { status: "ditolak", kunci: "chatkartu_ui.count_rejected", jumlah: jumlahStatus("ditolak") },
          { status: "menunggu", kunci: "chatkartu_ui.count_waiting", jumlah: menunggu },
        ].filter((r) => r.jumlah > 0)
      : [];
  const terakhir = pesan[pesan.length - 1];

  return (
    <div className={cn("mt-3 flex items-end gap-2", dariSaya ? "justify-end" : "justify-start")}>
      {!dariSaya ? (
        <div className="w-7 shrink-0">
          <MemberProfileTrigger userId={pengirimId}>
            <PlazaAvatarBorder userId={pengirimId} size={28}>
              <Avatar
                name={pengirim?.display_name}
                src={getFileURL(pengirim?.avatar_url ?? "")}
                size={28}
                shape="circle"
              />
            </PlazaAvatarBorder>
          </MemberProfileTrigger>
        </div>
      ) : null}
      <section
        aria-label={judul}
        className={cn(
          "flex w-[28rem] max-w-[85%] min-w-0 flex-col gap-2 rounded-overlay px-3 py-2",
          dariSaya
            ? "rounded-br-sm bg-accent-primary text-on-color"
            : "rounded-bl-sm border border-subtle bg-layer-1 text-primary"
        )}
      >
        <div>
          <p className={cn("text-13 font-semibold [overflow-wrap:anywhere]", warna.utama)}>{judul}</p>
          {rincian.length > 0 ? (
            <p className={cn("text-12", warna.sekunder)} aria-live="polite">
              {rincian.map((r) => t(r.kunci, { count: r.jumlah })).join(", ")}
            </p>
          ) : null}
        </div>

        {/* Daftarnya selalu di atas kertas netral, juga di blok yang saya kirim:
            hijau dan merah status tidak terbaca di atas warna aksen. */}
        {tampil.length > 0 ? (
          <ul className="@container flex flex-col divide-y divide-subtle overflow-hidden rounded-control border border-subtle bg-surface-1">
            {tampil.map((b) => (
              <ButirRentetan
                key={b.pesan.id}
                id={idElemen(b.pesan.id)}
                pesan={b.pesan}
                dariSaya={dariSaya}
                sayaId={sayaId}
                namaOrang={namaOrang}
                status={b.status}
                tersedia={!takTersedia?.includes(b.tugasId)}
                disorot={disorot === b.pesan.id}
                onPutus={(id, status) => setLokal((lama) => ({ ...lama, [id]: status }))}
                onBalas={props.onBalas}
                onReaksi={props.onReaksi}
                onSematkan={props.onSematkan}
              />
            ))}
          </ul>
        ) : null}

        <div className="flex flex-wrap items-center gap-1.5">
          {tertutup.length < urut.length ? (
            <Button
              variant="secondary"
              size="base"
              appendIcon={terbuka ? <ChevronUp /> : <ChevronDown />}
              aria-expanded={terbuka}
              onClick={() => onAlih(baris.kunci)}
            >
              {terbuka ? t("chatkartu_ui.show_less") : t("chatkartu_ui.show_all", { count: urut.length })}
            </Button>
          ) : null}
          {golongan === "minta" && !dariSaya && menunggu > 0 && slug ? (
            <Link to={`/${slug}/persetujuan`} className={getButtonStyling("secondary", "base")}>
              {t("chatkartu_ui.open_queue")}
            </Link>
          ) : null}
          <span className={cn("ml-auto flex items-center gap-1 text-11", warna.redup)}>
            {renderFormattedTime(terakhir.created_at)}
            {dariSaya ? <TandaBaca pesan={pesan} /> : null}
          </span>
        </div>
      </section>
    </div>
  );
});

/** Dua centang hanya kalau SEMUA kartunya sudah dibaca. */
const TandaBaca = ({ pesan }: { pesan: readonly TPesan[] }) =>
  pesan.every((p) => p.sudah_dibaca) ? <CheckCheck className="size-3.5" /> : <Check className="size-3.5" />;
