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
import { ChevronDown, ChevronUp } from "lucide-react";
import { useTranslation } from "@plane/i18n";
import { Button, getButtonStyling } from "@plane/propel/button";
import { Avatar } from "@plane/ui";
import { cn, getFileURL } from "@plane/utils";
import { MemberProfileTrigger } from "@/components/member-profile";
import { PlazaAvatarBorder } from "@/components/plaza/plaza-cosmetics";
import { useMember } from "@/hooks/store/use-member";
import { ApprovalStatusChip } from "@/components/issues/approval-status-chip";
import { jenisGolongan, jenisKartu } from "@/lib/jenis-kabar";
import { kunciKalimat } from "@/lib/rentetan-kartu";
import { ChatService } from "@/services/chat.service";
import type { TPesan } from "@/services/chat.service";
import { JejakPesan } from "../bagian-pesan";
import { useGayaGelembung } from "../gaya-gelembung";
import { AksiKartu, BarisStatus, KalimatKartu, KartuObrolan } from "../kartu/bagian";
import { bacaKartuTugas, statusKartu } from "../kartu/muatan";
import type { TPemutus, TStatusPersetujuan } from "../kartu/muatan";
import { ButirRentetan } from "./butir-rentetan";
import type { TAksiPesan } from "./butir-rentetan";
import { ringkasRentetan } from "./rentetan";
import type { TBarisRentetan } from "./rentetan";

const chatService = new ChatService();

/** Rentetan sependek ini tampil utuh; menyembunyikan satu butir saja tidak ada gunanya. */
const JUMLAH_TAMPIL = 3;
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

const STATUS_URUT: readonly TStatusPersetujuan[] = ["disetujui", "ditolak", "menunggu"];
const KUNCI_JUMLAH: Record<TStatusPersetujuan, string> = {
  disetujui: "chatkartu_ui.count_approved",
  ditolak: "chatkartu_ui.count_rejected",
  menunggu: "chatkartu_ui.count_waiting",
};

/**
 * Kartu kerja beruntun dari satu orang sebagai SATU kartu: satu kalimat, satu
 * ringkasan yang ikut berubah, dan daftar work item-nya yang bisa dibuka. Kartu
 * dan gelembungnya sama dengan kartu tunggal (kartu/bagian.tsx).
 */
