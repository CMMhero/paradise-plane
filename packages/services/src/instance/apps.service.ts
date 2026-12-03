/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: internal apps that sign in with Space (OIDC)
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

// plane imports
import { API_BASE_URL } from "@plane/constants";
import type {
  TInternalApp,
  TInternalAppAccess,
  TInternalAppAccessCreate,
  TInternalAppCreate,
  TInternalAppCreated,
  TInternalAppRole,
  TInternalAppSecret,
  TInternalAppUpdate,
} from "@plane/types";
// api service
import { APIService } from "../api.service";

const fail = (e: unknown): never => {
  throw (e as { response?: { data?: unknown } })?.response?.data ?? e;
};

/**
 * Typed access to `/api/instances/apps/`: the internal apps that sign in with a
 * Space account, and who may use each one. Errors are thrown as the response
 * body, `{ error: string }` for a rejected value. Apps are deactivated, never deleted.
 */
export class InstanceAppsService extends APIService {
  constructor() {
    super(API_BASE_URL);
  }

  async list(): Promise<TInternalApp[]> {
    return this.get("/api/instances/apps/")
      .then((r) => r?.data)
      .catch(fail);
  }

  /** The response carries the client secret. It is shown once and not stored. */
  async create(payload: TInternalAppCreate): Promise<TInternalAppCreated> {
    return this.post("/api/instances/apps/", payload)
      .then((r) => r?.data)
      .catch(fail);
  }

  async update(id: string, payload: TInternalAppUpdate): Promise<TInternalApp> {
    return this.patch(`/api/instances/apps/${id}/`, payload)
      .then((r) => r?.data)
      .catch(fail);
  }

  /** Issues a new secret. The old one stops working at once. */
  async regenerateSecret(id: string): Promise<TInternalAppSecret> {
    return this.post(`/api/instances/apps/${id}/secret/`, {})
      .then((r) => r?.data)
      .catch(fail);
  }

  async listAccess(id: string): Promise<TInternalAppAccess[]> {
    return this.get(`/api/instances/apps/${id}/access/`)
      .then((r) => r?.data)
      .catch(fail);
  }

  async addAccess(id: string, payload: TInternalAppAccessCreate): Promise<TInternalAppAccess> {
    return this.post(`/api/instances/apps/${id}/access/`, payload)
      .then((r) => r?.data)
      .catch(fail);
  }

  async updateAccess(id: string, accessId: string, role: TInternalAppRole): Promise<TInternalAppAccess> {
    return this.patch(`/api/instances/apps/${id}/access/${accessId}/`, { role })
      .then((r) => r?.data)
      .catch(fail);
  }

  async removeAccess(id: string, accessId: string): Promise<void> {
    return this.delete(`/api/instances/apps/${id}/access/${accessId}/`)
      .then(() => undefined)
      .catch(fail);
  }
}
