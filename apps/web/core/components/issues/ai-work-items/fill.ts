/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import type { TIssue } from "@plane/types";
import type { TAIFillSuggestion, TAIRelation } from "@/services/ai-work-items.service";

/**
 * Bidang yang boleh diisi AI, dalam urutan ringkasan toast. Judul dan project tidak pernah; bidang
 * yang sudah diisi pengguna juga tidak pernah. Relasi bukan bidang formulir: lihat `relations` usulan.
 */
export const AI_FILL_FIELDS = [
  "state_id",
  "priority",
  "label_ids",
  "module_ids",
  "assignee_ids",
  "estimate_point",
  "start_date",
  "target_date",
  "parent_id",
  "description_html",
] as const;

export type TAIFillField = (typeof AI_FILL_FIELDS)[number];

export type TAIFillValues = Pick<TIssue, TAIFillField>;

type TFillRule<K extends TAIFillField> = {
  isEmpty: (value: TAIFillValues[K]) => boolean;
  /** Nilai usulan, atau null kalau AI tidak mengusulkan apa pun untuk bidang ini. */
  suggested: (suggestion: TAIFillSuggestion) => NonNullable<TAIFillValues[K]> | null;
};

const isEmptyList = (value: string[] | null | undefined) => !value?.length;
const listOrNull = (value: string[]) => (value.length ? value : null);

/** Editor menulis `<p></p>` untuk deskripsi kosong; gambar tanpa teks tetap dihitung isi. */
export const isEmptyDescription = (html: string | undefined) =>
  !html || (!/<(img|image-component)\b/i.test(html) && html.replace(/<[^>]*>|&nbsp;|\s/g, "") === "");

const FILL_RULES: { [K in TAIFillField]: TFillRule<K> } = {
  // State kosong ("") = state bawaan project; server tidak mengirim bawaan sebagai usulan di mode isi.
  state_id: { isEmpty: (value) => !value, suggested: (s) => s.state_id || null },
  parent_id: { isEmpty: (value) => !value, suggested: (s) => s.parent_id || null },
  priority: {
    isEmpty: (value) => !value || value === "none",
    suggested: (s) => (s.priority === "none" ? null : s.priority),
  },
  label_ids: { isEmpty: isEmptyList, suggested: (s) => listOrNull(s.label_ids) },
  module_ids: { isEmpty: isEmptyList, suggested: (s) => listOrNull(s.module_ids) },
  assignee_ids: { isEmpty: isEmptyList, suggested: (s) => listOrNull(s.assignee_ids) },
  estimate_point: { isEmpty: (value) => !value, suggested: (s) => s.estimate_point },
  start_date: { isEmpty: (value) => !value, suggested: (s) => s.start_date },
  target_date: { isEmpty: (value) => !value, suggested: (s) => s.target_date },
  description_html: {
    isEmpty: isEmptyDescription,
    suggested: (s) => (s.description.trim() ? s.description_html : null),
  },
};

const fillField = <K extends TAIFillField>(
  field: K,
  current: TAIFillValues,
  suggestion: TAIFillSuggestion
): TAIFillValues[K] | null => {
  const rule = FILL_RULES[field];
  return rule.isEmpty(current[field]) ? rule.suggested(suggestion) : null;
};

export type TFillOptions = {
  /** Penerima kalau formulir dan usulan sama-sama kosong: biasanya `[saya]` bila saya boleh ditugaskan. */
  defaultAssigneeIds?: string[];
};

/**
 * Terapkan usulan AI hanya ke bidang yang dibiarkan kosong. `next` = nilai formulir sesudahnya,
 * `filledFields` = bidang yang benar-benar berubah (untuk ringkasan, tanda AI, dan Undo).
 */
export const applyFillSuggestion = (
  current: TAIFillValues,
  suggestion: TAIFillSuggestion,
  options: TFillOptions = {}
): { next: TAIFillValues; filledFields: TAIFillField[] } => {
  const next: TAIFillValues = { ...current };
  const filled = new Set<TAIFillField>();
  for (const field of AI_FILL_FIELDS) {
    const value = fillField(field, current, suggestion);
    if (value === null) continue;
    Object.assign(next, { [field]: value });
    filled.add(field);
  }
  const fallback = options.defaultAssigneeIds ?? [];
  if (!filled.has("assignee_ids") && isEmptyList(current.assignee_ids) && fallback.length > 0) {
    next.assignee_ids = [...fallback];
    filled.add("assignee_ids");
  }
  // Tanggal usulan tidak boleh membalik tanggal yang sudah diisi pengguna.
  if (next.start_date && next.target_date && next.start_date > next.target_date) {
    for (const field of ["start_date", "target_date"] as const) {
      if (!filled.delete(field)) continue;
      next[field] = current[field];
    }
  }
  return { next, filledFields: AI_FILL_FIELDS.filter((field) => filled.has(field)) };
};

/** Nilai bidang isi dari formulir, untuk `applyFillSuggestion` dan untuk Undo. */
export const pickFillValues = (values: Partial<TIssue>): TAIFillValues => ({
  state_id: values.state_id ?? "",
  parent_id: values.parent_id ?? null,
  priority: values.priority ?? null,
  label_ids: values.label_ids ?? [],
  module_ids: values.module_ids ?? null,
  assignee_ids: values.assignee_ids ?? [],
  estimate_point: values.estimate_point ?? null,
  start_date: values.start_date ?? null,
  target_date: values.target_date ?? null,
  description_html: values.description_html,
});

/** Relasi usulan yang belum ada di daftar tertunda, tanpa duplikat (satu relasi per target). */
export const mergeRelations = (pending: TAIRelation[], suggested: TAIRelation[]): TAIRelation[] => {
  const result = [...pending];
  for (const relation of suggested) {
    if (!relation.issue_id || result.some((r) => r.issue_id === relation.issue_id)) continue;
    result.push({ relation_type: relation.relation_type, issue_id: relation.issue_id, index: null });
  }
  return result;
};
