/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: Plaza collectibles catalog (read only), God Mode only
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

// plane imports
import { API_BASE_URL } from "@plane/constants";
import type { TPlazaCatalog, TPlazaCatalogCategoryId } from "@plane/types";
// api service
import { APIService } from "../api.service";

const fail = (e: unknown): never => {
  throw (e as { response?: { data?: unknown } })?.response?.data ?? e;
};

/**
 * `/api/instances/plaza/catalog/`: Space reads Plaza's admin catalog server-side with a short-lived
 * admin token. Errors are thrown as `{ error, code? }`.
 */
export class InstancePlazaCatalogService extends APIService {
  constructor() {
    super(API_BASE_URL);
  }

  async catalog(category?: TPlazaCatalogCategoryId): Promise<TPlazaCatalog> {
    return this.get("/api/instances/plaza/catalog/", category ? { params: { category } } : undefined)
      .then((r) => r?.data)
      .catch(fail);
  }

  /** The whole collection with nobody's data in it. `PlazaStudio` parses it with Plaza's own schema. */
  async studio(): Promise<unknown> {
    return this.get("/api/instances/plaza/studio/")
      .then((r) => r?.data)
      .catch(fail);
  }
}
