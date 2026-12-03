/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: laporan progres mingguan
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * Keadaan halaman diturunkan dari satu sumber: status laporan dari server,
 * ditambah "belum ada laporan" dan "Claude belum disiapkan".
 */

import type { TProgressReport } from "@plane/types";

/** Hari YYYY-MM-DD menurut kalender peramban. */
export const toDay = (date: Date): string =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

export type TDayRange = { start: string; end: string };

/** Senin sampai hari ini untuk minggu ini, Senin sampai Minggu untuk minggu lalu. */
export const weekRange = (which: "this" | "last", today: Date = new Date()): TDayRange => {
  const monday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - ((today.getDay() + 6) % 7));
  if (which === "this") return { start: toDay(monday), end: toDay(today) };
  const lastMonday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() - 7);
  const lastSunday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() - 1);
  return { start: toDay(lastMonday), end: toDay(lastSunday) };
};

/** `2025-03-07` menjadi `07/03`. */
export const shortDay = (day: string): string => `${day.slice(8, 10)}/${day.slice(5, 7)}`;

export const isWorking = (report: Pick<TProgressReport, "status"> | null | undefined): boolean =>
  report?.status === "queued" || report?.status === "processing";

export type TReportView =
  | { kind: "loading" }
  | { kind: "load_failed" }
  | { kind: "not_configured" }
  | { kind: "empty" }
  | { kind: "working" }
  | { kind: "failed"; error: string | null }
  | { kind: "completed"; report: TProgressReport };

type TDeriveInput = {
  report: TProgressReport | null | undefined;
  isLoading: boolean;
  hasError: boolean;
  isConfigured: boolean;
};

export const deriveView = ({ report, isLoading, hasError, isConfigured }: TDeriveInput): TReportView => {
  if (hasError) return { kind: "load_failed" };
  if (isLoading || report === undefined) return { kind: "loading" };
  if (report === null) return isConfigured ? { kind: "empty" } : { kind: "not_configured" };
  switch (report.status) {
    case "queued":
    case "processing":
      return { kind: "working" };
    case "failed":
      return { kind: "failed", error: report.error };
    case "completed":
      return { kind: "completed", report };
  }
};
