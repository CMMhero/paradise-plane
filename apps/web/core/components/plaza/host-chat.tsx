/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: DM dari lobby Plaza
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * Obrolan Space untuk lobby Plaza (`hostChat`). Plaza tidak menyimpan satu pun
 * pesan: daftar percakapan, hitungan belum dibaca, dan percakapannya sendiri
 * milik Space, jadi pesan dari lobby adalah pesan yang sama di Obrolan.
 */

import { lazy, Suspense, useCallback, useEffect, useMemo, useRef } from "react";
import useSWR, { mutate } from "swr";
import { useTranslation } from "@plane/i18n";
import { Loader } from "@plane/ui";
import { getFileURL } from "@plane/utils";
import type { HostChat, HostConversation, HostDirectMessage } from "@plaza/ui";
// hooks
import { useMember } from "@/hooks/store/use-member";
import { useUser } from "@/hooks/store/user";
import { useParadiseModules } from "@/hooks/use-paradise-module";
import { teksTanpaMarkdown } from "@/lib/markdown/pesan";
import { kalimatRentetan } from "@/lib/rentetan-kartu";
// services
import { ChatService, KUNCI_BELUM_DIBACA } from "@/services/chat.service";
// local
import { dengarDmMasuk, dmBaru, jejakDm, siarkanDmMasuk, type TJejakDm } from "../chat/dm-masuk";

const chatService = new ChatService();

// Dimuat malas: gelembung dan kotak tulis Obrolan baru ikut saat percakapan dibuka.
const DirectChat = lazy(() =>
  import("@/app/(all)/[workspaceSlug]/(projects)/chat/direct-chat").then((m) => ({ default: m.DirectChat }))
);

/**
 * `hostChat` untuk PlazaApp dan LobbyPresence, atau `undefined` bila modul
 * Chat dimatikan di God Mode: lobby lalu tidak menawarkan Message sama sekali.
 * Dipanggil dari komponen `observer` (nama anggota dari store MobX).
 */
export function usePlazaHostChat(slug: string): HostChat | undefined {
  const { t } = useTranslation();
  const { isModuleEnabled } = useParadiseModules();
  const aktif = !!slug && isModuleEnabled("chat");
  const { data: currentUser } = useUser();
  const {
    workspace: { getWorkspaceMemberDetails },
  } = useMember();
  const sayaId = currentUser?.id;

  // Kunci yang sama dengan halaman Obrolan: satu cache, satu tarikan. Tanpa
  // penarikan berkala sendiri: tombol lobby di navbar ada di SETIAP halaman, dan
  // daftar percakapan jauh lebih mahal dari hitungan. Daftarnya ditarik ulang
  // saat hitungan belum dibaca (yang sudah dipantau PenjagaNotifikasi) berubah,
  // dan oleh sinyal `notifikasi` lewat soket kehadiran (lib/data-live.ts).
  const kunciPercakapan = `CHAT_PERCAKAPAN_${slug}`;
  const { data: percakapan } = useSWR(
    aktif ? kunciPercakapan : null,
    aktif ? () => chatService.getPercakapan(slug) : null
  );
  const { data: status } = useSWR(aktif ? KUNCI_BELUM_DIBACA : null, aktif ? () => chatService.getStatus(slug) : null);
  const jumlah = status?.jumlah;
  const jumlahRef = useRef(jumlah);
  useEffect(() => {
    const sebelumnya = jumlahRef.current;
    jumlahRef.current = jumlah;
    if (aktif && sebelumnya !== undefined && jumlah !== sebelumnya) void mutate(kunciPercakapan);
  }, [aktif, jumlah, kunciPercakapan]);

  const anggota = useCallback(
    (id: string) => {
      const orang = getWorkspaceMemberDetails(id)?.member;
      return {
        name: orang?.display_name ?? t("chat_ui.member"),
        avatarUrl: orang?.avatar_url ? getFileURL(orang.avatar_url) || null : null,
      };
    },
    [getWorkspaceMemberDetails, t]
  );

  const jejakRef = useRef<TJejakDm | null>(null);
  useEffect(() => {
    if (!percakapan) return;
    const masuk = dmBaru(jejakRef.current, percakapan, sayaId);
    jejakRef.current = jejakDm(percakapan);
    masuk.forEach(siarkanDmMasuk);
  }, [percakapan, sayaId]);

  const conversations = useMemo<HostConversation[] | null>(() => {
    if (!percakapan) return null;
    return percakapan.flatMap((p) => {
      if (!p.lawan_bicara || p.lawan_bicara === sayaId) return [];
      const teks = kalimatRentetan(p.rentetan, t) ?? (teksTanpaMarkdown(p.isi) || t("chat_ui.sent_attachment"));
      return [
        {
          sub: p.lawan_bicara,
          ...anggota(p.lawan_bicara),
          unread: p.belum_dibaca,
          preview: p.dari_saya ? `${t("chat_ui.you_prefix")}${teks}` : teks,
          lastAt: p.pesan_terakhir_pada,
        },
      ];
    });
  }, [percakapan, sayaId, anggota, t]);

  const subscribe = useCallback(
    (listener: (message: HostDirectMessage) => void) =>
      dengarDmMasuk((dm) =>
        listener({
          sub: dm.dari,
          ...anggota(dm.dari),
          text: kalimatRentetan(dm.rentetan, t) ?? (teksTanpaMarkdown(dm.isi) || t("chat_ui.sent_attachment")),
        })
      ),
    [anggota, t]
  );

  const thread = useCallback<HostChat["thread"]>(
    (sub, { blocked }) => (
      <Suspense
        fallback={
          <Loader className="p-3">
            <Loader.Item height="120px" />
          </Loader>
        }
      >
        <DirectChat key={sub} slug={slug} userId={sub} blocked={blocked} />
      </Suspense>
    ),
    [slug]
  );

  return useMemo(
    () => (aktif ? { conversations, thread, subscribe } : undefined),
    [aktif, conversations, thread, subscribe]
  );
}
