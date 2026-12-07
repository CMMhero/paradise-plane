/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import type { TIssue } from "@plane/types";
import type { TAIWorkItemProposal, TAIWorkItemsCurrent } from "@/services/ai-work-items.service";

const ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#x27;" };

const escapeHtml = (text: string): string => text.replace(/[&<>"']/g, (char) => ESCAPES[char] ?? char);

/** Teks polos -> `<p>` per paragraf, baris baru jadi `<br />`. Selalu di-escape, sama dengan server. */
export const textToHtml = (text: string): string => {
  const paragraphs = text
    .replace(/\r\n/g, "\n")
    .trim()
    .split("\n\n")
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
  if (paragraphs.length === 0) return "<p></p>";
  return paragraphs.map((p) => `<p>${p.split("\n").map(escapeHtml).join("<br />")}</p>`).join("");
};

/** Bentuk satu baris pratinjau: usulan tanpa HTML, deskripsi disunting sebagai teks polos. */
export type TProposalValues = Omit<TAIWorkItemProposal, "description_html">;

/**
 * Muatan buat-work-item. Dikirim lewat store project / draft yang sama dengan formulir biasa,
 * jadi validasi server, persetujuan, dan aturan kepemilikan tetap berlaku.
 */
export const toIssuePayload = (projectId: string, values: TProposalValues): Partial<TIssue> => ({
  project_id: projectId,
  name: values.name.trim(),
  description_html: textToHtml(values.description),
  priority: values.priority,
  label_ids: values.label_ids,
  assignee_ids: values.assignee_ids,
  module_ids: values.module_ids,
  start_date: values.start_date,
  target_date: values.target_date,
  ...(values.state_id ? { state_id: values.state_id } : {}),
  ...(values.parent_id ? { parent_id: values.parent_id } : {}),
  ...(values.estimate_point ? { estimate_point: values.estimate_point } : {}),
});

/** Nilai formulir buat-work-item yang sudah diisi pengguna, untuk dilengkapi AI. */
export const getCurrentForAI = (values: Partial<TIssue>): TAIWorkItemsCurrent => ({
  name: values.name || undefined,
  description_html:
    values.description_html && values.description_html !== "<p></p>" ? values.description_html : undefined,
  priority: values.priority && values.priority !== "none" ? values.priority : undefined,
  state_id: values.state_id ?? undefined,
  label_ids: values.label_ids?.length ? values.label_ids : undefined,
  assignee_ids: values.assignee_ids?.length ? values.assignee_ids : undefined,
  module_ids: values.module_ids?.length ? values.module_ids : undefined,
  parent_id: values.parent_id ?? undefined,
  start_date: values.start_date ?? undefined,
  target_date: values.target_date ?? undefined,
});

/** Pesan galat dari service/store: `{error}`, `{detail}`, kamus galat per bidang, atau string. */
export const errorText = (error: unknown, fallback: string): string => {
  if (typeof error === "string") return error || fallback;
  if (!error || typeof error !== "object") return fallback;
  const body = (error as { data?: unknown }).data ?? error;
  if (typeof body === "string") return body || fallback;
  if (!body || typeof body !== "object") return fallback;
  const record = body as Record<string, unknown>;
  const first = record.error ?? record.detail ?? Object.values(record)[0];
  if (Array.isArray(first)) return typeof first[0] === "string" ? first[0] : fallback;
  return typeof first === "string" && first ? first : fallback;
};
