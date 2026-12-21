/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: Plaza card packs (daily + gifts), God Mode only
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

// plane imports
import { API_BASE_URL } from "@plane/constants";
import type {
  TPlazaDailyPack,
  TPlazaPackGift,
  TPlazaPackGiftPreview,
  TPlazaPackGiftRecord,
  TPlazaPackGiftResult,
  TPlazaPackOptions,
} from "@plane/types";
// api service
import { APIService } from "../api.service";

const fail = (e: unknown): never => {
  throw (e as { response?: { data?: unknown } })?.response?.data ?? e;
};

const BASE = "/api/instances/plaza/packs";

/**
 * `/api/instances/plaza/packs/...`: Space calls Plaza's admin pack endpoints server-side with a
 * short-lived admin token. Errors are thrown as `{ error, code? }`.
 */
export class InstancePlazaPacksService extends APIService {
  constructor() {
    super(API_BASE_URL);
  }

  async daily(): Promise<TPlazaDailyPack> {
    return this.get(`${BASE}/daily/`)
      .then((r) => r?.data)
      .catch(fail);
  }

  async updateDaily(data: Partial<TPlazaDailyPack>): Promise<TPlazaDailyPack> {
    return this.put(`${BASE}/daily/`, data)
      .then((r) => r?.data)
      .catch(fail);
  }

  async options(): Promise<TPlazaPackOptions> {
    return this.get(`${BASE}/options/`)
      .then((r) => r?.data)
      .catch(fail);
  }

  async gifts(): Promise<{ gifts: TPlazaPackGiftRecord[] }> {
    return this.get(`${BASE}/gifts/`)
      .then((r) => r?.data)
      .catch(fail);
  }

  async preview(data: TPlazaPackGift): Promise<TPlazaPackGiftPreview> {
    return this.post(`${BASE}/gifts/preview/`, data)
      .then((r) => r?.data)
      .catch(fail);
  }

  async send(data: TPlazaPackGift): Promise<TPlazaPackGiftResult> {
    return this.post(`${BASE}/gifts/`, data)
      .then((r) => r?.data)
      .catch(fail);
  }
}