export const BlokRentetan = observer(function BlokRentetan(props: Props) {
  const { baris, sayaId, namaOrang, terbuka, onAlih, disorot, idElemen } = props;
  const { golongan, pesan, dariSaya, putusan, ringkas } = baris;
  const { t } = useTranslation();
  const {
    workspace: { getWorkspaceMemberDetails },
  } = useMember();
  // Keputusan yang baru ditekan di sini; server menyusul lewat siaran "sunting".
  const [lokal, setLokal] = useState<Record<string, TPemutus>>({});
  const pengirimId = pesan[0].pengirim ?? "";
  const gaya = useGayaGelembung({
    pengirim: pengirimId,
    dariSaya,
    awalKelompok: true,
    akhirKelompok: true,
    kartu: true,
  });

  const butir = pesan.map((p) => {
    const kartu = bacaKartuTugas(p.muatan, polos);
    const id = kartu.persetujuan?.id ?? "";
    // Riwayat lama tidak ikut ditarik ulang; `putusan` dari kartu hasil menambalnya.
    const pemutus = golongan === "minta" ? (lokal[id] ?? putusan.get(id)) : undefined;
    return {
      pesan: p,
      tugasId: kartu.tugas?.id ?? "",
      slug: kartu.slug,
      pemutus,
      status: statusKartu(p.jenis, kartu, pemutus?.status),
    };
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
  // Tertutup: permintaan memperlihatkan beberapa yang masih menunggu, dihitung
  // sekali saat bloknya dipasang supaya baris tidak berganti di bawah kursor; hasil hanya yang ditolak, sisanya cukup kalimatnya. Rentetan
  // pendek selalu utuh, kecuali yang disetujui sudah terbaca di blok permintaannya.
  const [idAwal] = useState(() => butir.find((b) => b.status === "menunggu")?.pesan.id);
  const awal = Math.max(
    0,
    Math.min(
      urut.findIndex((b) => b.pesan.id === idAwal),
      urut.length - JUMLAH_TAMPIL
    )
  );
  const ditolak = urut.filter((b) => b.status === "ditolak");
  const tertutup = ringkas
    ? ditolak
    : urut.length <= JUMLAH_TAMPIL + 1
      ? urut
      : golongan === "minta"
        ? urut.slice(awal, awal + JUMLAH_TAMPIL)
        : ditolak.slice(0, JUMLAH_TAMPIL);
  const tampil = terbuka ? urut : tertutup;

  // oxlint-disable-next-line unicorn/no-array-sort -- larik baru dari Set, aman diurut di tempat
  const ids = [...new Set(tampil.map((b) => b.tugasId).filter(Boolean))].sort();
  const { data: takTersedia } = useSWR(
    slug && ids.length > 0 ? `CHAT_RENTETAN_INFO_${slug}_${ids.join(",")}` : null,
    () => ambilTakTersedia(slug, ids),
    { revalidateOnFocus: false, keepPreviousData: true }
  );

  const pengirim = getWorkspaceMemberDetails(pengirimId)?.member;
  const [kunciJudul, isiJudul] = kunciKalimat("batch", ringkasRentetan(golongan, pesan));
  const judul = dariSaya
    ? t(`${kunciJudul}_self`, isiJudul)
    : t(kunciJudul, { ...isiJudul, name: namaOrang(pengirimId) });
  // Satu jenis = nama jenisnya ("Comment"); campuran komentar dan perubahan = "Update".
  const jenis = pesan.every((p) => p.jenis === pesan[0].jenis) ? jenisKartu(pesan[0].jenis) : jenisGolongan(golongan);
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
      {/* Lebar baris di pembungkus: gelembung Plaza menetapkan max-width-nya sendiri. */}
      <div className="max-w-[85%] min-w-0 sm:max-w-[68%]">
        <div
          style={gaya.style}
          data-bubble={gaya["data-bubble"]}
          className={cn(gaya.className, gaya.nada === "plaza" && "mb-2")}
        >
          <KartuObrolan
            nada={gaya.nada}
            jenis={jenis}
            aria={judul}
            jejak={<JejakPesan pesan={terakhir} dibaca={dariSaya ? pesan.every((p) => p.sudah_dibaca) : undefined} />}
          >
            <KalimatKartu>{judul}</KalimatKartu>
            {golongan === "minta" ? (
              <BarisStatus>
                {STATUS_URUT.map((status) => ({ status, jumlah: jumlahStatus(status) }))
                  .filter((r) => r.jumlah > 0)
                  .map((r) => (
                    <ApprovalStatusChip
                      key={r.status}
                      status={r.status}
                      label={t(KUNCI_JUMLAH[r.status], { count: r.jumlah })}
                    />
                  ))}
              </BarisStatus>
            ) : null}
            {tampil.length > 0 ? (
              <ul className="flex flex-col divide-y divide-subtle border-t border-subtle">
                {tampil.map((b) => (
                  <ButirRentetan
                    key={b.pesan.id}
                    id={idElemen(b.pesan.id)}
                    pesan={b.pesan}
                    dariSaya={dariSaya}
                    sayaId={sayaId}
                    namaOrang={namaOrang}
                    status={b.status}
                    pemutus={b.pemutus}
                    tersedia={!takTersedia?.includes(b.tugasId)}
                    disorot={disorot === b.pesan.id}
                    onPutus={(id, status) =>
                      setLokal((lama) => ({
                        ...lama,
                        [id]: { status, oleh: sayaId ?? "", pada: new Date().toISOString() },
                      }))
                    }
                    onBalas={props.onBalas}
                    onReaksi={props.onReaksi}
                    onSematkan={props.onSematkan}
                  />
                ))}
              </ul>
            ) : null}

            <AksiKartu>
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
            </AksiKartu>
          </KartuObrolan>
        </div>
      </div>
    </div>
  );
});
