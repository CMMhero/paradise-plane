/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: lobby Plaza di navbar
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { lazy, Suspense } from "react";
import { observer } from "mobx-react";
import { useParams } from "next/navigation";
// hooks
import { plazaTokens, usePlazaAvailability } from "@/hooks/use-plaza";
import { isPlazaFeatureOn } from "@/lib/plaza-features";
import { usePlazaHostChat } from "./host-chat";

// Dimuat malas: Plaza tidak masuk bundel utama Space.
const LobbyPresence = lazy(() => import("@plaza/ui").then((m) => ({ default: m.LobbyPresence })));

/**
 * Tombol lobby di navbar, di sebelah radio. Navbar tidak pernah dilepas antar
 * rute, jadi selama orangnya masuk Space ia tetap ada di ruang lobby-nya
 * (kecuali ia mematikan "Stay in the lobby while I'm online"), chat terus
 * masuk dan jumlah belum dibaca tampil di sini. Halaman lobby dan tombol ini
 * berbagi satu socket per tab. Hanya muncul bila Plaza terpasang dan fitur
 * `lobby` nyala; rute Standby (layar penuh) tidak memakai navbar ini.
 */
export const PlazaLobbyNavButton = observer(function PlazaLobbyNavButton() {
  const { workspaceSlug } = useParams();
  const { availability, features } = usePlazaAvailability();
  const slug = workspaceSlug?.toString();
  // DM yang belum dibaca ikut di angka tombol ini (hitungan Obrolan sendiri).
  const hostChat = usePlazaHostChat(slug ?? "");

  if (!slug || availability !== "available" || !isPlazaFeatureOn(features, "lobby")) return null;

  return (
    <Suspense fallback={<div className="size-8 shrink-0" aria-hidden />}>
      <LobbyPresence
        basePath={`/${slug}/plaza`}
        workspaceSlug={slug}
        getToken={plazaTokens.getToken}
        features={features}
        hostChat={hostChat}
      />
    </Suspense>
  );
});
