/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: banner sesi "lihat sebagai member"
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useState } from "react";
import { observer } from "mobx-react";
import { API_BASE_URL } from "@plane/constants";
// hooks
import { useUser } from "@/hooks/store/user";
// services
import { AuthService } from "@/services/auth.service";

const authService = new AuthService();

/**
 * Pita tetap di atas layar selama Super Admin membuka aplikasi lewat God Mode
 * > Members > View as. Sesi itu hanya-baca (server menolak semua perubahan).
 */
export const ImpersonationBanner = observer(function ImpersonationBanner() {
  const { data: user } = useUser();
  const [keluar, setKeluar] = useState(false);

  if (!user?.is_impersonated) return null;

  const handleKeluar = () => {
    setKeluar(true);
    authService.exitImpersonation(API_BASE_URL).catch(() => setKeluar(false));
  };

  return (
    <output className="bg-amber-500 fixed inset-x-0 bottom-0 z-[99999] flex items-center justify-center gap-3 px-4 py-2 text-13 font-medium text-black">
      <span>Viewing as {user.display_name || user.email}. Read-only: nothing you do here is saved.</span>
      <button
        type="button"
        disabled={keluar}
        onClick={handleKeluar}
        className="rounded-md bg-black/80 px-3 py-1 text-12 font-semibold text-white hover:bg-black disabled:opacity-60"
      >
        Exit
      </button>
    </output>
  );
});
