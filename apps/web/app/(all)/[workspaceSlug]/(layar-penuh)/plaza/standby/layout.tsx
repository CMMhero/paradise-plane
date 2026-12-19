/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: Plaza di dalam Space
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * Layar penuh: sengaja di luar layout workspace dan (projects), jadi tidak ada
 * navbar, rel aplikasi, sidebar, atau padding Space di sekelilingnya. Hanya
 * sesi yang dijaga.
 *
 * Preferensi tampilan orangnya (skema, font, sudut, ...) TETAP berlaku di sini:
 * atributnya ditulis `StoreWrapper` di AppProvider, di atas semua rute, bukan di
 * layout workspace. Yang kurang hanya penyegaran: profil dimuat sekali saat
 * masuk, jadi Display yang dibiarkan terbuka tidak melihat perubahan
 * preferensi dari tab lain. `useSegarkanProfil` menariknya lagi.
 */

import { observer } from "mobx-react";
import { Outlet } from "react-router";
import useSWR from "swr";
import { useUserProfile } from "@/hooks/store/user";
import { AuthenticationWrapper } from "@/lib/wrappers/authentication-wrapper";

/** Tarik ulang profil saat tab kembali fokus dan tiap 30 detik; StoreWrapper menerapkan bedanya. */
function useSegarkanProfil() {
  const { data, fetchUserProfile } = useUserProfile();
  useSWR(data?.id ? "PLAZA_STANDBY_PROFIL" : null, () => fetchUserProfile(), {
    refreshInterval: 30_000,
    revalidateOnFocus: true,
    shouldRetryOnError: false,
  });
}

function PlazaStandbyLayout() {
  useSegarkanProfil();
  return (
    <AuthenticationWrapper>
      <Outlet />
    </AuthenticationWrapper>
  );
}

export default observer(PlazaStandbyLayout);
