/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

// Kustomisasi Paradise Task Tracker: AI membuat banyak work item sekaligus.
// Endpoint hanya MENGUSULKAN; pembuatan tetap lewat store issue/draft yang ada.
import { API_BASE_URL } from "@plane/constants";
import type { TIssuePriorities } from "@plane/types";
import { APIService } from "@/services/api.service";

/** Satu usulan work item, sudah dinormalisasi server (id yang tak ada di project dibuang). */
export type TAIWorkItemProposal = {
  name: string;
  /** Teks polos; `description_html` adalah versi `<p>` yang sudah di-escape. */
  description: string;
  description_html: string;
  priority: TIssuePriorities;
  state_id: string | null;
  label_ids: string[];
  assignee_ids: string[];
  module_ids: string[];
  parent_id: string | null;
  estimate_point: string | null;
  start_date: string | null;
  target_date: string | null;
};

export type TAIWorkItemParentOption = { id: string; ref: string; name: string };

export type TAIWorkItemsResponse = {
  items: TAIWorkItemProposal[];
  /** Jawaban AI melebihi batas item dan dipotong. */
  truncated: boolean;
  model: string;
  parents: TAIWorkItemParentOption[];
};

/** Nilai formulir yang sudah terisi; AI hanya melengkapi yang kosong. */
export type TAIWorkItemsCurrent = Partial<
  Pick<
    TAIWorkItemProposal,
    "name" | "description_html" | "priority" | "state_id" | "label_ids" | "assignee_ids" | "module_ids" | "parent_id"
  > & { start_date: string | null; target_date: string | null }
>;

export type TAIWorkItemsErrorCode =
  | "llm_not_configured"
  | "prompt_required"
  | "prompt_too_long"
  | "llm_auth"
  | "llm_rate_limited"
  | "llm_unavailable"
  | "llm_refused"
  | "llm_truncated"
  | "llm_invalid"
  | "no_items";

export class AIWorkItemsError extends Error {
  code: TAIWorkItemsErrorCode | null;
  constructor(code: TAIWorkItemsErrorCode | null, message: string) {
    super(message);
    this.code = code;
  }
}

export class AIWorkItemsService extends APIService {
  constructor() {
    super(API_BASE_URL);
  }

  async generate(
    workspaceSlug: string,
    projectId: string,
    data: { prompt: string; current?: TAIWorkItemsCurrent }
  ): Promise<TAIWorkItemsResponse> {
    return this.post(`/api/workspaces/${workspaceSlug}/projects/${projectId}/ai-work-items/`, data)
      .then((response) => response?.data as TAIWorkItemsResponse)
      .catch((error) => {
        const body = error?.response?.data;
        // 429 dari throttle DRF membawa `detail`, bukan `code`.
        const code: TAIWorkItemsErrorCode | null =
          body?.code ?? (error?.response?.status === 429 ? "llm_rate_limited" : null);
        throw new AIWorkItemsError(code, body?.error ?? body?.detail ?? "");
      });
  }
}

export const aiWorkItemsService = new AIWorkItemsService();
