/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: kartu pesan obrolan
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import type { ReactNode } from "react";
import { useTranslation } from "@plane/i18n";
import { Badge } from "@plane/propel/badge";
import { jenisKartu } from "@/lib/jenis-kabar";
import type { TPesan } from "@/services/chat.service";
import type { TNadaGelembung } from "../gaya-gelembung";
import { KartuObrolan } from "./bagian";
import { KartuPanggilan } from "./kartu-panggilan";
import { KartuTugas } from "./kartu-tugas";
import { bacaKartuRilis, bacaKartuTugas } from "./muatan";
import type { TPemutus } from "./muatan";

/** Pesan kartu? `jenis` kosong (respons server lama) dihitung teks biasa. */
export const adalahKartu = (pesan: TPesan): boolean => !!pesan.jenis && pesan.jenis !== "teks";

export type TKartuPesanProps = {
  pesan: TPesan;
  namaOrang: (id: string) => string;
  /** Permukaan gelembung tempat kartunya digambar (gaya-gelembung.ts). */
  nada: TNadaGelembung;
  /** Kartu yang saya picu: tanpa tombol keputusan. */
  dariSaya: boolean;
  /** Pembaca kartu; menentukan kalimatnya. */
  sayaId?: string | undefined;
  /** Jam dan tanda baca, di kanan kepala kartu. */
  jejak: ReactNode;
  /** Siapa yang memutuskan permintaan ini, kalau kartu hasilnya ada di percakapan yang sama. */
  pemutus?: TPemutus | undefined;
  /** Telepon lagi di percakapan yang sedang dibuka. Kosong = tombol disembunyikan. */
  onTelepon?: ((video: boolean) => void) | undefined;
  /** Masuk ke panggilan yang sedang berjalan di ruang ini. Kosong = tidak ada yang bisa dimasuki. */
  onGabung?: ((video: boolean) => void) | undefined;
};

const polos = (): string => "";

const LABEL_ENTRI: Record<string, string> = {
  Added: "chatkartu_ui.type_added",
  Changed: "chatkartu_ui.type_changed",
  Fixed: "chatkartu_ui.type_fixed",
};

/** Catatan rilis lama; yang baru ada di widget Home. */
function KartuRilis({ pesan, nada, jejak }: TKartuPesanProps) {
  const { t } = useTranslation();
  const { versi, entri } = bacaKartuRilis(pesan.muatan);
  const label = t("chatkartu_ui.release", { version: versi });
  return (
    <KartuObrolan nada={nada} jenis="changelog" label={label} aria={label} jejak={jejak}>
      <ul className="flex flex-col gap-1.5 text-13 text-primary">
        {entri.map((e) => (
          <li key={`${e.jenis}-${e.teks}`} className="flex items-start gap-2">
            <Badge>{LABEL_ENTRI[e.jenis] ? t(LABEL_ENTRI[e.jenis]) : e.jenis}</Badge>
            <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{e.teks}</span>
          </li>
        ))}
      </ul>
    </KartuObrolan>
  );
}

/** Jenis yang belum dikenal peramban ini, atau muatannya kosong: `isi` di dalam kartu yang sama. */
function KartuUmum({ pesan, nada, jejak }: TKartuPesanProps) {
  return (
    <KartuObrolan nada={nada} jenis={jenisKartu(pesan.jenis)} aria={pesan.isi} jejak={jejak}>
      <p className="text-13 [overflow-wrap:anywhere] whitespace-pre-wrap text-primary">{pesan.isi}</p>
    </KartuObrolan>
  );
}

/** Satu kartu, dipilih dari `pesan.jenis`; semuanya lewat `KartuObrolan`. Jenis
 * yang belum dikenal jatuh ke `isi`, jadi server boleh menambah jenis lebih dulu. */
export function KartuPesan(props: TKartuPesanProps) {
  const { pesan } = props;
  switch (pesan.jenis) {
    case "panggilan":
      return <KartuPanggilan {...props} />;
    case "changelog":
      return bacaKartuRilis(pesan.muatan).entri.length > 0 ? <KartuRilis {...props} /> : <KartuUmum {...props} />;
    case "mention":
    case "tugas":
    case "persetujuan":
    case "komentar":
    case "pembaruan":
    case "project": {
      const { tugas, project } = bacaKartuTugas(pesan.muatan, polos);
      return tugas || project.nama ? <KartuTugas {...props} /> : <KartuUmum {...props} />;
    }
    default:
      return <KartuUmum {...props} />;
  }
}
