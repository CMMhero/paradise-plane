/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: Kata Pipa answers, God Mode only
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

// plane imports
import { API_BASE_URL } from "@plane/constants";
import type { TKataPipaAnswers } from "@plane/types";
// api service
import { APIService } from "../api.service";

const fail = (e: unknown): never => {
  throw (e as { response?: { data?: unknown } })?.response?.data ?? e;
};

/**
 * `/api/instances/plaza/kata-pipa-answers/`: Space reads and replaces Plaza's Kata Pipa answer
 * list server-side, so the browser needs no Plaza admin role. Errors are thrown as `{ error }`.
 */
export class InstanceKataPipaService extends APIService {
  constructor() {
    super(API_BASE_URL);
  }

  async answers(): Promise<TKataPipaAnswers> {
    return this.get("/api/instances/plaza/kata-pipa-answers/")
      .then((r) => r?.data)
      .catch(fail);
  }

  async replace(words: string[]): Promise<TKataPipaAnswers> {
    return this.put("/api/instances/plaza/kata-pipa-answers/", { words })
      .then((r) => r?.data)
      .catch(fail);
  }
}
