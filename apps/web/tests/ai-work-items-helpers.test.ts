/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { describe, expect, it } from "vite-plus/test";
import {
  defaultAssigneeIds,
  orderForSave,
  resolveParentId,
  resolveRelations,
  toIssuePayload,
  toParentSearchResponse,
  toProposalValues,
} from "@/components/issues/ai-work-items/helpers";
import type { TAIWorkItemProposal } from "@/services/ai-work-items.service";

const proposal = (patch: Partial<TAIWorkItemProposal> = {}): TAIWorkItemProposal => ({
  name: "Task",
  description: "",
  description_html: "<p></p>",
  priority: "none",
  state_id: "state-default",
  label_ids: [],
  assignee_ids: [],
  module_ids: [],
  parent_id: null,
  parent_index: null,
  relations: [],
  estimate_point: null,
  start_date: null,
  target_date: null,
  ...patch,
});

describe("defaultAssigneeIds", () => {
  it("is me only when I can be assigned", () => {
    expect(defaultAssigneeIds("me", ["me", "other"])).toEqual(["me"]);
    expect(defaultAssigneeIds("me", ["other"])).toEqual([]);
    expect(defaultAssigneeIds(null, ["me"])).toEqual([]);
  });
});

describe("toProposalValues", () => {
  it("assigns me to items the AI left without an assignee", () => {
    const [a, b] = toProposalValues([proposal(), proposal({ assignee_ids: ["rina"] })], ["k1", "k2"], ["me"]);
    expect(a.assignee_ids).toEqual(["me"]);
    expect(b.assignee_ids).toEqual(["rina"]);
  });

  it("turns batch indexes into row keys and drops self or unknown references", () => {
    const rows = toProposalValues(
      [
        proposal({ parent_index: 0 }),
        proposal({
          parent_index: 0,
          relations: [
            { relation_type: "blocked_by", issue_id: null, index: 0 },
            { relation_type: "relates_to", issue_id: "old-1", index: null },
            { relation_type: "blocking", issue_id: null, index: 1 },
            { relation_type: "duplicate", issue_id: null, index: 7 },
          ],
        }),
      ],
      ["k1", "k2"],
      []
    );
    expect(rows[0].parent_key).toBeNull();
    expect(rows[1].parent_key).toBe("k1");
    expect(rows[1].relations).toEqual([
      { relation_type: "blocked_by", issue_id: null, key: "k1" },
      { relation_type: "relates_to", issue_id: "old-1", key: null },
    ]);
  });

  it("tolerates a partial answer without the new fields", () => {
    const partial = { ...proposal(), relations: undefined, parent_index: undefined } as unknown as TAIWorkItemProposal;
    const [row] = toProposalValues([partial], ["k1"], []);
    expect(row.relations).toEqual([]);
    expect(row.parent_key).toBeNull();
  });
});

const row = (key: string, parent_key: string | null = null) => ({ key, values: { parent_key } });

describe("saving order and links", () => {
  it("saves batch parents before their children and keeps the rest in order", () => {
    const ordered = orderForSave([row("child", "parent"), row("other"), row("parent")]);
    expect(ordered.map((r) => r.key)).toEqual(["parent", "child", "other"]);
  });

  it("survives a parent loop", () => {
    expect(orderForSave([row("a", "b"), row("b", "a")]).map((r) => r.key)).toEqual(["b", "a"]);
  });

  it("resolves parents and relations only to saved rows or existing items", () => {
    const [values] = toProposalValues(
      [
        proposal({
          relations: [
            { relation_type: "blocked_by", issue_id: null, index: 1 },
            { relation_type: "blocked_by", issue_id: "old-1", index: null },
            { relation_type: "relates_to", issue_id: null, index: 2 },
          ],
          parent_index: 1,
        }),
        proposal(),
        proposal(),
      ],
      ["k1", "k2", "k3"],
      []
    );
    const saved = { k2: "new-2" };
    expect(resolveParentId(values, saved)).toBe("new-2");
    expect(resolveParentId(values, {})).toBeNull();
    expect(resolveRelations(values, saved)).toEqual({ blocked_by: ["new-2", "old-1"] });
    expect(toIssuePayload("p", values, "new-2").parent_id).toBe("new-2");
    expect(toIssuePayload("p", values, null)).not.toHaveProperty("parent_id");
  });
});

describe("toParentSearchResponse", () => {
  it("builds the parent chip from the server candidate", () => {
    const chip = toParentSearchResponse(
      { id: "i1", ref: "GUD-12", name: "Audit", sequence_id: 12, state_group: "started", state_name: "Doing" },
      { projectId: "p", projectName: "Gudang", workspaceSlug: "ws" }
    );
    expect(chip).toMatchObject({ id: "i1", project__identifier: "GUD", sequence_id: 12, state__group: "started" });
  });
});
