/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: token masuk Plaza (Contract 4, paradise/PLAZA.md)
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { API_BASE_URL } from "@plane/constants";
// lib
import { PlazaTokenError, type TPlazaTokenResponse } from "@/lib/plaza-token";
// services
import { APIService } from "@/services/api.service";

export class PlazaService extends APIService {
  constructor() {
    super(API_BASE_URL);
  }

  async getToken(): Promise<TPlazaTokenResponse> {
    return this.get("/api/plaza/token/")
      .then((res) => res.data as TPlazaTokenResponse)
      .catch((e) => {
        throw new PlazaTokenError(e?.response?.status, e?.response?.data?.error);
      });
  }
}
