/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: Screen dan file share NAS di lobby Plaza
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * Bagian `HostLobbyTools` untuk Screen (peramban mini di komputer meja lobby) dan
 * file share NAS. Daftar aplikasi internal datang dari `GET /api/users/me/apps/`
 * (hanya yang boleh dibuka orangnya). NAS dibaca langsung dari peramban orangnya ke
 * API SAP Export dengan cookie sesi SAP Export miliknya sendiri; Space dan Plaza
 * tidak meneruskan satu file pun. Tanpa peran di SAP Export, `nas` tidak ada dan
 * panel File share tersembunyi.
 *
 * Syarat di sisi SAP Export (belum ada, lihat docs Plaza "Screen and the file share"):
 * header CORS untuk asal Space pada GET /api/nas/list dan /api/nas/file. Tanpa itu
 * peramban menolak membaca jawabannya; panel lalu menampilkan "can't be read from
 * here" dengan tautan ke halaman NAS SAP Export, dan unduhan tetap jalan.
 */

import { useMemo } from "react";
import useSWR from "swr";
import { API_BASE_URL } from "@plane/constants";
import { useTranslation } from "@plane/i18n";
import type { HostLobbyTools, HostNasErrorCode, HostScreenApp } from "@plaza/ui";
// services
import { AplikasiSayaService } from "@/services/aplikasi-saya.service";
// local
import {
  aplikasiLayar,
  folderNas,
  halamanLayar,
  kodeGalatNas,
  SLUG_NAS,
  terimaAlamat,
  urlNas,
  type THalamanSpace,
} from "./lobby-screen-map";

const aplikasiSayaService = new AplikasiSayaService();

type TLayar = Pick<HostLobbyTools, "screenApps" | "resolveTab" | "nas">;

/** Galat yang dibaca Plaza lewat `code` (lihat `nasErrorCode` di @plaza/ui). */
const galatNas = (code: HostNasErrorCode, pesan: string, cause?: unknown) =>
  Object.assign(new Error(pesan, { cause }), { code });

/** GET ke API NAS dengan cookie SAP Export milik orangnya; status gagal jadi galat berkode. */
async function ambilNas(url: string): Promise<Response> {
  let jawab: Response;
  try {
    jawab = await fetch(url, { credentials: "include" });
  } catch (galat) {
    // Jaringan atau CORS: peramban tidak memberi tahu yang mana.
    throw galatNas("unreachable", "The file share can't be read from here.", galat);
  }
  if (!jawab.ok) {
    const isi = (await jawab.json().catch(() => null)) as { error?: unknown } | null;
    throw galatNas(
      kodeGalatNas(jawab.status),
      typeof isi?.error === "string" ? isi.error : `The file share answered ${jawab.status}.`
    );
  }
  return jawab;
}

export function useLobbyScreen(
  slug: string,
  userId: string | undefined,
  modul: { chat: boolean; wiki: boolean; stickies: boolean }
): { layar: TLayar; aplikasi: readonly HostScreenApp[] } {
  const { t } = useTranslation();
  const { data: aplikasi } = useSWR(
    userId ? ["PLAZA_APLIKASI_SAYA", userId] : null,
    () => aplikasiSayaService.daftar(),
    {
      revalidateOnFocus: false,
      shouldRetryOnError: false,
    }
  );

  return useMemo(() => {
    if (!slug || !userId) return { layar: {}, aplikasi: [] };
    const asal = window.location.origin;
    const halaman: THalamanSpace[] = [
      { kunci: "home", judul: t("sidebar.home"), path: `/${slug}/` },
      { kunci: "your-work", judul: t("sidebar.your_work"), path: `/${slug}/profile/${userId}/assigned/` },
      { kunci: "inbox", judul: t("sidebar.inbox"), path: `/${slug}/notifications/` },
      ...(modul.chat
        ? [
            { kunci: "chat", judul: t("chat_nav"), path: `/${slug}/chat` },
            { kunci: "announcements", judul: t("pengumuman_ui.nav"), path: `/${slug}/pengumuman` },
          ]
        : []),
      ...(modul.wiki ? [{ kunci: "wiki", judul: t("wiki_nav"), path: `/${slug}/wiki` }] : []),
      ...(modul.stickies ? [{ kunci: "stickies", judul: t("sidebar.stickies"), path: `/${slug}/stickies` }] : []),
    ];
    const internal = aplikasiLayar(aplikasi ?? [], { apiBase: API_BASE_URL, asal });
    const daftar = [...internal, ...halamanLayar(halaman)];
    const layar: TLayar = {
      screenApps: async () => daftar,
      resolveTab: async (masukan) => terimaAlamat(masukan, { slug, asal, daftar }),
    };

    const sapExport = aplikasi?.find((a) => a.slug === SLUG_NAS);
    if (sapExport) {
      const base = sapExport.base_url;
      layar.nas = {
        name: sapExport.name,
        list: async (path) => folderNas(await (await ambilNas(urlNas(base, "list", path))).json()),
        downloadUrl: (entry) => urlNas(base, "file", entry.path),
        read: async (entry) => (await ambilNas(urlNas(base, "file", entry.path))).blob(),
        appUrl: new URL("/nas", base).toString(),
        signInUrl: new URL("/api/auth/login?next=/nas", base).toString(),
      };
    }
    return { layar, aplikasi: internal };
  }, [slug, userId, aplikasi, modul.chat, modul.wiki, modul.stickies, t]);
}
