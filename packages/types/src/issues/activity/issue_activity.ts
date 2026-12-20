/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

// local imports
import type { EInboxIssueSource } from "../../inbox";
import type {
  TIssueActivityWorkspaceDetail,
  TIssueActivityProjectDetail,
  TIssueActivityIssueDetail,
  TIssueActivityUserDetail,
} from "./base";

/** Paradise: a work item an activity points at (parent, sub-work item, relation), only when the reader may see it. */
export type TIssueActivityRincianTugas = {
  id: string;
  nama: string;
  project_id: string;
  project_identifier: string;
  sequence_id: number;
};

/** Paradise: an attachment named by an activity. `url` is set only while the file still exists. */
export type TIssueActivityRincianLampiran = {
  nama: string;
  ukuran: number | null;
  tipe: string;
  url: string | null;
};

/**
 * Paradise: details the history endpoint adds when it is read (`plane/utils/riwayat_rinci.py`).
 * Absent on rows that have nothing to add, and on rows recorded before the ids were stored.
 */
export type TIssueActivityRincian = {
  tugas_lama?: TIssueActivityRincianTugas;
  tugas_baru?: TIssueActivityRincianTugas;
  lampiran?: TIssueActivityRincianLampiran;
  tautan?: { judul: string };
};

export type TIssueActivity = {
  id: string;
  workspace: string;
  workspace_detail: TIssueActivityWorkspaceDetail;
  project: string;
  project_detail: TIssueActivityProjectDetail;
  issue: string;
  issue_detail: TIssueActivityIssueDetail;
  actor: string;
  actor_detail: TIssueActivityUserDetail;
  created_at: string;
  updated_at: string;
  created_by: string | undefined;
  updated_by: string | undefined;
  attachments: any[];

  verb: string;
  field: string | undefined;
  old_value: string | undefined;
  new_value: string | undefined;
  comment: string | undefined;
  old_identifier: string | undefined;
  new_identifier: string | undefined;
  epoch: number;
  issue_comment: string | null;
  source_data: {
    source: EInboxIssueSource;
    source_email?: string;
    extra: {
      username?: string;
      /** Paradise: set on work items that came in as a cross-division request. */
      crossdiv?: {
        asal_project_id?: string;
        asal_identifier?: string;
        peminta_id?: string;
        peminta?: string;
      };
    };
  };
  rincian?: TIssueActivityRincian;
};

export type TIssueActivityMap = {
  [issue_id: string]: TIssueActivity;
};

export type TIssueActivityIdMap = {
  [issue_id: string]: string[];
};
