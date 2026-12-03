/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: laporan progres mingguan
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * Cermin respons `laporan-progres` di apps/api (snake_case apa adanya).
 */

export type TProgressReportStatus = "queued" | "processing" | "completed" | "failed";

export type TProgressReportItem = { id: string; project_id: string; ref: string; name: string };

export type TProgressReportRow = {
  /** YYYY-MM-DD, hari kantor (WIB) pekerjaan terakhir pada baris ini. */
  date: string;
  title: string;
  detail: string;
  items: TProgressReportItem[];
};

export type TProgressReportGroup = {
  name: string;
  description: string;
  /** Dihitung server: done bila semua itemnya berada di state group completed. */
  status: "done" | "in_progress";
  period_start: string;
  period_end: string;
  item_count: number;
  rows: TProgressReportRow[];
};

export type TProgressReport = {
  id: string;
  member: { id: string; display_name: string; avatar_url: string | null };
  start: string;
  end: string;
  status: TProgressReportStatus;
  error: string | null;
  language: "id" | "en";
  model: string | null;
  generated_at: string | null;
  item_count: number;
  groups: TProgressReportGroup[];
};
