/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: ponsel menyetujui komputer masuk (paradise/MASUK.md)
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useTranslation } from "@plane/i18n";
import { PersetujuanQr } from "@/components/account/masuk/persetujuan-qr";
import { AuthHeaderBase } from "@/components/auth-screens/header";
import { EPageTypes } from "@/helpers/authentication.helper";
import DefaultLayout from "@/layouts/default-layout";
import { AuthenticationWrapper } from "@/lib/wrappers/authentication-wrapper";
import type { Route } from "./+types/page";

/**
 * Alamat di QR komputer. Ponsel yang belum masuk dibawa ke layar masuk dengan
 * `next_path` ke sini (AuthenticationWrapper), lalu kembali.
 */
export default function QrApprovalPage({ params }: Route.ComponentProps) {
  const { t } = useTranslation();
  return (
    <DefaultLayout>
      <AuthenticationWrapper pageType={EPageTypes.AUTHENTICATED}>
        <div className="relative z-10 flex min-h-dvh w-screen flex-col items-center gap-8 overflow-y-auto bg-canvas px-5 pt-6 pb-10">
          <AuthHeaderBase pageTitle={t("masuk_ui.approve.title")} />
          <PersetujuanQr token={params.token} />
        </div>
      </AuthenticationWrapper>
    </DefaultLayout>
  );
}
