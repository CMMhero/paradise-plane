/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import type { ISearchIssueResponse, TIssue, TIssueRelationTypes } from "@plane/types";
import type {
  TAIWorkItemParentOption,
  TAIWorkItemProposal,
  TAIWorkItemsCurrent,
} from "@/services/ai-work-items.service";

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

/** Relasi satu baris: ke work item lama (`issue_id`) atau ke baris lain di modal (`key`). */
export type TRowRelation = { relation_type: TIssueRelationTypes; issue_id: string | null; key: string | null };

/**
 * Bentuk satu baris pratinjau: usulan tanpa HTML, deskripsi disunting sebagai teks polos.
 * Rujukan ke item lain dalam jawaban memakai kunci baris, bukan indeks, supaya tetap benar
 * sesudah baris dihapus.
 */
export type TProposalValues = Omit<TAIWorkItemProposal, "description_html" | "parent_index" | "relations"> & {
  parent_key: string | null;
  relations: TRowRelation[];
};

/**
 * Penerima tugas bawaan: usulan AI atau pilihan pengguna menang; kalau kosong, `fallback`
 * (penerima di formulir, atau saya). Kosong tetap kosong kalau tidak ada fallback.
 */
export const withDefaultAssignees = (assigneeIds: string[], fallback: string[]): string[] =>
  assigneeIds.length > 0 ? assigneeIds : [...fallback];

/** Siapa yang otomatis jadi penerima: saya, hanya kalau saya ada di daftar bisa-ditugaskan. */
export const defaultAssigneeIds = (meId: string | null | undefined, assignableIds: string[]): string[] =>
  meId && assignableIds.includes(meId) ? [meId] : [];

/** Jawaban server -> nilai baris, dengan indeks diganti kunci baris dan penerima bawaan terisi. */
export const toProposalValues = (
  items: TAIWorkItemProposal[],
  keys: string[],
  fallbackAssignees: string[]
): TProposalValues[] =>
  items.map(({ description_html: _html, parent_index, relations, ...values }, i) => ({
    ...values,
    assignee_ids: withDefaultAssignees(values.assignee_ids, fallbackAssignees),
    parent_key: values.parent_id || parent_index === null || parent_index === i ? null : (keys[parent_index] ?? null),
    relations: (relations ?? []).flatMap((r): TRowRelation[] => {
      if (r.issue_id) return [{ relation_type: r.relation_type, issue_id: r.issue_id, key: null }];
      const key = r.index !== null && r.index !== i ? keys[r.index] : undefined;
      return key ? [{ relation_type: r.relation_type, issue_id: null, key }] : [];
    }),
  }));

/** Urutan simpan: induk dalam batch selalu sebelum anaknya; selebihnya urutan asli. */
export const orderForSave = <T extends { key: string; values: { parent_key: string | null } }>(rows: T[]): T[] => {
  const byKey = new Map(rows.map((row) => [row.key, row]));
  const done = new Set<string>();
  const ordered: T[] = [];
  const visit = (row: T, trail: Set<string>) => {
    if (done.has(row.key) || trail.has(row.key)) return;
    trail.add(row.key);
    const parent = row.values.parent_key ? byKey.get(row.values.parent_key) : undefined;
    if (parent) visit(parent, trail);
    done.add(row.key);
    ordered.push(row);
  };
  for (const row of rows) visit(row, new Set());
  return ordered;
};

/** Induk akhir sebuah baris: id lama, atau id baris induk yang sudah tersimpan; selain itu tanpa induk. */
export const resolveParentId = (values: TProposalValues, savedIds: Record<string, string>): string | null =>
  values.parent_id ?? (values.parent_key ? (savedIds[values.parent_key] ?? null) : null);

/** Relasi yang bisa dibuat sekarang, dikelompokkan per jenis. Target yang belum tersimpan dilewati. */
export const resolveRelations = (
  values: TProposalValues,
  savedIds: Record<string, string>
): Partial<Record<TIssueRelationTypes, string[]>> => {
  const grouped: Partial<Record<TIssueRelationTypes, string[]>> = {};
  for (const r of values.relations) {
    const target = r.issue_id ?? (r.key ? savedIds[r.key] : undefined);
    if (!target) continue;
    const list = (grouped[r.relation_type] ??= []);
    if (!list.includes(target)) list.push(target);
  }
  return grouped;
};

/** Kandidat dari server -> bentuk chip induk formulir (`selectedParentIssue`). */
export const toParentSearchResponse = (
  option: TAIWorkItemParentOption,
  context: { projectId: string; projectName: string; workspaceSlug: string }
): ISearchIssueResponse => {
  const dash = option.ref.lastIndexOf("-");
  return {
    id: option.id,
    name: option.name,
    project_id: context.projectId,
    project__identifier: dash > 0 ? option.ref.slice(0, dash) : option.ref,
    project__name: context.projectName,
    sequence_id: option.sequence_id ?? Number(option.ref.slice(dash + 1)),
    start_date: null,
    state__color: option.state_color ?? "",
    state__group: option.state_group || "backlog",
    state__name: option.state_name ?? "",
    workspace__slug: context.workspaceSlug,
    type_id: "",
  };
};

/**
 * Muatan buat-work-item. Dikirim lewat store project / draft yang sama dengan formulir biasa,
 * jadi validasi server, persetujuan, dan aturan kepemilikan tetap berlaku.
 */
export const toIssuePayload = (
  projectId: string,
  values: TProposalValues,
  parentId: string | null = values.parent_id
): Partial<TIssue> => ({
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
  ...(parentId ? { parent_id: parentId } : {}),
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
  estimate_point: values.estimate_point ?? undefined,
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
