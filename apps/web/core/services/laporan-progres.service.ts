/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: laporan progres mingguan
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { API_BASE_URL } from "@plane/constants";
import type { TProgressReport } from "@plane/types";
// services
import { APIService } from "@/services/api.service";

export type TProgressReportQuery = { member: string; start: string; end: string };

/** Galat server; `code` hanya diisi untuk kasus yang punya tampilan sendiri. */
export type TProgressReportError = { error?: string; code?: "llm_not_configured" };

/** Dengan `responseType: "blob"` badan galat JSON ikut datang sebagai blob. */
const readError = async (body: unknown): Promise<TProgressReportError> => {
  if (!(body instanceof Blob)) return (body as TProgressReportError | undefined) ?? {};
  try {
    return JSON.parse(await body.text()) as TProgressReportError;
  } catch {
    return {};
  }
};

export class LaporanProgresService extends APIService {
  constructor() {
    super(API_BASE_URL);
  }

  /** Laporan milik pemanggil untuk orang dan rentang ini; null bila belum pernah dibuat. */
  async getReport(workspaceSlug: string, query: TProgressReportQuery): Promise<TProgressReport | null> {
    return this.get(`/api/workspaces/${workspaceSlug}/laporan-progres/`, { params: query })
      .then((res) => res?.data || null)
      .catch((e) => {
        throw e?.response?.data;
      });
  }

  async create(workspaceSlug: string, body: TProgressReportQuery): Promise<TProgressReport> {
    return this.post(`/api/workspaces/${workspaceSlug}/laporan-progres/`, body)
      .then((res) => res?.data)
      .catch(async (e) => {
        throw await readError(e?.response?.data);
      });
  }

  async getById(workspaceSlug: string, id: string): Promise<TProgressReport> {
    return this.get(`/api/workspaces/${workspaceSlug}/laporan-progres/${id}/`)
      .then((res) => res?.data)
      .catch((e) => {
        throw e?.response?.data;
      });
  }

  async downloadXlsx(workspaceSlug: string, id: string): Promise<{ file: Blob; fileName: string }> {
    return this.get(`/api/workspaces/${workspaceSlug}/laporan-progres/${id}/xlsx/`, {}, { responseType: "blob" })
      .then((res) => ({
        file: res.data as Blob,
        fileName: /filename="([^"]+)"/.exec(res.headers["content-disposition"] ?? "")?.[1] ?? "laporan-progres.xlsx",
      }))
      .catch(async (e) => {
        throw await readError(e?.response?.data);
      });
  }
}
