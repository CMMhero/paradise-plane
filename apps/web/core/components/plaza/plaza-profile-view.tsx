/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: profil Plaza di popup orang Space
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * Isi popup profil Plaza (ProfilePopup di Plaza: kartu profil + showcase dalam
 * gaya Collection orangnya) untuk dialog orang di Space. Chunk sendiri, dimuat
 * saat dialog pertama dibuka (`loadPlazaProfileView`). Plaza butuh `PlazaRoot`
 * (query client, lokasi, fitur) seperti papan beranda (plaza-home-board.tsx).
 *
 * Bagian Plaza lewat alias Vite (`@plaza/ui/root`, `/profile-card`,
 * `/profile-showcase`, `/profiles-api`), tipe di app/types/plaza-ui-profile.d.ts.
 * Gaya orangnya lewat `usePlazaStyles` Space (permintaan berkelompok yang sama
 * dengan nama dan avatar di layar), jadi popup tidak meminta gaya sekali lagi.
 */

import { useEffect } from "react";
import type { ReactNode } from "react";
import useSWR from "swr";
import { PlazaRoot } from "@plaza/ui/root";
import { modelOf, ProfileCard, ProfileHeader } from "@plaza/ui/profile-card";
import { ProfileShowcase } from "@plaza/ui/profile-showcase";
import { fetchProfile } from "@plaza/ui/profiles-api";
import type { ProfileView } from "@plaza/contracts";
// hooks
import { plazaTokens } from "@/hooks/use-plaza";
import { usePlazaStyles } from "@/hooks/use-plaza-styles";

export const PLAZA_PROFILE_KEY = "PLAZA_PROFILE";

type BodyProps = {
  userId: string;
  /** Di kepala kartu, tempat ProfilePopup Plaza menaruh "Open full page". */
  headerActions: ReactNode;
  loading: ReactNode;
  /** Popup kecil: hanya kepala kartu (sampul, avatar, nama, level), tanpa bagian dan showcase. */
  headerOnly?: boolean;
  /** Profil tak ada (404, ditahan) atau gagal dimuat: dialog beralih ke kartu ringkas Space. */
  onUnavailable: () => void;
};

function PlazaProfileBody({ userId, headerActions, loading, headerOnly, onUnavailable }: BodyProps) {
  const styles = usePlazaStyles(userId);
  const { data, error } = useSWR<ProfileView>([PLAZA_PROFILE_KEY, userId], () => fetchProfile(userId), {
    revalidateOnFocus: false,
    revalidateOnReconnect: false,
    shouldRetryOnError: false,
    dedupingInterval: 60_000,
  });
  const failed = !!error;
  useEffect(() => {
    if (failed) onUnavailable();
  }, [failed, onUnavailable]);

  if (failed || !data) return <>{loading}</>;
  if (headerOnly)
    return (
      <div className="min-w-0" data-testid="plaza-profile-header">
        <ProfileHeader card={modelOf(data)} styles={styles} actions={headerActions} />
      </div>
    );
  return (
    <div className="min-w-0" data-testid="plaza-profile">
      <ProfileCard
        view={data}
        styles={styles}
        actions={headerActions}
        after={!data.hold && <ProfileShowcase sub={userId} name={data.name} />}
      />
    </div>
  );
}

type Props = BodyProps & {
  workspaceSlug: string;
  /** Fitur Plaza dari token; sama dengan yang diberikan ke PlazaApp. */
  features: readonly string[] | undefined;
};

export default function PlazaProfileView({ workspaceSlug, features, ...body }: Props) {
  return (
    <PlazaRoot
      getToken={plazaTokens.getToken}
      location={{ basePath: `/${workspaceSlug}/plaza`, workspaceSlug, mode: "app" }}
      features={features}
    >
      <div className="plaza-app text-primary">
        <PlazaProfileBody {...body} />
      </div>
    </PlazaRoot>
  );
}
