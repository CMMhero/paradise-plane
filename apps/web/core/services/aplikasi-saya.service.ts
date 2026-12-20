/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: aplikasi internal milik orang yang sedang masuk
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { API_BASE_URL } from "@plane/constants";
// services
import { APIService } from "@/services/api.service";

/** Cermin respons `GET /api/users/me/apps/` (plane/app/views/user/aplikasi.py). */
export type TAplikasiSaya = {
  slug: string;
  name: string;
  description: string;
  base_url: string;
  /** Path Space (`/auth/oidc/apps/<slug>/logo.svg`); awali dengan API_BASE_URL. */
  logo_url: string;
  /** Kunci peran orang ini di aplikasi itu; aplikasi tanpa akses tidak ikut terkirim. */
  role: string;
  role_label: string;
};

/** Aplikasi internal aktif yang boleh dibuka orang yang sedang masuk, urut nama. */
export class AplikasiSayaService extends APIService {
  constructor() {
    super(API_BASE_URL);
  }

  async daftar(): Promise<TAplikasiSaya[]> {
    return this.get("/api/users/me/apps/")
      .then((res) => (Array.isArray(res?.data) ? (res.data as TAplikasiSaya[]) : []))
      .catch((e) => {
        throw e?.response?.data ?? e;
      });
  }
}
