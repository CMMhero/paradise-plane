/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { describe, expect, it } from "vite-plus/test";
import { applyFillSuggestion, mergeRelations, pickFillValues } from "@/components/issues/ai-work-items/fill";
import type { TAIFillSuggestion } from "@/services/ai-work-items.service";

const SUGGESTION: TAIFillSuggestion = {
  description: "Count every shelf in warehouse A.",
  description_html: "<p>Count every shelf in warehouse A.</p>",
  priority: "high",
  state_id: "state-1",
  label_ids: ["label-1", "label-2"],
  assignee_ids: ["user-1"],
  module_ids: ["module-1"],
  parent_id: "parent-1",
  relations: [{ relation_type: "blocked_by", issue_id: "issue-9", index: null }],
  estimate_point: "estimate-1",
  start_date: "2026-12-20",
  target_date: "2026-12-24",
};

const EMPTY_FORM = pickFillValues({ name: "Stock count", description_html: "<p></p>", priority: "none" });

describe("applyFillSuggestion", () => {
  it("fills every empty field and reports them in toast order", () => {
    const { next, filledFields } = applyFillSuggestion(EMPTY_FORM, SUGGESTION);
    expect(filledFields).toEqual([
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
    ]);
    expect(next).toEqual({
      state_id: "state-1",
      parent_id: "parent-1",
      priority: "high",
      label_ids: ["label-1", "label-2"],
      module_ids: ["module-1"],
      assignee_ids: ["user-1"],
      estimate_point: "estimate-1",
      start_date: "2026-12-20",
      target_date: "2026-12-24",
      description_html: "<p>Count every shelf in warehouse A.</p>",
    });
  });

  it("never touches a field the user already filled", () => {
    const current = pickFillValues({
      state_id: "my-state",
      parent_id: "my-parent",
      priority: "low",
      label_ids: ["mine"],
      module_ids: ["my-module"],
      assignee_ids: ["me"],
      estimate_point: "my-estimate",
      start_date: "2026-12-01",
      target_date: "2026-12-31",
      description_html: "<p>My own notes</p>",
    });
    const { next, filledFields } = applyFillSuggestion(current, SUGGESTION);
    expect(filledFields).toEqual([]);
    expect(next).toEqual(current);
  });

  it("treats an image-only description as filled", () => {
    const current = { ...EMPTY_FORM, description_html: '<p></p><image-component src="a"></image-component>' };
    const { filledFields } = applyFillSuggestion(current, SUGGESTION);
    expect(filledFields).not.toContain("description_html");
  });

  it("skips what the AI left empty", () => {
    const sparse: TAIFillSuggestion = {
      ...SUGGESTION,
      description: "  ",
      priority: "none",
      state_id: null,
      parent_id: null,
      label_ids: [],
      assignee_ids: [],
      module_ids: [],
      estimate_point: null,
      start_date: null,
      target_date: null,
    };
    const { next, filledFields } = applyFillSuggestion(EMPTY_FORM, sparse);
    expect(filledFields).toEqual([]);
    expect(next).toEqual(EMPTY_FORM);
  });

  it("drops a suggested date that would end before the user's start date", () => {
    const current = { ...EMPTY_FORM, start_date: "2026-12-28" };
    const { next, filledFields } = applyFillSuggestion(current, SUGGESTION);
    expect(next.start_date).toBe("2026-12-28");
    expect(next.target_date).toBeNull();
    expect(filledFields).not.toContain("target_date");
    expect(filledFields).not.toContain("start_date");
  });

  it("does not mutate the values it was given", () => {
    const current = pickFillValues({});
    const snapshot = structuredClone(current);
    applyFillSuggestion(current, SUGGESTION);
    expect(current).toEqual(snapshot);
  });
});

describe("applyFillSuggestion: default assignee", () => {
  const noAssignee: TAIFillSuggestion = { ...SUGGESTION, assignee_ids: [] };

  it("assigns me when neither the form nor the AI names anyone", () => {
    const { next, filledFields } = applyFillSuggestion(EMPTY_FORM, noAssignee, { defaultAssigneeIds: ["me"] });
    expect(next.assignee_ids).toEqual(["me"]);
    expect(filledFields).toContain("assignee_ids");
  });

  it("prefers the person the AI named over me", () => {
    const { next } = applyFillSuggestion(EMPTY_FORM, SUGGESTION, { defaultAssigneeIds: ["me"] });
    expect(next.assignee_ids).toEqual(["user-1"]);
  });

  it("keeps the assignee the user already picked", () => {
    const current = { ...EMPTY_FORM, assignee_ids: ["colleague"] };
    const { next, filledFields } = applyFillSuggestion(current, noAssignee, { defaultAssigneeIds: ["me"] });
    expect(next.assignee_ids).toEqual(["colleague"]);
    expect(filledFields).not.toContain("assignee_ids");
  });

  it("leaves assignees empty when I cannot be assigned", () => {
    const { next, filledFields } = applyFillSuggestion(EMPTY_FORM, noAssignee, { defaultAssigneeIds: [] });
    expect(next.assignee_ids).toEqual([]);
    expect(filledFields).not.toContain("assignee_ids");
  });
});

describe("mergeRelations", () => {
  it("adds new relations to existing items once and ignores batch references", () => {
    const merged = mergeRelations(
      [{ relation_type: "relates_to", issue_id: "a", index: null }],
      [
        { relation_type: "blocking", issue_id: "a", index: null },
        { relation_type: "duplicate", issue_id: "b", index: null },
        { relation_type: "blocked_by", issue_id: null, index: 0 },
      ]
    );
    expect(merged).toEqual([
      { relation_type: "relates_to", issue_id: "a", index: null },
      { relation_type: "duplicate", issue_id: "b", index: null },
    ]);
  });
});
