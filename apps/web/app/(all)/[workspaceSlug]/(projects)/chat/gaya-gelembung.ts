/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: rupa satu gelembung obrolan
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import type { CSSProperties } from "react";
import { cn } from "@plane/utils";
import { usePlazaChatBubble } from "@/components/plaza/plaza-cosmetics";

/**
 * Di atas permukaan apa isi gelembung digambar:
 * - `plaza`: gelembung pilihan pengirim; variabel teks, garis, dan permukaannya milik gelembung itu;
 * - `aksen`: gelembung keluar bawaan (pesan saya);
 * - `netral`: pesan masuk bawaan, pesan sistem, dan batu nisan.
 */
export type TNadaGelembung = "plaza" | "aksen" | "netral";

type TOpsi = {
  /** null = pesan sistem: selalu gelembung netral. */
  pengirim: string | null | undefined;
  dariSaya: boolean;
  awalKelompok: boolean;
  akhirKelompok: boolean;
  dihapus?: boolean;
  /** Isinya kartu: sedikit lebih lega di atas dan bawah. */
  kartu?: boolean;
  /** Pesan masuk yang menyebut saya: bingkai amber. */
  sayaDisebut?: boolean;
};

export type TGayaGelembung = {
  nada: TNadaGelembung;
  className: string;
  style: CSSProperties | undefined;
  "data-bubble": string | undefined;
};

/** SATU rupa gelembung untuk pesan biasa, kartu, dan blok kartu beruntun. */
export function useGayaGelembung(opsi: TOpsi): TGayaGelembung {
  const { pengirim, dariSaya, awalKelompok, akhirKelompok, dihapus = false, kartu = false, sayaDisebut = false } = opsi;
  const plaza = usePlazaChatBubble(dihapus ? null : pengirim, { mine: dariSaya, tail: akhirKelompok });
  if (plaza)
    return {
      nada: "plaza",
      className: cn(plaza.className, "block text-left"),
      style: plaza.style,
      "data-bubble": plaza["data-bubble"],
    };

  const aksen = dariSaya && !dihapus;
  return {
    nada: aksen ? "aksen" : "netral",
    // Gaya Messenger: sudut besar, dan di sisi pengirim sudut bawah dikecilkan
    // sebagai "ekor" pada pesan terakhir tiap kelompok. Pesan di tengah kelompok
    // merapatkan sudut sisi pengirimnya supaya deret pesan terbaca satu blok.
    className: cn(
      "relative block rounded-overlay px-3 text-left",
      kartu ? "py-2.5" : "py-1.5",
      dariSaya
        ? cn("rounded-br-sm", !awalKelompok && "rounded-tr-sm")
        : cn("rounded-bl-sm", !awalKelompok && "rounded-tl-sm"),
      dihapus
        ? "border border-subtle bg-layer-1 text-tertiary"
        : !pengirim
          ? "border border-subtle bg-layer-1 text-primary"
          : aksen
            ? "bg-accent-primary text-on-color"
            : sayaDisebut
              ? "border-2 border-warning-strong bg-layer-3 text-primary"
              : "bg-layer-3 text-primary"
    ),
    style: undefined,
    "data-bubble": undefined,
  };
}
